import { useRef, useState } from "react";
import { Link, Outlet } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { isoWeek } from "@repo/domain/iso-week";
import { Button } from "@repo/ui/components/button";
import { BrandMark } from "@/layout/brand";
import { Navigation } from "@/layout/navigation";
import { YearDial } from "@/layout/year-dial";
import { useLocalDay } from "@/shared/local-day";
import type { LocalDay } from "@/shared/local-day";
import { yearProgress } from "@/shared/year-progress";

/** The desk's footer: where today sits in the year. Desktop only; the sheet has its own copy. */
function RailFoot({ day }: { day: LocalDay }) {
  const year = yearProgress(day.year, day.month, day.day);
  const week = isoWeek(day.iso).weekNumber;
  return (
    <div className="flex items-center gap-3 border-t border-sidebar-border pt-5">
      <YearDial day={day} detail="mark" className="w-14 shrink-0" />
      <p className="eyebrow text-muted-foreground">
        <span className="block text-sidebar-foreground">
          Day {year.dayOfYear} / {year.daysInYear}
        </span>
        <span className="block">
          W{week} · {year.year}
        </span>
      </p>
    </div>
  );
}

/**
 * The application shell: an indigo desk that holds the rail, and the khadi
 * sheet where every route renders. It keeps the main focus target mounted
 * across route and access changes.
 */
export function AppShell() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const day = useLocalDay();
  return (
    <div
      className="min-h-dvh bg-desk lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <header className="desk sticky top-0 z-40 lg:h-dvh lg:overflow-y-auto">
        <div className="flex min-h-16 flex-col px-4 sm:px-5 lg:h-full lg:py-7">
          <div className="flex h-16 items-center justify-between gap-3 lg:h-auto lg:pb-1">
            <Link
              to="/"
              aria-label="Addat"
              className="flex items-center gap-3 rounded-xl outline-none"
            >
              <BrandMark className="size-9 shrink-0 sm:size-10" />
              <span className="flex flex-col gap-1.5">
                <span className="font-display text-[1.75rem] leading-none">Addat</span>
                <span className="eyebrow text-muted-foreground">Habit ledger</span>
              </span>
            </Link>
            <Button
              ref={trigger}
              variant="outline"
              type="button"
              className="border-khadi/25 bg-transparent text-sidebar-foreground hover:border-khadi/40 hover:bg-sidebar-accent hover:text-sidebar-foreground aria-expanded:bg-sidebar-accent aria-expanded:text-sidebar-foreground lg:hidden"
              aria-expanded={open}
              aria-controls="navigation"
              onClick={() => setOpen(!open)}
            >
              {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
              Menu
            </Button>
          </div>
          <Navigation
            open={open}
            onSelect={() => {
              setOpen(false);
              main.current?.focus();
            }}
          />
          <div className="mt-auto hidden pt-8 lg:block">
            <RailFoot day={day} />
          </div>
        </div>
      </header>
      <main
        ref={main}
        tabIndex={-1}
        // Below the desktop breakpoint the sheet must fill the viewport under the
        // 4rem header, or short routes leave the desk showing beneath them.
        className="sheet min-h-[calc(100dvh-4rem)] min-w-0 flex-1 wrap-anywhere lg:min-h-0 lg:rounded-tl-[2.5rem]"
      >
        <div className="mx-auto w-full max-w-[76rem] px-4 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12 xl:px-14 xl:py-14">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
