"use client";

import { Turnstile } from "@marsidev/react-turnstile";

export function TurnstileWidget({
  onTokenChange,
}: {
  onTokenChange: (token: string | null) => void;
}) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  if (!siteKey || siteKey.includes("your-turnstile-site-key")) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        Chưa cấu hình <code>NEXT_PUBLIC_TURNSTILE_SITE_KEY</code> trong{" "}
        <code>.env.local</code>.
      </div>
    );
  }

  return (
    <div className="flex justify-center">
      <Turnstile
        siteKey={siteKey}
        onSuccess={(token) => onTokenChange(token)}
        onExpire={() => onTokenChange(null)}
        onError={() => onTokenChange(null)}
        options={{
          theme: "light",
          language: "vi",
        }}
      />
    </div>
  );
}
