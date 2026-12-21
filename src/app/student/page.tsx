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

export default async function StudentPage() {
  const ctx = await requireRole(["student"], { mode: "redirect" });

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

  return (
    <AppShell profile={ctx.profile} email={ctx.user.email ?? ""}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bài tập của tôi</h1>
          <p className="text-sm text-slate-600">
            Xem các bài tập đã công bố trong lớp và nộp bài bằng văn bản hoặc tệp an toàn.
          </p>
        </div>

        {assignmentList.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-sm text-slate-500">
              Hiện chưa có bài tập nào được công bố cho lớp của bạn.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {assignmentList.map((assignment) => {
              const submission = submissionMap.get(assignment.id);
              const isGraded = Boolean(submission?.graded_at);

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
                            : submission
                              ? submission.status === "late"
                                ? "warning"
                                : "success"
                              : "neutral"
                        }
                      >
                        {isGraded
                          ? `Đã chấm: ${submission?.score ?? "—"}`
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
