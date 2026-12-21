import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".xlsx",
  ".pptx",
  ".png",
  ".jpg",
  ".jpeg",
  ".txt",
  ".zip",
] as const;

export const BLOCKED_EXTENSIONS = [
  ".html",
  ".htm",
  ".svg",
  ".js",
  ".mjs",
  ".cjs",
  ".exe",
  ".sh",
  ".bat",
  ".cmd",
  ".ps1",
  ".php",
  ".jsp",
  ".py",
  ".rb",
  ".dll",
] as const;

export const EXTENSION_MIME_MAP: Record<(typeof ALLOWED_EXTENSIONS)[number], string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".txt": "text/plain",
  ".zip": "application/zip",
};

export interface ValidatedFileResult {
  buffer: Buffer;
  originalName: string;
  extension: (typeof ALLOWED_EXTENSIONS)[number];
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  storageFileName: string;
}

function getSafeExtension(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? "";
  const lastDot = base.lastIndexOf(".");
  if (lastDot <= 0) return "";
  return base.slice(lastDot).toLowerCase();
}

export function sanitizeOriginalName(filename: string): string {
  const base = (filename.split(/[/\\]/).pop() ?? "file")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  return base.slice(0, 180) || "file";
}

function startsWithBytes(buffer: Buffer, signature: number[]): boolean {
  if (buffer.length < signature.length) return false;
  return signature.every((byte, idx) => buffer[idx] === byte);
}

function hasValidMagicBytes(
  buffer: Buffer,
  ext: (typeof ALLOWED_EXTENSIONS)[number]
): boolean {
  switch (ext) {
    case ".pdf":
      // %PDF-
      return startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d]);
    case ".png":
      // 89 50 4E 47 0D 0A 1A 0A
      return startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case ".jpg":
    case ".jpeg":
      // FF D8 FF
      return startsWithBytes(buffer, [0xff, 0xd8, 0xff]);
    case ".zip":
    case ".docx":
    case ".xlsx":
    case ".pptx":
      // PK header (local file header, empty archive, or spanned archive)
      return (
        startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x07, 0x08])
      );
    case ".txt": {
      // Reject null bytes (binary) and obvious HTML/SVG/script payloads disguised as .txt
      const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
      if (sample.includes(0x00)) return false;
      const textStart = sample.toString("utf8").trimStart().toLowerCase();
      if (
        textStart.startsWith("<!doctype html") ||
        textStart.startsWith("<html") ||
        textStart.startsWith("<svg") ||
        textStart.startsWith("<script")
      ) {
        return false;
      }
      return true;
    }
  }
}

export function computeSha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

/**
 * Strictly validates an uploaded File (size, blocked/allowed extensions, magic bytes),
 * computes SHA-256, and assigns a random UUID filename for safe storage.
 */
export async function validateUploadFile(file: File): Promise<ValidatedFileResult> {
  if (!file || file.size <= 0) {
    throw new Error("Tệp tải lên rỗng hoặc không hợp lệ.");
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("Dung lượng tệp vượt quá giới hạn 10MB.");
  }

  const originalName = sanitizeOriginalName(file.name);
  const ext = getSafeExtension(originalName);

  if (BLOCKED_EXTENSIONS.includes(ext as (typeof BLOCKED_EXTENSIONS)[number])) {
    throw new Error(`Định dạng tệp "${ext}" bị chặn vì lý do bảo mật.`);
  }

  if (!ALLOWED_EXTENSIONS.includes(ext as (typeof ALLOWED_EXTENSIONS)[number])) {
    throw new Error(
      `Định dạng tệp không được hỗ trợ. Chỉ chấp nhận: ${ALLOWED_EXTENSIONS.join(", ")}.`
    );
  }

  const allowedExt = ext as (typeof ALLOWED_EXTENSIONS)[number];
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (!hasValidMagicBytes(buffer, allowedExt)) {
    throw new Error(
      "Nội dung tệp không khớp với định dạng khai báo (kiểm tra magic bytes thất bại)."
    );
  }

  const checksumSha256 = computeSha256(buffer);
  const storageFileName = `${randomUUID()}${allowedExt}`;

  return {
    buffer,
    originalName,
    extension: allowedExt,
    mimeType: EXTENSION_MIME_MAP[allowedExt],
    sizeBytes: buffer.byteLength,
    checksumSha256,
    storageFileName,
  };
}

