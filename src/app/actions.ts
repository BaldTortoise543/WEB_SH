"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import {
  AuthError,
  requireClassStudentOrAdmin,
  requireClassTeacherOrAdmin,
  requireRole,
} from "@/lib/security/auth-guard";
import {
  buildAssignmentStoragePath,
  buildSubmissionStoragePath,
  scanFileForMalware,
  validateUploadFile,
} from "@/lib/security/file-upload";
import { recordAuditLog } from "@/lib/security/audit";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import {
  buildGradedSubmissionEmail,
  buildSubmissionConfirmationEmail,
  sendEmail,
} from "@/lib/email/send-email";
import {
  assignMemberSchema,
  createAssignmentSchema,
  createClassSchema,
  gradeSubmissionSchema,
  submitAssignmentSchema,
  updateUserAccountSchema,
} from "@/lib/validation/schemas";
import { formatDateTimeVi } from "@/lib/utils";

export interface ActionState {
  ok: boolean;
  message: string;
}

async function getActionClientIp(): Promise<string> {
  const hdrs = await headers();
  return extractClientIp(hdrs);
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const ip = await getActionClientIp();
    await recordAuditLog(supabase, {
      actorId: user.id,
      action: "auth.logout",
      targetTable: "auth.users",
      targetId: user.id,
      ipAddress: ip,
    });
  }

  await supabase.auth.signOut();
  redirect("/login");
}

export async function createClassAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await requireRole(["admin"], { mode: "throw" });
    const ip = await getActionClientIp();
    const rl = await checkRateLimit({ tier: "general", ip, userId: ctx.user.id });
    if (!rl.allowed) {
      return {
        ok: false,
        message: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
      };
    }

    const parsed = createClassSchema.safeParse({
      name: formData.get("name"),
      description: formData.get("description") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Dữ liệu lớp học không hợp lệ.",
      };
    }

    const { data, error } = await ctx.supabase
      .from("classes")
      .insert({
        name: parsed.data.name,
        description: parsed.data.description,
        created_by: ctx.user.id,
        is_active: true,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false, message: "Không thể tạo lớp học. Vui lòng thử lại." };
    }

    await recordAuditLog(ctx.supabase, {
      actorId: ctx.user.id,
      action: "class.create",
      targetTable: "classes",
      targetId: data.id,
      ipAddress: ip,
      metadata: { name: parsed.data.name },
    });

    revalidatePath("/admin");
    return { ok: true, message: "Đã tạo lớp học thành công." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof AuthError ? err.message : "Đã xảy ra lỗi không xác định.",
    };
  }
}

export async function assignMemberAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await requireRole(["admin"], { mode: "throw" });
    const ip = await getActionClientIp();
    const rl = await checkRateLimit({ tier: "general", ip, userId: ctx.user.id });
    if (!rl.allowed) {
      return {
        ok: false,
        message: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
      };
    }

    const parsed = assignMemberSchema.safeParse({
      classId: formData.get("classId"),
      userId: formData.get("userId"),
      memberRole: formData.get("memberRole"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Dữ liệu thành viên không hợp lệ.",
      };
    }

    const { error } = await ctx.supabase.from("class_members").upsert(
      {
        class_id: parsed.data.classId,
        user_id: parsed.data.userId,
        member_role: parsed.data.memberRole,
      },
      { onConflict: "class_id,user_id" }
    );

    if (error) {
      return { ok: false, message: "Không thể gán thành viên vào lớp." };
    }

    await recordAuditLog(ctx.supabase, {
      actorId: ctx.user.id,
      action: "class_member.assign",
      targetTable: "class_members",
      targetId: `${parsed.data.classId}:${parsed.data.userId}`,
      ipAddress: ip,
      metadata: { member_role: parsed.data.memberRole },
    });

    revalidatePath("/admin");
    revalidatePath("/teacher");
    revalidatePath("/student");
    return { ok: true, message: "Đã gán thành viên vào lớp học." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof AuthError ? err.message : "Đã xảy ra lỗi không xác định.",
    };
  }
}

