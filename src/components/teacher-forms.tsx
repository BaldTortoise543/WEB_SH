"use client";

import { useActionState } from "react";
import {
  createAssignmentAction,
  gradeSubmissionAction,
  type ActionState,
} from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { buildGradesCsv } from "@/lib/utils";

const INITIAL_STATE: ActionState = { ok: false, message: "" };

export function CreateAssignmentForm({
  classes,
}: {
  classes: Array<{ id: string; name: string }>;
}) {
  const [state, action, pending] = useActionState(
    createAssignmentAction,
    INITIAL_STATE
  );

  return (
    <form action={action} className="space-y-4">
      {state.message && (
        <div
          className={`rounded-lg border px-3 py-2 text-sm ${
            state.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {state.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="assign-class-id">Lớp học</Label>
          <select
            id="assign-class-id"
            name="classId"
            required
            className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <option value="">-- Chọn lớp phụ trách --</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="assign-type">Loại bài tập</Label>
          <select
            id="assign-type"
            name="type"
            defaultValue="text"
            className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <option value="text">Tự luận (Văn bản)</option>
            <option value="file">Nộp tệp (File)</option>
            <option value="quiz">Trắc nghiệm (Quiz)</option>
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="assign-title">Tiêu đề bài tập</Label>
        <Input
          id="assign-title"
          name="title"
          required
          placeholder="Ví dụ: Bài tập tuần 1 — Phương trình bậc hai"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="assign-instructions">Hướng dẫn làm bài</Label>
        <Textarea
          id="assign-instructions"
          name="instructions"
          placeholder="Mô tả yêu cầu, tiêu chí chấm điểm..."
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="assign-due">Hạn nộp</Label>
          <Input id="assign-due" name="dueAt" type="datetime-local" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="assign-max">Điểm tối đa</Label>
          <Input
            id="assign-max"
            name="maxScore"
            type="number"
            min="1"
            max="1000"
            step="0.5"
            defaultValue="10"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="assign-status">Trạng thái</Label>
          <select
            id="assign-status"
            name="status"
            defaultValue="published"
            className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <option value="published">Công bố ngay</option>
            <option value="draft">Lưu nháp</option>
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="assign-file">
          Tài liệu đính kèm (tùy chọn, tối đa 10MB)
        </Label>
        <Input
          id="assign-file"
          name="file"
          type="file"
          accept=".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.txt,.zip"
        />
      </div>

      <label className="inline-flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          name="allowLate"
          className="h-4 w-4 rounded border-slate-300 text-blue-600"
        />
        Cho phép học sinh nộp trễ
      </label>

      <div>
        <Button type="submit" disabled={pending || classes.length === 0}>
          {pending ? "Đang tạo bài tập..." : "Tạo bài tập"}
        </Button>
      </div>
    </form>
  );
}

export function GradeSubmissionForm({
  submissionId,
  maxScore,
  initialScore,
  initialFeedback,
}: {
  submissionId: string;
  maxScore: number;
  initialScore: number | null;
  initialFeedback: string;
}) {
  const [state, action, pending] = useActionState(
    gradeSubmissionAction,
    INITIAL_STATE
  );

  return (
    <form action={action} className="space-y-2.5 border-t border-slate-200 pt-2.5">
      <input type="hidden" name="submissionId" value={submissionId} />

      {state.message && (
        <div
          className={`rounded-md border px-2.5 py-1.5 text-xs ${
            state.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {state.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="space-y-1">
          <Label htmlFor={`score-${submissionId}`} className="text-xs">
            Điểm (tối đa {maxScore})
          </Label>
          <Input
            id={`score-${submissionId}`}
            name="score"
            type="number"
            min="0"
            max={maxScore}
            step="0.25"
            defaultValue={initialScore ?? ""}
            placeholder="0"
            className="h-8 text-xs"
          />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <Label htmlFor={`feedback-${submissionId}`} className="text-xs">
            Nhận xét của giáo viên
          </Label>
          <Input
            id={`feedback-${submissionId}`}
            name="feedback"
            defaultValue={initialFeedback}
            placeholder="Nhập nhận xét hoặc lý do yêu cầu làm lại..."
            className="h-8 text-xs"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          name="decision"
          value="graded"
          size="sm"
          disabled={pending}
        >
          {pending ? "Đang lưu..." : "Chấm điểm"}
        </Button>
        <Button
          type="submit"
          name="decision"
          value="returned"
          variant="outline"
          size="sm"
          disabled={pending}
        >
          Yêu cầu làm lại
        </Button>
      </div>
    </form>
  );
}

export function ExportGradesCsvButton({
  assignmentTitle,
  rows,
}: {
  assignmentTitle: string;
  rows: Array<{
    studentName: string;
    status: string;
    score: number | null;
    maxScore: number;
    submittedAt: string | null;
    feedback: string;
  }>;
}) {
  function handleExport() {
    const csv = buildGradesCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const safeFileName = assignmentTitle
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bang-diem-${safeFileName || "bai-tap"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleExport}>
      Xuất bảng điểm CSV
    </Button>
  );
}
