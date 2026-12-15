import { formatDictation, buildCleanupSystemPrompt } from "../src/lib/dictation.ts";

let failures = 0;
function check(name: string, actual: string, expected: string) {
  const ok = actual === expected;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) {
    console.log("  expected:", JSON.stringify(expected));
    console.log("  actual:  ", JSON.stringify(actual));
  }
}

// Evaluation stage-1 transcript -> stage-2 output (exact case from EVALUATION-2026-12-12.md)
const stage1 =
  "Um, so tellity that the FLIPSTACKK offer on Lee Avenue is $80,000 cash " +
  "plus a $10,000 assignment fee, new paragraph. Also, Monty said the " +
  "Working Pros leads a scratch that the buyer leads are coming in at " +
  "like three a day. We need STACKK10M by December 31, and Refinites the " +
  "Luxe RM update before Friday. This is Benjamin Karfear, also known as " +
  "Benji Jelleh, and the brand is Flip, Stack, Win.";
check(
  "evaluation stage1 -> stage2",
  formatDictation(stage1),
  "So tellity that the FLIPSTACKK offer on Lee Avenue is $80,000 cash " +
    "plus a $10,000 assignment fee\n\n" +
    "The buyer leads are coming in at like three a day. We need STACKK10M " +
    "by December 31, and Refinites the Luxe RM update before Friday. This " +
    "is Benjamin Karfear, also known as Benji Jelleh, and the brand is " +
    "Flip, Stack, Win.",
);

// Baseline garbled transcript: casing repairs must fix the name terms
const baseline =
  "Um, so tellity that the FLIP STAKK offer on Lee Avenue is $80,000 cash " +
  "plus a $10,000 assignment fee, new paragraph. Also, Monty said the " +
  "working pros leads, uh, scratch that. The buyer leads are coming in at " +
  "like 3 a day, we need STAKK 10M by December 31, and Rethan Eads the " +
  "Luke's RM update before Friday, this is Benjamin Carpher, also known " +
  "as Benji Jell-A, and the brand is FLIP STAKK WIN.";
const repaired = formatDictation(baseline);
for (const term of ["FLIPSTACKK", "STACKK10M"]) {
  check(`baseline repair contains ${term}`, String(repaired.includes(term)), "true");
}
// "working pros" sits inside the scratched clause, so it is correctly gone
check("baseline scratched clause gone", String(repaired.includes("working pros")), "false");
check("baseline filler removed", String(/\bum\b/i.test(repaired)), "false");
check("baseline command executed", String(repaired.includes("\n\n")), "true");
check("baseline scratch-that clause deleted", String(repaired.includes("Monty said")), "false");

// Commands + fillers + casing basics
check("new line", formatDictation("first line new line second line"), "First line\nSecond line");
check("fillers", formatDictation("um so uh we ship friday"), "So we ship friday");
check("two Ks enforced", formatDictation("the stackk and flipstackk brands"), "The STACKK and FLIPSTACKK brands");
check("scratch that at start", formatDictation("send it tuesday scratch that send it wednesday"), "Send it wednesday");

// Custom vocabulary: exact spelling wins
check(
  "custom vocabulary",
  formatDictation("tell koloqua about zelleh", ["Koloqua", "Zelleh"]),
  "Tell Koloqua about Zelleh",
);

// Cleanup prompt carries vocabulary + mode line
const prompt = buildCleanupSystemPrompt("message");
check("cleanup prompt vocab", String(prompt.includes("STACKK10M")), "true");
check("cleanup prompt mode", String(prompt.includes("casual")), "true");

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
