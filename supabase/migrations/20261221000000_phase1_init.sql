-- ============================================================================
-- PHASE 1: LMS Database Schema, Triggers, RLS Policies & Private Storage
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

-- 1.1 profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('admin', 'teacher', 'student')),
  avatar_url text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'locked')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.2 classes
CREATE TABLE IF NOT EXISTS public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.3 class_members
CREATE TABLE IF NOT EXISTS public.class_members (
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_role text NOT NULL CHECK (member_role IN ('teacher', 'student')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, user_id)
);

-- 1.4 assignments
CREATE TABLE IF NOT EXISTS public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  instructions text NOT NULL DEFAULT '',
  type text NOT NULL CHECK (type IN ('quiz', 'file', 'text')),
  due_at timestamptz,
  max_score numeric(6,2) NOT NULL DEFAULT 10.00 CHECK (max_score > 0),
  allow_late boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.5 assignment_files
CREATE TABLE IF NOT EXISTS public.assignment_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  original_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  checksum_sha256 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.6 submissions
CREATE TABLE IF NOT EXISTS public.submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'late', 'graded', 'returned')),
  text_answer text NOT NULL DEFAULT '',
  score numeric(6,2) CHECK (score IS NULL OR score >= 0),
  feedback text NOT NULL DEFAULT '',
  submitted_at timestamptz,
  graded_at timestamptz,
  graded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (assignment_id, student_id)
);

-- 1.7 submission_files
CREATE TABLE IF NOT EXISTS public.submission_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.submissions(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  original_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  checksum_sha256 text NOT NULL,
  scan_status text NOT NULL DEFAULT 'pending' CHECK (scan_status IN ('pending', 'clean', 'quarantined', 'error')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.8 audit_logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_table text NOT NULL,
  target_id text,
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_class_members_user ON public.class_members(user_id);
CREATE INDEX IF NOT EXISTS idx_assignments_class ON public.assignments(class_id);
CREATE INDEX IF NOT EXISTS idx_assignments_status ON public.assignments(status);
CREATE INDEX IF NOT EXISTS idx_assignment_files_assignment ON public.assignment_files(assignment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_assignment ON public.submissions(assignment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student ON public.submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_submission_files_submission ON public.submission_files(submission_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. Triggers (Auto-profile creation & anti privilege escalation)
-- ----------------------------------------------------------------------------

-- Auto create profile with role = 'student' ONLY (never trust client metadata for role)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role, status)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(COALESCE(NEW.email, ''), '@', 1)),
    'student',
    'active'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Keep updated_at fresh on submissions
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_submissions_updated_at ON public.submissions;
CREATE TRIGGER trg_submissions_updated_at
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Prevent non-admin users from changing their own role or status
CREATE OR REPLACE FUNCTION public.prevent_profile_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND status = 'active'
  ) INTO v_is_admin;

  -- Allow service_role (auth.uid() is NULL) or active admin
  IF auth.uid() IS NOT NULL AND NOT v_is_admin THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Không có quyền thay đổi vai trò tài khoản.';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Không có quyền thay đổi trạng thái tài khoản.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_escalation();

-- ----------------------------------------------------------------------------
-- 3. Security Definer Helper Functions (avoid RLS recursion)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_teacher_of_class(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_members cm
    JOIN public.profiles p ON p.id = cm.user_id
    WHERE cm.class_id = p_class_id
      AND cm.user_id = auth.uid()
      AND cm.member_role = 'teacher'
      AND p.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_student_of_class(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_members cm
    JOIN public.profiles p ON p.id = cm.user_id
    WHERE cm.class_id = p_class_id
      AND cm.user_id = auth.uid()
      AND cm.member_role = 'student'
      AND p.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_member_of_class(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_members cm
    JOIN public.profiles p ON p.id = cm.user_id
    WHERE cm.class_id = p_class_id
      AND cm.user_id = auth.uid()
      AND p.status = 'active'
  );
$$;

-- Helper to safely parse UUID from storage object path segment
CREATE OR REPLACE FUNCTION public.safe_uuid(p_text text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN p_text::uuid;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Enable Row Level Security on ALL 8 tables
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submission_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 5. RLS Policies
-- ----------------------------------------------------------------------------

-- 5.1 profiles
CREATE POLICY "profiles_select_self_or_admin_or_classmate"
  ON public.profiles FOR SELECT
  USING (
    id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.class_members my_cm
      JOIN public.class_members their_cm ON their_cm.class_id = my_cm.class_id
      WHERE my_cm.user_id = auth.uid()
        AND my_cm.member_role = 'teacher'
        AND their_cm.user_id = profiles.id
        AND public.is_active_user()
    )
  );

CREATE POLICY "profiles_update_self"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid() AND public.is_active_user())
  WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_admin_all"
  ON public.profiles FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5.2 classes
CREATE POLICY "classes_select_admin_or_member"
  ON public.classes FOR SELECT
  USING (public.is_admin() OR public.is_member_of_class(id));

CREATE POLICY "classes_admin_insert"
  ON public.classes FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "classes_admin_update"
  ON public.classes FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "classes_admin_delete"
  ON public.classes FOR DELETE
  USING (public.is_admin());

-- 5.3 class_members
CREATE POLICY "class_members_select_admin_or_member"
  ON public.class_members FOR SELECT
  USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR public.is_teacher_of_class(class_id)
  );

CREATE POLICY "class_members_admin_insert"
  ON public.class_members FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "class_members_admin_update"
  ON public.class_members FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "class_members_admin_delete"
  ON public.class_members FOR DELETE
  USING (public.is_admin());

-- 5.4 assignments
CREATE POLICY "assignments_select_by_role"
  ON public.assignments FOR SELECT
  USING (
    public.is_admin()
    OR public.is_teacher_of_class(class_id)
    OR (public.is_student_of_class(class_id) AND status = 'published')
  );

CREATE POLICY "assignments_insert_admin_or_teacher"
  ON public.assignments FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (public.is_teacher_of_class(class_id) AND created_by = auth.uid())
  );

CREATE POLICY "assignments_update_admin_or_teacher"
  ON public.assignments FOR UPDATE
  USING (public.is_admin() OR public.is_teacher_of_class(class_id))
  WITH CHECK (public.is_admin() OR public.is_teacher_of_class(class_id));

CREATE POLICY "assignments_delete_admin_or_teacher"
  ON public.assignments FOR DELETE
  USING (public.is_admin() OR public.is_teacher_of_class(class_id));

-- 5.5 assignment_files
CREATE POLICY "assignment_files_select_by_role"
  ON public.assignment_files FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = assignment_files.assignment_id
        AND (
          public.is_admin()
          OR public.is_teacher_of_class(a.class_id)
          OR (public.is_student_of_class(a.class_id) AND a.status = 'published')
        )
    )
  );

