import type { ErrorEvent } from "@sentry/nextjs";

const SENSITIVE_HEADER_KEYS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "x-supabase-auth",
]);

const SENSITIVE_FIELD_PATTERN =
  /password|passwd|secret|token|cookie|authorization|api[-_]?key/i;

function scrubObject(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(scrubObject);

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_FIELD_PATTERN.test(k)) {
      out[k] = "[REDACTED]";
    } else if (v && typeof v === "object") {
      out[k] = scrubObject(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Strips headers, cookies, passwords, tokens, and user PII before sending events to Sentry.
 */
export function scrubSentryEvent<T extends ErrorEvent>(event: T): T {
  if (event.request) {
    if (event.request.headers) {
      const cleanHeaders: Record<string, string> = {};
      for (const [key, val] of Object.entries(event.request.headers)) {
        cleanHeaders[key] = SENSITIVE_HEADER_KEYS.has(key.toLowerCase())
          ? "[REDACTED]"
          : val;
      }
      event.request.headers = cleanHeaders;
    }

    if (event.request.cookies) {
      event.request.cookies = {};
    }

    if (event.request.data) {
      event.request.data = scrubObject(event.request.data);
    }
  }

  if (event.user) {
    event.user = {
      id: event.user.id,
    };
  }

  if (event.extra) {
    event.extra = scrubObject(event.extra) as Record<string, unknown>;
  }

  return event;
}
