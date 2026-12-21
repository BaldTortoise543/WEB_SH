import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/lib/types/database";
import type { SupabaseClient, User } from "@supabase/supabase-js";

export class AuthError extends Error {
  readonly status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

export interface AuthenticatedContext {
  supabase: SupabaseClient;
  user: User;
  profile: Profile;
}

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "teacher":
      return "/teacher";
    case "student":
      return "/student";
  }
}

/**
 * Validates the active Supabase session using getUser() (server-verified),
 * loads the user's profile, and rejects locked accounts.
 * Use `mode: "redirect"` in Server Components and `mode: "throw"` in Route Handlers / Server Actions.
 */
export async function requireAuth(options?: {
  mode?: "redirect" | "throw";
  redirectTo?: string;
}): Promise<AuthenticatedContext> {
  const mode = options?.mode ?? "redirect";
  const redirectTo = options?.redirectTo ?? "/login";
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    if (mode === "throw") {
      throw new AuthError("Bạn cần đăng nhập để thực hiện thao tác này.", 401);
    }
    redirect(redirectTo);
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, role, avatar_url, status, created_at")
    .eq("id", user.id)
    .single<Profile>();

  if (profileError || !profile) {
    if (mode === "throw") {
      throw new AuthError("Không tìm thấy hồ sơ người dùng.", 403);
    }
    redirect("/login?error=missing_profile");
  }

  if (profile.status !== "active") {
    if (mode === "throw") {
      throw new AuthError("Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.", 403);
    }
    redirect("/login?error=account_locked");
  }

  return { supabase, user, profile };
}

/**
 * Enforces that the authenticated user has one of the allowed roles.
 */
export async function requireRole(
  allowedRoles: UserRole[],
  options?: { mode?: "redirect" | "throw" }
): Promise<AuthenticatedContext> {
  const ctx = await requireAuth(options);

  if (!allowedRoles.includes(ctx.profile.role)) {
    if (options?.mode === "throw") {
      throw new AuthError("Bạn không có quyền truy cập tài nguyên này.", 403);
    }
    redirect(getRoleHomePath(ctx.profile.role));
  }

  return ctx;
}

/**
 * Verifies the user is an active admin or assigned as a teacher of the given class (IDOR defense).
 */
export async function requireClassTeacherOrAdmin(
  ctx: AuthenticatedContext,
  classId: string
): Promise<void> {
  if (ctx.profile.role === "admin") return;

  const { data, error } = await ctx.supabase
    .from("class_members")
    .select("member_role")
    .eq("class_id", classId)
    .eq("user_id", ctx.user.id)
    .eq("member_role", "teacher")
    .maybeSingle();

  if (error || !data) {
    throw new AuthError("Bạn không phải giáo viên phụ trách lớp học này.", 403);
  }
}

/**
 * Verifies the user is an active admin or enrolled as a student of the given class (IDOR defense).
 */
export async function requireClassStudentOrAdmin(
  ctx: AuthenticatedContext,
  classId: string
): Promise<void> {
  if (ctx.profile.role === "admin") return;

  const { data, error } = await ctx.supabase
    .from("class_members")
    .select("member_role")
    .eq("class_id", classId)
    .eq("user_id", ctx.user.id)
    .eq("member_role", "student")
    .maybeSingle();

  if (error || !data) {
    throw new AuthError("Bạn không thuộc danh sách học sinh của lớp học này.", 403);
  }
}
