"use client";

import { useActionState } from "react";
import { createAssignmentAction, type ActionState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";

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
