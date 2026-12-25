import Link from "next/link";
import { GraduationCap, LogOut } from "lucide-react";
import { signOutAction } from "@/app/actions";
import { AppNavLinks } from "@/components/app-nav-links";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Profile, UserRole } from "@/lib/types/database";

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Quản trị viên",
  teacher: "Giáo viên",
  student: "Học sinh",
};

export function AppShell({
  profile,
  email,
  children,
}: {
  profile: Profile;
  email: string;
  children: React.ReactNode;
}) {
  const displayName = profile.full_name || email;
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "U";

  return (
    <div className="min-h-screen bg-slate-50/90 flex flex-col md:flex-row">
      <aside className="w-full md:w-68 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/90 bg-white flex flex-col">
        <Link
          href="/"
          className="flex items-center gap-3 px-5 py-4 border-b border-slate-200/80 hover:bg-slate-50/60 transition-colors"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 leading-tight">
              EduLMS
            </p>
            <p className="text-xs text-slate-500">Quản lý dạy &amp; học</p>
          </div>
        </Link>

        <AppNavLinks role={profile.role} />

        <div className="border-t border-slate-200/80 p-4 space-y-3 bg-slate-50/40">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
              {initials}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {displayName}
              </p>
              <p className="text-xs text-slate-500 truncate">{email}</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Badge variant="default">{ROLE_LABELS[profile.role]}</Badge>
            <form action={signOutAction}>
              <Button type="submit" variant="outline" size="sm">
                <LogOut className="h-3.5 w-3.5" />
                Đăng xuất
              </Button>
            </form>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
