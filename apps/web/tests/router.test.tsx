import { act, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestRouter, renderAt, renderWithQuery, testQueryClient } from "./test-utils";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("app routes", () => {
  it("dismisses the compact menu and focuses main on selection", async () => {
    renderAt("/missing");
    const menu = await screen.findByRole("button", { name: "Menu" });
    expect(menu).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");
    const nav = screen.getByRole("navigation");
    expect(
      within(nav)
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual(["/", "/habits", "/planner", "/tags", "/about", "/status"]);
    expect(nav.querySelector("[aria-current]")).toBeNull();
    const link = within(nav).getByText("About");
    fireEvent.keyDown(link, { key: "Escape" });
    expect(menu).toHaveFocus();
    expect(menu).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(menu);
    fireEvent.click(link);
    await screen.findByRole("heading", { name: "About" });
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("main")).toHaveFocus();
    expect(nav.querySelectorAll("[aria-current]")).toHaveLength(1);
    expect(link).toHaveAttribute("aria-current", "page");
  });
  it("renders the home view with app identity and links at /", async () => {
    renderAt("/");

    expect(await screen.findByRole("heading", { name: "Addat Home" })).toBeInTheDocument();
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("link", { name: "Track habits" })).toHaveAttribute("href", "/habits");
    expect(main.getByRole("link", { name: /^Habits / })).toHaveAttribute("href", "/habits");
    expect(main.getByRole("link", { name: /^Planner .*yearly milestones/ })).toHaveAttribute(
      "href",
      "/planner",
    );
    expect(main.getByRole("link", { name: /^Tags / })).toHaveAttribute("href", "/tags");
    expect(await screen.findByRole("link", { name: /view service status/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /about this app/i })).toBeInTheDocument();
  });

  it("renders the about view at /about", async () => {
    renderAt("/about");
    expect(await screen.findByText(/repeating tasks and yearly milestones/)).toBeVisible();
    expect(screen.queryByText("Still to come")).toBeNull();

    expect(await screen.findByRole("heading", { name: "About" })).toBeInTheDocument();
    expect(screen.getByText(/correct earlier entries/)).toBeInTheDocument();
  });

  it("renders the not-found view with a home link for unknown paths", async () => {
    renderAt("/this-route-does-not-exist");

    expect(await screen.findByRole("heading", { name: /page not found/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: /back to home/i }));
    await screen.findByRole("heading", { name: "Addat Home" });
  });

  it("renders the layout navigation on every route", async () => {
    renderAt("/about");

    await screen.findByRole("heading", { name: "About" });
    expect(screen.getByRole("link", { name: /^home$/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^status$/i })).toBeInTheDocument();
  });

  it("opens the planner sign-in screen directly while public routes remain accessible", async () => {
    renderAt("/planner");
    expect(
      await screen.findByRole("button", { name: "Sign in with Google" }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Focus of the Week")).not.toBeInTheDocument();
  });

  it.each([
    ["/", "Addat Home"],
    ["/about", "About"],
  ])("accepts direct entry to %s", async (path, heading) => {
    renderAt(path);
    expect(
      await screen.findByRole("heading", { name: heading }, { timeout: 3000 }),
    ).toBeInTheDocument();
  });

  it("accepts direct entry to the public status view", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        Response.json({
          status: "ok",
          service: "addat-api",
          timestamp: "2026-12-12T00:00:00.000Z",
        }),
      ),
    );
    renderAt("/status");
    expect(await screen.findByRole("heading", { name: /service status/i })).toBeInTheDocument();
  });

  it("restores the matching view and current link with back and forward", async () => {
    const history = createMemoryHistory({ initialEntries: ["/about", "/habits"] });
    history.go(1);
    const router = createTestRouter("/habits", history);
    await router.load();
    const client = testQueryClient();
    renderWithQuery(<RouterProvider router={router} />, client);
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^habits$/i })).toHaveAttribute("aria-current", "page");

    await act(async () => history.back());
    expect(await screen.findByRole("heading", { name: "About" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^about$/i })).toHaveAttribute("aria-current", "page");

    await act(async () => history.forward());
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
  });
});
