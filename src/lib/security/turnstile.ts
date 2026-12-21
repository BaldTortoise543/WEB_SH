import { logger } from "@/lib/logger";

const TURNSTILE_VERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export interface TurnstileVerifyResult {
  success: boolean;
  errorMessage?: string;
  errorCodes?: string[];
}

export function isTurnstileConfigured(): boolean {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  return Boolean(secret && !secret.includes("your-turnstile-secret"));
}

/**
 * Verifies a Cloudflare Turnstile token server-side.
 * Always rejects missing, expired, or invalid tokens.
 */
export async function verifyTurnstileToken(options: {
  token: string | null | undefined;
  remoteIp?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<TurnstileVerifyResult> {
  const token = options.token?.trim();

  if (!token) {
    return {
      success: false,
      errorMessage: "Vui lòng hoàn thành xác minh chống bot (Turnstile).",
      errorCodes: ["missing-input-response"],
    };
  }

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || secret.includes("your-turnstile-secret")) {
    logger.error("turnstile.secret_missing");
    return {
      success: false,
      errorMessage:
        "Hệ thống chưa cấu hình TURNSTILE_SECRET_KEY trên máy chủ.",
      errorCodes: ["missing-input-secret"],
    };
  }

  const fetchFn = options.fetchImpl ?? fetch;

  try {
    const body = new URLSearchParams({
      secret,
      response: token,
    });
    if (options.remoteIp) {
      body.set("remoteip", options.remoteIp);
    }

    const res = await fetchFn(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    if (!res.ok) {
      logger.warn("turnstile.http_error", { status: res.status });
      return {
        success: false,
        errorMessage: "Không thể xác minh Turnstile. Vui lòng thử lại.",
        errorCodes: [`http-${res.status}`],
      };
    }

    const data = (await res.json()) as {
      success?: boolean;
      "error-codes"?: string[];
    };

    if (!data.success) {
      return {
        success: false,
        errorMessage:
          "Mã xác minh chống bot không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
        errorCodes: data["error-codes"] ?? [],
      };
    }

    return { success: true };
  } catch {
    logger.error("turnstile.network_error");
    return {
      success: false,
      errorMessage: "Lỗi kết nối khi xác minh chống bot. Vui lòng thử lại.",
      errorCodes: ["network-error"],
    };
  }
}
