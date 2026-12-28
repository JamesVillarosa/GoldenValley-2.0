import { manilaToday } from "@/lib/dates";
import { db } from "@/lib/supabase/server";

// The Android app asks this every few seconds while it rings; it carries the
// PIN session cookie, so the proxy guards it like any page.
export async function GET() {
  const supabase = await db();
  const [alarm, holidays] = await Promise.all([
    supabase.rpc("alarm_due"),
    supabase.from("holidays").select("day").gte("day", manilaToday()).order("day"),
  ]);
  const error = alarm.error ?? holidays.error;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  // The phone saves the holidays so it stays quiet on them even with no signal.
  return Response.json(
    { alarm: alarm.data, holidays: (holidays.data ?? []).map((h) => h.day) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
