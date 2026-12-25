import { requireRole } from "@/lib/security/auth-guard";
import { AppShell } from "@/components/app-shell";
import {
  CreateAssignmentForm,
  ExportGradesCsvButton,
  GradeSubmissionForm,
} from "@/components/teacher-forms";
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

interface ClassItem {
  id: string;
  name: string;
}

interface AssignmentRow {
  id: string;
  class_id: string;
  title: string;
  instructions: string;
  type: "quiz" | "file" | "text";
  due_at: string | null;
  max_score: number;
  status: "draft" | "published";
  created_at: string;
  classes: { name: string } | null;
  assignment_files: AssignmentFile[];
}

interface SubmissionRow {
  id: string;
  assignment_id: string;
  student_id: string;
  status: string;
  text_answer: string;
  score: number | null;
  feedback: string;
  submitted_at: string | null;
  graded_at: string | null;
  attempt_count: number;
  profiles: { full_name: string } | null;
  submission_files: SubmissionFile[];
}

export const dynamic = "force-dynamic";

export default async function TeacherPage() {
  const ctx = await requireRole(["teacher", "admin"], { mode: "redirect" });

  const { data: classes } = await ctx.supabase
    .from("classes")
    .select("id, name")
    .order("name", { ascending: true });

  const classList = (classes ?? []) as ClassItem[];
  const classIds = classList.map((c) => c.id);

  const studentCountByClass = new Map<string, number>();
  if (classIds.length > 0) {
    const { data: studentMembers } = await ctx.supabase
      .from("class_members")
      .select("class_id")
      .in("class_id", classIds)
      .eq("member_role", "student");

    for (const m of studentMembers ?? []) {
      studentCountByClass.set(
        m.class_id,
        (studentCountByClass.get(m.class_id) ?? 0) + 1
      );
    }
  }

  const { data: assignments } = await ctx.supabase
    .from("assignments")
    .select(
      "id, class_id, title, instructions, type, due_at, max_score, status, created_at, classes(name), assignment_files(id, original_name, storage_path, mime_type, size_bytes, checksum_sha256, assignment_id, created_at)"
    )
    .order("created_at", { ascending: false });

  const assignmentList = (assignments ?? []) as unknown as AssignmentRow[];
  const assignmentIds = assignmentList.map((a) => a.id);

  let submissionList: SubmissionRow[] = [];
  if (assignmentIds.length > 0) {
    const { data: submissions } = await ctx.supabase
      .from("submissions")
      .select(
        "id, assignment_id, student_id, status, text_answer, score, feedback, submitted_at, graded_at, attempt_count, profiles(full_name), submission_files(id, submission_id, storage_path, original_name, mime_type, size_bytes, checksum_sha256, scan_status, created_at)"
      )
      .in("assignment_id", assignmentIds)
      .order("submitted_at", { ascending: false });

    submissionList = (submissions ?? []) as unknown as SubmissionRow[];
  }

  return (
    <AppShell profile={ctx.profile} email={ctx.user.email ?? ""}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Không gian Giáo viên
          </h1>
          <p className="text-sm text-slate-600">
            Tạo bài tập cho các lớp phụ trách, chấm điểm và theo dõi bài nộp của học sinh.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Lớp phụ trách</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{classList.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Bài tập đã tạo</p>
              <p className="mt-1 text-2xl font-bold text-blue-600">{assignmentList.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Bài đã nộp</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {submissionList.filter((s) => s.status !== "draft").length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Chờ chấm điểm</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">
                {
                  submissionList.filter(
                    (s) => s.status === "submitted" || s.status === "late"
                  ).length
                }
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Tạo bài tập mới</CardTitle>
            <CardDescription>
              {classList.length === 0
                ? "Bạn chưa được gán vào lớp học nào. Vui lòng liên hệ Quản trị viên."
                : "Hỗ trợ đính kèm tài liệu an toàn (.pdf, .docx, .xlsx, .pptx, ảnh, .txt, .zip — tối đa 10MB)."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CreateAssignmentForm classes={classList} />
          </CardContent>
        </Card>

        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">
            Bài tập đã tạo ({assignmentList.length})
          </h2>

          {assignmentList.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-sm text-slate-500">
                Chưa có bài tập nào.
              </CardContent>
            </Card>
          ) : (
            assignmentList.map((assignment) => {
              const subs = submissionList.filter(
                (s) => s.assignment_id === assignment.id
              );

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
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={assignment.status === "published" ? "success" : "warning"}>
                          {assignment.status === "published" ? "Đã công bố" : "Bản nháp"}
                        </Badge>
                        <Badge variant="default">
                          {subs.filter((s) => s.status !== "draft").length}/
                          {studentCountByClass.get(assignment.class_id) ?? subs.length} đã nộp
                        </Badge>
                        <Badge variant="neutral">
                          {subs.filter((s) => s.status === "graded").length} đã chấm
                        </Badge>
                        <ExportGradesCsvButton
                          assignmentTitle={assignment.title}
                          rows={subs.map((s) => ({
                            studentName:
                              s.profiles?.full_name || s.student_id.slice(0, 8),
                            status: s.status,
                            score: s.score,
                            maxScore: assignment.max_score,
                            submittedAt: s.submitted_at,
                            feedback: s.feedback ?? "",
                          }))}
                        />
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {assignment.instructions && (
                      <p className="text-sm text-slate-700 whitespace-pre-wrap">
                        {assignment.instructions}
                      </p>
                    )}

                    {assignment.assignment_files?.length > 0 && (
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
                    )}

                    <div className="border-t border-slate-100 pt-3 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Danh sách học sinh nộp bài
                      </p>
                      {subs.length === 0 ? (
                        <p className="text-sm text-slate-400">Chưa có bài nộp nào.</p>
                      ) : (
                        <div className="space-y-2">
                          {subs.map((sub) => (
                            <div
                              key={sub.id}
                              className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-sm font-medium text-slate-900">
                                  {sub.profiles?.full_name || sub.student_id.slice(0, 8)}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-slate-500">
                                    {formatDateTimeVi(sub.submitted_at)}
                                  </span>
                                  <Badge
                                    variant={sub.status === "late" ? "warning" : "success"}
                                  >
                                    {sub.status}
                                  </Badge>
                                </div>
                              </div>
                              {sub.text_answer && (
                                <p className="text-sm text-slate-700 whitespace-pre-wrap">
                                  {sub.text_answer}
                                </p>
                              )}
                              {sub.submission_files?.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {sub.submission_files.map((f) => (
                                    <DownloadFileButton
                                      key={f.id}
                                      bucket="submission-files"
                                      fileId={f.id}
                                      fileName={f.original_name}
                                    />
                                  ))}
                                </div>
                              )}
                              <GradeSubmissionForm
                                submissionId={sub.id}
                                maxScore={assignment.max_score}
                                initialScore={sub.score}
                                initialFeedback={sub.feedback ?? ""}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}
