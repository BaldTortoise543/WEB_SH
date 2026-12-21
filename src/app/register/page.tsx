"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, GraduationCap } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { registerSchema, type RegisterInput } from "@/lib/validation/schemas";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function RegisterPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  async function onSubmit(values: RegisterInput) {
    setServerError(null);
    if (!isSupabaseConfigured()) {
      setServerError(
        "Chưa cấu hình biến môi trường Supabase trong .env.local."
      );
      return;
    }

    const botRes = await fetch("/api/auth/verify-bot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: turnstileToken }),
    });
    const botData = await botRes.json();
    if (!botRes.ok) {
      setServerError(botData.error ?? "Xác minh chống bot thất bại.");
      return;
    }

    const supabase = createClient();
    const redirectOrigin =
      process.env.NEXT_PUBLIC_APP_URL ?? window.location.origin;

    // Role is NEVER sent from the client; DB trigger enforces role = 'student'.
    const { error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        data: {
          full_name: values.fullName,
        },
        emailRedirectTo: `${redirectOrigin}/auth/callback`,
      },
    });

    if (error) {
      setServerError(
        "Không thể đăng ký tài khoản. Vui lòng kiểm tra lại email hoặc thử lại."
      );
      return;
    }

    setSubmittedEmail(values.email);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
            {submittedEmail ? (
              <CheckCircle2 className="h-6 w-6" />
            ) : (
              <GraduationCap className="h-6 w-6" />
            )}
          </div>
          <CardTitle>
            {submittedEmail ? "Kiểm tra email xác minh" : "Đăng ký tài khoản học sinh"}
          </CardTitle>
          <CardDescription>
            {submittedEmail
              ? `Chúng tôi đã gửi liên kết xác minh tới ${submittedEmail}.`
              : "Tài khoản mới mặc định có vai trò Học sinh."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {submittedEmail ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-slate-600">
                Vui lòng mở hộp thư và nhấn vào liên kết xác minh để kích hoạt
                tài khoản trước khi đăng nhập.
              </p>
              <Link href="/login" className="block">
                <Button className="w-full">Quay về trang đăng nhập</Button>
              </Link>
            </div>
          ) : (
            <>
              {serverError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {serverError}
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="fullName">Họ và tên</Label>
                  <Input
                    id="fullName"
                    placeholder="Nguyễn Văn A"
                    {...register("fullName")}
                  />
                  {errors.fullName && (
                    <p className="text-xs text-red-600">
                      {errors.fullName.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="hocsinh@example.com"
                    {...register("email")}
                  />
                  {errors.email && (
                    <p className="text-xs text-red-600">{errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Mật khẩu</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Ít nhất 8 ký tự, chữ hoa, thường, số"
                    {...register("password")}
                  />
                  {errors.password && (
                    <p className="text-xs text-red-600">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword">Xác nhận mật khẩu</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Nhập lại mật khẩu"
                    {...register("confirmPassword")}
                  />
                  {errors.confirmPassword && (
                    <p className="text-xs text-red-600">
                      {errors.confirmPassword.message}
                    </p>
                  )}
                </div>

                <TurnstileWidget onTokenChange={setTurnstileToken} />

                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? "Đang tạo tài khoản..." : "Đăng ký"}
                </Button>
              </form>

              <p className="text-center text-sm text-slate-600">
                Đã có tài khoản?{" "}
                <Link
                  href="/login"
                  className="font-medium text-blue-600 hover:underline"
                >
                  Đăng nhập
                </Link>
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
