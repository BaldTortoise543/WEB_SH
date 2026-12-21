import { NextResponse } from "next/server";
import { createClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();

  if (!isSupabaseConfiguredServer()) {
    return NextResponse.json(
      {
        status: "degraded",
        app: "ok",
        database: "unconfigured",
        timestamp,
      },
      { status: 503 }
    );
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("profiles")
      .select("id", { head: true, count: "exact" })
      .limit(1);

    // RLS may return empty count without error or permission error if unauthenticated;
    // a network/connection failure produces a distinct error status.
    const isDbReachable = !error || error.code === "PGRST301" || error.code === "42501";

    return NextResponse.json(
      {
        status: isDbReachable ? "ok" : "degraded",
        app: "ok",
        database: isDbReachable ? "connected" : "unreachable",
        timestamp,
      },
      { status: isDbReachable ? 200 : 503 }
    );
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        app: "ok",
        database: "error",
        timestamp,
      },
      { status: 503 }
    );
  }
}
