"use server";

import { revalidatePath } from "next/cache";
import { manilaToday } from "@/lib/dates";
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
export async function getAlarmFacts(): Promise<{ hasSales: boolean; checked: boolean; unpaid: UnpaidDay | null }> {
  const supabase = await db();
  const today = manilaToday();
  const [sales, check, unpaid] = await Promise.all([
    supabase.from("transactions").select("id", { count: "exact", head: true }).eq("delivered_on", today),
    supabase.from("alarm_checks").select("day").eq("day", today).maybeSingle(),
    getUnpaidDay(),
  ]);
  if (sales.error) throw new Error(sales.error.message);
  return { hasSales: (sales.count ?? 0) > 0, checked: !!check.data, unpaid };
}

/** "Paid and unpaid checked" for today: stops the evening alarm. */
export const markChecked = safe(async (): Promise<void> => {
  const supabase = await db();
  const { error } = await supabase.from("alarm_checks").upsert({ day: manilaToday() });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
});
