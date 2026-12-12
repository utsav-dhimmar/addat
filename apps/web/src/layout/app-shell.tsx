import { useRef, useState } from "react";
import { Outlet } from "@tanstack/react-router";
import { CalendarCheck, Menu, X } from "lucide-react";
import { Navigation } from "@/layout/navigation";

/** Keeps the main focus target mounted across route and access changes. */
export function AppShell() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  return (
    <div
      className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <header className="border-b border-sidebar-border bg-sidebar px-4 text-sidebar-foreground lg:border-r lg:border-b-0">
        <div className="lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-auto lg:py-5">
          <div className="flex items-center justify-between py-3 lg:mb-6 lg:px-3">
            <span className="flex items-center gap-2 text-xl font-semibold tracking-tight">
              <CalendarCheck aria-hidden="true" />
              Addat
            </span>
            <button
              ref={trigger}
              type="button"
              className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm lg:hidden"
              aria-expanded={open}
              aria-controls="navigation"
              onClick={() => setOpen(!open)}
            >
              {open ? <X aria-hidden="true" size={16} /> : <Menu aria-hidden="true" size={16} />}
              Menu
            </button>
          </div>
          <Navigation
            open={open}
            onSelect={() => {
              setOpen(false);
              main.current?.focus();
            }}
          />
        </div>
      </header>
      <main
        ref={main}
        tabIndex={-1}
        className="mx-auto w-full min-w-0 max-w-6xl wrap-anywhere px-4 py-7 sm:p-8 xl:p-12"
      >
        <Outlet />
      </main>
    </div>
  );
}
