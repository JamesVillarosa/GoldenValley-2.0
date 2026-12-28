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
  const [sales, target, unpaid, holiday] = await Promise.all([
    supabase.from("transactions").select("paid, driver_id").eq("delivered_on", day).not("customer_id", "is", null).gt("unit_price", 0),
    supabase.rpc("lunch_target", { p_day: day }),
    getUnpaidDay(),
    supabase.from("holidays").select("day").eq("day", day).maybeSingle(),
  ]);
  if (sales.error) throw new Error(sales.error.message);
  if (target.error) throw new Error(target.error.message);
  if (holiday.error) throw new Error(holiday.error.message);
  const rows = sales.data ?? [];
  const drivers = new Map<string, { sales: number; paid: number }>();
  for (const r of rows) {
    const d = drivers.get(r.driver_id) ?? { sales: 0, paid: 0 };
    d.sales++;
    if (r.paid) d.paid++;
    drivers.set(r.driver_id, d);
  }
  return {
    today: { sales: rows.length, target: Number(target.data), drivers: [...drivers.values()], holiday: !!holiday.data },
    unpaid,
  };
}

/** "Paid and unpaid checked" for today: stops the evening alarm. */
export const markChecked = safe(async (): Promise<void> => {
  const supabase = await db();
  const { error } = await supabase.from("alarm_checks").upsert({ day: manilaToday() });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
});

export interface Holiday {
  day: string;
  name: string;
}

/** Holidays from today on, soonest first. */
export async function getHolidays(): Promise<Holiday[]> {
  const supabase = await db();
  const { data, error } = await supabase.from("holidays").select("day, name").gte("day", manilaToday()).order("day");
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** No alarm rings on a holiday; adding the same day again renames it.
 * `oldDay` is the date being edited, removed when the date changes. */
export const saveHoliday = safe(async (day: string, name: string, oldDay?: string): Promise<void> => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Pick a date.");
  if (!name.trim()) throw new Error("Type the holiday's name.");
  const supabase = await db();
  const { error } = await supabase.from("holidays").upsert({ day, name: name.trim() });
  if (error) throw new Error(error.message);
  if (oldDay && oldDay !== day) {
    const old = await supabase.from("holidays").delete().eq("day", oldDay);
    if (old.error) throw new Error(old.error.message);
  }
  revalidatePath("/", "layout");
});

export const deleteHoliday = safe(async (day: string): Promise<void> => {
  const supabase = await db();
  const { error } = await supabase.from("holidays").delete().eq("day", day);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
});
