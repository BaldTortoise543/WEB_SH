"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 text-center space-y-4 shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-900">
            Đã xảy ra sự cố
          </h2>
          <p className="text-sm text-slate-600">
            Hệ thống gặp lỗi ngoài ý muốn và đã ghi nhận để khắc phục. Vui lòng
            thử tải lại trang.
          </p>
        </div>
        {error.digest && (
          <p className="text-xs font-mono text-slate-400">
            Mã tham chiếu: {error.digest}
          </p>
        )}
        <Button onClick={reset}>Thử lại</Button>
      </div>
    </div>
  );
}
