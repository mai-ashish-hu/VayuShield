export interface WorkerEnv
  extends Omit<Env, "GEMINI_API_KEY" | "RATE_LIMIT_SALT" | "ALLOWED_ORIGIN" | "ENVIRONMENT"> {
  GEMINI_API_KEY?: string;
  RATE_LIMIT_SALT?: string;
  ALLOWED_ORIGIN?: string;
  ENVIRONMENT?: string;
  AI_GATEWAY_URL?: string;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: string;
  code?: string;
}

export function getAllowedOrigins(env: WorkerEnv): Set<string> {
  const allowed = new Set<string>();

  if (env.ENVIRONMENT !== "production") {
    allowed.add("http://localhost:5173");
    allowed.add("http://127.0.0.1:5173");
    allowed.add("http://localhost:4173");
    allowed.add("http://127.0.0.1:4173");
  }

  if (env.ALLOWED_ORIGIN) {
    for (const entry of env.ALLOWED_ORIGIN.split(",")) {
      const trimmed = entry.trim();
      if (trimmed) {
        allowed.add(trimmed);
      }
    }
  }
  return allowed;
}