export async function removeMemberAction(
  formData: FormData
): Promise<void> {
  const ctx = await requireRole(["admin"], { mode: "throw" });
  const ip = await getActionClientIp();
  const classId = String(formData.get("classId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  if (!classId || !userId) return;

  await ctx.supabase
    .from("class_members")
    .delete()
    .eq("class_id", classId)
    .eq("user_id", userId);

  await recordAuditLog(ctx.supabase, {
    actorId: ctx.user.id,
    action: "class_member.remove",
    targetTable: "class_members",
    targetId: `${classId}:${userId}`,
    ipAddress: ip,
  });

  revalidatePath("/admin");
}

export async function createAssignmentAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await requireRole(["teacher", "admin"], { mode: "throw" });
    const ip = await getActionClientIp();

    const fileEntry = formData.get("file");
    const hasFile = fileEntry instanceof File && fileEntry.size > 0;

    const rl = await checkRateLimit({
      tier: hasFile ? "upload" : "general",
      ip,
      userId: ctx.user.id,
    });
    if (!rl.allowed) {
      return {
        ok: false,
        message: "Bạn thao tác hoặc tải tệp quá nhanh. Vui lòng thử lại sau.",
      };
    }

    const rawDueAt = formData.get("dueAt");
    const parsed = createAssignmentSchema.safeParse({
      classId: formData.get("classId"),
      title: formData.get("title"),
      instructions: formData.get("instructions") ?? "",
      type: formData.get("type"),
      dueAt: typeof rawDueAt === "string" && rawDueAt.trim() ? rawDueAt : null,
      maxScore: formData.get("maxScore") ?? 10,
      allowLate: formData.get("allowLate") === "on",
      status: formData.get("status") === "draft" ? "draft" : "published",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Dữ liệu bài tập không hợp lệ.",
      };
    }

    // IDOR check: teacher must belong to the target class
    await requireClassTeacherOrAdmin(ctx, parsed.data.classId);

    let validatedFile = null;
    if (hasFile) {
      try {
        validatedFile = await validateUploadFile(fileEntry);
      } catch (fileErr) {
        return {
          ok: false,
          message:
            fileErr instanceof Error ? fileErr.message : "Tệp đính kèm không hợp lệ.",
        };
      }

      const scan = await scanFileForMalware(
        validatedFile.buffer,
        validatedFile.checksumSha256
      );
      if (scan.status === "flagged") {
        await recordAuditLog(ctx.supabase, {
          actorId: ctx.user.id,
          action: "file.upload_blocked_malware",
          targetTable: "assignment_files",
          ipAddress: ip,
          metadata: { engine: scan.engine, reason: scan.reason },
        });
        return {
          ok: false,
          message: "Tệp bị từ chối vì phát hiện dấu hiệu không an toàn.",
        };
      }
    }

    const { data: assignment, error } = await ctx.supabase
      .from("assignments")
      .insert({
        class_id: parsed.data.classId,
        created_by: ctx.user.id,
        title: parsed.data.title,
        instructions: parsed.data.instructions,
        type: parsed.data.type,
        due_at: parsed.data.dueAt ? new Date(parsed.data.dueAt).toISOString() : null,
        max_score: parsed.data.maxScore,
        allow_late: parsed.data.allowLate,
        status: parsed.data.status,
      })
      .select("id")
      .single();

    if (error || !assignment) {
      return { ok: false, message: "Không thể tạo bài tập. Vui lòng thử lại." };
    }

    if (validatedFile) {
      const storagePath = buildAssignmentStoragePath(
        parsed.data.classId,
        assignment.id,
        validatedFile.storageFileName
      );
      const { error: uploadError } = await ctx.supabase.storage
        .from("assignment-files")
        .upload(storagePath, validatedFile.buffer, {
          contentType: validatedFile.mimeType,
          upsert: false,
        });

      if (uploadError) {
        return {
          ok: false,
          message: "Đã tạo bài tập nhưng không thể tải tệp đính kèm lên kho lưu trữ.",
        };
      }

      await ctx.supabase.from("assignment_files").insert({
        assignment_id: assignment.id,
        storage_path: storagePath,
        original_name: validatedFile.originalName,
        mime_type: validatedFile.mimeType,
        size_bytes: validatedFile.sizeBytes,
        checksum_sha256: validatedFile.checksumSha256,
      });

      await recordAuditLog(ctx.supabase, {
        actorId: ctx.user.id,
        action: "file.upload_assignment",
        targetTable: "assignment_files",
        targetId: assignment.id,
        ipAddress: ip,
        metadata: { size_bytes: validatedFile.sizeBytes },
      });
    }

    await recordAuditLog(ctx.supabase, {
      actorId: ctx.user.id,
      action:
        parsed.data.status === "published"
          ? "assignment.publish"
          : "assignment.create_draft",
      targetTable: "assignments",
      targetId: assignment.id,
      ipAddress: ip,
      metadata: { class_id: parsed.data.classId, type: parsed.data.type },
    });

    revalidatePath("/teacher");
    revalidatePath("/student");
    return { ok: true, message: "Đã tạo bài tập thành công." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof AuthError ? err.message : "Đã xảy ra lỗi khi tạo bài tập.",
    };
  }
}

