"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound, CheckCircle2 } from "lucide-react";
import { z } from "zod";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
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

const emailSchema = z.string().trim().email("Email không hợp lệ.");

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Email không hợp lệ.");
      return;
    }

    if (!isSupabaseConfigured()) {
      setError("Chưa cấu hình biến môi trường Supabase trong .env.local.");
      return;
    }

    setSubmitting(true);
    try {
      const botRes = await fetch("/api/auth/verify-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: turnstileToken }),
      });
      const botData = await botRes.json();
      if (!botRes.ok) {
        setError(botData.error ?? "Xác minh chống bot thất bại.");
        return;
      }

      const supabase = createClient();
      const redirectOrigin =
        process.env.NEXT_PUBLIC_APP_URL ?? window.location.origin;

      await supabase.auth.resetPasswordForEmail(parsed.data, {
        redirectTo: `${redirectOrigin}/auth/callback?next=/settings/security`,
      });

      // Always show generic success message to prevent email enumeration.
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
            {sent ? (
              <CheckCircle2 className="h-6 w-6" />
            ) : (
              <KeyRound className="h-6 w-6" />
            )}
          </div>
          <CardTitle>{sent ? "Đã gửi yêu cầu" : "Quên mật khẩu"}</CardTitle>
          <CardDescription>
            {sent
              ? "Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi tới hộp thư của bạn."
              : "Nhập email để nhận liên kết đặt lại mật khẩu."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {sent ? (
            <Link href="/login" className="block">
              <Button className="w-full">Quay về đăng nhập</Button>
            </Link>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="reset-email">Email</Label>
                <Input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ban@example.com"
                />
              </div>

              <TurnstileWidget onTokenChange={setTurnstileToken} />

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Đang gửi yêu cầu..." : "Gửi liên kết đặt lại"}
              </Button>

              <p className="text-center text-sm text-slate-600">
                <Link
                  href="/login"
                  className="font-medium text-blue-600 hover:underline"
                >
                  Quay lại đăng nhập
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
