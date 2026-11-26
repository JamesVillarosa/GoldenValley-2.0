"use client";

import { useState } from "react";
import Link from "next/link";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { CheckCircle, Copy, Phone } from "@phosphor-icons/react/dist/ssr";
import { toast } from "sonner";
import { CallButton } from "@/components/call-button";
import { DropletStatus } from "@/components/droplet-status";
import { PageHeader } from "@/components/page-header";
import { Segmented } from "@/components/segmented";
import { stepWorkday } from "@/lib/dates";
import { dueText, gal } from "@/lib/format";
import type { Customer, Driver } from "@/lib/supabase/types";

const sumGallons = (rows: Customer[]) => rows.reduce((sum, c) => sum + Number(c.usual_gallons ?? 0), 0);

function Row({ customer, today }: { customer: Customer; today: string }) {
  const late = differenceInCalendarDays(parseISO(today), parseISO(customer.expected_next_date!));
  return (
    <li className="flex items-center gap-1 pr-1.5">
      {/* The row itself is the main action: log this customer's delivery. */}
      <Link href={`/?customer=${customer.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 active:bg-mist">
        <DropletStatus status={customer.status} size={20} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{customer.name}</p>
          <p className="truncate text-sm text-ink-muted">
            {late > 0 && <span className="font-medium text-danger-ink">{late}d late · </span>}
            {customer.area || customer.address || `every ${customer.computed_interval_days} days`}
          </p>
        </div>
        {customer.usual_gallons != null && (
          <span className="num shrink-0 font-semibold">{gal(customer.usual_gallons)}</span>
        )}
      </Link>
      {customer.phone && (
        <CallButton
          name={customer.name}
          phone={customer.phone}
          className="press grid h-11 w-11 shrink-0 place-items-center rounded-pill text-deep-blue"
        >
          <Phone size={20} />
        </CallButton>
      )}
    </li>
  );
}

function Group({ title, rows, today }: { title: string; rows: Customer[]; today: string }) {
  if (!rows.length) return null;
  return (
    <section>
      <div className="flex items-baseline justify-between pb-2">
        <h2 className="section-title">{title}</h2>
        <p className="num text-[1.0625rem] font-semibold text-deep-blue">about {gal(sumGallons(rows))}</p>
      </div>
      <ul className="card divide-y divide-border overflow-hidden">
        {rows.map((c) => (
          <Row key={c.id} customer={c} today={today} />
        ))}
      </ul>
    </section>
  );
}

export function DueList({
  due,
  lapsed,
  drivers,
  today,
}: {
  due: Customer[];
  lapsed: Customer[];
  drivers: Driver[];
  today: string;
}) {
  const [driverId, setDriverId] = useState("all");
  const mine = (rows: Customer[]) => (driverId === "all" ? rows : rows.filter((c) => c.driver_id === driverId));

  const rows = mine(due);
  const overdue = rows.filter((c) => c.expected_next_date! < today);
  const todays = rows.filter((c) => c.expected_next_date === today);
  const tomorrow = rows.filter((c) => c.expected_next_date! > today);
  const toLoad = [...overdue, ...todays];
  const old = mine(lapsed);
  const next = stepWorkday(today, 1);
  const nextDay = format(addDays(parseISO(today), 1), "yyyy-MM-dd");

  return (
    <div className="page flex flex-col gap-6">
      <div>
        <PageHeader
          title="Due"
          action={
            toLoad.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const name = drivers.find((d) => d.id === driverId)?.name ?? null;
                  try {
                    await navigator.clipboard.writeText(dueText(toLoad, today, name));
                    toast.success(`Copied ${toLoad.length} customers. Paste it in the chat.`);
                  } catch {
                    toast.error("Could not copy. Try again.");
                  }
                }}
                className="press flex h-11 shrink-0 items-center gap-1.5 rounded-pill bg-tint px-4 font-display text-[0.9375rem] font-semibold text-deep-blue"
              >
                <Copy size={18} weight="bold" />
                Copy list
              </button>
            )
          }
          sub={
            toLoad.length ? `About ${gal(sumGallons(toLoad))} to load today` : "Nobody is expected to order today"
          }
        />
        <Segmented
          label="Driver"
          options={[{ value: "all", label: "All" }, ...drivers.map((d) => ({ value: d.id, label: d.name }))]}
          value={driverId}
          onChange={setDriverId}
        />
      </div>

      {rows.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-6 py-10 text-center">
          <CheckCircle size={28} weight="light" className="text-success-ink" />
          <p className="text-[0.9375rem] text-ink-muted">
            All caught up. Customers appear here on the day their usual order is due, learned from their past deliveries.
          </p>
        </div>
      )}

      <Group title="Overdue" rows={overdue} today={today} />
      <Group title="Today" rows={todays} today={today} />
      {/* Closed on Sundays, so Saturday's "tomorrow" is Monday. */}
      <Group title={next === nextDay ? "Tomorrow" : format(parseISO(next), "EEEE")} rows={tomorrow} today={today} />
      <Group title="Not ordered in over 2 weeks" rows={old} today={today} />
    </div>
  );
}
