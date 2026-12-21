"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function GlobalError({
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
    <html lang="vi">
      <body className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-900 font-sans">
        <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">
            Lỗi hệ thống tạm thời
          </h1>
          <p className="text-sm text-slate-600">
            Ứng dụng đang gặp sự cố ngoài ý muốn. Đội ngũ kỹ thuật đã nhận được
            cảnh báo. Vui lòng thử lại sau ít phút.
          </p>
          {error.digest && (
            <p className="text-xs font-mono text-slate-400">
              Mã tham chiếu: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
          >
            Tải lại ứng dụng
          </button>
        </div>
      </body>
    </html>
  );
}
