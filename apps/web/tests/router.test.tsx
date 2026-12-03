import { cleanup, screen } from "@testing-library/react";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { afterEach, describe, expect, it } from "vitest";
import { createAppRouter } from "../src/router";
import { renderWithQuery } from "./render-with-query";

afterEach(() => {
  cleanup();
});

function renderAt(path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  return renderWithQuery(<RouterProvider router={createAppRouter(history)} />);
}

describe("app routes", () => {
  it("renders the home view with app identity and links at /", async () => {
    renderAt("/");

    expect(await screen.findByRole("heading", { name: "Addat" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /view service status/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /about this app/i })).toBeInTheDocument();
  });

  it("renders the about view at /about", async () => {
    renderAt("/about");

    expect(await screen.findByRole("heading", { name: "About" })).toBeInTheDocument();
  });

  it("renders the not-found view with a home link for unknown paths", async () => {
    renderAt("/this-route-does-not-exist");

    expect(await screen.findByRole("heading", { name: /page not found/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to home/i })).toBeInTheDocument();
  });

  it("renders the layout navigation on every route", async () => {
    renderAt("/about");

    await screen.findByRole("heading", { name: "About" });
    expect(screen.getByRole("link", { name: /^home$/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^status$/i })).toBeInTheDocument();
  });

  it("opens the planner sign-in screen directly while public routes remain accessible", async () => {
    renderAt("/planner");
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(
      screen.queryByText("Your planner is ready for future features."),
    ).not.toBeInTheDocument();
  });
});
