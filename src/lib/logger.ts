type LogLevel = "info" | "warn" | "error";

const SENSITIVE_KEY_PATTERN =
  /password|passwd|secret|token|cookie|authorization|api[-_]?key|set-cookie|email/i;

export function maskValue(key: string, value: unknown): unknown {
  if (SENSITIVE_KEY_PATTERN.test(key)) {
    if (typeof value === "string" && key.toLowerCase().includes("email")) {
      const atIdx = value.indexOf("@");
      if (atIdx > 1) {
        return `${value[0]}***${value.slice(atIdx)}`;
      }
    }
    return "[REDACTED]";
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeLogData(item));
  }

  if (value && typeof value === "object") {
    return sanitizeLogData(value);
  }

  return value;
}

export function sanitizeLogData(input: unknown): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return input;
  }

  const output: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    output[key] = maskValue(key, val);
  }
  return output;
}

function writeLog(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(meta ? { meta: sanitizeLogData(meta) } : {}),
  };

  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info: (event: string, meta?: Record<string, unknown>) =>
    writeLog("info", event, meta),
  warn: (event: string, meta?: Record<string, unknown>) =>
    writeLog("warn", event, meta),
  error: (event: string, meta?: Record<string, unknown>) =>
    writeLog("error", event, meta),
};
