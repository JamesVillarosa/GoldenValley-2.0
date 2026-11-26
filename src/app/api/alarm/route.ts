import { db } from "@/lib/supabase/server";

// The Android app asks this every few seconds while it rings; it carries the
// PIN session cookie, so the proxy guards it like any page.
export async function GET() {
  const supabase = await db();
  const { data, error } = await supabase.rpc("alarm_due");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ alarm: data }, { headers: { "Cache-Control": "no-store" } });
}
