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

function RailFoot({ day }: { day: LocalDay }) {
  const year = yearProgress(day.year, day.month, day.day);
  const week = isoWeek(day.iso).weekNumber;
  return (
    <div className="flex items-center gap-3 border-t border-sidebar-border px-2 pt-5">
      <YearDial day={day} detail="mark" className="w-10 shrink-0 text-primary" />
      <p className="text-sm text-muted-foreground">
        <span className="block text-sidebar-foreground">
          Day {year.dayOfYear} / {year.daysInYear}
        </span>
        <span className="block">
          Week {week}, {year.year}
        </span>
      </p>
    </div>
  );
}

/** Persist the main focus target across route and access changes. */
export function AppShell() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const day = useLocalDay();
  return (
    <div
      className="mx-auto min-h-dvh max-w-(--container) lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <header className="sticky top-0 z-40 border-b border-sidebar-border bg-sidebar text-sidebar-foreground lg:h-dvh lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="flex min-h-16 flex-col px-4 lg:h-full lg:py-7">
          <div className="flex h-16 items-center justify-between gap-3 lg:h-auto lg:pb-1">
            <Link
              to="/"
              aria-label="Addat"
              onClick={() => setOpen(false)}
              className="flex items-center min-h-11 gap-2 rounded-lg text-desk lg:px-2"
            >
              <BrandMark className="size-9 shrink-0 sm:size-10" />
              <span className="text-2xl font-bold tracking-tight">Addat</span>
            </Link>
            <Button
              ref={trigger}
              variant="outline"
              type="button"
              className="lg:hidden"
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
      <main ref={main} tabIndex={-1} className="min-w-0 wrap-anywhere">
        <div className="mx-auto w-full max-w-[72rem] px-4 py-6 sm:px-8 sm:py-10 xl:px-12 xl:py-12">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
