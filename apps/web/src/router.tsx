import { CalendarCheck } from "lucide-react";
import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
} from "@tanstack/react-router";
import type { RouterHistory } from "@tanstack/react-router";
import { AboutPage } from "./pages/about-page";
import { HomePage } from "./pages/home-page";
import { NotFoundPage } from "./pages/not-found-page";
import { PlannerPage } from "./pages/planner-page";
import { StatusPage } from "./pages/status-page";

function RootLayout() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <nav className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-semibold">
            <CalendarCheck className="size-5 text-emerald-600" aria-hidden="true" />
            Addat
          </Link>
          <Link
            to="/"
            activeOptions={{ exact: true }}
            activeProps={{ className: "font-semibold text-emerald-700" }}
            className="text-slate-600 hover:text-slate-900"
          >
            Home
          </Link>
          <Link
            to="/status"
            activeProps={{ className: "font-semibold text-emerald-700" }}
            className="text-slate-600 hover:text-slate-900"
          >
            Status
          </Link>
          <Link
            to="/about"
            activeProps={{ className: "font-semibold text-emerald-700" }}
            className="text-slate-600 hover:text-slate-900"
          >
            About
          </Link>
          <Link to="/planner" className="text-slate-600 hover:text-slate-900">
            Planner
          </Link>
          <Link
            to="/habits"
            className="text-slate-600 hover:text-slate-900"
            activeProps={{ className: "font-semibold text-emerald-700" }}
          >
            Habits
          </Link>
          <Link
            to="/tags"
            className="text-slate-600 hover:text-slate-900"
            activeProps={{ className: "font-semibold text-emerald-700" }}
          >
            Tags
          </Link>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HomePage,
});

const statusRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/status",
  component: StatusPage,
});

const aboutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/about",
  component: AboutPage,
});

const plannerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/planner",
  component: PlannerPage,
});

const tagsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tags",
  component: lazyRouteComponent(() => import("./pages/tags-page"), "TagsPage"),
});

const habitsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/habits",
  component: lazyRouteComponent(() => import("./pages/habits-page"), "HabitsPage"),
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  statusRoute,
  aboutRoute,
  plannerRoute,
  habitsRoute,
  tagsRoute,
]);

export function createAppRouter(history?: RouterHistory) {
  return createRouter(history ? { routeTree, history } : { routeTree });
}

export const router = createAppRouter();

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
