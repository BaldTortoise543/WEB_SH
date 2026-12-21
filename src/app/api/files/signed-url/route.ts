import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AuthError, requireAuth } from "@/lib/security/auth-guard";
import { recordAuditLog } from "@/lib/security/audit";
import { createShortLivedSignedUrl } from "@/lib/security/file-upload";
import {
  checkRateLimit,
  createRateLimitResponse,
  extractClientIp,
} from "@/lib/security/rate-limit";

const querySchema = z.object({
  bucket: z.enum(["assignment-files", "submission-files"]),
  id: z.string().uuid(),
});

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuth({ mode: "throw" });
    const ip = extractClientIp(request.headers);

    const rl = await checkRateLimit({
      tier: "general",
      ip,
      userId: ctx.user.id,
    });
    if (!rl.allowed) {
      return createRateLimitResponse(rl);
    }

    const parsed = querySchema.safeParse({
      bucket: request.nextUrl.searchParams.get("bucket"),
      id: request.nextUrl.searchParams.get("id"),
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Tham số không hợp lệ." },
        { status: 400 }
      );
    }

    const { bucket, id } = parsed.data;
    const isSubmissionBucket = bucket === "submission-files";
    const table = isSubmissionBucket ? "submission_files" : "assignment_files";

    const selectCols = isSubmissionBucket
      ? "id, storage_path, original_name, scan_status"
      : "id, storage_path, original_name";

    // RLS enforces whether the current user is allowed to see this file row.
    const { data: fileRow, error } = await ctx.supabase
      .from(table)
      .select(selectCols)
      .eq("id", id)
      .maybeSingle<{
        id: string;
        storage_path: string;
        original_name: string;
        scan_status?: string;
      }>();

    if (error || !fileRow) {
      return NextResponse.json(
        { error: "Không tìm thấy tệp hoặc bạn không có quyền truy cập." },
        { status: 404 }
      );
    }

    if (
      isSubmissionBucket &&
      (fileRow.scan_status === "flagged" || fileRow.scan_status === "quarantined")
    ) {
      await recordAuditLog(ctx.supabase, {
        actorId: ctx.user.id,
        action: "file.download_blocked_flagged",
        targetTable: table,
        targetId: fileRow.id,
        ipAddress: ip,
        metadata: { scan_status: fileRow.scan_status },
      });
      return NextResponse.json(
        { error: "Tệp này bị tạm khóa vì cảnh báo an toàn (mã độc nghi ngờ)." },
        { status: 403 }
      );
    }

    const signedUrl = await createShortLivedSignedUrl(
      ctx.supabase,
      bucket,
      fileRow.storage_path,
      300 // 5 minutes
    );

    await recordAuditLog(ctx.supabase, {
      actorId: ctx.user.id,
      action: "file.download",
      targetTable: table,
      targetId: fileRow.id,
      ipAddress: ip,
      metadata: { bucket },
    });

    return NextResponse.json({
      url: signedUrl,
      name: fileRow.original_name,
      expiresInSeconds: 300,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Không thể tạo liên kết tải tệp." },
      { status: 500 }
    );
  }
}
