export type UserRole = "admin" | "teacher" | "student";
export type UserStatus = "active" | "locked";
export type MemberRole = "teacher" | "student";
export type AssignmentType = "quiz" | "file" | "text";
export type AssignmentStatus = "draft" | "published";
export type SubmissionStatus =
  | "draft"
  | "submitted"
  | "late"
  | "graded"
  | "returned";
export type ScanStatus =
  | "pending"
  | "clean"
  | "flagged"
  | "quarantined"
  | "error";

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  avatar_url: string | null;
  status: UserStatus;
  created_at: string;
}

export interface ClassRecord {
  id: string;
  name: string;
  description: string;
  created_by: string;
  is_active: boolean;
  created_at: string;
}

export interface ClassMember {
  class_id: string;
  user_id: string;
  member_role: MemberRole;
  joined_at: string;
  profiles?: Pick<Profile, "id" | "full_name" | "role" | "status">;
}

export interface Assignment {
  id: string;
  class_id: string;
  created_by: string;
  title: string;
  instructions: string;
  type: AssignmentType;
  due_at: string | null;
  max_score: number;
  allow_late: boolean;
  status: AssignmentStatus;
  created_at: string;
}

export interface AssignmentFile {
  id: string;
  assignment_id: string;
  storage_path: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  checksum_sha256: string;
  created_at: string;
}

export interface Submission {
  id: string;
  assignment_id: string;
  student_id: string;
  status: SubmissionStatus;
  text_answer: string;
  score: number | null;
  feedback: string;
  submitted_at: string | null;
  graded_at: string | null;
  graded_by: string | null;
  attempt_count: number;
  created_at: string;
  updated_at: string;
}

export interface SubmissionFile {
  id: string;
  submission_id: string;
  storage_path: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  checksum_sha256: string;
  scan_status: ScanStatus;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  target_table: string;
  target_id: string | null;
  metadata_json: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}