export async function submitAssignmentAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await requireRole(["student"], { mode: "throw" });
    const ip = await getActionClientIp();

    const fileEntry = formData.get("file");
    const hasFile = fileEntry instanceof File && fileEntry.size > 0;

    const rl = await checkRateLimit({
      tier: hasFile ? "upload" : "general",
      ip,
      userId: ctx.user.id,
    });
    if (!rl.allowed) {
      return {
        ok: false,
        message: "Bạn thao tác hoặc tải tệp quá nhanh. Vui lòng thử lại sau.",
      };
    }

    const parsed = submitAssignmentSchema.safeParse({
      assignmentId: formData.get("assignmentId"),
      textAnswer: formData.get("textAnswer") ?? "",
      mode: formData.get("mode") ?? "submit",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Nội dung nộp bài không hợp lệ.",
      };
    }

    const isDraft = parsed.data.mode === "draft";

    const { data: assignment, error: assignErr } = await ctx.supabase
      .from("assignments")
      .select("id, class_id, title, status, due_at, allow_late")
      .eq("id", parsed.data.assignmentId)
      .single();

    if (assignErr || !assignment || assignment.status !== "published") {
      return { ok: false, message: "Bài tập không tồn tại hoặc chưa được công bố." };
    }

    await requireClassStudentOrAdmin(ctx, assignment.class_id);

    if (!parsed.data.textAnswer && !hasFile) {
      return {
        ok: false,
        message: "Vui lòng nhập câu trả lời hoặc đính kèm ít nhất một tệp.",
      };
    }

    let validatedFile = null;
    let scanStatus: "pending" | "clean" | "flagged" | "error" = "pending";
    if (hasFile) {
      try {
        validatedFile = await validateUploadFile(fileEntry);
      } catch (fileErr) {
        return {
          ok: false,
          message:
            fileErr instanceof Error ? fileErr.message : "Tệp nộp bài không hợp lệ.",
        };
      }

      const scan = await scanFileForMalware(
        validatedFile.buffer,
        validatedFile.checksumSha256
      );
      scanStatus = scan.status;
      if (scan.status === "flagged") {
        await recordAuditLog(ctx.supabase, {
          actorId: ctx.user.id,
          action: "file.upload_blocked_malware",
          targetTable: "submission_files",
          ipAddress: ip,
          metadata: { engine: scan.engine, reason: scan.reason },
        });
        return {
          ok: false,
          message: "Tệp nộp bài bị chặn vì phát hiện dấu hiệu không an toàn.",
        };
      }
    }

    const now = new Date();
    const isPastDue = assignment.due_at ? now > new Date(assignment.due_at) : false;
    if (!isDraft && isPastDue && !assignment.allow_late) {
      return { ok: false, message: "Bài tập đã quá hạn và không cho phép nộp trễ." };
    }

    const { data: existing } = await ctx.supabase
      .from("submissions")
      .select("id, attempt_count, graded_at, status")
      .eq("assignment_id", assignment.id)
      .eq("student_id", ctx.user.id)
      .maybeSingle();

    if (existing?.status === "graded") {
      return {
        ok: false,
        message: "Bài nộp đã được chấm điểm, không thể chỉnh sửa.",
      };
    }

    const submissionStatus = isDraft
      ? "draft"
      : isPastDue
        ? "late"
        : "submitted";
    const nextAttempt = isDraft
      ? (existing?.attempt_count ?? 0)
      : (existing?.attempt_count ?? 0) + 1;

    const { data: submission, error: subErr } = await ctx.supabase
      .from("submissions")
      .upsert(
        {
          assignment_id: assignment.id,
          student_id: ctx.user.id,
          status: submissionStatus,
          text_answer: parsed.data.textAnswer,
          submitted_at: isDraft ? null : now.toISOString(),
          attempt_count: nextAttempt,
        },
        { onConflict: "assignment_id,student_id" }
      )
      .select("id")
      .single();

    if (subErr || !submission) {
      return { ok: false, message: "Không thể lưu bài nộp. Vui lòng thử lại." };
    }

    if (validatedFile) {
      const storagePath = buildSubmissionStoragePath(
        assignment.class_id,
        assignment.id,
        ctx.user.id,
        validatedFile.storageFileName
      );
      const { error: uploadError } = await ctx.supabase.storage
        .from("submission-files")
        .upload(storagePath, validatedFile.buffer, {
          contentType: validatedFile.mimeType,
          upsert: false,
        });

      if (uploadError) {
        return {
          ok: false,
          message: "Đã lưu nội dung nhưng không thể tải tệp bài nộp lên hệ thống.",
        };
      }

      await ctx.supabase.from("submission_files").insert({
        submission_id: submission.id,
        storage_path: storagePath,
        original_name: validatedFile.originalName,
        mime_type: validatedFile.mimeType,
        size_bytes: validatedFile.sizeBytes,
        checksum_sha256: validatedFile.checksumSha256,
        scan_status: scanStatus,
      });

      await recordAuditLog(ctx.supabase, {
        actorId: ctx.user.id,
        action: "file.upload_submission",
        targetTable: "submission_files",
        targetId: submission.id,
        ipAddress: ip,
        metadata: { size_bytes: validatedFile.sizeBytes, scan_status: scanStatus },
      });
    }

    await recordAuditLog(ctx.supabase, {
      actorId: ctx.user.id,
      action: isDraft ? "submission.save_draft" : "submission.submit",
      targetTable: "submissions",
      targetId: submission.id,
      ipAddress: ip,
      metadata: {
        assignment_id: assignment.id,
        status: submissionStatus,
        has_file: Boolean(validatedFile),
      },
    });

    if (!isDraft && ctx.user.email) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
      const emailContent = buildSubmissionConfirmationEmail({
        assignmentTitle: assignment.title,
        submittedAtText: formatDateTimeVi(now.toISOString()),
        statusLabel: isPastDue ? "Nộp trễ hạn" : "Đúng hạn",
        assignmentUrl: `${appUrl}/student`,
      });
      void sendEmail({
        to: ctx.user.email,
        subject: emailContent.subject,
        html: emailContent.html,
      });
    }

    revalidatePath("/student");
    revalidatePath("/teacher");
    return {
      ok: true,
      message: isDraft
        ? "Đã lưu bản nháp."
        : isPastDue
          ? "Đã nộp bài (trễ hạn)."
          : "Đã nộp bài thành công.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof AuthError ? err.message : "Đã xảy ra lỗi khi nộp bài.",
    };
  }
}

