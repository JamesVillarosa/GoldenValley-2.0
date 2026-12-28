"use client";

import { useDeferredValue, useState } from "react";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import { MagnifyingGlass, PencilSimple, Plus, X } from "@phosphor-icons/react/dist/ssr";
import { CustomerForm } from "@/components/customer-form";
import type { CustomerActivity } from "@/lib/actions/reports";
import { gal, peso } from "@/lib/format";
import { cn } from "@/lib/utils";
import { stoppedOrdering } from "@/lib/dates";
import type { Customer, Driver } from "@/lib/supabase/types";

const SORTS = {
  gallons: "Most gallons (30 days)",
  owes: "Owes the most",
  late: "Most days late",
  name: "Name A-Z",
} as const;
type Sort = keyof typeof SORTS;
const FIELD = "h-11 rounded-md border border-border bg-surface px-3 text-[0.9375rem]";

/** Every customer with filters, for the monitor. Gallons, orders and unpaid
 * count cover the last 30 days. Add and edit open the app's own customer form
 * in a side panel. */
export function MonitorCustomers({
  customers,
  drivers: driverList,
  areas: knownAreas,
  activity,
  owesOnly: owesAtStart,
  stoppedOnly: stoppedAtStart,
  today,
}: {
  customers: Customer[];
  drivers: Driver[];
  areas: string[];
  activity: Record<string, CustomerActivity>;
  owesOnly: boolean;
  stoppedOnly: boolean;
  today: string;
}) {
  const router = useRouter();
  const drivers = Object.fromEntries(driverList.map((d) => [d.id, d.name]));
  const [editing, setEditing] = useState<Customer | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [driver, setDriver] = useState("");
  const [owesOnly, setOwesOnly] = useState(owesAtStart);
  const [stoppedOnly, setStoppedOnly] = useState(stoppedAtStart);
  const [sort, setSort] = useState<Sort>(owesAtStart ? "owes" : stoppedAtStart ? "late" : "gallons");
  const needle = useDeferredValue(query).trim().toLowerCase();
  const areas = [...new Set(customers.map((c) => c.area).filter((a): a is string => !!a))].sort();

  const late = (c: Customer) => (c.expected_next_date ? differenceInCalendarDays(parseISO(today), parseISO(c.expected_next_date)) : -999);
  const gallons = (c: Customer) => Number(activity[c.id]?.gallons ?? 0);
  const shown = customers
    .filter(
      (c) =>
        (!needle || [c.name, c.area, c.address, c.phone].some((v) => v?.toLowerCase().includes(needle))) &&
        (!area || c.area === area) &&
        (!driver || c.driver_id === driver) &&
        (!owesOnly || Number(c.balance) > 0) &&
        (!stoppedOnly || stoppedOrdering(c.expected_next_date, c.computed_interval_days, today))
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "owes"
          ? Number(b.balance) - Number(a.balance)
          : sort === "late"
            ? late(b) - late(a)
            : gallons(b) - gallons(a)
    );
  const owed = shown.reduce((s, c) => s + Math.max(0, Number(c.balance)), 0);

  return (
    <section aria-label="Customers" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className={cn(FIELD, "flex min-w-56 flex-1 items-center gap-2")}>
          <MagnifyingGlass size={18} className="text-ink-muted" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, area or phone"
            aria-label="Search customers"
            className="min-w-0 flex-1 bg-transparent outline-none"
          />
        </label>
        <select aria-label="Area" value={area} onChange={(e) => setArea(e.target.value)} className={FIELD}>
          <option value="">All areas</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select aria-label="Driver" value={driver} onChange={(e) => setDriver(e.target.value)} className={FIELD}>
          <option value="">All drivers</option>
          {Object.entries(drivers).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={FIELD}>
          {Object.entries(SORTS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <label className={cn(FIELD, "flex cursor-pointer items-center gap-2 font-medium")}>
          <input type="checkbox" checked={owesOnly} onChange={(e) => setOwesOnly(e.target.checked)} className="size-4 accent-[var(--color-deep-blue)]" />
          Owes money
        </label>
        <label className={cn(FIELD, "flex cursor-pointer items-center gap-2 font-medium")}>
          <input type="checkbox" checked={stoppedOnly} onChange={(e) => setStoppedOnly(e.target.checked)} className="size-4 accent-[var(--color-deep-blue)]" />
          Stopped ordering
        </label>
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="press flex h-11 items-center gap-1.5 rounded-pill bg-deep-blue px-5 font-display font-semibold text-white"
        >
          <Plus size={16} weight="bold" />
          Add customer
        </button>
      </div>

      <p className="text-[0.9375rem]">
        <span className="font-semibold">{shown.length}</span> customers
        {owed > 0 && (
          <>
            {" "}
            · owe <span className="font-semibold text-danger-ink">{peso(owed)}</span>
          </>
        )}
        <span className="text-ink-muted"> · gallons, orders and unpaid are for the last 30 days</span>
      </p>

      <div className="card max-h-[70vh] overflow-auto">
        <table className="w-full text-left text-[0.9375rem]">
          <thead className="sticky top-0 z-10 border-b border-border bg-surface text-sm text-ink-muted">
            <tr>
              <th className="px-5 py-2.5 font-medium">Customer</th>
              <th className="px-3 py-2.5 font-medium">Area</th>
              <th className="px-3 py-2.5 font-medium">Driver</th>
              <th className="px-3 py-2.5 font-medium">Orders every</th>
              <th className="px-3 py-2.5 text-right font-medium">Gallons</th>
              <th className="px-3 py-2.5 text-right font-medium">Orders</th>
              <th className="px-3 py-2.5 text-right font-medium">Unpaid</th>
              <th className="px-3 py-2.5 text-right font-medium">Owes</th>
              <th className="px-3 py-2.5 font-medium">Next order</th>
              <th className="px-3 py-2.5">
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.map((c) => {
              const a = activity[c.id];
              const daysLate = late(c);
              return (
                <tr key={c.id}>
                  <td className="px-5 py-2.5">
                    <p className="font-medium">{c.name}</p>
                    {c.phone && <p className="num text-sm text-ink-muted">{c.phone}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-ink-muted">{c.area || c.address || "-"}</td>
                  <td className="px-3 py-2.5">{drivers[c.driver_id] ?? "-"}</td>
                  <td className="px-3 py-2.5">
                    {c.computed_interval_days ? `${c.computed_interval_days} ${c.computed_interval_days === 1 ? "day" : "days"}` : "New"}
                    {c.usual_gallons != null && <span className="block text-sm text-ink-muted">usually {gal(c.usual_gallons)}</span>}
                  </td>
                  <td className="num px-3 py-2.5 text-right font-semibold">{a ? Number(a.gallons) : 0}</td>
                  <td className="num px-3 py-2.5 text-right">{a?.orders ?? 0}</td>
                  <td className={cn("num px-3 py-2.5 text-right", a?.unpaid ? "font-semibold text-danger-ink" : "text-ink-muted")}>{a?.unpaid ?? 0}</td>
                  <td className={cn("num px-3 py-2.5 text-right", Number(c.balance) > 0 ? "font-semibold text-danger-ink" : "text-ink-muted")}>
                    {Number(c.balance) > 0 ? peso(c.balance) : "-"}
                  </td>
                  <td className="num px-3 py-2.5">
                    {c.expected_next_date ? format(parseISO(c.expected_next_date), "MMM d") : "-"}
                    {daysLate > 0 && <span className="block text-sm font-medium text-danger-ink">{daysLate} {daysLate === 1 ? "day" : "days"} late</span>}
                  </td>
                  <td className="px-3 py-1.5">
                    <button
                      type="button"
                      aria-label={`Edit ${c.name}`}
                      onClick={() => setEditing(c)}
                      className="press grid h-10 w-10 place-items-center rounded-pill text-deep-blue hover:bg-tint"
                    >
                      <PencilSimple size={18} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && <p className="px-5 py-8 text-center text-ink-muted">No customer matches.</p>}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex justify-end bg-ink/30" onClick={() => setEditing(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="panel-title"
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-md overflow-y-auto bg-mist px-5 pt-5 pb-10 shadow-xl"
          >
            <div className="flex items-center justify-between pb-4">
              <h2 id="panel-title" className="font-display text-xl font-semibold">
                {editing === "new" ? "New customer" : `Edit ${editing.name}`}
              </h2>
              <button type="button" aria-label="Close" onClick={() => setEditing(null)} className="press grid h-10 w-10 place-items-center rounded-pill">
                <X size={20} />
              </button>
            </div>
            <CustomerForm
              key={editing === "new" ? "new" : editing.id}
              customer={editing === "new" ? undefined : editing}
              drivers={driverList}
              areas={knownAreas}
              onDone={() => {
                setEditing(null);
                router.refresh();
              }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
