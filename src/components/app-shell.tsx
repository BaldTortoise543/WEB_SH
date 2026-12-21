import Link from "next/link";
import {
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Users,
} from "lucide-react";
import { signOutAction } from "@/app/actions";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Profile, UserRole } from "@/lib/types/database";

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Quản trị viên",
  teacher: "Giáo viên",
  student: "Học sinh",
};

const NAV_ITEMS: Record<
  UserRole,
  Array<{ href: string; label: string; icon: React.ReactNode }>
> = {
  admin: [
    {
      href: "/admin",
      label: "Quản lý lớp & thành viên",
      icon: <Users className="h-4 w-4" />,
    },
    {
      href: "/settings/security",
      label: "Bảo mật & 2FA",
      icon: <ShieldCheck className="h-4 w-4" />,
    },
  ],
  teacher: [
    {
      href: "/teacher",
      label: "Lớp học & bài tập",
      icon: <BookOpen className="h-4 w-4" />,
    },
    {
      href: "/settings/security",
      label: "Bảo mật & 2FA",
      icon: <ShieldCheck className="h-4 w-4" />,
    },
  ],
  student: [
    {
      href: "/student",
      label: "Bài tập của tôi",
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      href: "/settings/security",
      label: "Bảo mật & 2FA",
      icon: <ShieldCheck className="h-4 w-4" />,
    },
  ],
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
  const navItems = NAV_ITEMS[profile.role];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-white flex flex-col">
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-slate-200">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 leading-tight">
              EduLMS
            </p>
            <p className="text-xs text-slate-500">Quản lý dạy &amp; học</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 flex md:flex-col overflow-x-auto gap-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap transition-colors"
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-900 truncate">
              {profile.full_name || email}
            </p>
            <p className="text-xs text-slate-500 truncate">{email}</p>
            <Badge variant="default">{ROLE_LABELS[profile.role]}</Badge>
          </div>
          <form action={signOutAction}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="w-full justify-start"
            >
              <LogOut className="h-4 w-4" />
              Đăng xuất
            </Button>
          </form>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
