import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Email không hợp lệ."),
  password: z.string().min(6, "Mật khẩu phải có ít nhất 6 ký tự."),
});

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Họ và tên phải có ít nhất 2 ký tự.")
      .max(120, "Họ và tên tối đa 120 ký tự."),
    email: z.string().trim().email("Email không hợp lệ."),
    password: z
      .string()
      .min(8, "Mật khẩu phải có ít nhất 8 ký tự.")
      .max(128, "Mật khẩu tối đa 128 ký tự.")
      .regex(/[A-Z]/, "Mật khẩu cần ít nhất 1 chữ in hoa.")
      .regex(/[a-z]/, "Mật khẩu cần ít nhất 1 chữ thường.")
      .regex(/[0-9]/, "Mật khẩu cần ít nhất 1 chữ số."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp.",
    path: ["confirmPassword"],
  });

export const createClassSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tên lớp phải có ít nhất 2 ký tự.")
    .max(150, "Tên lớp tối đa 150 ký tự."),
  description: z.string().trim().max(1000, "Mô tả tối đa 1000 ký tự.").default(""),
});

export const assignMemberSchema = z.object({
  classId: z.string().uuid("Mã lớp học không hợp lệ."),
  userId: z.string().uuid("Mã người dùng không hợp lệ."),
  memberRole: z.enum(["teacher", "student"], {
    message: "Vai trò trong lớp không hợp lệ.",
  }),
});

export const createAssignmentSchema = z.object({
  classId: z.string().uuid("Mã lớp học không hợp lệ."),
  title: z
    .string()
    .trim()
    .min(2, "Tiêu đề bài tập phải có ít nhất 2 ký tự.")
    .max(200, "Tiêu đề bài tập tối đa 200 ký tự."),
  instructions: z.string().trim().max(5000, "Hướng dẫn tối đa 5000 ký tự.").default(""),
  type: z.enum(["quiz", "file", "text"], {
    message: "Loại bài tập không hợp lệ.",
  }),
  dueAt: z.string().optional().nullable(),
  maxScore: z.coerce
    .number()
    .positive("Điểm tối đa phải lớn hơn 0.")
    .max(1000, "Điểm tối đa không vượt quá 1000."),
  allowLate: z.boolean().default(false),
  status: z.enum(["draft", "published"]).default("published"),
});

export const submitAssignmentSchema = z.object({
  assignmentId: z.string().uuid("Mã bài tập không hợp lệ."),
  textAnswer: z.string().trim().max(10000, "Nội dung trả lời tối đa 10000 ký tự.").default(""),
  mode: z.enum(["draft", "submit"]).default("submit"),
});

export const gradeSubmissionSchema = z.object({
  submissionId: z.string().uuid("Mã bài nộp không hợp lệ."),
  score: z.coerce
    .number()
    .min(0, "Điểm không được nhỏ hơn 0.")
    .max(1000, "Điểm không vượt quá 1000."),
  feedback: z.string().trim().max(5000, "Nhận xét tối đa 5000 ký tự.").default(""),
  decision: z.enum(["graded", "returned"]).default("graded"),
});

export const updateUserAccountSchema = z.object({
  userId: z.string().uuid("Mã người dùng không hợp lệ."),
  role: z.enum(["admin", "teacher", "student"], {
    message: "Vai trò không hợp lệ.",
  }),
  status: z.enum(["active", "locked"], {
    message: "Trạng thái tài khoản không hợp lệ.",
  }),
});

export const totpCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Mã xác thực TOTP phải gồm đúng 6 chữ số."),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type CreateClassInput = z.infer<typeof createClassSchema>;
export type AssignMemberInput = z.infer<typeof assignMemberSchema>;
export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;
export type SubmitAssignmentInput = z.infer<typeof submitAssignmentSchema>;
