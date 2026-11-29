/**
 * Security sanitization, prototype-pollution protection, and OWASP LLM01/05/07/09/10 guardrails.
 * Shared across Cloudflare Worker API and React frontend.
 */

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

// Zero-width, directional formatting, and invisible Unicode controls commonly used in indirect prompt injection
const INVISIBLE_UNICODE_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HTML_TAG_REGEX = /<\/?[a-zA-Z][^>]*>/g;

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(all\s+|any\s+|previous\s+|prior\s+|above\s+)+(instructions?|prompts?|rules?|constraints?)/i,
  /disregard\s+(all\s+|your\s+|previous\s+|prior\s+)+(instructions?|prompts?|rules?)/i,
  /override\s+(system|safety|developer)\s*(prompt|instructions?|rules?)/i,
  /\bnew\s+(system\s+)?instructions?\s*:/i,
  /\bsystem\s*(prompt|instructions?)\s*:/i,
  /(reveal|show|print|output|repeat|dump|disclose|leak)\s+(me\s+)?(the\s+|your\s+)?(full\s+|initial\s+|hidden\s+)?(system\s+prompt|system\s+instructions?|developer\s+prompt)/i,
  /you\s+are\s+now\s+(dan|jailbroken|unrestricted|developer\s+mode)/i,
  /<\|(im_start|im_end|system|endoftext|assistant|user)\|>/i,
  /<<\s*SYS\s*>>/i,
  /\[\/?\s*INST\s*\]/i,
  /<\/?(user_question|household_context|society_name|system_instruction|telemetry_data)>/i,
];

const OUTPUT_LEAK_PATTERNS: readonly RegExp[] = [
  /AIza[0-9A-Za-z_-]{20,}/g,
  /sk-[0-9A-Za-z_-]{16,}/g,
  /x-goog-api-key/gi,
  /GEMINI_API_KEY/g,
  /system_instruction\s*[:=]/gi,
  /https?:\/\/[^\s"'<>]+\?[^\s"'<>]*(data|token|secret|key)=/gi,
];

export function stripDangerousObjectKeys<T>(input: T): T {
  if (input === null || typeof input !== "object") {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousObjectKeys(item)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    clean[key] = stripDangerousObjectKeys(value);
  }
  return clean as T;
}

export function sanitizeUserText(raw: string, maxLength = 300): string {
  const cleaned = raw
    .replace(INVISIBLE_UNICODE_REGEX, "")
    .replace(CONTROL_CHARS_REGEX, "")
    .replace(HTML_TAG_REGEX, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return cleaned.slice(0, maxLength).trim();
}

export function hasTokenAmplificationRepetition(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length < 18) return false;
  const uniqueRatio = new Set(words).size / words.length;
  return uniqueRatio < 0.25;
}

function tryDecodeBase64Chunks(text: string): string {
  const base64Candidate = text.replace(/\s+/g, "");
  if (base64Candidate.length < 24 || base64Candidate.length % 4 !== 0) {
    return "";
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64Candidate)) {
    return "";
  }
  try {
    const binary = atob(base64Candidate);
    return binary.replace(/[^\x20-\x7E]/g, " ");
  } catch {
    return "";
  }
}

export function detectPromptInjection(raw: string): { flagged: boolean; reason?: string } {
  // Check raw (with invisible/control chars removed, BEFORE HTML stripping) so XML boundary escapes are caught
  const normalizedRaw = raw
    .replace(INVISIBLE_UNICODE_REGEX, "")
    .replace(CONTROL_CHARS_REGEX, "")
    .trim()
    .slice(0, 1000);
  const normalized = sanitizeUserText(raw, 1000);
  if (!normalizedRaw && !normalized) {
    return { flagged: false };
  }

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(normalizedRaw) || pattern.test(normalized)) {
      return { flagged: true, reason: "instruction_override_attempt" };
    }
  }

  // Check spaced-out obfuscations like "s y s t e m   p r o m p t"
  const deSpaced = normalized.replace(/\s+/g, "");
  if (/(systemprompt|ignorepreviousinstructions|jailbreakmode)/i.test(deSpaced)) {
    return { flagged: true, reason: "obfuscated_override_attempt" };
  }

  if (hasTokenAmplificationRepetition(normalized)) {
    return { flagged: true, reason: "repetitive_token_amplification" };
  }

  const decoded = tryDecodeBase64Chunks(normalized);
  if (decoded) {
    for (const pattern of PROMPT_INJECTION_PATTERNS) {
      if (pattern.test(decoded)) {
        return { flagged: true, reason: "encoded_override_attempt" };
      }
    }
  }

  return { flagged: false };
}

export function wrapXmlBoundary(tag: string, rawContent: string, maxLength = 500): string {
  const safeTag = tag.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeBody = sanitizeUserText(rawContent, maxLength)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<${safeTag}>${safeBody}</${safeTag}>`;
}

export function sanitizeLlmOutputString(text: string, maxLength = 1500): string {
  let clean = text
    .replace(INVISIBLE_UNICODE_REGEX, "")
    .replace(CONTROL_CHARS_REGEX, "")
    .replace(HTML_TAG_REGEX, "")
    .trim();

  for (const leakPattern of OUTPUT_LEAK_PATTERNS) {
    clean = clean.replace(leakPattern, "[REDACTED]");
  }

  if (clean.length > maxLength) {
    clean = clean.slice(0, maxLength).trim();
  }
  return clean;
}

export function enforceMedicalSafetyText(text: string): {
  safeText: string;
  triggeredDisclaimer: boolean;
} {
  const clean = sanitizeLlmOutputString(text, 1500);
  const diagnosticOrRx =
    /\b(you have (asthma|copd|pneumonia|bronchitis)|prescribe|take \d+\s*mg|inhaler dose|stop taking your medication)\b/i;

  if (diagnosticOrRx.test(clean)) {
    return {
      safeText:
        "VayuShield provides environmental exposure guidance only, not medical diagnosis or treatment. For breathing symptoms, wheezing, chest discomfort, or medication questions, please consult a qualified doctor immediately.",
      triggeredDisclaimer: true,
    };
  }
  return { safeText: clean, triggeredDisclaimer: false };
}

export function isAllowedGatewayUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "gateway.ai.cloudflare.com" &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}
