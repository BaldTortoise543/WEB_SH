"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { GraduationCap, ShieldCheck } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { loginSchema, totpCodeSchema, type LoginInput } from "@/lib/validation/schemas";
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

export default function LoginPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [verifyingMfa, setVerifyingMfa] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginInput) {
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
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      setServerError("Email hoặc mật khẩu không chính xác.");
      return;
    }

    void fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "auth.login" }),
    });

    const { data: aalData } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (
      aalData?.currentLevel === "aal1" &&
      aalData?.nextLevel === "aal2"
    ) {
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const verifiedTotp = factors?.totp?.find((f) => f.status === "verified");
      if (verifiedTotp) {
        setMfaFactorId(verifiedTotp.id);
        return;
      }
    }

    router.push("/");
    router.refresh();
  }

  async function handleVerifyMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaFactorId) return;
    setServerError(null);

    const parsed = totpCodeSchema.safeParse({ code: totpCode });
    if (!parsed.success) {
      setServerError(parsed.error.issues[0]?.message ?? "Mã OTP không hợp lệ.");
      return;
    }

    setVerifyingMfa(true);
    try {
      const supabase = createClient();
      const { data: challenge, error: chalErr } =
        await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
      if (chalErr || !challenge) {
        setServerError("Không thể khởi tạo xác thực 2FA.");
        return;
      }

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: challenge.id,
        code: parsed.data.code,
      });
      if (verifyErr) {
        setServerError("Mã xác thực 2FA không đúng hoặc đã hết hạn.");
        return;
      }

      router.push("/");
      router.refresh();
    } finally {
      setVerifyingMfa(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
            {mfaFactorId ? (
              <ShieldCheck className="h-6 w-6" />
            ) : (
              <GraduationCap className="h-6 w-6" />
            )}
          </div>
          <CardTitle>{mfaFactorId ? "Xác thực 2FA (TOTP)" : "Đăng nhập EduLMS"}</CardTitle>
          <CardDescription>
            {mfaFactorId
              ? "Nhập mã 6 chữ số từ ứng dụng xác thực của bạn."
              : "Đăng nhập để truy cập lớp học và bài tập."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {serverError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {serverError}
            </div>
          )}

          {mfaFactorId ? (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="totp">Mã xác thực 6 chữ số</Label>
                <Input
                  id="totp"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={verifyingMfa}>
                {verifyingMfa ? "Đang xác minh..." : "Xác nhận & Đăng nhập"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="ban@example.com"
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
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-xs text-red-600">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <TurnstileWidget onTokenChange={setTurnstileToken} />

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
              </Button>
            </form>
          )}

          {!mfaFactorId && (
            <div className="space-y-2 text-center text-sm text-slate-600">
              <p>
                <Link
                  href="/forgot-password"
                  className="text-slate-600 hover:text-blue-600 hover:underline"
                >
                  Quên mật khẩu?
                </Link>
              </p>
              <p>
                Chưa có tài khoản?{" "}
                <Link
                  href="/register"
                  className="font-medium text-blue-600 hover:underline"
                >
                  Đăng ký học sinh
                </Link>
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
