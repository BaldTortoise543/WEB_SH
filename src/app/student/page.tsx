import Link from "next/link";
import { requireRole } from "@/lib/security/auth-guard";
import { AppShell } from "@/components/app-shell";
import { SubmitAssignmentForm } from "@/components/student-forms";
import { DownloadFileButton } from "@/components/download-file-button";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTimeVi } from "@/lib/utils";
import type { AssignmentFile, SubmissionFile } from "@/lib/types/database";

interface StudentAssignmentRow {
  id: string;
  class_id: string;
  title: string;
  instructions: string;
  type: "quiz" | "file" | "text";
  due_at: string | null;
  max_score: number;
  allow_late: boolean;
  status: "published";
  created_at: string;
  classes: { name: string } | null;
  assignment_files: AssignmentFile[];
}

interface StudentSubmissionRow {
  id: string;
  assignment_id: string;
  status: "draft" | "submitted" | "late" | "graded" | "returned";
  text_answer: string;
  score: number | null;
  feedback: string;
  submitted_at: string | null;
  graded_at: string | null;
  submission_files: SubmissionFile[];
}

export const dynamic = "force-dynamic";

type StudentFilter = "all" | "pending" | "submitted" | "graded" | "overdue";

const FILTER_OPTIONS: Array<{ key: StudentFilter; label: string }> = [
  { key: "all", label: "Tất cả" },
  { key: "pending", label: "Chưa nộp" },
  { key: "submitted", label: "Đã nộp" },
  { key: "graded", label: "Đã chấm" },
  { key: "overdue", label: "Quá hạn" },
];

export default async function StudentPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const ctx = await requireRole(["student"], { mode: "redirect" });
  const resolvedParams = await searchParams;
  const activeFilter: StudentFilter = FILTER_OPTIONS.some(
    (f) => f.key === resolvedParams.status
  )
    ? (resolvedParams.status as StudentFilter)
    : "all";

  // RLS automatically restricts assignments to published items in enrolled classes.
  const [{ data: assignments }, { data: submissions }] = await Promise.all([
    ctx.supabase
      .from("assignments")
      .select(
        "id, class_id, title, instructions, type, due_at, max_score, allow_late, status, created_at, classes(name), assignment_files(id, assignment_id, storage_path, original_name, mime_type, size_bytes, checksum_sha256, created_at)"
      )
      .order("due_at", { ascending: true, nullsFirst: false }),
    ctx.supabase
      .from("submissions")
      .select(
        "id, assignment_id, status, text_answer, score, feedback, submitted_at, graded_at, submission_files(id, submission_id, storage_path, original_name, mime_type, size_bytes, checksum_sha256, scan_status, created_at)"
      )
      .eq("student_id", ctx.user.id),
  ]);

  const assignmentList = (assignments ?? []) as unknown as StudentAssignmentRow[];
  const submissionMap = new Map<string, StudentSubmissionRow>();
  for (const s of (submissions ?? []) as unknown as StudentSubmissionRow[]) {
    submissionMap.set(s.assignment_id, s);
  }

  const now = new Date();
  const filteredAssignments = assignmentList.filter((assignment) => {
    const sub = submissionMap.get(assignment.id);
    const isGraded = sub?.status === "graded";
    const isSubmitted =
      sub?.status === "submitted" || sub?.status === "late" || isGraded;
    const isOverdue =
      !isSubmitted && Boolean(assignment.due_at && now > new Date(assignment.due_at));

    switch (activeFilter) {
      case "pending":
        return !isSubmitted;
      case "submitted":
        return isSubmitted && !isGraded;
      case "graded":
        return isGraded;
      case "overdue":
        return isOverdue;
      default:
        return true;
    }
  });

  return (
    <AppShell profile={ctx.profile} email={ctx.user.email ?? ""}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Bài tập của tôi</h1>
            <p className="text-sm text-slate-600">
              Xem các bài tập đã công bố trong lớp và nộp bài bằng văn bản hoặc tệp an toàn.
            </p>
          </div>
          <nav className="flex flex-wrap gap-1.5" aria-label="Lọc bài tập">
            {FILTER_OPTIONS.map((opt) => (
              <Link
                key={opt.key}
                href={opt.key === "all" ? "/student" : `/student?status=${opt.key}`}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  activeFilter === opt.key
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {opt.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Tổng bài tập</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{assignmentList.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Chưa nộp</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">
                {
                  assignmentList.filter((a) => {
                    const st = submissionMap.get(a.id)?.status;
                    return !st || st === "draft" || st === "returned";
                  }).length
                }
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Đã nộp</p>
              <p className="mt-1 text-2xl font-bold text-blue-600">
                {
                  assignmentList.filter((a) => {
                    const st = submissionMap.get(a.id)?.status;
                    return st === "submitted" || st === "late";
                  }).length
                }
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Đã chấm điểm</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {
                  assignmentList.filter(
                    (a) => submissionMap.get(a.id)?.status === "graded"
                  ).length
                }
              </p>
            </CardContent>
          </Card>
        </div>

        {filteredAssignments.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-sm text-slate-500">
              {assignmentList.length === 0
                ? "Hiện chưa có bài tập nào được công bố cho lớp của bạn."
                : "Không có bài tập nào khớp với bộ lọc đã chọn."}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredAssignments.map((assignment) => {
              const submission = submissionMap.get(assignment.id);
              const isGraded = submission?.status === "graded";
              const isReturned = submission?.status === "returned";
              const isDraft = submission?.status === "draft";

              return (
                <Card key={assignment.id}>
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <CardTitle>{assignment.title}</CardTitle>
                        <CardDescription>
                          Lớp: {assignment.classes?.name || "—"} • Hạn nộp:{" "}
                          {formatDateTimeVi(assignment.due_at)} • Điểm tối đa:{" "}
                          {assignment.max_score}
                        </CardDescription>
                      </div>
                      <Badge
                        variant={
                          isGraded
                            ? "default"
                            : isReturned
                              ? "warning"
                              : isDraft
                                ? "neutral"
                                : submission
                                  ? submission.status === "late"
                                    ? "warning"
                                    : "success"
                                  : "neutral"
                        }
                      >
                        {isGraded
                          ? `Đã chấm: ${submission?.score ?? "—"}`
                          : isReturned
                            ? "Yêu cầu làm lại"
                            : isDraft
                              ? "Bản nháp"
                              : submission
                                ? submission.status === "late"
                                  ? "Đã nộp (trễ)"
                                  : "Đã nộp"
                                : "Chưa nộp"}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {assignment.instructions && (
                      <p className="text-sm text-slate-700 whitespace-pre-wrap">
                        {assignment.instructions}
                      </p>
                    )}

                    {assignment.assignment_files?.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-slate-500">
                          Tài liệu từ giáo viên
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {assignment.assignment_files.map((file) => (
                            <DownloadFileButton
                              key={file.id}
                              bucket="assignment-files"
                              fileId={file.id}
                              fileName={file.original_name}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {submission?.submission_files &&
                      submission.submission_files.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-xs font-medium text-slate-500">
                            Tệp bạn đã nộp
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {submission.submission_files.map((file) => (
                              <DownloadFileButton
                                key={file.id}
                                bucket="submission-files"
                                fileId={file.id}
                                fileName={file.original_name}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                    {submission?.feedback && (
                      <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
                        <span className="font-semibold">Nhận xét của giáo viên: </span>
                        {submission.feedback}
                      </div>
                    )}

                    <SubmitAssignmentForm
                      assignmentId={assignment.id}
                      initialText={submission?.text_answer ?? ""}
                      disabled={isGraded}
                    />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
