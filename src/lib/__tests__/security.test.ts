import { describe, expect, it, vi, afterEach } from "vitest";
import {
  AuthError,
  getRoleHomePath,
  requireClassStudentOrAdmin,
  requireClassTeacherOrAdmin,
  type AuthenticatedContext,
} from "@/lib/security/auth-guard";
import {
  MAX_FILE_SIZE_BYTES,
  sanitizeOriginalName,
  scanFileForMalware,
  validateUploadFile,
} from "@/lib/security/file-upload";
import {
  buildRateLimitKey,
  checkRateLimit,
  createRateLimitResponse,
} from "@/lib/security/rate-limit";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import {
  buildGradedSubmissionEmail,
  buildNewAssignmentEmail,
  buildSubmissionConfirmationEmail,
  escapeHtml,
} from "@/lib/email/send-email";
import { sanitizeLogData } from "@/lib/logger";
import { buildGradesCsv, sanitizeCsvCell } from "@/lib/utils";
import {
  gradeSubmissionSchema,
  updateUserAccountSchema,
} from "@/lib/validation/schemas";

function mockCtx(
  role: "admin" | "teacher" | "student",
  memberRow: { member_role: string } | null
): AuthenticatedContext {
  const maybeSingle = vi.fn().mockResolvedValue({ data: memberRow, error: null });
  const eq3 = vi.fn().mockReturnValue({ maybeSingle });
  const eq2 = vi.fn().mockReturnValue({ eq: eq3 });
  const eq1 = vi.fn().mockReturnValue({ eq: eq2 });
  const select = vi.fn().mockReturnValue({ eq: eq1 });
  const from = vi.fn().mockReturnValue({ select });

  return {
    supabase: { from } as unknown as AuthenticatedContext["supabase"],
    user: { id: "user-123" } as AuthenticatedContext["user"],
    profile: {
      id: "user-123",
      full_name: "Test User",
      role,
      avatar_url: null,
      status: "active",
      created_at: new Date().toISOString(),
    },
  };
}

describe("RBAC & Ownership Guards", () => {
  it("maps each role to its proper home route", () => {
    expect(getRoleHomePath("admin")).toBe("/admin");
    expect(getRoleHomePath("teacher")).toBe("/teacher");
    expect(getRoleHomePath("student")).toBe("/student");
  });

  it("allows admin to access any class teacher or student route", async () => {
    const adminCtx = mockCtx("admin", null);
    await expect(
      requireClassTeacherOrAdmin(adminCtx, "class-1")
    ).resolves.toBeUndefined();
    await expect(
      requireClassStudentOrAdmin(adminCtx, "class-1")
    ).resolves.toBeUndefined();
  });

  it("allows assigned teacher and blocks unassigned teacher", async () => {
    const assigned = mockCtx("teacher", { member_role: "teacher" });
    await expect(
      requireClassTeacherOrAdmin(assigned, "class-1")
    ).resolves.toBeUndefined();

    const unassigned = mockCtx("teacher", null);
    await expect(
      requireClassTeacherOrAdmin(unassigned, "class-2")
    ).rejects.toThrow(AuthError);
  });

  it("allows enrolled student and blocks unenrolled student", async () => {
    const enrolled = mockCtx("student", { member_role: "student" });
    await expect(
      requireClassStudentOrAdmin(enrolled, "class-1")
    ).resolves.toBeUndefined();

    const unenrolled = mockCtx("student", null);
    await expect(
      requireClassStudentOrAdmin(unenrolled, "class-2")
    ).rejects.toThrow(AuthError);
  });
});

