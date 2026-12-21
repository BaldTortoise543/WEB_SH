import type { SupabaseClient } from "@supabase/supabase-js";
import { logger, sanitizeLogData } from "@/lib/logger";

export interface AuditEntryInput {
  actorId: string;
  action: string;
  targetTable: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

/**
 * Server-only audit log recorder. Masks sensitive fields before persisting
 * and logs structured errors without interrupting main business flows.
 */
export async function recordAuditLog(
  supabase: SupabaseClient,
  entry: AuditEntryInput
): Promise<void> {
  const safeMetadata = (sanitizeLogData(entry.metadata ?? {}) ?? {}) as Record<
    string,
    unknown
  >;

  try {
    const { error } = await supabase.from("audit_logs").insert({
      actor_id: entry.actorId,
      action: entry.action,
      target_table: entry.targetTable,
      target_id: entry.targetId ?? null,
      metadata_json: safeMetadata,
      ip_address: entry.ipAddress ?? null,
    });

    if (error) {
      logger.warn("audit_log.insert_failed", {
        action: entry.action,
        targetTable: entry.targetTable,
        code: error.code,
      });
    }
  } catch {
    logger.warn("audit_log.insert_exception", {
      action: entry.action,
      targetTable: entry.targetTable,
    });
  }
}
