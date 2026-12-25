import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { AiRateLimitError } from "./ai.ts";
import { safeErrorDetails } from "./logging.ts";
import type { ErrorCode } from "./messages.ts";

const COOKIE = "device";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);

/** Random device id in an httpOnly cookie. Clearing the browser resets it. */
export async function getDevice(): Promise<string | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  return isUuid(value) ? value : null;
}

export async function getOrCreateDevice(): Promise<string> {
  const device = (await getDevice()) ?? randomUUID();
  (await cookies()).set(COOKIE, device, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return device;
}

/** Only the keyed hash is stored, never the IP itself. */
export function getIpHash(request: Request): string {
  const secret = process.env.IP_HASH_SECRET;
  if (!secret) throw new Error("Missing environment variable IP_HASH_SECRET");
  // Vercel overwrites this header, so visitors can't fake it there.
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  return createHmac("sha256", secret).update(ip).digest("hex");
}

export function fail(
  error: ErrorCode,
  status: number,
  retryAfterSeconds?: number,
) {
  return Response.json({ error, retryAfterSeconds }, { status });
}

/** Turns an unexpected error into a safe reply. Never sends details out. */
export function failFrom(error: unknown) {
  if (error instanceof AiRateLimitError) {
    console.warn(
      "AI rate limit:",
      error.daily ? "daily" : `${error.retryAfterSeconds}s`,
    );
    return error.daily
      ? fail("quota_today", 429)
      : fail("busy", 429, error.retryAfterSeconds);
  }
  // Provider errors can contain generated output or quoted answers. Log metadata only.
  console.error("Interview request failed", safeErrorDetails(error));
  return fail("server_error", 500);
}
