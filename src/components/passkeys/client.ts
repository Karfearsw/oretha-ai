"use client";

import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";

/**
 * Client-side passkey helpers. Plain language only in anything the
 * user can read — no protocol jargon in UI copy.
 */

export type PasskeyRow = {
  id: string;
  name: string;
  deviceType: string;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt: string | null;
};

export function passkeysSupported(): boolean {
  try {
    return browserSupportsWebAuthn();
  } catch {
    return false;
  }
}

/** Friendly default label for a new passkey, from the device itself. */
export function guessDeviceName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android phone";
  if (/Macintosh|Mac OS/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows PC";
  if (/CrOS/.test(ua)) return "Chromebook";
  if (/Linux/.test(ua)) return "Linux computer";
  return "This device";
}

async function postJson(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

export async function signInWithPasskey(): Promise<void> {
  const { res, data } = await postJson(
    "/api/auth/passkeys/authentication/options",
  );
  if (!res.ok) throw new Error(data.error ?? "Couldn't start passkey sign-in.");
  const response = await startAuthentication({ optionsJSON: data.options });
  const verify = await postJson("/api/auth/passkeys/authentication/verify", {
    response,
  });
  if (!verify.res.ok) {
    throw new Error(verify.data.error ?? "Passkey sign-in didn't finish.");
  }
}

export async function addPasskey(name: string): Promise<PasskeyRow> {
  const { res, data } = await postJson(
    "/api/auth/passkeys/registration/options",
  );
  if (!res.ok) throw new Error(data.error ?? "Couldn't start adding a passkey.");
  const response = await startRegistration({ optionsJSON: data.options });
  const verify = await postJson("/api/auth/passkeys/registration/verify", {
    response,
    name,
  });
  if (!verify.res.ok) {
    throw new Error(verify.data.error ?? "Couldn't add that passkey.");
  }
  return verify.data.passkey as PasskeyRow;
}

export async function listPasskeys(): Promise<PasskeyRow[]> {
  const res = await fetch("/api/auth/passkeys");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Couldn't load your passkeys.");
  return Array.isArray(data.passkeys) ? data.passkeys : [];
}

export async function removePasskey(id: string): Promise<void> {
  const res = await fetch(`/api/auth/passkeys/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? "Couldn't remove that passkey.");
  }
}

/**
 * Turn a device prompt failure into plain language. Browsers report
 * "no passkey here", "user cancelled", and "timed out" the same way,
 * so the message covers all three without blaming the user.
 */
export function passkeyErrorMessage(err: unknown, context: "signin" | "add"): string {
  if (err instanceof Error) {
    if (err.name === "NotAllowedError") {
      return context === "signin"
        ? "No passkey on this device yet — sign in with your password, then add one in Settings."
        : "That didn't finish — your device may have cancelled it, or it timed out. Try again when you're ready.";
    }
    if (err.name === "InvalidStateError") {
      return "This device already has a passkey for your account.";
    }
    if (err.name === "NotSupportedError") {
      return "This device or browser can't use passkeys. Your password still works.";
    }
    if (err.message) return err.message;
  }
  return context === "signin"
    ? "Passkey sign-in didn't finish. Try again, or use your password."
    : "Couldn't add that passkey. Try again.";
}
