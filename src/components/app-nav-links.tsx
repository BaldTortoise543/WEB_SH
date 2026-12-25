"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, LayoutDashboard, ShieldCheck, Users } from "lucide-react";
import type { UserRole } from "@/lib/types/database";

const NAV_ITEMS: Record<
  UserRole,
  Array<{ href: string; label: string; icon: "users" | "book" | "dashboard" | "shield" }>
> = {
  admin: [
    { href: "/admin", label: "Quản lý lớp & thành viên", icon: "users" },
    { href: "/settings/security", label: "Bảo mật & 2FA", icon: "shield" },
  ],
  teacher: [
    { href: "/teacher", label: "Lớp học & bài tập", icon: "book" },
    { href: "/settings/security", label: "Bảo mật & 2FA", icon: "shield" },
  ],
  student: [
    { href: "/student", label: "Bài tập của tôi", icon: "dashboard" },
    { href: "/settings/security", label: "Bảo mật & 2FA", icon: "shield" },
  ],
};

function NavIcon({ name }: { name: "users" | "book" | "dashboard" | "shield" }) {
  switch (name) {
    case "users":
      return <Users className="h-4 w-4" />;
    case "book":
      return <BookOpen className="h-4 w-4" />;
    case "dashboard":
      return <LayoutDashboard className="h-4 w-4" />;
    case "shield":
      return <ShieldCheck className="h-4 w-4" />;
  }
}

export function AppNavLinks({ role }: { role: UserRole }) {
  const pathname = usePathname();
  const items = NAV_ITEMS[role];

  return (
    <nav className="flex-1 p-3 flex md:flex-col overflow-x-auto gap-1.5">
      {items.map((item) => {
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-all ${
              isActive
                ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200/80 shadow-2xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <span className={isActive ? "text-blue-600" : "text-slate-400"}>
              <NavIcon name={item.icon} />
            </span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
