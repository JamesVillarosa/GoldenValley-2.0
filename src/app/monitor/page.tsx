import Link from "next/link";
import { format, parseISO } from "date-fns";
import { CaretLeft, CaretRight } from "@phosphor-icons/react/dist/ssr";
import { getAllCustomers } from "@/lib/actions/customers";
import { getDrivers } from "@/lib/actions/drivers";
import { getManagerLog, getSalaries, getStats } from "@/lib/actions/reports";
import { getDriverDeliveries } from "@/lib/actions/transactions";
import { lastWorkday, manilaToday, resolveRange, stepWorkday } from "@/lib/dates";
import { gal, peso } from "@/lib/format";
import { salaryOf } from "@/lib/salary";
import { cn } from "@/lib/utils";
import { Fresh } from "@/components/fresh";
import { MonitorCustomers } from "@/components/monitor-customers";
import { PeriodNav } from "@/components/period-nav";

export const metadata = { title: "Monitor · Golden Valley" };

const STEP = "press grid h-10 w-10 place-items-center rounded-pill border border-border bg-surface text-deep-blue";

function Big({ label, value, tone }: { label: string; value: string; tone?: "bad" | "good" }) {
  return (
    <div className="px-5 py-4">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className={cn("num mt-0.5 text-[1.75rem] leading-tight font-semibold", tone === "bad" && "text-danger-ink", tone === "good" && "text-success-ink")}>
        {value}
      </dd>
    </div>
  );
}

/** Watch-only view for a computer: the business overall, one day's customers,
 * and every customer's details. Nothing here changes data. */
