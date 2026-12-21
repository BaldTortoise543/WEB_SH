import Link from "next/link";
import { redirect } from "next/navigation";
import { GraduationCap, ShieldCheck, BookOpen, Users } from "lucide-react";
import { createClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { getRoleHomePath } from "@/lib/security/auth-guard";
import type { UserRole } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (isSupabaseConfiguredServer()) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle<{ role: UserRole }>();

      if (profile?.role) {
        redirect(getRoleHomePath(profile.role));
      }
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="font-semibold text-slate-900">EduLMS</span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Đăng nhập
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">Đăng ký học sinh</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 py-16 space-y-12">
        <div className="max-w-2xl space-y-5">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Hệ thống quản lý dạy và học an toàn cho trung tâm giáo dục
          </h1>
          <p className="text-slate-600 text-lg leading-relaxed">
            Phân quyền chặt chẽ với Row Level Security, xác thực hai lớp (2FA),
            lưu trữ tài liệu riêng tư và quy trình giao – nộp bài tập rõ ràng.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href="/login">
              <Button size="lg">Vào hệ thống</Button>
            </Link>
            <Link href="/register">
              <Button variant="outline" size="lg">
                Tạo tài khoản học sinh
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Card>
            <CardContent className="pt-6 space-y-2">
              <Users className="h-6 w-6 text-blue-600" />
              <h2 className="font-semibold text-slate-900">Quản trị viên</h2>
              <p className="text-sm text-slate-600">
                Tạo lớp học, gán giáo viên và học sinh, theo dõi nhật ký hoạt
                động hệ thống.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6 space-y-2">
              <BookOpen className="h-6 w-6 text-emerald-600" />
              <h2 className="font-semibold text-slate-900">Giáo viên</h2>
              <p className="text-sm text-slate-600">
                Tạo bài tập kèm tài liệu bảo mật, xem và quản lý bài nộp trong
                các lớp mình phụ trách.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6 space-y-2">
              <ShieldCheck className="h-6 w-6 text-indigo-600" />
              <h2 className="font-semibold text-slate-900">Học sinh</h2>
              <p className="text-sm text-slate-600">
                Xem bài tập đã công bố của lớp mình và nộp bài trực tuyến bằng
                văn bản hoặc tệp an toàn.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
