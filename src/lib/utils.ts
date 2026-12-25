import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTimeVi(value: string | null | undefined): string {
  if (!value) return "Không giới hạn";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Không hợp lệ";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Escapes CSV cells and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildGradesCsv(
  rows: Array<{
    studentName: string;
    status: string;
    score: number | null;
    maxScore: number;
    submittedAt: string | null;
    feedback: string;
  }>
): string {
  const header = [
    "Học sinh",
    "Trạng thái",
    "Điểm",
    "Điểm tối đa",
    "Thời gian nộp",
    "Nhận xét",
  ]
    .map(sanitizeCsvCell)
    .join(",");

  const body = rows.map((row) =>
    [
      row.studentName,
      row.status,
      row.score === null ? "" : row.score,
      row.maxScore,
      row.submittedAt ? formatDateTimeVi(row.submittedAt) : "",
      row.feedback,
    ]
      .map(sanitizeCsvCell)
      .join(",")
  );

  // UTF-8 BOM ensures Excel opens Vietnamese characters cleanly.
  return `\uFEFF${[header, ...body].join("\r\n")}`;
}
