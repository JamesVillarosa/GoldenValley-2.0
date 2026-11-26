import { connection } from "next/server";
import { lastWorkday } from "@/lib/dates";
import { HistoryView } from "@/components/history-view";

export default async function HistoryPage({ searchParams }: PageProps<"/history">) {
  // Without this the page is prerendered and "today" is frozen at build time.
  await connection();
  const today = lastWorkday();
  const { d } = await searchParams;
  // ?d= opens another day, as the unpaid alarm does; never a future one.
  const start = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today ? d : today;
  return <HistoryView key={`${today}${start}`} today={today} start={start} />;
}