CREATE POLICY "assignment_files_insert_admin_or_teacher"
  ON public.assignment_files FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = assignment_files.assignment_id
        AND (public.is_admin() OR public.is_teacher_of_class(a.class_id))
    )
  );

CREATE POLICY "assignment_files_delete_admin_or_teacher"
  ON public.assignment_files FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = assignment_files.assignment_id
        AND (public.is_admin() OR public.is_teacher_of_class(a.class_id))
    )
  );

-- 5.6 submissions
CREATE POLICY "submissions_select_by_role"
  ON public.submissions FOR SELECT
  USING (
    public.is_admin()
    OR (student_id = auth.uid() AND public.is_active_user())
    OR EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = submissions.assignment_id
        AND public.is_teacher_of_class(a.class_id)
    )
  );

CREATE POLICY "submissions_insert_student_own"
  ON public.submissions FOR INSERT
  WITH CHECK (
    student_id = auth.uid()
    AND status IN ('draft', 'submitted', 'late')
    AND score IS NULL
    AND graded_by IS NULL
    AND graded_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = submissions.assignment_id
        AND a.status = 'published'
        AND public.is_student_of_class(a.class_id)
    )
  );

CREATE POLICY "submissions_update_student_own_ungraded"
  ON public.submissions FOR UPDATE
  USING (
    student_id = auth.uid()
    AND public.is_active_user()
    AND status IN ('draft', 'submitted', 'late', 'returned')
    AND graded_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = submissions.assignment_id
        AND a.status = 'published'
        AND public.is_student_of_class(a.class_id)
    )
  )
  WITH CHECK (
    student_id = auth.uid()
    AND status IN ('draft', 'submitted', 'late')
    AND score IS NULL
    AND graded_by IS NULL
    AND graded_at IS NULL
  );

CREATE POLICY "submissions_update_teacher_or_admin"
  ON public.submissions FOR UPDATE
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = submissions.assignment_id
        AND public.is_teacher_of_class(a.class_id)
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = submissions.assignment_id
        AND public.is_teacher_of_class(a.class_id)
    )
  );

