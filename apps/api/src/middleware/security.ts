import type { MiddlewareHandler } from "hono";
import { stripDangerousObjectKeys } from "@vayushield/shared";
import type { WorkerEnv } from "../types";
import { getAllowedOrigins } from "../types";

const MAX_JSON_BODY_BYTES = 64 * 1024; // 64 KB cap to prevent Worker memory exhaustion

export const securityHeadersMiddleware: MiddlewareHandler<{ Bindings: WorkerEnv }> = async (
  c,
  next
) => {
  await next();

  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=(self), payment=(), usb=()");
  c.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  c.header("Cross-Origin-Resource-Policy", "cross-origin");

  const path = c.req.path;
  if (
    path.startsWith("/api/v1/profile") ||
    path.startsWith("/api/v1/plan") ||
    path === "/api/v1/chat"
  ) {
    c.header("Cache-Control", "no-store");
  }
};

export const strictCorsMiddleware: MiddlewareHandler<{ Bindings: WorkerEnv }> = async (
  c,
  next
) => {
  const origin = c.req.header("Origin");
  const allowedOrigins = getAllowedOrigins(c.env);
  const isAllowedOrigin = Boolean(origin && allowedOrigins.has(origin));

  c.header("Vary", "Origin");

  if (c.req.method === "OPTIONS") {
    if (!isAllowedOrigin) {
      return c.json({ ok: false, error: "Origin not allowed" }, 403);
    }
    c.header("Access-Control-Allow-Origin", origin!);
    c.header("Access-Control-Allow-Methods", "GET, PUT, POST, DELETE, OPTIONS");
    c.header("Access-Control-Allow-Headers", "Content-Type, X-Profile-Token");
    c.header("Access-Control-Max-Age", "86400");
    return c.body(null, 204);
  }

  // Block cross-origin state-changing requests from untrusted browser origins even without preflight
  if (origin && !isAllowedOrigin && ["POST", "PUT", "PATCH", "DELETE"].includes(c.req.method)) {
    return c.json({ ok: false, error: "Cross-origin mutation rejected" }, 403);
  }

  await next();

  if (isAllowedOrigin && origin) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Access-Control-Allow-Methods", "GET, PUT, POST, DELETE, OPTIONS");
    c.header("Access-Control-Allow-Headers", "Content-Type, X-Profile-Token");
  }
};

export async function parseSafeJsonBody(
  request: Request
): Promise<{ ok: true; data: unknown } | { ok: false; status: 400 | 413 | 415; error: string }> {
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      status: 415,
      error: "Content-Type must be application/json",
    };
  }

  const contentLengthHeader = request.headers.get("Content-Length");
  if (contentLengthHeader) {
    const len = Number(contentLengthHeader);
    if (Number.isFinite(len) && len > MAX_JSON_BODY_BYTES) {
      return {
        ok: false,
        status: 413,
        error: "Request body exceeds 64 KB limit",
      };
    }
  }

  // Stream with strict byte cap so chunked bodies cannot bypass Content-Length
  if (!request.body) {
    return { ok: false, status: 400, error: "Empty request body" };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        await reader.cancel();
        return {
          ok: false,
          status: 413,
          error: "Request body exceeds 64 KB limit",
        };
      }
      chunks.push(value);
    }
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder().decode(combined);
    const parsed = JSON.parse(text);
    return { ok: true, data: stripDangerousObjectKeys(parsed) };
  } catch {
    return { ok: false, status: 400, error: "Malformed JSON payload" };
  }
}
