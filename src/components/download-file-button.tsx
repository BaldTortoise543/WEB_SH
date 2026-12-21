"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DownloadFileButton({
  bucket,
  fileId,
  fileName,
}: {
  bucket: "assignment-files" | "submission-files";
  fileId: string;
  fileName: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDownload() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/files/signed-url?bucket=${encodeURIComponent(bucket)}&id=${encodeURIComponent(fileId)}`
      );
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(data.error ?? "Không thể tải tệp.");
        return;
      }
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch {
      setError("Lỗi kết nối khi lấy liên kết tải tệp.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={loading}
        onClick={handleDownload}
      >
        <Download className="h-3.5 w-3.5" />
        <span className="truncate max-w-[200px]">
          {loading ? "Đang tạo liên kết..." : fileName}
        </span>
      </Button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
