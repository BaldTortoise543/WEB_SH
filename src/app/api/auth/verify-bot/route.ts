import { NextResponse, type NextRequest } from "next/server";
import {
  checkRateLimit,
  createRateLimitResponse,
  extractClientIp,
} from "@/lib/security/rate-limit";
import { verifyTurnstileToken } from "@/lib/security/turnstile";

export async function POST(request: NextRequest) {
  const ip = extractClientIp(request.headers);

  const rl = await checkRateLimit({ tier: "auth", ip });
  if (!rl.allowed) {
    return createRateLimitResponse(rl);
  }

  let body: { token?: string | null } = {};
  try {
    body = (await request.json()) as { token?: string | null };
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu yêu cầu không hợp lệ." },
      { status: 400 }
    );
  }

  const verify = await verifyTurnstileToken({
    token: body.token,
    remoteIp: ip,
  });

  if (!verify.success) {
    return NextResponse.json(
      { error: verify.errorMessage ?? "Xác minh chống bot thất bại." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
