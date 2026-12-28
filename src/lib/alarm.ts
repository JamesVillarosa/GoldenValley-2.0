/** The daily alarms, Monday to Saturday (Manila time), from 1:00 pm:
 * - "unpaid": while over 80% of the last day's deliveries are unpaid (saving a
 *   sale for today is refused all day until they are marked);
 * - "lunch": until today has `target` customer sales, 4 to 6, picked from the
 *   date so the manager cannot learn the number;
 * - "evening": from 7:00 pm, except Mondays, until every driver who sold today
 *   has 30% of their own sales paid.
 * Nothing rings on a holiday added on /monitor.
 * The same rule runs in SQL (`alarm_due`) to decide when to push. */
export type Alarm = "unpaid" | "lunch" | "evening" | null;

/** Over 80% of a day's deliveries unpaid locks the next day. */
export const isLocked = (sales: number, unpaid: number) => unpaid * 100 > sales * 80;

export interface Today {
  sales: number;
  target: number;
  /** Today's sales and paid count for each driver who sold. */
  drivers: { sales: number; paid: number }[];
  holiday: boolean;
}

/** `weekday`: 0 = Sunday (closed), 1 = Monday (no evening alarm). */
export function alarmFor(manilaTime: string, weekday: number, today: Today, locked = false): Alarm {
  if (weekday === 0 || today.holiday || manilaTime < "13:00") return null;
  if (locked) return "unpaid";
  if (today.sales < today.target) return "lunch";
  if (manilaTime >= "19:00" && weekday !== 1 && today.drivers.some((d) => d.paid * 10 < d.sales * 3)) return "evening";
  return null;
}

export const ALARM_TEXT = {
  unpaid: {
    title: "Last day's sales are not marked",
    body: "Most of the last day's sales are still unpaid. Mark who paid before logging anything today. This keeps ringing until you do.",
    url: "/history",
  },
  lunch: { title: "Log today's customers", body: "Log today's customers now. This keeps ringing until enough are in.", url: "/" },
  evening: {
    title: "Mark who paid today",
    body: "Mark today's paid customers for every driver. This keeps ringing until each driver has enough marked.",
    url: "/history",
  },
} as const;
