import { requireRole } from "@/lib/security/auth-guard";
import { removeMemberAction } from "@/app/actions";
import { AppShell } from "@/components/app-shell";
import {
  AssignMemberForm,
  CreateClassForm,
  ManageUserAccountRow,
} from "@/components/admin-forms";
import { Button } from "@/components/ui/button";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTimeVi } from "@/lib/utils";
import type { AuditLog, ClassRecord, Profile } from "@/lib/types/database";

interface MemberRow {
  class_id: string;
  user_id: string;
  member_role: "teacher" | "student";
  joined_at: string;
  profiles: { full_name: string; role: string } | null;
}

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const ctx = await requireRole(["admin"], { mode: "redirect" });

  const [{ data: classes }, { data: profiles }, { data: members }, { data: logs }] =
    await Promise.all([
      ctx.supabase
        .from("classes")
        .select("id, name, description, created_by, is_active, created_at")
        .order("created_at", { ascending: false }),
      ctx.supabase
        .from("profiles")
        .select("id, full_name, role, status, avatar_url, created_at")
        .order("full_name", { ascending: true }),
      ctx.supabase
        .from("class_members")
        .select("class_id, user_id, member_role, joined_at, profiles(full_name, role)")
        .order("joined_at", { ascending: false }),
      ctx.supabase
        .from("audit_logs")
        .select("id, actor_id, action, target_table, target_id, metadata_json, ip_address, created_at")
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

  const classList = (classes ?? []) as ClassRecord[];
  const profileList = (profiles ?? []) as Profile[];
  const memberList = (members ?? []) as unknown as MemberRow[];
  const auditList = (logs ?? []) as AuditLog[];

  return (
    <AppShell profile={ctx.profile} email={ctx.user.email ?? ""}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Bảng điều khiển Quản trị viên
            </h1>
            <p className="text-sm text-slate-600">
              Tạo lớp học, gán giáo viên/học sinh, quản lý tài khoản và theo dõi nhật ký bảo mật.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Tổng lớp học</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{classList.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Lớp đang hoạt động</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {classList.filter((c) => c.is_active).length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Tài khoản hệ thống</p>
              <p className="mt-1 text-2xl font-bold text-blue-600">{profileList.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Nhật ký gần đây</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{auditList.length}</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Tạo lớp học mới</CardTitle>
              <CardDescription>Lớp học sẽ hiển thị ngay cho thành viên được gán.</CardDescription>
            </CardHeader>
            <CardContent>
              <CreateClassForm />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Gán thành viên vào lớp</CardTitle>
              <CardDescription>Phân công giáo viên phụ trách hoặc thêm học sinh.</CardDescription>
            </CardHeader>
            <CardContent>
              <AssignMemberForm classes={classList} profiles={profileList} />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Danh sách lớp học ({classList.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {classList.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có lớp học nào.</p>
            ) : (
              classList.map((cls) => {
                const clsMembers = memberList.filter((m) => m.class_id === cls.id);
                return (
                  <div
                    key={cls.id}
                    className="rounded-lg border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-slate-900">{cls.name}</h3>
                        <p className="text-sm text-slate-600">
                          {cls.description || "Không có mô tả."}
                        </p>
                      </div>
                      <Badge variant={cls.is_active ? "success" : "neutral"}>
                        {cls.is_active ? "Đang hoạt động" : "Tạm ngưng"}
                      </Badge>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-slate-500">
                        Thành viên ({clsMembers.length})
                      </p>
                      {clsMembers.length === 0 ? (
                        <p className="text-xs text-slate-400">Chưa có thành viên.</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {clsMembers.map((m) => (
                            <form
                              key={`${m.class_id}-${m.user_id}`}
                              action={removeMemberAction}
                              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 pl-2.5 pr-1 py-0.5 text-xs"
                            >
                              <input type="hidden" name="classId" value={m.class_id} />
                              <input type="hidden" name="userId" value={m.user_id} />
                              <span className="text-slate-800">
                                {m.profiles?.full_name || m.user_id.slice(0, 8)}
                              </span>
                              <Badge
                                variant={m.member_role === "teacher" ? "default" : "neutral"}
                              >
                                {m.member_role === "teacher" ? "GV" : "HS"}
                              </Badge>
                              <Button
                                type="submit"
                                variant="ghost"
                                size="sm"
                                className="h-5 px-1.5 text-slate-400 hover:text-red-600"
                                title="Xóa khỏi lớp"
                              >
                                ×
                              </Button>
                            </form>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quản lý tài khoản ({profileList.length})</CardTitle>
            <CardDescription>
              Phân quyền vai trò, khóa/mở khóa tài khoản và gửi yêu cầu đặt lại mật khẩu.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {profileList.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có tài khoản nào.</p>
            ) : (
              profileList.map((p) => (
                <ManageUserAccountRow
                  key={p.id}
                  profile={p}
                  isSelf={p.id === ctx.user.id}
                />
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Nhật ký hệ thống gần đây</CardTitle>
            <CardDescription>15 hành động mới nhất được ghi nhận trong audit_logs.</CardDescription>
          </CardHeader>
          <CardContent>
            {auditList.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có nhật ký nào.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Thời gian</th>
                      <th className="py-2 pr-4">Hành động</th>
                      <th className="py-2 pr-4">Bảng</th>
                      <th className="py-2">Đối tượng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditList.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 pr-4 whitespace-nowrap text-slate-600">
                          {formatDateTimeVi(log.created_at)}
                        </td>
                        <td className="py-2 pr-4 font-mono text-xs text-slate-900">
                          {log.action}
                        </td>
                        <td className="py-2 pr-4 text-slate-600">{log.target_table}</td>
                        <td className="py-2 font-mono text-xs text-slate-500 truncate max-w-[200px]">
                          {log.target_id || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