export default async function MonitorPage({ searchParams }: PageProps<"/monitor">) {
  const { p, d, day: dayParam, show } = await searchParams;
  const today = lastWorkday();
  const range = resolveRange((p as string) ?? "day", d as string);
  const day = typeof dayParam === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dayParam) && dayParam <= today ? dayParam : today;
  const unpaidOnly = show === "unpaid";

  const [stats, salaries, [log], sales, customers, drivers] = await Promise.all([
    getStats(range.from, range.to, range.unit),
    getSalaries(range.from, range.to),
    getManagerLog(day, day),
    getDriverDeliveries("all", day),
    getAllCustomers(),
    getDrivers(),
  ]);

  const driverPay = salaries.reduce((sum, s) => sum + salaryOf(s).total, 0);
  const profit = Number(stats.sales) - Number(stats.expenses) - driverPay;
  const unpaid = sales.filter((t) => !t.paid);
  const shown = unpaidOnly ? unpaid : sales;
  // Keeps the overview period and the picked day when either one changes.
  const link = (patch: Record<string, string | undefined>) => {
    const all = { p: range.period, d: range.to, day, show: unpaidOnly ? "unpaid" : undefined, ...patch };
    return `/monitor?${new URLSearchParams(Object.entries(all).filter((e): e is [string, string] => !!e[1]))}`;
  };
  const isToday = day === manilaToday();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 pt-6 pb-12 lg:px-8">
      <Fresh />
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-[-0.02em]">Golden Valley</h1>
        <Link href="/" className="press rounded-pill bg-tint px-4 py-2 font-display text-sm font-semibold text-deep-blue">
          Open the app
        </Link>
      </header>

      <section aria-labelledby="overview-title">
        <h2 id="overview-title" className="section-title pb-3">
          Overview
        </h2>
        <div className="max-w-md">
          <PeriodNav path="/monitor" range={range} />
        </div>
        <div className="card">
          <dl className="grid grid-cols-2 divide-border md:grid-cols-4 md:divide-x">
            <Big label="Gallons" value={gal(stats.gallons)} />
            <Big label="Sales" value={peso(stats.sales)} />
            <Big label="Not yet paid" value={peso(stats.unpaid)} tone={Number(stats.unpaid) > 0 ? "bad" : undefined} />
            <Big label="You keep" value={peso(profit)} tone={profit < 0 ? "bad" : "good"} />
          </dl>
          <p className="border-t border-border px-5 py-3 text-sm text-ink-muted">
            You keep = sales {peso(stats.sales)} - expenses {peso(stats.expenses)} - salaries {peso(driverPay)}
          </p>
        </div>
      </section>

      <section aria-labelledby="today-title">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <h2 id="today-title" className="section-title">
            Customers {isToday ? "today" : `on ${format(parseISO(day), "EEE, MMM d")}`}
          </h2>
          <div className="flex items-center gap-2">
            <Link href={link({ day: stepWorkday(day, -1) })} aria-label="Day before" className={STEP}>
              <CaretLeft size={18} weight="bold" />
            </Link>
            <span className="w-24 text-center font-display font-semibold">{isToday ? "Today" : format(parseISO(day), "MMM d")}</span>
            {day < today ? (
              <Link href={link({ day: stepWorkday(day, 1) })} aria-label="Day after" className={STEP}>
                <CaretRight size={18} weight="bold" />
              </Link>
            ) : (
              <span className={cn(STEP, "opacity-30")} aria-hidden>
                <CaretRight size={18} weight="bold" />
              </span>
            )}
          </div>
        </div>

        <p className="pb-3 text-[0.9375rem]">
          <span className="font-semibold">{sales.length}</span> customers ·{" "}
          <span className="font-semibold">{gal(sales.reduce((s, t) => s + Number(t.gallons), 0))}</span> ·{" "}
          <span className={unpaid.length ? "font-semibold text-danger-ink" : "text-ink-muted"}>
            {unpaid.length} unpaid ({peso(unpaid.reduce((s, t) => s + t.gallons * t.unit_price, 0))})
          </span>
          <span className="block text-sm text-ink-muted">
            Manager: first input {log?.first_entry ?? "none yet"} · paid and unpaid checked {log?.checked_at ?? "not yet"}
          </span>
        </p>

        <div className="mb-3 flex gap-1">
          {[
            { label: `All ${sales.length}`, href: link({ show: undefined }), on: !unpaidOnly },
            { label: `Unpaid ${unpaid.length}`, href: link({ show: "unpaid" }), on: unpaidOnly },
          ].map((tab) => (
            <Link
              key={tab.label}
              href={tab.href}
              replace
              className={cn("rounded-pill px-4 py-1.5 text-sm font-semibold", tab.on ? "bg-deep-blue text-white" : "bg-surface text-ink-muted")}
            >
              {tab.label}
            </Link>
          ))}
        </div>

        {shown.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-6 py-8 text-center text-ink-muted">
            {sales.length ? "Everyone on this day is paid." : "Nothing was logged on this day."}
          </p>
        ) : (
          <div className="card max-h-[32rem] overflow-auto">
            <table className="w-full text-left text-[0.9375rem]">
              <thead className="sticky top-0 border-b border-border bg-surface text-sm text-ink-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Customer</th>
                  <th className="px-3 py-2 font-medium">Driver</th>
                  <th className="px-3 py-2 text-right font-medium">Gallons</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th>
                  <th className="px-4 py-2 font-medium">Paid?</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2 font-medium">{t.customerName}</td>
                    <td className="px-3 py-2 text-ink-muted">{t.driverName ?? "Walk-in"}</td>
                    <td className="num px-3 py-2 text-right">{Number(t.gallons)}</td>
                    <td className="num px-3 py-2 text-right">{peso(t.gallons * t.unit_price)}</td>
                    <td className={cn("px-4 py-2 font-semibold", t.paid ? "text-success-ink" : "text-danger-ink")}>
                      {!t.paid ? "Unpaid" : t.paid_to_manager ? "Paid to manager" : "Paid"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="info-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
          <h2 id="info-title" className="section-title">
            Customer info
          </h2>
          <p className="text-sm text-ink-muted">
            {customers.length} customers · owe {peso(stats.balance_all)} in total
          </p>
        </div>
        <MonitorCustomers customers={customers} drivers={Object.fromEntries(drivers.map((x) => [x.id, x.name]))} />
      </section>
    </div>
  );
}
