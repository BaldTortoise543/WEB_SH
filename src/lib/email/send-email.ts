import { Resend } from "resend";
import { logger } from "@/lib/logger";

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeSafeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return "#";
  } catch {
    return "#";
  }
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="vi">
  <body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;">
      <h2 style="margin:0 0 12px;font-size:18px;color:#1d4ed8;">${escapeHtml(title)}</h2>
      <div style="font-size:14px;line-height:1.6;color:#334155;">${bodyHtml}</div>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
      <p style="margin:0;font-size:12px;color:#64748b;">Email tự động từ hệ thống EduLMS. Vui lòng không trả lời email này.</p>
    </div>
  </body>
</html>`;
}

export function buildNewAssignmentEmail(params: {
  className: string;
  assignmentTitle: string;
  dueAtText: string;
  assignmentUrl: string;
}): { subject: string; html: string } {
  const safeClass = escapeHtml(params.className);
  const safeTitle = escapeHtml(params.assignmentTitle);
  const safeDue = escapeHtml(params.dueAtText);
  const safeUrl = escapeHtml(sanitizeSafeUrl(params.assignmentUrl));

  return {
    subject: `[EduLMS] Bài tập mới: ${params.assignmentTitle}`,
    html: wrapEmailLayout(
      "Thông báo bài tập mới",
      `<p>Lớp <strong>${safeClass}</strong> vừa có bài tập mới:</p>
       <p style="margin:12px 0;padding:12px;background:#f1f5f9;border-radius:8px;">
         <strong>${safeTitle}</strong><br />
         Hạn nộp: ${safeDue}
       </p>
       <p><a href="${safeUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;">Mở bài tập</a></p>`
    ),
  };
}

export function buildSubmissionConfirmationEmail(params: {
  assignmentTitle: string;
  submittedAtText: string;
  statusLabel: string;
  assignmentUrl: string;
}): { subject: string; html: string } {
  const safeTitle = escapeHtml(params.assignmentTitle);
  const safeTime = escapeHtml(params.submittedAtText);
  const safeStatus = escapeHtml(params.statusLabel);
  const safeUrl = escapeHtml(sanitizeSafeUrl(params.assignmentUrl));

  return {
    subject: `[EduLMS] Xác nhận đã nộp bài: ${params.assignmentTitle}`,
    html: wrapEmailLayout(
      "Xác nhận đã nộp bài",
      `<p>Hệ thống đã ghi nhận bài nộp của bạn cho bài tập <strong>${safeTitle}</strong>.</p>
       <p style="margin:12px 0;padding:12px;background:#f1f5f9;border-radius:8px;">
         Thời gian nộp: ${safeTime}<br />
         Trạng thái: <strong>${safeStatus}</strong>
       </p>
       <p><a href="${safeUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;">Xem bài làm</a></p>`
    ),
  };
}

export function buildGradedSubmissionEmail(params: {
  assignmentTitle: string;
  scoreText: string;
  feedback: string;
  assignmentUrl: string;
}): { subject: string; html: string } {
  const safeTitle = escapeHtml(params.assignmentTitle);
  const safeScore = escapeHtml(params.scoreText);
  const safeFeedback = escapeHtml(params.feedback || "Không có nhận xét.");
  const safeUrl = escapeHtml(sanitizeSafeUrl(params.assignmentUrl));

  return {
    subject: `[EduLMS] Đã chấm điểm: ${params.assignmentTitle}`,
    html: wrapEmailLayout(
      "Bài làm đã được chấm điểm",
      `<p>Giáo viên đã chấm điểm cho bài tập <strong>${safeTitle}</strong>.</p>
       <p style="margin:12px 0;padding:12px;background:#f1f5f9;border-radius:8px;">
         Điểm số: <strong>${safeScore}</strong><br />
         Nhận xét: ${safeFeedback}
       </p>
       <p><a href="${safeUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;">Mở bài làm</a></p>`
    ),
  };
}

export function isResendConfigured(): boolean {
  const key = process.env.RESEND_API_KEY;
  return Boolean(key && !key.includes("your-resend-api-key"));
}

/**
 * Safely sends an email via Resend. Failures never crash the calling flow.
 */
export async function sendEmail(options: {
  to: string | string[];
  subject: string;
  html: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isResendConfigured()) {
    logger.warn("email.resend_unconfigured", {
      recipientCount: Array.isArray(options.to) ? options.to.length : 1,
    });
    return { ok: false, error: "resend_unconfigured" };
  }

  const from = process.env.EMAIL_FROM || "EduLMS <no-reply@example.com>";
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from,
      to: options.to,
      subject: options.subject,
      html: options.html,
    });

    if (error) {
      logger.error("email.send_failed", { reason: error.message });
      return { ok: false, error: error.message };
    }

    logger.info("email.sent", {
      recipientCount: Array.isArray(options.to) ? options.to.length : 1,
    });
    return { ok: true };
  } catch {
    logger.error("email.send_exception");
    return { ok: false, error: "network_error" };
  }
}