-- 5.7 submission_files
CREATE POLICY "submission_files_select_by_role"
  ON public.submission_files FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.submissions s
      JOIN public.assignments a ON a.id = s.assignment_id
      WHERE s.id = submission_files.submission_id
        AND (
          public.is_admin()
          OR (s.student_id = auth.uid() AND public.is_active_user())
          OR public.is_teacher_of_class(a.class_id)
        )
    )
  );

CREATE POLICY "submission_files_insert_student_own_ungraded"
  ON public.submission_files FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.submissions s
      JOIN public.assignments a ON a.id = s.assignment_id
      WHERE s.id = submission_files.submission_id
        AND s.student_id = auth.uid()
        AND s.status IN ('draft', 'submitted', 'late', 'returned')
        AND s.graded_at IS NULL
        AND a.status = 'published'
        AND public.is_student_of_class(a.class_id)
    )
  );

CREATE POLICY "submission_files_delete_student_own_ungraded"
  ON public.submission_files FOR DELETE
  USING (
    EXISTS (
      SELECT 1
      FROM public.submissions s
      WHERE s.id = submission_files.submission_id
        AND s.student_id = auth.uid()
        AND s.status IN ('draft', 'submitted', 'late', 'returned')
        AND s.graded_at IS NULL
        AND public.is_active_user()
    )
  );

-- 5.8 audit_logs
CREATE POLICY "audit_logs_admin_select"
  ON public.audit_logs FOR SELECT
  USING (public.is_admin());

CREATE POLICY "audit_logs_insert_authenticated"
  ON public.audit_logs FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (actor_id = auth.uid() OR public.is_admin())
  );

-- ----------------------------------------------------------------------------
-- 6. Private Storage Buckets & Storage RLS Policies
-- ----------------------------------------------------------------------------
-- Path conventions:
--   assignment-files:  {class_id}/{assignment_id}/{uuid}.{ext}
--   submission-files:  {class_id}/{assignment_id}/{student_id}/{uuid}.{ext}

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'assignment-files',
    'assignment-files',
    false,
    10485760,
    ARRAY[
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png',
      'image/jpeg',
      'text/plain',
      'application/zip'
    ]
  ),
  (
    'submission-files',
    'submission-files',
    false,
    10485760,
    ARRAY[
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png',
      'image/jpeg',
      'text/plain',
      'application/zip'
    ]
  )
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- assignment-files policies
CREATE POLICY "assignment_files_storage_select"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'assignment-files'
    AND (
      public.is_admin()
      OR public.is_teacher_of_class(public.safe_uuid((storage.foldername(name))[1]))
      OR (
        public.is_student_of_class(public.safe_uuid((storage.foldername(name))[1]))
        AND EXISTS (
          SELECT 1 FROM public.assignments a
          WHERE a.id = public.safe_uuid((storage.foldername(name))[2])
            AND a.status = 'published'
        )
      )
    )
  );

CREATE POLICY "assignment_files_storage_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'assignment-files'
    AND (
      public.is_admin()
      OR public.is_teacher_of_class(public.safe_uuid((storage.foldername(name))[1]))
    )
  );

CREATE POLICY "assignment_files_storage_delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'assignment-files'
    AND (
      public.is_admin()
      OR public.is_teacher_of_class(public.safe_uuid((storage.foldername(name))[1]))
    )
  );

-- submission-files policies
CREATE POLICY "submission_files_storage_select"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'submission-files'
    AND (
      public.is_admin()
      OR public.is_teacher_of_class(public.safe_uuid((storage.foldername(name))[1]))
      OR (
        public.safe_uuid((storage.foldername(name))[3]) = auth.uid()
        AND public.is_active_user()
      )
    )
  );

CREATE POLICY "submission_files_storage_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'submission-files'
    AND public.safe_uuid((storage.foldername(name))[3]) = auth.uid()
    AND public.is_student_of_class(public.safe_uuid((storage.foldername(name))[1]))
    AND EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = public.safe_uuid((storage.foldername(name))[2])
        AND a.status = 'published'
    )
  );

CREATE POLICY "submission_files_storage_delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'submission-files'
    AND (
      public.is_admin()
      OR (
        public.safe_uuid((storage.foldername(name))[3]) = auth.uid()
        AND public.is_active_user()
        AND NOT EXISTS (
          SELECT 1 FROM public.submissions s
          WHERE s.assignment_id = public.safe_uuid((storage.foldername(name))[2])
            AND s.student_id = auth.uid()
            AND s.graded_at IS NOT NULL
        )
      )
    )
  );
