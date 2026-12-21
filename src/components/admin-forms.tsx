"use client";

import { useActionState } from "react";
import { assignMemberAction, createClassAction, type ActionState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";

const INITIAL_STATE: ActionState = { ok: false, message: "" };

export function CreateClassForm() {
  const [state, action, pending] = useActionState(createClassAction, INITIAL_STATE);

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
      <div className="space-y-1.5">
        <Label htmlFor="class-name">Tên lớp học</Label>
        <Input
          id="class-name"
          name="name"
          required
          placeholder="Ví dụ: Toán nâng cao 10A1"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="class-desc">Mô tả</Label>
        <Textarea
          id="class-desc"
          name="description"
          placeholder="Mô tả ngắn về lớp học, lịch học..."
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Đang tạo lớp..." : "Tạo lớp học"}
      </Button>
    </form>
  );
}

export function AssignMemberForm({
  classes,
  profiles,
}: {
  classes: Array<{ id: string; name: string }>;
  profiles: Array<{ id: string; full_name: string; role: string }>;
}) {
  const [state, action, pending] = useActionState(
    assignMemberAction,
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

      <div className="space-y-1.5">
        <Label htmlFor="assign-class">Chọn lớp học</Label>
        <select
          id="assign-class"
          name="classId"
          required
          className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="">-- Chọn lớp --</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="assign-user">Chọn người dùng</Label>
        <select
          id="assign-user"
          name="userId"
          required
          className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="">-- Chọn tài khoản --</option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name || p.id.slice(0, 8)} ({p.role})
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="assign-role">Vai trò trong lớp</Label>
        <select
          id="assign-role"
          name="memberRole"
          required
          className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="student">Học sinh</option>
          <option value="teacher">Giáo viên</option>
        </select>
      </div>

      <Button type="submit" disabled={pending || classes.length === 0}>
        {pending ? "Đang gán..." : "Gán vào lớp"}
      </Button>
    </form>
  );
}
