import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AuthError, requireAuth } from "@/lib/security/auth-guard";
import { recordAuditLog } from "@/lib/security/audit";
import {
  checkRateLimit,
  createRateLimitResponse,
  extractClientIp,
} from "@/lib/security/rate-limit";

const allowedClientEventSchema = z.object({
  action: z.enum(["auth.login", "mfa.enable", "mfa.disable"]),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuth({ mode: "throw" });
    const ip = extractClientIp(request.headers);

    const rl = await checkRateLimit({
      tier: "auth",
      ip,
      userId: ctx.user.id,
    });
    if (!rl.allowed) {
      return createRateLimitResponse(rl);
    }

    const body = await request.json();
    const parsed = allowedClientEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Sự kiện kiểm toán không hợp lệ." },
        { status: 400 }
      );
    }

    await recordAuditLog(ctx.supabase, {
      actorId: ctx.user.id,
      action: parsed.data.action,
      targetTable: "auth.users",
      targetId: ctx.user.id,
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Không thể ghi nhật ký." }, { status: 500 });
  }
}