describe("File Upload Validation & Malware Scanner", () => {
  afterEach(() => {
    delete process.env.VIRUSTOTAL_API_KEY;
  });

  it("accepts a valid PDF with matching magic bytes and computes SHA-256 + UUID name", async () => {
    const pdfBytes = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n");
    const file = new File([pdfBytes], "baitap.pdf", { type: "application/pdf" });
    const res = await validateUploadFile(file);
    expect(res.extension).toBe(".pdf");
    expect(res.mimeType).toBe("application/pdf");
    expect(res.checksumSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(res.storageFileName).toMatch(/^[0-9a-f-]{36}\.pdf$/);
  });

  it("rejects a spoofed .pdf whose magic bytes do not match", async () => {
    const fakePdf = new File([Buffer.from("not a real pdf")], "fake.pdf", {
      type: "application/pdf",
    });
    await expect(validateUploadFile(fakePdf)).rejects.toThrow(/magic bytes/i);
  });

  it.each(["evil.html", "xss.svg", "run.exe", "script.sh", "payload.js"])(
    "blocks dangerous extension: %s",
    async (filename) => {
      const f = new File([Buffer.from("test")], filename, {
        type: "application/octet-stream",
      });
      await expect(validateUploadFile(f)).rejects.toThrow(/bị chặn/i);
    }
  );

  it("blocks files exceeding 10MB limit", async () => {
    const huge = new File(
      [new Uint8Array(MAX_FILE_SIZE_BYTES + 1)],
      "big.pdf",
      { type: "application/pdf" }
    );
    await expect(validateUploadFile(huge)).rejects.toThrow(/10MB/i);
  });

  it("sanitizes path traversal and control characters from filenames", () => {
    expect(sanitizeOriginalName("../../etc/passwd\u0000.txt")).toBe("passwd.txt");
    expect(sanitizeOriginalName("C:\\fakepath\\baitap.docx")).toBe("baitap.docx");
  });

  it("flags EICAR and PE executable signatures locally", async () => {
    const eicar = Buffer.from(
      "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
    );
    const eicarRes = await scanFileForMalware(eicar, "abc");
    expect(eicarRes.status).toBe("flagged");

    const peHeader = Buffer.from([0x4d, 0x5a, 0x90, 0x00]);
    const peRes = await scanFileForMalware(peHeader, "def");
    expect(peRes.status).toBe("flagged");
  });

  it("flags malicious hash reported by mocked VirusTotal API", async () => {
    process.env.VIRUSTOTAL_API_KEY = "vt-test-key-123";
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          attributes: {
            last_analysis_stats: { malicious: 3, suspicious: 0 },
          },
        },
      }),
    }) as unknown as typeof fetch;

    const res = await scanFileForMalware(Buffer.from("safe text"), "hash123", {
      fetchImpl: mockFetch,
    });
    expect(res.status).toBe("flagged");
    expect(res.engine).toBe("virustotal");
  });
});

describe("Cloudflare Turnstile Verification", () => {
  afterEach(() => {
    delete process.env.TURNSTILE_SECRET_KEY;
  });

  it("rejects missing token without calling remote endpoint", async () => {
    const mockFetch = vi.fn() as unknown as typeof fetch;
    const res = await verifyTurnstileToken({ token: "", fetchImpl: mockFetch });
    expect(res.success).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("accepts valid token from Cloudflare siteverify", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret-key";
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true }),
    }) as unknown as typeof fetch;

    const res = await verifyTurnstileToken({
      token: "valid-token",
      remoteIp: "1.2.3.4",
      fetchImpl: mockFetch,
    });
    expect(res.success).toBe(true);
  });

  it("rejects expired or invalid token", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret-key";
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: false,
        "error-codes": ["timeout-or-duplicate"],
      }),
    }) as unknown as typeof fetch;

    const res = await verifyTurnstileToken({
      token: "expired-token",
      fetchImpl: mockFetch,
    });
    expect(res.success).toBe(false);
    expect(res.errorCodes).toContain("timeout-or-duplicate");
  });
});