export async function gradeSubmissionAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await requireRole(["teacher", "admin"], { mode: "throw" });
    const ip = await getActionClientIp();
    const rl = await checkRateLimit({ tier: "general", ip, userId: ctx.user.id });
    if (!rl.allowed) {
      return {
        ok: false,
        message: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
      };
    }

    const parsed = gradeSubmissionSchema.safeParse({
      submissionId: formData.get("submissionId"),
      score: formData.get("score") ?? 0,
      feedback: formData.get("feedback") ?? "",
      decision: formData.get("decision") ?? "graded",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Dữ liệu chấm điểm không hợp lệ.",
      };
    }

    const { data: sub, error: subErr } = await ctx.supabase
      .from("submissions")
      .select("id, student_id, assignment_id, assignments(class_id, title, max_score)")
      .eq("id", parsed.data.submissionId)
      .single();

    if (subErr || !sub) {
      return { ok: false, message: "Không tìm thấy bài nộp." };
    }

    const assignment = sub.assignments as unknown as {
      class_id: string;
      title: string;
      max_score: number;
    } | null;

    if (!assignment) {
      return { ok: false, message: "Không tìm thấy thông tin bài tập." };
    }

    await requireClassTeacherOrAdmin(ctx, assignment.class_id);

    if (
      parsed.data.decision === "graded" &&
      parsed.data.score > assignment.max_score
    ) {
      return {
        ok: false,
        message: `Điểm không được vượt quá điểm tối đa (${assignment.max_score}).`,
      };
    }

    const nowIso = new Date().toISOString();
    const isReturned = parsed.data.decision === "returned";

    const { error: updateErr } = await ctx.supabase
      .from("submissions")
      .update({
        status: parsed.data.decision,
        score: isReturned ? null : parsed.data.score,
        feedback: parsed.data.feedback,
        graded_at: isReturned ? null : nowIso,
        graded_by: ctx.user.id,
      })
      .eq("id", sub.id);

    if (updateErr) {
      return { ok: false, message: "Không thể cập nhật điểm. Vui lòng thử lại." };
    }

    await recordAuditLog(ctx.supabase, {
      actorId: ctx.user.id,
      action: isReturned ? "submission.return" : "submission.grade",
      targetTable: "submissions",
      targetId: sub.id,
      ipAddress: ip,
      metadata: {
        assignment_id: sub.assignment_id,
        score: isReturned ? null : parsed.data.score,
        decision: parsed.data.decision,
      },
    });

    const adminClient = createAdminClient();
    if (adminClient) {
      const { data: userData } = await adminClient.auth.admin.getUserById(
        sub.student_id
      );
      const studentEmail = userData?.user?.email;
      if (studentEmail) {
        const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
        const emailContent = buildGradedSubmissionEmail({
          assignmentTitle: assignment.title,
          scoreText: isReturned
            ? "Yêu cầu làm lại"
            : `${parsed.data.score}/${assignment.max_score}`,
          feedback: parsed.data.feedback,
          assignmentUrl: `${appUrl}/student`,
        });
        void sendEmail({
          to: studentEmail,
          subject: emailContent.subject,
          html: emailContent.html,
        });
      }
    }

    revalidatePath("/teacher");
    revalidatePath("/student");
    return {
      ok: true,
      message: isReturned
        ? "Đã gửi yêu cầu làm lại cho học sinh."
        : "Đã lưu điểm và nhận xét.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof AuthError ? err.message : "Đã xảy ra lỗi khi chấm điểm.",
    };
  }
}

