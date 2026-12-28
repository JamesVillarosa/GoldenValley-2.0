import Link from "next/link";
import { differenceInCalendarDays, eachDayOfInterval, eachMonthOfInterval, format, parseISO } from "date-fns";
import { CaretLeft, CaretRight } from "@phosphor-icons/react/dist/ssr";
import { getHolidays } from "@/lib/actions/alarm";
import { getAllCustomers, getAreas } from "@/lib/actions/customers";
import { getDrivers } from "@/lib/actions/drivers";
import { getCustomerActivity, getExpenses, getManagerLog, getSalaries, getStats } from "@/lib/actions/reports";
import { getDriverDeliveries } from "@/lib/actions/transactions";
import { isClosed, lastWorkday, manilaToday, resolveRange, shiftDays, stepWorkday, stoppedOrdering } from "@/lib/dates";
import { gal, peso } from "@/lib/format";
import { salaryOf } from "@/lib/salary";
import { cn } from "@/lib/utils";
import { Fresh } from "@/components/fresh";
import { HolidaysButton } from "@/components/holidays-editor";
import { MonitorCustomers } from "@/components/monitor-customers";
import { PeriodNav } from "@/components/period-nav";

export const metadata = { title: "Monitor · Golden Valley" };

type Params = Record<string, string | string[] | undefined>;
const TABS = [
  { key: "today", label: "Today" },
  { key: "dashboard", label: "Dashboard" },
  { key: "customers", label: "Customers" },
] as const;
const STEP = "press grid h-10 w-10 place-items-center rounded-pill border border-border bg-surface text-deep-blue";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const href = (q: Record<string, string | undefined>) =>
  `/monitor?${new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => !!e[1]))}`;

function Figure({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "bad" | "good" }) {
  return (
    <div className="card px-5 py-4">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className={cn("num mt-0.5 text-[1.625rem] leading-tight font-semibold", tone === "bad" && "text-danger-ink", tone === "good" && "text-success-ink")}>
        {value}
      </dd>
      {note && <p className="mt-1 text-sm text-ink-muted">{note}</p>}
    </div>
  );
}

/** Horizontal bars: one row per item, the longest bar is the biggest value. */
function Bars({ rows, value }: { rows: { label: string; amount: number; sub?: string }[]; value: (n: number) => string }) {
  const top = Math.max(1, ...rows.map((r) => r.amount));
  if (!rows.length) return <p className="px-5 py-6 text-center text-ink-muted">Nothing in this period.</p>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => (
        <li key={r.label} className="px-5 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate font-medium">{r.label}</span>
            <span className="num shrink-0 font-semibold">{value(r.amount)}</span>
          </div>
          {r.sub && <p className="text-sm text-ink-muted">{r.sub}</p>}
          <div aria-hidden className="mt-2 h-2 rounded-pill bg-aqua" style={{ width: `${Math.max(2, (r.amount / top) * 100)}%` }} />
        </li>
      ))}
    </ul>
  );
}

