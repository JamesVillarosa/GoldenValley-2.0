import Link from "next/link";
import { format, parseISO } from "date-fns";
import { getDueCustomers } from "@/lib/actions/customers";
import { getManagerLog, getSalaries, getStats } from "@/lib/actions/reports";
import { getDriverDeliveries } from "@/lib/actions/transactions";
import { isLocked } from "@/lib/alarm";
import { lastWorkday, manilaToday, resolveRange } from "@/lib/dates";
import { gal, peso } from "@/lib/format";
import { salaryOf } from "@/lib/salary";
import { cn } from "@/lib/utils";
import { Fresh } from "@/components/fresh";
import { PeriodNav } from "@/components/period-nav";

export const metadata = { title: "Monitor · Golden Valley" };

function Tile({ label, value, tone }: { label: string; value: string; tone?: "bad" | "good" }) {
  return (
    <div className="card px-4 py-3">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className={cn("num text-2xl font-semibold", tone === "bad" && "text-danger-ink", tone === "good" && "text-success-ink")}>
        {value}
      </dd>
    </div>
  );
}

/** Watch-only view of the station and of how the manager keeps the books.
 * Wide screens get columns; nothing here changes data. */
export default async function MonitorPage({ searchParams }: PageProps<"/monitor">) {
  const { p, d, day: dayParam } = await searchParams;
  const range = resolveRange((p as string) ?? "week", d as string);
  // The sales list shows one day: the picked one, else the last day in range.
  const day =
    typeof dayParam === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dayParam) ? dayParam : range.to > lastWorkday() ? lastWorkday() : range.to;
  const [stats, salaries, log, sales, { due }] = await Promise.all([
    getStats(range.from, range.to, range.unit),
    getSalaries(range.from, range.to),
    getManagerLog(range.from, range.to),
    getDriverDeliveries("all", day),
    getDueCustomers(),
  ]);

  const salesPesos = Number(stats.sales);
  const driverPay = salaries.reduce((sum, s) => sum + salaryOf(s).total, 0);
  const profit = salesPesos - Number(stats.expenses) - driverPay;
  const worked = log.filter((l) => l.sales > 0);
  const unpaidShare = worked.reduce((s, l) => s + l.unpaid, 0) / Math.max(1, worked.reduce((s, l) => s + l.sales, 0));
  const dayUnpaid = sales.filter((t) => !t.paid);
  const query = `p=${range.period}&d=${d ?? range.to}`;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-5 pb-10 lg:px-8">
      <Fresh />
      <header className="flex flex-wrap items-end justify-between gap-3 pb-4">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-[-0.02em]">Golden Valley Monitor</h1>
          <p className="text-[0.9375rem] text-ink-muted">Watch only. Daily input stays in the app.</p>
        </div>
        <Link href="/" className="press rounded-pill bg-tint px-4 py-2 font-display text-sm font-semibold text-deep-blue">
          Open the app
        </Link>
      </header>
      <div className="max-w-md">
        <PeriodNav path="/monitor" range={range} />
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Tile label="Gallons" value={gal(stats.gallons)} />
        <Tile label="Sales" value={peso(salesPesos)} />
        <Tile label="Not yet paid" value={peso(stats.unpaid)} tone={Number(stats.unpaid) > 0 ? "bad" : undefined} />
        <Tile label="Expenses" value={peso(stats.expenses)} />
        <Tile label="Salaries" value={peso(driverPay)} />
        <Tile label="You keep" value={peso(profit)} tone={profit < 0 ? "bad" : "good"} />
      </dl>

      <div className="mt-6 grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="log-title">
          <div className="flex items-baseline justify-between pb-2">
            <h2 id="log-title" className="section-title">
              Manager, day by day
            </h2>
            <p className="text-sm text-ink-muted">{Math.round(unpaidShare * 100)}% of sales left unpaid</p>
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-[0.9375rem]">
              <thead className="border-b border-border text-sm text-ink-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Day</th>
                  <th className="px-2 py-2 text-right font-medium">Sales</th>
                  <th className="px-2 py-2 text-right font-medium">Unpaid</th>
                  <th className="px-2 py-2 font-medium">First input</th>
                  <th className="px-2 py-2 text-right font-medium">Typed late</th>
                  <th className="px-4 py-2 font-medium">Checked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {log.map((l) => {
                  // Today is still in progress: judged once it is over.
                  const past = l.day < manilaToday();
                  const locked = past && isLocked(l.sales, l.unpaid);
                  return (
                    <tr key={l.day} className={cn(l.day === day && "bg-mist")}>
                      <td className="px-4 py-2">
                        <Link href={`/monitor?${query}&day=${l.day}`} className="font-medium text-deep-blue underline-offset-2 hover:underline">
                          {format(parseISO(l.day), "EEE MMM d")}
                        </Link>
                      </td>
                      <td className="num px-2 py-2 text-right">{l.sales || (past ? <span className="text-danger-ink">none</span> : 0)}</td>
                      <td className={cn("num px-2 py-2 text-right", locked ? "font-semibold text-danger-ink" : l.unpaid ? "" : "text-ink-muted")}>
                        {l.unpaid}
                        {l.sales > 0 && <span className="text-sm text-ink-muted"> · {peso(l.unpaid_amount)}</span>}
                      </td>
                      <td className="num px-2 py-2">{l.first_entry ?? "-"}</td>
                      <td className={cn("num px-2 py-2 text-right", l.late > 0 && "font-semibold text-danger-ink")}>{l.late}</td>
                      <td className={cn("num px-4 py-2", !l.checked_at && l.sales > 0 && past && "text-danger-ink")}>
                        {l.checked_at ?? (l.sales > 0 ? "not checked" : "-")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="pt-2 text-sm text-ink-muted">
            Red unpaid: over 80% left unpaid, which locks the next day. Typed late: entered on a later day than delivered.
          </p>
        </section>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="who-title">
            <h2 id="who-title" className="section-title pb-2">
              Who delivered
            </h2>
            <ul className="card divide-y divide-border">
              {stats.by_driver.map((x) => (
                <li key={x.name} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                  <span className="truncate font-medium">{x.name}</span>
                  <span className="num shrink-0 font-semibold">{gal(x.gallons)}</span>
                </li>
              ))}
              {stats.by_driver.length === 0 && <li className="px-4 py-3 text-ink-muted">No sales in this period.</li>}
            </ul>
          </section>
          <dl className="grid grid-cols-3 gap-3">
            <Tile label="Customers owe" value={peso(stats.balance_all)} />
            <Tile label="Containers out" value={String(stats.containers_out)} />
            <Tile label="Due today" value={String(due.filter((c) => c.expected_next_date! <= manilaToday()).length)} />
          </dl>
        </div>
      </div>

      <section aria-labelledby="day-title" className="mt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2">
          <h2 id="day-title" className="section-title">
            Sales on {format(parseISO(day), "EEEE, MMM d")}
          </h2>
          <p className="num text-sm">
            {sales.length} {sales.length === 1 ? "sale" : "sales"} · {gal(sales.reduce((s, t) => s + Number(t.gallons), 0))} ·{" "}
            <span className={dayUnpaid.length ? "font-semibold text-danger-ink" : "text-ink-muted"}>{dayUnpaid.length} unpaid</span>
          </p>
        </div>
        {sales.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-6 py-8 text-center text-ink-muted">Nothing was logged on this day.</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-[0.9375rem]">
              <thead className="border-b border-border text-sm text-ink-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Customer</th>
                  <th className="px-2 py-2 font-medium">Driver</th>
                  <th className="px-2 py-2 text-right font-medium">Gallons</th>
                  <th className="px-2 py-2 text-right font-medium">Amount</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sales.map((t) => (
                  <tr key={t.id}>
                    <td className="max-w-56 truncate px-4 py-2 font-medium">{t.customerName}</td>
                    <td className="px-2 py-2 text-ink-muted">{t.driverName ?? "Walk-in"}</td>
                    <td className="num px-2 py-2 text-right">{Number(t.gallons)}</td>
                    <td className="num px-2 py-2 text-right">{peso(t.gallons * t.unit_price)}</td>
                    <td className="px-4 py-2">
                      <span
                        className={cn(
                          "rounded-pill px-2.5 py-0.5 text-sm font-semibold",
                          !t.paid ? "bg-danger/10 text-danger-ink" : t.paid_to_manager ? "bg-tint text-deep-blue" : "bg-success/10 text-success-ink"
                        )}
                      >
                        {!t.paid ? "Unpaid" : t.paid_to_manager ? "Paid to manager" : "Paid"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