export async function updateUserAccountAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await requireRole(["admin"], { mode: "throw" });
    const ip = await getActionClientIp();
    const rl = await checkRateLimit({ tier: "general", ip, userId: ctx.user.id });
    if (!rl.allowed) {
      return {
        ok: false,
        message: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
      };
    }

    const parsed = updateUserAccountSchema.safeParse({
      userId: formData.get("userId"),
      role: formData.get("role"),
      status: formData.get("status"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Dữ liệu tài khoản không hợp lệ.",
      };
    }

    if (parsed.data.userId === ctx.user.id) {
      return {
        ok: false,
        message: "Không thể tự khóa hoặc hạ quyền tài khoản của chính mình.",
      };
    }

    const { error } = await ctx.supabase
      .from("profiles")
      .update({
        role: parsed.data.role,
        status: parsed.data.status,
      })
      .eq("id", parsed.data.userId);

    if (error) {
      return { ok: false, message: "Không thể cập nhật tài khoản." };
    }

    await recordAuditLog(ctx.supabase, {
      actorId: ctx.user.id,
      action: "user.update_account",
      targetTable: "profiles",
      targetId: parsed.data.userId,
      ipAddress: ip,
      metadata: {
        role: parsed.data.role,
        status: parsed.data.status,
      },
    });

    revalidatePath("/admin");
    return { ok: true, message: "Đã cập nhật quyền và trạng thái tài khoản." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof AuthError ? err.message : "Đã xảy ra lỗi cập nhật tài khoản.",
    };
  }
}

export async function forcePasswordResetAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await requireRole(["admin"], { mode: "throw" });
    const ip = await getActionClientIp();
    const rl = await checkRateLimit({ tier: "general", ip, userId: ctx.user.id });
    if (!rl.allowed) {
      return {
        ok: false,
        message: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
      };
    }

    const userId = String(formData.get("userId") ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(userId)) {
      return { ok: false, message: "Mã người dùng không hợp lệ." };
    }

    const adminClient = createAdminClient();
    if (!adminClient) {
      return {
        ok: false,
        message: "Thiếu SUPABASE_SERVICE_ROLE_KEY để gửi email đặt lại mật khẩu.",
      };
    }

    const { data: userData, error: userErr } =
      await adminClient.auth.admin.getUserById(userId);
    const email = userData?.user?.email;
    if (userErr || !email) {
      return { ok: false, message: "Không tìm thấy email của người dùng này." };
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const { error: resetErr } = await adminClient.auth.resetPasswordForEmail(
      email,
      { redirectTo: `${appUrl}/auth/callback?next=/settings/security` }
    );

    if (resetErr) {
      return { ok: false, message: "Không thể gửi email đặt lại mật khẩu." };
    }

    await recordAuditLog(ctx.supabase, {
      actorId: ctx.user.id,
      action: "user.force_password_reset",
      targetTable: "auth.users",
      targetId: userId,
      ipAddress: ip,
    });

    revalidatePath("/admin");
    return {
      ok: true,
      message: "Đã gửi email yêu cầu đặt lại mật khẩu cho người dùng.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof AuthError ? err.message : "Đã xảy ra lỗi khi gửi yêu cầu.",
    };
  }
}
