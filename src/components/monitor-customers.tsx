"use client";

import { useDeferredValue, useState } from "react";
import { format, parseISO } from "date-fns";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import { peso, priceLabel } from "@/lib/format";
import type { Customer } from "@/lib/supabase/types";

/** Every customer's details in one searchable table, for the monitor. */
export function MonitorCustomers({ customers, drivers }: { customers: Customer[]; drivers: Record<string, string> }) {
  const [query, setQuery] = useState("");
  const needle = useDeferredValue(query).trim().toLowerCase();
  const shown = needle
    ? customers.filter((c) => [c.name, c.area, c.address, c.phone].some((v) => v?.toLowerCase().includes(needle)))
    : customers;
  const day = (iso: string | null) => (iso ? format(parseISO(iso), "MMM d") : "-");

  return (
    <>
      <label className="mb-3 flex h-12 max-w-md items-center gap-2 rounded-md border border-border bg-surface px-4">
        <MagnifyingGlass size={18} className="text-ink-muted" aria-hidden />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, area or phone"
          aria-label="Search customers"
          className="min-w-0 flex-1 bg-transparent outline-none"
        />
      </label>
      <div className="card max-h-[32rem] overflow-auto">
        <table className="w-full text-left text-[0.9375rem]">
          <thead className="sticky top-0 border-b border-border bg-surface text-sm text-ink-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Area</th>
              <th className="px-3 py-2 font-medium">Phone</th>
              <th className="px-3 py-2 font-medium">Driver</th>
              <th className="px-3 py-2 font-medium">Price</th>
              <th className="px-3 py-2 text-right font-medium">Owes</th>
              <th className="px-3 py-2 font-medium">Last order</th>
              <th className="px-4 py-2 font-medium">Next due</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-2 font-medium">{c.name}</td>
                <td className="px-3 py-2 text-ink-muted">{c.area || c.address || "-"}</td>
                <td className="num px-3 py-2">{c.phone || "-"}</td>
                <td className="px-3 py-2">{drivers[c.driver_id] ?? "-"}</td>
                <td className="px-3 py-2 text-ink-muted">{c.price_per_gallon == null ? "Station price" : priceLabel(c)}</td>
                <td className={`num px-3 py-2 text-right ${Number(c.balance) > 0 ? "font-semibold text-danger-ink" : "text-ink-muted"}`}>
                  {Number(c.balance) > 0 ? peso(c.balance) : "-"}
                </td>
                <td className="num px-3 py-2">{c.last_transaction_at ? format(new Date(c.last_transaction_at), "MMM d") : "-"}</td>
                <td className="num px-4 py-2">{day(c.expected_next_date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="px-4 py-6 text-center text-ink-muted">No customer matches.</p>}
      </div>
    </>
  );
}
