"use client";

import { useState, useTransition } from "react";
import { format, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { X } from "@phosphor-icons/react/dist/ssr";
import { deleteHoliday, saveHoliday } from "@/lib/actions/client";
import type { Holiday } from "@/lib/actions/alarm";

const FIELD = "h-11 rounded-md border border-border bg-surface px-3 text-[0.9375rem]";

/** Days the station closes. The phone stops ringing on these days; the
 * server decides, so no app update is needed. */
export function HolidaysEditor({ holidays, today }: { holidays: Holiday[]; today: string }) {
  const router = useRouter();
  const [day, setDay] = useState("");
  const [name, setName] = useState("");
  const [pending, start] = useTransition();

  const run = (job: () => Promise<void>, done: string) =>
    start(async () => {
      try {
        await job();
        toast.success(done);
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Something went wrong. Try again.");
      }
    });

  return (
    <section className="card max-w-2xl">
      <header className="px-5 pt-5 pb-3">
        <h2 className="font-display text-lg font-semibold">Holidays</h2>
        <p className="text-sm text-ink-muted">No alarm rings on these days. Sales can still be logged if the station opens.</p>
      </header>
      <form
        className="flex flex-wrap gap-2 px-5 pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await saveHoliday(day, name);
            setDay("");
            setName("");
          }, "Holiday saved");
        }}
      >
        <label className="sr-only" htmlFor="holiday-day">Date</label>
        <input id="holiday-day" type="date" min={today} required value={day} onChange={(e) => setDay(e.target.value)} className={FIELD} />
        <label className="sr-only" htmlFor="holiday-name">Name</label>
        <input id="holiday-name" required placeholder="Christmas Day" value={name} onChange={(e) => setName(e.target.value)} className={`${FIELD} min-w-0 flex-1`} />
        <button type="submit" disabled={pending} className="press h-11 rounded-pill bg-deep-blue px-5 font-display font-semibold text-white disabled:opacity-60">
          Add
        </button>
      </form>
      {holidays.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {holidays.map((h) => (
            <li key={h.day} className="flex items-center gap-3 px-5 py-3">
              <span className="num w-36 shrink-0 font-semibold">{format(parseISO(h.day), "EEE, MMM d, yyyy")}</span>
              <span className="flex-1 truncate">{h.name}</span>
              <button
                type="button"
                disabled={pending}
                aria-label={`Remove ${h.name}`}
                onClick={() => run(() => deleteHoliday(h.day), "Holiday removed")}
                className="press grid h-10 w-10 place-items-center rounded-pill text-ink-muted hover:text-danger-ink"
              >
                <X size={18} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-border px-5 py-6 text-center text-ink-muted">No upcoming holidays.</p>
      )}
    </section>
  );
}
