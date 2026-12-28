"use client";

import { useRef, useState, useTransition } from "react";
import { format, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import { CalendarX, PencilSimple, X } from "@phosphor-icons/react/dist/ssr";
import { deleteHoliday, saveHoliday } from "@/lib/actions/client";
import type { Holiday } from "@/lib/actions/alarm";

const FIELD = "h-11 rounded-md border border-border bg-surface px-3 text-[0.9375rem]";

/** Days the station closes. The phone stops ringing on these days; the
 * server decides, so no app update is needed. */
/** Rarely used, so it sits behind a header button instead of a tab. */
export function HolidaysButton(props: { holidays: Holiday[]; today: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="press flex items-center gap-1.5 rounded-pill border border-border bg-surface px-4 py-2 font-display text-sm font-semibold text-deep-blue"
      >
        <CalendarX size={16} />
        Holidays{props.holidays.length ? ` (${props.holidays.length})` : ""}
      </button>
      <dialog
        ref={dialog}
        aria-label="Holidays"
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
        className="dialog-in m-auto w-[min(42rem,calc(100%-2rem))] bg-transparent p-0 backdrop:bg-ink/40"
      >
        <HolidaysEditor {...props} onClose={() => dialog.current?.close()} />
      </dialog>
    </>
  );
}

function HolidaysEditor({ holidays, today, onClose }: { holidays: Holiday[]; today: string; onClose: () => void }) {
  const router = useRouter();
  const [day, setDay] = useState("");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const reset = () => {
    setDay("");
    setName("");
    setEditing(null);
  };
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  // Toasts sit under a modal dialog, so the message shows inside it.
  const run = (job: () => Promise<void>) =>
    start(async () => {
      try {
        setError("");
        await job();
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      }
    });

  return (
    <section className="card max-h-[80vh] overflow-y-auto">
      <header className="flex items-start gap-3 px-5 pt-5 pb-3">
        <div className="flex-1">
          <h2 className="font-display text-lg font-semibold">Holidays</h2>
          <p className="text-sm text-ink-muted">No alarm rings on these days. Sales can still be logged if the station opens.</p>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} className="press grid h-10 w-10 place-items-center rounded-pill text-ink-muted hover:text-ink">
          <X size={20} />
        </button>
      </header>
      <form
        className="flex flex-wrap gap-2 px-5 pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await saveHoliday(day, name, editing ?? undefined);
            reset();
          });
        }}
      >
        <label className="sr-only" htmlFor="holiday-day">Date</label>
        <input id="holiday-day" type="date" min={today} required value={day} onChange={(e) => setDay(e.target.value)} className={FIELD} />
        <label className="sr-only" htmlFor="holiday-name">Name</label>
        <input id="holiday-name" required placeholder="Christmas Day" value={name} onChange={(e) => setName(e.target.value)} className={`${FIELD} min-w-0 flex-1`} />
        <button type="submit" disabled={pending} className="press h-11 rounded-pill bg-deep-blue px-5 font-display font-semibold text-white disabled:opacity-60">
          {editing ? "Save" : "Add"}
        </button>
        {editing && (
          <button type="button" onClick={reset} className="press h-11 rounded-pill px-4 font-display font-semibold text-ink-muted hover:text-ink">
            Cancel
          </button>
        )}
      </form>
      {error && (
        <p role="alert" className="px-5 pb-4 text-sm font-medium text-danger-ink">
          {error}
        </p>
      )}
      {holidays.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {holidays.map((h) => (
            <li key={h.day} className={`flex items-center gap-3 px-5 py-3 ${editing === h.day ? "bg-tint" : ""}`}>
              <span className="num w-36 shrink-0 font-semibold">{format(parseISO(h.day), "EEE, MMM d, yyyy")}</span>
              <span className="flex-1 truncate">{h.name}</span>
              <button
                type="button"
                disabled={pending}
                aria-label={`Edit ${h.name}`}
                onClick={() => {
                  setEditing(h.day);
                  setDay(h.day);
                  setName(h.name);
                  setError("");
                }}
                className="press grid h-10 w-10 place-items-center rounded-pill text-ink-muted hover:text-deep-blue"
              >
                <PencilSimple size={18} />
              </button>
              <button
                type="button"
                disabled={pending}
                aria-label={`Remove ${h.name}`}
                onClick={() => {
                  if (confirm(`Remove ${h.name}? The alarm will ring that day again.`)) run(() => deleteHoliday(h.day));
                }}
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
