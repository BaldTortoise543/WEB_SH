import { requireAuth } from "@/lib/security/auth-guard";
import { AppShell } from "@/components/app-shell";
import { MfaManager } from "@/components/mfa-manager";

export const dynamic = "force-dynamic";

export default async function SecuritySettingsPage() {
  const ctx = await requireAuth({ mode: "redirect" });

  return (
    <AppShell profile={ctx.profile} email={ctx.user.email ?? ""}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bảo mật tài khoản</h1>
          <p className="text-sm text-slate-600">
            Quản lý xác thực hai lớp (2FA) qua mã TOTP.
          </p>
        </div>
        <MfaManager />
      </div>
    </AppShell>
  );
}
