"use server";

import { revalidatePath } from "next/cache";
import { manilaToday } from "@/lib/dates";
import type { Today } from "@/lib/alarm";
import { safe } from "@/lib/result";
import { db } from "@/lib/supabase/server";

export interface UnpaidDay {
  day: string;
  sales: number;
  unpaid: number;
}

/** The last day with deliveries before today, and how many are unpaid. */
export async function getUnpaidDay(): Promise<UnpaidDay | null> {
  const supabase = await db();
  const { data, error } = await supabase.rpc("unpaid_day", { p_today: manilaToday() });
  if (error) throw new Error(error.message);
  return data;
}

/** Facts behind today's alarms; the phone compares them with its clock. */
export async function getAlarmFacts(): Promise<{ today: Today; unpaid: UnpaidDay | null }> {
  const supabase = await db();
  const day = manilaToday();
  const [sales, target, unpaid] = await Promise.all([
    supabase.from("transactions").select("paid").eq("delivered_on", day).not("customer_id", "is", null).gt("unit_price", 0),
    supabase.rpc("lunch_target", { p_day: day }),
    getUnpaidDay(),
  ]);
  if (sales.error) throw new Error(sales.error.message);
  if (target.error) throw new Error(target.error.message);
  const rows = sales.data ?? [];
  return { today: { sales: rows.length, paid: rows.filter((r) => r.paid).length, target: Number(target.data) }, unpaid };
}

/** "Paid and unpaid checked" for today: stops the evening alarm. */
export const markChecked = safe(async (): Promise<void> => {
  const supabase = await db();
  const { error } = await supabase.from("alarm_checks").upsert({ day: manilaToday() });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
});