describe("Rate Limiting", () => {
  it("builds composite IP + UserID keys", () => {
    expect(buildRateLimitKey("1.2.3.4", "u-1")).toBe("1.2.3.4:u-1");
    expect(buildRateLimitKey("1.2.3.4")).toBe("1.2.3.4");
  });

  it("allows requests below limit and rejects with 429 + Retry-After when exceeded", async () => {
    const allowLimiter = {
      limit: vi.fn().mockResolvedValue({
        success: true,
        limit: 5,
        remaining: 4,
        reset: Date.now() + 30_000,
      }),
    };
    const okRes = await checkRateLimit({
      tier: "auth",
      ip: "1.2.3.4",
      limiterOverride: allowLimiter,
    });
    expect(okRes.allowed).toBe(true);

    const denyLimiter = {
      limit: vi.fn().mockResolvedValue({
        success: false,
        limit: 5,
        remaining: 0,
        reset: Date.now() + 45_000,
      }),
    };
    const blocked = await checkRateLimit({
      tier: "auth",
      ip: "1.2.3.4",
      limiterOverride: denyLimiter,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    const httpRes = createRateLimitResponse(blocked);
    expect(httpRes.status).toBe(429);
    expect(Number(httpRes.headers.get("Retry-After"))).toBeGreaterThan(0);
  });
});

describe("Email HTML Escaping & Logger Masking", () => {
  it("escapes XSS payloads in email templates and blocks javascript: URLs", () => {
    expect(escapeHtml(`<script>alert("xss")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"
    );

    const assignEmail = buildNewAssignmentEmail({
      className: `<b>10A1</b>`,
      assignmentTitle: `<img src=x onerror=alert(1)>`,
      dueAtText: "20/12/2026",
      assignmentUrl: "javascript:alert(1)",
    });
    expect(assignEmail.html).not.toContain("<script");
    expect(assignEmail.html).not.toContain("<img src=x");
    expect(assignEmail.html).not.toContain("javascript:");
    expect(assignEmail.html).toContain("&lt;img src=x onerror=alert(1)&gt;");

    const subEmail = buildSubmissionConfirmationEmail({
      assignmentTitle: "Toán <script>",
      submittedAtText: "10:00",
      statusLabel: "Đúng hạn",
      assignmentUrl: "https://example.com/student",
    });
    expect(subEmail.html).toContain("&lt;script&gt;");

    const gradedEmail = buildGradedSubmissionEmail({
      assignmentTitle: "Văn",
      scoreText: "9/10",
      feedback: `<script>steal()</script>`,
      assignmentUrl: "https://example.com/student",
    });
    expect(gradedEmail.html).not.toContain("<script>");
  });

  it("masks sensitive keys in structured logger", () => {
    const sanitized = sanitizeLogData({
      password: "super-secret-password",
      authorization: "Bearer abc",
      cookie: "sb-token=xyz",
      token: "tok_123",
      email: "student@example.com",
      action: "auth.login",
    }) as Record<string, unknown>;

    expect(sanitized.password).toBe("[REDACTED]");
    expect(sanitized.authorization).toBe("[REDACTED]");
    expect(sanitized.cookie).toBe("[REDACTED]");
    expect(sanitized.token).toBe("[REDACTED]");
    expect(sanitized.email).toBe("s***@example.com");
    expect(sanitized.action).toBe("auth.login");
  });
});

describe("Grading, Account & CSV Export Security", () => {
  it("neutralizes spreadsheet formula injection in CSV cells", () => {
    expect(sanitizeCsvCell("=CMD('calc')")).toBe(`"'=CMD('calc')"`);
    expect(sanitizeCsvCell("+1+1")).toBe(`"'+1+1"`);
    expect(sanitizeCsvCell("-2+3")).toBe(`"'-2+3"`);
    expect(sanitizeCsvCell("@SUM(A1)")).toBe(`"'@SUM(A1)"`);
    expect(sanitizeCsvCell('Nguyễn "An"')).toBe(`"Nguyễn ""An"""`);
  });

  it("builds UTF-8 BOM CSV for Vietnamese grade export", () => {
    const csv = buildGradesCsv([
      {
        studentName: "Trần Bình",
        status: "graded",
        score: 9.5,
        maxScore: 10,
        submittedAt: null,
        feedback: "Tốt",
      },
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Trần Bình");
    expect(csv).toContain("9.5");
  });

  it("validates gradeSubmissionSchema and updateUserAccountSchema", () => {
    const validGrade = gradeSubmissionSchema.safeParse({
      submissionId: "11111111-1111-4111-8111-111111111111",
      score: "8.5",
      feedback: "Bài làm tốt",
      decision: "graded",
    });
    expect(validGrade.success).toBe(true);

    const invalidGrade = gradeSubmissionSchema.safeParse({
      submissionId: "not-a-uuid",
      score: -1,
      decision: "graded",
    });
    expect(invalidGrade.success).toBe(false);

    const validAccount = updateUserAccountSchema.safeParse({
      userId: "11111111-1111-4111-8111-111111111111",
      role: "teacher",
      status: "locked",
    });
    expect(validAccount.success).toBe(true);
  });
});
