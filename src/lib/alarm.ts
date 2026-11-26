/** The daily alarms, Monday to Saturday (Manila time):
 * - "unpaid": from 6:00 am while over 80% of the last day's deliveries are
 *   unpaid; saving a sale for today is refused until they are marked;
 * - "lunch": from 1:00 pm while no sale is logged for today;
 * - "evening": from 6:30 pm until the manager taps "Paid and unpaid checked".
 * The same rule runs in SQL (`alarm_due`, `unpaid_locked`) to decide when to push. */
export type Alarm = "unpaid" | "lunch" | "evening" | null;

/** Over 80% of a day's deliveries unpaid locks the next day. */
export const isLocked = (sales: number, unpaid: number) => unpaid * 100 > sales * 80;

export function alarmFor(manilaTime: string, closed: boolean, hasSales: boolean, checked: boolean, locked = false): Alarm {
  if (closed) return null;
  if (manilaTime >= "06:00" && locked) return "unpaid";
  if (manilaTime >= "13:00" && !hasSales) return "lunch";
  if (manilaTime >= "18:30" && !checked) return "evening";
  return null;
}

export const ALARM_TEXT = {
  unpaid: {
    title: "Last day's sales are not marked",
    body: "Most of the last day's sales are still unpaid. Mark who paid before logging anything today. This keeps ringing until you do.",
    url: "/history",
  },
  lunch: { title: "No sales logged yet today", body: "Log today's customers now. This keeps ringing until you do.", url: "/" },
  evening: {
    title: "Check paid and unpaid",
    body: "Mark today's paid and unpaid, then tap Checked. This keeps ringing until you do.",
    url: "/history",
  },
} as const;
