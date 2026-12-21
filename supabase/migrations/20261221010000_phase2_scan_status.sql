-- ============================================================================
-- PHASE 2: Allow 'flagged' malware scan status in submission_files
-- ============================================================================

ALTER TABLE public.submission_files
  DROP CONSTRAINT IF EXISTS submission_files_scan_status_check;

ALTER TABLE public.submission_files
  ADD CONSTRAINT submission_files_scan_status_check
  CHECK (scan_status IN ('pending', 'clean', 'flagged', 'quarantined', 'error'));
