import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileCheck2,
  GraduationCap,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react";
import { createClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { getRoleHomePath } from "@/lib/security/auth-guard";
import type { UserRole } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent } from "@/components/ui/card";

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
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 tracking-tight">EduLMS</span>
              <span className="hidden sm:inline-block ml-2 text-xs text-slate-500">
                Trung tâm giáo dục
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Đăng nhập
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">
                Đăng ký học sinh
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-blue-50/90 via-indigo-50/40 to-transparent"
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-14">
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50/90 px-3.5 py-1 text-xs font-medium text-blue-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Bảo mật đa lớp • Supabase RLS &amp; 2FA TOTP
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.15]">
                Hệ thống quản lý dạy và học{" "}
                <span className="text-blue-600">an toàn &amp; tinh gọn</span> cho trung tâm
              </h1>

              <p className="text-slate-600 text-base sm:text-lg leading-relaxed max-w-2xl">
                Giao bài tập, theo dõi tiến độ nộp bài theo thời gian thực, chấm điểm
                và lưu trữ tài liệu riêng tư với phân quyền chặt chẽ cho Quản trị viên,
                Giáo viên và Học sinh.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link href="/login">
                  <Button size="lg">
                    Vào hệ thống
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/register">
                  <Button variant="outline" size="lg">
                    Tạo tài khoản học sinh
                  </Button>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <Card className="border-slate-200/90 shadow-sm overflow-hidden">
                <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-4 text-white flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-300">Kiến trúc vận hành</p>
                    <p className="text-sm font-semibold">Tiêu chuẩn Production-Ready</p>
                  </div>
                  <Badge variant="success">Hoạt động 24/7</Badge>
                </div>
                <CardContent className="pt-5 space-y-3.5">
                  <div className="flex items-start gap-3">
                    <Lock className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        Phân quyền RLS &amp; Xác thực 2FA
                      </p>
                      <p className="text-xs text-slate-500">
                        Học sinh chỉ xem bài lớp mình; hỗ trợ ứng dụng Authenticator.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <FileCheck2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        Lưu trữ riêng tư &amp; kiểm tra Magic Bytes
                      </p>
                      <p className="text-xs text-slate-500">
                        Tải tệp qua Signed URL ngắn hạn, chặn tệp thực thi nguy hiểm.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        Theo dõi tiến độ &amp; xuất bảng điểm CSV
                      </p>
                      <p className="text-xs text-slate-500">
                        Lưu nháp tự động, chấm điểm, yêu cầu làm lại và gửi email thông báo.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>

          <section className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900">
                Thiết kế riêng cho từng vai trò
              </h2>
              <p className="text-sm text-slate-600">
                Mỗi tài khoản chỉ nhìn thấy và thao tác đúng phạm vi được phân công.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <Card className="hover:-translate-y-0.5 hover:shadow-md transition-all">
                <CardContent className="pt-6 space-y-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Users className="h-5 w-5" />
                  </div>
                  <h3 className="font-semibold text-slate-900">Quản trị viên</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Tạo lớp học, gán giáo viên/học sinh, khóa hoặc cấp quyền tài khoản
                    và giám sát nhật ký bảo mật (`audit_logs`).
                  </p>
                </CardContent>
              </Card>

              <Card className="hover:-translate-y-0.5 hover:shadow-md transition-all">
                <CardContent className="pt-6 space-y-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <h3 className="font-semibold text-slate-900">Giáo viên</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Giao bài tập kèm tài liệu bảo mật, theo dõi tỷ lệ nộp bài, chấm điểm,
                    yêu cầu làm lại và xuất bảng điểm CSV.
                  </p>
                </CardContent>
              </Card>

              <Card className="hover:-translate-y-0.5 hover:shadow-md transition-all">
                <CardContent className="pt-6 space-y-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <h3 className="font-semibold text-slate-900">Học sinh</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Lọc bài tập theo trạng thái, lưu nháp tự động, nộp bài trực tuyến
                    hoặc đính kèm tệp và xem nhận xét chi tiết.
                  </p>
                </CardContent>
              </Card>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} EduLMS — Nền tảng quản lý dạy và học an toàn.</p>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-slate-900">
              Đăng nhập
            </Link>
            <Link href="/register" className="hover:text-slate-900">
              Đăng ký
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
