export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateSecureToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function timingSafeEqualStrings(provided: string, expectedHexDigest: string): Promise<boolean> {
  if (!provided || !expectedHexDigest) return false;
  const encoder = new TextEncoder();
  const providedHex = await sha256Hex(provided);
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(providedHex)),
    crypto.subtle.digest("SHA-256", encoder.encode(expectedHexDigest)),
  ]);
  return crypto.subtle.timingSafeEqual(a, b);
}

export async function withD1Retry<T>(operation: () => Promise<T>): Promise<T> {
  const backoffMs = [25, 75, 175];
  let lastError: unknown;

  for (let attempt = 0; attempt <= backoffMs.length; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      const isBusy = /SQLITE_BUSY|database is locked|D1_ERROR.*busy/i.test(msg);
      if (!isBusy || attempt >= backoffMs.length) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, backoffMs[attempt]));
    }
  }

  throw lastError;
}

export async function cleanupExpiredD1Rows(db: D1Database, nowSec: number): Promise<void> {
  try {
    await db.batch([
      db.prepare("DELETE FROM aqi_cache WHERE expires_at < ?").bind(nowSec),
      db.prepare("DELETE FROM ai_plan_cache WHERE expires_at < ?").bind(nowSec),
      db.prepare("DELETE FROM rate_limits WHERE expires_at < ?").bind(nowSec),
    ]);
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "d1_cleanup_error",
        error: error instanceof Error ? error.message : "unknown",
      })
    );
  }
}