async function TodayTab({ q }: { q: Params }) {
  const today = lastWorkday();
  const dayParam = str(q.day);
  const day = dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam) && dayParam <= today ? dayParam : today;
  const unpaidOnly = q.show === "unpaid";
  const [[log], sales] = await Promise.all([getManagerLog(day, day), getDriverDeliveries("all", day)]);
  const unpaid = sales.filter((t) => !t.paid);
  const shown = unpaidOnly ? unpaid : sales;
  const link = (patch: Record<string, string | undefined>) => href({ tab: "today", day, show: unpaidOnly ? "unpaid" : undefined, ...patch });
  const isToday = day === manilaToday();
  const gallons = sales.reduce((s, t) => s + Number(t.gallons), 0);

  return (
    <section aria-label="Customers of the day" className="flex flex-col gap-5">
      <div className="flex items-center gap-2">
        <Link href={link({ day: stepWorkday(day, -1) })} aria-label="Day before" className={STEP}>
          <CaretLeft size={18} weight="bold" />
        </Link>
        <h2 className="min-w-44 text-center font-display text-xl font-semibold">{isToday ? "Today" : format(parseISO(day), "EEE, MMM d")}</h2>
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

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Figure label="Customers" value={String(sales.length)} />
        <Figure label="Gallons" value={gal(gallons)} />
        <Figure
          label="Unpaid"
          value={String(unpaid.length)}
          note={peso(unpaid.reduce((s, t) => s + t.gallons * t.unit_price, 0))}
          tone={unpaid.length ? "bad" : undefined}
        />
        <Figure label="First input" value={log?.first_entry ?? "None yet"} note={`${sales.length - unpaid.length} of ${sales.length} marked paid`} />
      </dl>

      <div className="flex gap-1">
        {[
          { label: `All ${sales.length}`, to: link({ show: undefined }), on: !unpaidOnly },
          { label: `Unpaid ${unpaid.length}`, to: link({ show: "unpaid" }), on: unpaidOnly },
        ].map((t) => (
          <Link key={t.label} href={t.to} replace className={cn("rounded-pill px-4 py-1.5 text-sm font-semibold", t.on ? "bg-deep-blue text-white" : "bg-surface text-ink-muted")}>
            {t.label}
          </Link>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-6 py-10 text-center text-ink-muted">
          {sales.length ? "Everyone on this day is paid." : "Nothing was logged on this day."}
        </p>
      ) : (
        <div className="card overflow-auto">
          <table className="w-full text-left text-[0.9375rem]">
            <thead className="sticky top-0 border-b border-border bg-surface text-sm text-ink-muted">
              <tr>
                <th className="px-5 py-2.5 font-medium">Customer</th>
                <th className="px-3 py-2.5 font-medium">Driver</th>
                <th className="px-3 py-2.5 text-right font-medium">Gallons</th>
                <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                <th className="px-5 py-2.5 font-medium">Paid?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.map((t) => (
                <tr key={t.id}>
                  <td className="px-5 py-2.5 font-medium">{t.customerName}</td>
                  <td className="px-3 py-2.5 text-ink-muted">{t.driverName ?? "Walk-in"}</td>
                  <td className="num px-3 py-2.5 text-right">{Number(t.gallons)}</td>
                  <td className="num px-3 py-2.5 text-right">{peso(t.gallons * t.unit_price)}</td>
                  <td className={cn("px-5 py-2.5 font-semibold", t.paid ? "text-success-ink" : "text-danger-ink")}>
                    {!t.paid ? "Unpaid" : t.paid_to_manager ? "Paid to manager" : "Paid"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

async function DashboardTab({ q }: { q: Params }) {
  const range = resolveRange(str(q.p) ?? "week", str(q.d) as string);
  const before = resolveRange(range.period, range.prev);
  const longView = range.period === "month" || range.period === "year";
  const [stats, previous, salaries, allExpenses, customers, salariesBefore, expensesBefore] = await Promise.all([
    getStats(range.from, range.to, range.unit),
    getStats(before.from, before.to, before.unit),
    getSalaries(range.from, range.to),
    getExpenses(range.from, range.to),
    getAllCustomers(),
    getSalaries(before.from, before.to),
    getExpenses(before.from, before.to),
  ]);
  // Monthly bills belong to the month, so short views leave them out (same as the app).
  const sumExpenses = (list: typeof allExpenses) => list.filter((e) => longView || !e.monthly).reduce((s, e) => s + Number(e.amount), 0);
  const expenses = longView ? allExpenses : allExpenses.filter((e) => !e.monthly);
  const expenseTotal = sumExpenses(allExpenses);
  const pay = new Map(salaries.map((s) => [s.name, salaryOf(s).total]));
  const driverPay = [...pay.values()].reduce((a, b) => a + b, 0);
  const sales = Number(stats.sales);
  const profit = sales - expenseTotal - driverPay;
  const profitBefore =
    Number(previous.sales) - sumExpenses(expensesBefore) - salariesBefore.reduce((s, x) => s + salaryOf(x).total, 0);
  const profitDiff = profit - profitBefore;
  const diff = Number(stats.gallons) - Number(previous.gallons);

  const interval = { start: parseISO(range.from), end: parseISO(range.to) };
  const byBucket = new Map(stats.series.map((s) => [s.bucket, Number(s.gallons)]));
  const buckets = (range.unit === "month" ? eachMonthOfInterval(interval) : eachDayOfInterval(interval))
    .map((date) => ({ key: format(date, "yyyy-MM-dd"), date, gallons: byBucket.get(format(date, "yyyy-MM-dd")) ?? 0 }))
    .filter((b) => range.unit === "month" || !isClosed(b.key));
  const peak = Math.max(1, ...buckets.map((b) => b.gallons));
  const today = manilaToday();

  const byCategory = new Map<string, number>();
  for (const e of expenses) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + Number(e.amount));
  const stopped = customers
    .filter((c) => stoppedOrdering(c.expected_next_date, c.computed_interval_days, today))
    .map((c) => ({ c, away: differenceInCalendarDays(parseISO(today), parseISO(c.expected_next_date!)) + c.computed_interval_days! }))
    .sort((a, b) => a.away - b.away); // Most recently stopped first: still easiest to win back.
  const owing = customers.filter((c) => Number(c.balance) > 0).sort((a, b) => Number(b.balance) - Number(a.balance));

  return (
    <div className="flex flex-col gap-8">
      <div className="max-w-md">
        <PeriodNav path="/monitor?tab=dashboard" range={range} />
      </div>

      <section aria-labelledby="money-title">
        <h2 id="money-title" className="section-title pb-3">
          Money · {range.label}
        </h2>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          <Figure label="Sales" value={peso(sales)} note={`${stats.deliveries} deliveries`} />
          <Figure label="Collected" value={peso(sales - Number(stats.unpaid))} />
          <Figure label="Not yet paid" value={peso(stats.unpaid)} tone={Number(stats.unpaid) > 0 ? "bad" : undefined} />
          <Figure
            label="Profit"
            value={peso(profit)}
            note={`Sales - expenses - salaries · ${profitDiff === 0 ? `same as the ${range.period} before` : `${peso(Math.abs(profitDiff))} ${profitDiff > 0 ? "more" : "less"} than the ${range.period} before (${peso(profitBefore)})`}`}
            tone={profit < 0 ? "bad" : "good"}
          />
          <Figure label="Expenses" value={peso(expenseTotal)} />
          <Figure label="Salaries" value={peso(driverPay)} />
          <Figure label="Gallons" value={gal(stats.gallons)} note={diff === 0 ? `Same as the ${range.period} before` : `${gal(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than the ${range.period} before`} />
          <Figure label="Gallons lent out" value={String(stats.containers_out)} note="Containers with customers now" />
        </dl>
      </section>

      {range.period !== "day" && (
        <section aria-labelledby="chart-title">
          <div className="flex items-baseline justify-between pb-3">
            <h2 id="chart-title" className="section-title">
              {range.unit === "month" ? "Gallons per month" : "Gallons per day"}
            </h2>
            <p className="num text-sm text-ink-muted">best {gal(peak === 1 && !stats.gallons ? 0 : peak)}</p>
          </div>
          <ol className="card flex h-56 items-stretch gap-1 px-4 pt-5 pb-2">
            {buckets.map((b) => (
              <li key={b.key} className="group relative flex min-w-0 flex-1 flex-col justify-end gap-1.5">
                <span className="num pointer-events-none absolute -top-1 left-1/2 hidden -translate-x-1/2 rounded bg-ink px-1.5 py-0.5 text-xs whitespace-nowrap text-white group-hover:block">
                  {format(b.date, range.unit === "month" ? "MMM" : "MMM d")}: {gal(b.gallons)}
                </span>
                <span aria-hidden className={cn("rounded-t-[3px]", b.key > today ? "bg-border" : "bg-deep-blue")} style={{ height: `${Math.max(b.gallons ? 4 : 1, (b.gallons / peak) * 100)}%` }} />
                <span className="h-4 text-center text-[0.6875rem] leading-4 text-ink-muted">
                  {range.period === "year" ? format(b.date, "MMM") : range.period === "week" ? format(b.date, "EEE") : format(b.date, "d")}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="drivers-title">
          <h2 id="drivers-title" className="section-title pb-3">
            Drivers
          </h2>
          <div className="card">
            <Bars
              value={gal}
              rows={stats.by_driver.map((x) => ({
                label: x.name,
                amount: Number(x.gallons),
                sub: `${x.deliveries} deliveries · salary ${peso(pay.get(x.name) ?? 0)}`,
              }))}
            />
          </div>
        </section>
        <section aria-labelledby="expenses-title">
          <h2 id="expenses-title" className="section-title pb-3">
            Expenses
          </h2>
          <div className="card">
            <Bars value={peso} rows={[...byCategory].sort((a, b) => b[1] - a[1]).map(([label, amount]) => ({ label, amount }))} />
          </div>
        </section>
      </div>

      <section aria-labelledby="stopped-title">
        <div className="flex items-baseline justify-between gap-2 pb-3">
          <h2 id="stopped-title" className="section-title">
            Stopped ordering
          </h2>
          <p className="text-sm text-ink-muted">No order for twice their usual gap. Newest first: call them before they switch stations.</p>
        </div>
        <div className="card">
          {stopped.length ? (
            <ul className="divide-y divide-border">
              {stopped.slice(0, 12).map(({ c, away }) => (
                <li key={c.id} className="flex items-baseline justify-between gap-3 px-5 py-3">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="text-sm text-ink-muted">
                      usually every {c.computed_interval_days} {c.computed_interval_days === 1 ? "day" : "days"}
                      {c.area ? ` · ${c.area}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="num block font-semibold text-danger-ink">{away} days since last order</span>
                    {c.phone && (
                      <a href={`tel:${c.phone}`} className="num text-sm font-medium text-deep-blue">
                        {c.phone}
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-center text-ink-muted">Every regular is ordering on time.</p>
          )}
          {stopped.length > 12 && (
            <Link href={href({ tab: "customers", stopped: "1" })} className="block border-t border-border px-5 py-3 text-center font-semibold text-deep-blue">
              See all {stopped.length} in Customers
            </Link>
          )}
        </div>
      </section>

      <section aria-labelledby="owing-title">
        <div className="flex items-baseline justify-between gap-2 pb-3">
          <h2 id="owing-title" className="section-title">
            Unpaid customers
          </h2>
          <p className="text-sm text-ink-muted">
            {owing.length} customers owe {peso(stats.balance_all)} in total
          </p>
        </div>
        <div className="card">
          <Bars value={peso} rows={owing.slice(0, 12).map((c) => ({ label: c.name, amount: Number(c.balance), sub: c.area ?? undefined }))} />
          {owing.length > 12 && (
            <Link href={href({ tab: "customers", owes: "1" })} className="block border-t border-border px-5 py-3 text-center font-semibold text-deep-blue">
              See all {owing.length} in Customers
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}

async function CustomersTab({ q }: { q: Params }) {
  const to = manilaToday();
  const [customers, drivers, areas, activity] = await Promise.all([
    getAllCustomers(),
    getDrivers(),
    getAreas(),
    getCustomerActivity(shiftDays(to, -29), to),
  ]);
  return (
    <MonitorCustomers
      customers={customers}
      drivers={drivers}
      areas={areas}
      activity={Object.fromEntries(activity.map((a) => [a.customer_id, a]))}
      owesOnly={q.owes === "1"}
      stoppedOnly={q.stopped === "1"}
      today={to}
    />
  );
}

/** Watch-only view for a computer. Customers and holidays can be edited. */
export default async function MonitorPage({ searchParams }: PageProps<"/monitor">) {
  const q = await searchParams;
  const tab = TABS.find((t) => t.key === q.tab)?.key ?? "today";
  const holidays = await getHolidays();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-6 pb-12 lg:px-8">
      <Fresh />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-[-0.02em]">Golden Valley</h1>
        <nav aria-label="Monitor" className="flex gap-1 rounded-pill border border-border bg-surface p-1">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={href({ tab: t.key })}
              aria-current={t.key === tab ? "page" : undefined}
              className={cn("rounded-pill px-5 py-2 font-display text-[0.9375rem] font-semibold transition-colors", t.key === tab ? "bg-deep-blue text-white" : "text-ink-muted hover:text-ink")}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2">
          <HolidaysButton holidays={holidays} today={manilaToday()} />
          <Link href="/" className="press rounded-pill bg-tint px-4 py-2 font-display text-sm font-semibold text-deep-blue">
            Open the app
          </Link>
        </div>
      </header>
      {tab === "today" ? <TodayTab q={q} /> : tab === "dashboard" ? <DashboardTab q={q} /> : <CustomersTab q={q} />}
    </div>
  );
}