export function buildAssignmentStoragePath(
  classId: string,
  assignmentId: string,
  storageFileName: string
): string {
  return `${classId}/${assignmentId}/${storageFileName}`;
}

export function buildSubmissionStoragePath(
  classId: string,
  assignmentId: string,
  studentId: string,
  storageFileName: string
): string {
  return `${classId}/${assignmentId}/${studentId}/${storageFileName}`;
}

/**
 * Generates a short-lived signed URL (clamped between 5 and 10 minutes).
 */
export async function createShortLivedSignedUrl(
  supabase: SupabaseClient,
  bucket: "assignment-files" | "submission-files",
  storagePath: string,
  expiresInSeconds = 300
): Promise<string> {
  const safeTtl = Math.min(Math.max(Math.round(expiresInSeconds), 300), 600);
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(storagePath, safeTtl);

  if (error || !data?.signedUrl) {
    throw new Error("Không thể tạo liên kết tải tệp tạm thời.");
  }

  return data.signedUrl;
}

export interface MalwareScanResult {
  status: "pending" | "clean" | "flagged" | "error";
  engine: "local-signature" | "virustotal";
  reason?: string;
}

const EICAR_SIGNATURE = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

function hasDangerousEmbeddedPattern(buffer: Buffer): string | null {
  const head = buffer.subarray(0, Math.min(buffer.length, 8192));

  // PE/MZ executable or ELF binary embedded inside a file
  if (startsWithBytes(head, [0x4d, 0x5a])) {
    return "executable_pe_signature_detected";
  }
  if (startsWithBytes(head, [0x7f, 0x45, 0x4c, 0x46])) {
    return "executable_elf_signature_detected";
  }

  // Standard antivirus test pattern (EICAR)
  const textSample = head.toString("latin1");
  if (textSample.includes(EICAR_SIGNATURE)) {
    return "eicar_test_signature_detected";
  }

  return null;
}

/**
 * Scans file content for basic dangerous signatures and optionally queries
 * VirusTotal v3 API by SHA-256 hash when VIRUSTOTAL_API_KEY is configured.
 */
export async function scanFileForMalware(
  buffer: Buffer,
  sha256: string,
  options?: { fetchImpl?: typeof fetch }
): Promise<MalwareScanResult> {
  const localHit = hasDangerousEmbeddedPattern(buffer);
  if (localHit) {
    return {
      status: "flagged",
      engine: "local-signature",
      reason: localHit,
    };
  }

  const vtApiKey = process.env.VIRUSTOTAL_API_KEY;
  if (!vtApiKey || vtApiKey.includes("your-virustotal-api-key")) {
    return {
      status: "clean",
      engine: "local-signature",
    };
  }

  const fetchFn = options?.fetchImpl ?? fetch;
  try {
    const res = await fetchFn(
      `https://www.virustotal.com/api/v3/files/${encodeURIComponent(sha256)}`,
      {
        headers: {
          "x-apikey": vtApiKey,
        },
      }
    );

    if (res.status === 404) {
      // Hash not yet known by VirusTotal; keep pending for async re-scan.
      return { status: "pending", engine: "virustotal", reason: "hash_unknown" };
    }

    if (!res.ok) {
      return { status: "error", engine: "virustotal", reason: `http_${res.status}` };
    }

    const data = (await res.json()) as {
      data?: {
        attributes?: {
          last_analysis_stats?: {
            malicious?: number;
            suspicious?: number;
          };
        };
      };
    };

    const stats = data.data?.attributes?.last_analysis_stats;
    const malicious = stats?.malicious ?? 0;
    const suspicious = stats?.suspicious ?? 0;

    if (malicious > 0 || suspicious > 1) {
      return {
        status: "flagged",
        engine: "virustotal",
        reason: `malicious=${malicious},suspicious=${suspicious}`,
      };
    }

    return { status: "clean", engine: "virustotal" };
  } catch {
    return { status: "error", engine: "virustotal", reason: "network_error" };
  }
}
