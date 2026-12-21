"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { totpCodeSchema } from "@/lib/validation/schemas";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface EnrolledFactor {
  id: string;
  friendly_name?: string;
  status: string;
}

export function MfaManager() {
  const [factors, setFactors] = useState<EnrolledFactor[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingFactorId, setPendingFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  async function refreshFactors() {
    const supabase = createClient();
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (!error && data?.totp) {
      setFactors(data.totp);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (!active) return;
      if (!error && data?.totp) {
        setFactors(data.totp);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleEnroll() {
    setMessage(null);
    const supabase = createClient();
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "EduLMS Authenticator",
    });

    if (error || !data) {
      setMessage({ type: "err", text: "Không thể khởi tạo 2FA. Vui lòng thử lại." });
      return;
    }

    setPendingFactorId(data.id);
    setQrCode(data.totp.qr_code);
    setSecret(data.totp.secret);
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingFactorId) return;
    setMessage(null);

    const parsed = totpCodeSchema.safeParse({ code });
    if (!parsed.success) {
      setMessage({
        type: "err",
        text: parsed.error.issues[0]?.message ?? "Mã xác thực không hợp lệ.",
      });
      return;
    }

    const supabase = createClient();
    const { data: challenge, error: chalErr } =
      await supabase.auth.mfa.challenge({ factorId: pendingFactorId });
    if (chalErr || !challenge) {
      setMessage({ type: "err", text: "Không thể tạo phiên xác minh 2FA." });
      return;
    }

    const { error: verifyErr } = await supabase.auth.mfa.verify({
      factorId: pendingFactorId,
      challengeId: challenge.id,
      code: parsed.data.code,
    });

    if (verifyErr) {
      setMessage({ type: "err", text: "Mã 6 chữ số không đúng. Vui lòng thử lại." });
      return;
    }

    setPendingFactorId(null);
    setQrCode(null);
    setSecret(null);
    setCode("");
    setMessage({ type: "ok", text: "Đã bật xác thực hai lớp (2FA) thành công." });
    void fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mfa.enable" }),
    });
    await refreshFactors();
  }

  async function handleUnenroll(factorId: string) {
    setMessage(null);
    const supabase = createClient();
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) {
      setMessage({
        type: "err",
        text: "Không thể tắt 2FA. Vui lòng đảm bảo phiên hiện tại đã xác minh AAL2.",
      });
      return;
    }
    setMessage({ type: "ok", text: "Đã tắt xác thực hai lớp (2FA)." });
    void fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mfa.disable" }),
    });
    await refreshFactors();
  }

  const verifiedFactors = factors.filter((f) => f.status === "verified");

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-blue-600" />
              Xác thực hai lớp (2FA – TOTP)
            </CardTitle>
            <CardDescription>
              Bảo vệ tài khoản bằng ứng dụng Google Authenticator, Authy hoặc 1Password.
            </CardDescription>
          </div>
          <Badge variant={verifiedFactors.length > 0 ? "success" : "warning"}>
            {verifiedFactors.length > 0 ? "Đang bật" : "Chưa bật"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {message && (
          <div
            className={`rounded-lg border px-3 py-2 text-sm ${
              message.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {message.text}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">Đang kiểm tra trạng thái 2FA...</p>
        ) : verifiedFactors.length > 0 ? (
          <div className="space-y-3">
            {verifiedFactors.map((factor) => (
              <div
                key={factor.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {factor.friendly_name || "Thiết bị TOTP"}
                  </p>
                  <p className="text-xs text-slate-500">Trạng thái: Đã xác minh</p>
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => handleUnenroll(factor.id)}
                >
                  <ShieldOff className="h-4 w-4" />
                  Tắt 2FA
                </Button>
              </div>
            ))}
          </div>
        ) : pendingFactorId && qrCode ? (
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrCode}
                alt="Mã QR thiết lập 2FA"
                className="h-44 w-44 rounded-lg bg-white p-2 border border-slate-200"
              />
              {secret && (
                <div className="text-center">
                  <p className="text-xs text-slate-500">Hoặc nhập mã thủ công:</p>
                  <code className="text-xs font-mono bg-white border border-slate-200 px-2 py-1 rounded">
                    {secret}
                  </code>
                </div>
              )}
            </div>

            <div className="space-y-1.5 max-w-xs">
              <Label htmlFor="verify-code">Nhập mã 6 chữ số để kích hoạt</Label>
              <Input
                id="verify-code"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>

            <div className="flex gap-2">
              <Button type="submit">Xác nhận kích hoạt 2FA</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPendingFactorId(null);
                  setQrCode(null);
                  setSecret(null);
                }}
              >
                Hủy
              </Button>
            </div>
          </form>
        ) : (
          <Button type="button" onClick={handleEnroll}>
            <ShieldCheck className="h-4 w-4" />
            Bật 2FA (TOTP)
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
