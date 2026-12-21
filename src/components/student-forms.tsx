"use client";

import { useActionState } from "react";
import { submitAssignmentAction, type ActionState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";

const INITIAL_STATE: ActionState = { ok: false, message: "" };

export function SubmitAssignmentForm({
  assignmentId,
  initialText,
  disabled,
}: {
  assignmentId: string;
  initialText: string;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState(
    submitAssignmentAction,
    INITIAL_STATE
  );

  if (disabled) {
    return (
      <p className="text-xs text-slate-500">
        Bài nộp đã được chấm điểm và khóa chỉnh sửa.
      </p>
    );
  }

  return (
    <form action={action} className="space-y-3 border-t border-slate-100 pt-4">
      <input type="hidden" name="assignmentId" value={assignmentId} />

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

      <div className="space-y-1.5">
        <Label htmlFor={`answer-${assignmentId}`}>Câu trả lời (văn bản)</Label>
        <Textarea
          id={`answer-${assignmentId}`}
          name="textAnswer"
          defaultValue={initialText}
          placeholder="Nhập nội dung bài làm của bạn..."
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`file-${assignmentId}`}>
          Đính kèm tệp bài nộp (tối đa 10MB)
        </Label>
        <Input
          id={`file-${assignmentId}`}
          name="file"
          type="file"
          accept=".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.txt,.zip"
        />
      </div>

      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Đang nộp bài..." : "Nộp bài"}
      </Button>
    </form>
  );
}
