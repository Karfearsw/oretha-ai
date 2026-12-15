/* Oretha Pilot smoke checks.
 * Pure-core gates/routing/caps + mock-vision step loop against a
 * THROWAWAY database:
 *   DATABASE_URL="file:/tmp/pilot-check.db" ./node_modules/.bin/prisma migrate deploy
 *   DATABASE_URL="file:/tmp/pilot-check.db" PILOT_MOCK_VISION=1 \
 *     node --experimental-strip-types scripts/pilot-check.mts
 */

import { register } from "node:module";

register("./alias-loader.mjs", import.meta.url);

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  const {
    parsePilotAction,
    gateAction,
    selectPilotRoute,
    pilotDailyMinutes,
    pilotMetered,
    canStep,
  } = await import("../src/lib/pilot.ts");
  const { mockPilotStep } = await import("../src/lib/pilotVision.ts");

  const frame = {
    activeWindowTitle: "Test",
    elements: [
      { name: "Pay now", role: "button", x: 760, y: 880, w: 120, h: 60 },
      { name: "Password", role: "edit", x: 400, y: 400, w: 200, h: 40, isPassword: true },
      { name: "Notes", role: "edit", x: 100, y: 100, w: 300, h: 200 },
    ],
    focusedIsPassword: false,
  };

  /* Parsing */
  check("parse fenced JSON", parsePilotAction('```json\n{"kind":"click","x":10,"y":20,"summary":"Click OK"}\n```')?.kind === "click");
  check("parse rejects coord-less click", parsePilotAction({ kind: "click", summary: "x" }) === null);
  check("parse clamps coords", parsePilotAction({ kind: "click", x: 5000, y: -3 })?.x === 1000);
  check("parse rejects unknown kind", parsePilotAction({ kind: "shell", summary: "rm" }) === null);

  /* Gates */
  check(
    "pay click needs approval",
    gateAction({ kind: "click", x: 820, y: 910, summary: "Click Pay now" }, frame).decision === "approval",
  );
  check(
    "send email needs approval",
    gateAction({ kind: "click", x: 120, y: 940, summary: "Click Send to send the email" }, frame).decision === "approval",
  );
  check(
    "delete needs approval",
    gateAction({ kind: "click", x: 500, y: 500, summary: "Click Delete file" }, frame).decision === "approval",
  );
  check(
    "benign click allowed",
    gateAction({ kind: "click", x: 250, y: 200, summary: "Click the notes area" }, frame).decision === "allow",
  );
  check(
    "typing into password field blocked",
    gateAction(
      { kind: "type", text: "secret123", summary: "Type the password" },
      { ...frame, focusedIsPassword: true },
    ).decision === "block",
  );
  check(
    "card-shaped typing blocked",
    gateAction(
      { kind: "type", text: "4111 1111 1111 1111", summary: "Type the number" },
      frame,
    ).decision === "block",
  );
  check(
    "focusing password field gated",
    gateAction({ kind: "click", x: 500, y: 420, summary: "Click the field" }, frame).decision === "approval",
  );
  check(
    "model risky flag gated",
    gateAction({ kind: "click", x: 250, y: 200, summary: "Click it", risky: true }, frame).decision === "approval",
  );

  /* Routing + caps */
  check("tinker routes local", selectPilotRoute({ tinker: true, hasByok: true, plan: "pro", paidConfigured: true, freePoolConfigured: true, mock: false }) === "tinker-ollama");
  check("byok rides first on cloud", selectPilotRoute({ tinker: false, hasByok: true, plan: "free", paidConfigured: true, freePoolConfigured: true, mock: false }) === "byok");
  check("pro gets paid", selectPilotRoute({ tinker: false, hasByok: false, plan: "pro", paidConfigured: true, freePoolConfigured: true, mock: false }) === "paid");
  check("free gets pool try-it", selectPilotRoute({ tinker: false, hasByok: false, plan: "free", paidConfigured: true, freePoolConfigured: true, mock: false }) === "free-pool");
  check("nothing configured = null", selectPilotRoute({ tinker: false, hasByok: false, plan: "free", paidConfigured: false, freePoolConfigured: false, mock: false }) === null);
  check("free cap 5, pro cap 120", pilotDailyMinutes("free") === 5 && pilotDailyMinutes("pro") === 120);
  check("byok/tinker unmetered", !pilotMetered("byok") && !pilotMetered("tinker-ollama") && pilotMetered("paid"));
  check("step only when active (kill switch state)", canStep("active") && !canStep("stopped") && !canStep("awaiting_approval"));

  /* Mock vision scripting */
  const mockPay = mockPilotStep({ instruction: "pay for the order", history: [], frame, frameJpegB64: "" });
  check("mock pay action gated", gateAction(mockPay, frame).decision === "approval");

  /* DB loop: session → step → approval → approve → transcript */
  if (process.env.DATABASE_URL) {
    const { prisma } = await import("../src/lib/prisma.ts");
    const {
      createPilotSession,
      pilotStep,
      decidePilotApproval,
      pilotSessionView,
      stopPilotSession,
      createPairingCode,
      redeemPairingCode,
      authenticateDevice,
    } = await import("../src/lib/pilotServer.ts");

    const user = await prisma.user.create({
      data: {
        email: `pilot-check-${Date.now()}@example.test`,
        passwordHash: "x",
        name: "Pilot Check",
      },
    });

    const code = createPairingCode(user.id);
    const { token } = await redeemPairingCode(code, "Check PC");
    const device = await authenticateDevice(token);
    check("device pairing + token auth", device?.userId === user.id);
    check("bad token rejected", (await authenticateDevice("nope")) === null);

    const { session, route } = await createPilotSession({
      userId: user.id,
      deviceId: device!.id,
      instruction: "pay for the order",
      consentVersion: 1,
    });
    check("session created on mock route", route === "mock" && session.status === "active");

    const step1 = await pilotStep({
      sessionId: session.id,
      userId: user.id,
      frameJpegB64: Buffer.from("fake-jpeg").toString("base64"),
      frame,
    });
    check("step pauses for approval on pay", step1.status === "awaiting_approval" && Boolean(step1.approval));

    const denied = await decidePilotApproval({
      sessionId: session.id,
      userId: user.id,
      actionId: step1.approval!.actionId,
      approve: false,
    });
    check("deny pauses session", denied.status === "paused");

    const { session: s2 } = await createPilotSession({
      userId: user.id,
      instruction: "open the notes app",
      consentVersion: 1,
    });
    const a1 = await pilotStep({ sessionId: s2.id, userId: user.id, frameJpegB64: "AAAA", frame });
    check("benign step returns action", a1.status === "active" && a1.action?.kind === "click");
    await stopPilotSession(s2.id, user.id);
    const afterStop = await pilotStep({ sessionId: s2.id, userId: user.id, frameJpegB64: "AAAA", frame });
    check("kill switch: no step after stop", afterStop.status === "stopped" && !afterStop.action);

    const view = await pilotSessionView(session.id, user.id);
    check(
      "transcript persisted, no frames stored",
      view.actions.length >= 3 &&
        view.actions.every((a) => !JSON.stringify(a).includes("fake-jpeg")),
    );

    await prisma.user.delete({ where: { id: user.id } });
  } else {
    console.log("SKIP DB loop (no DATABASE_URL)");
  }

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
