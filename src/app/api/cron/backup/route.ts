import { put } from "@vercel/blob";
import { manilaToday } from "@/lib/dates";
import { sendToAll } from "@/lib/push";
import { createServiceClient } from "@/lib/supabase/server";

export const maxDuration = 60;

// Supabase Free turns the database read-only at 500 MB.
const WARN_MB = 300;

// Runs once a day from Vercel Cron (see vercel.json): copies every table to a
// private Vercel Blob store and warns every phone if that fails or the
// database is getting full.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabase = createServiceClient();
  const [size, dump] = await Promise.all([supabase.rpc("db_size_mb"), supabase.rpc("backup_dump")]);

  const today = manilaToday();
  let failed = dump.error?.message ?? size.error?.message;
  if (!dump.error) {
    try {
      // One file per day of the month, overwritten the next month: 31 days kept.
      await put(`backups/day-${today.slice(8)}.json`, JSON.stringify({ day: today, tables: dump.data }), {
        access: "private",
        allowOverwrite: true,
        cacheControlMaxAge: 60,
        contentType: "application/json",
      });
    } catch (err) {
      failed = err instanceof Error ? err.message : String(err);
    }
  }

  const warnings = [
    size.data >= WARN_MB && `Database is ${size.data} MB of 500 MB. Clean it before it stops working.`,
    failed && "Today's backup did not finish.",
  ].filter(Boolean);
  if (warnings.length) {
    await sendToAll(supabase, JSON.stringify({ title: "Golden Valley needs attention", body: warnings.join(" "), url: "/settings" }));
  }
  if (failed) console.error("backup failed:", failed);
  return Response.json({ sizeMb: size.data, failed: failed ?? null }, { status: failed ? 500 : 200 });
}
