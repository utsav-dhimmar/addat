import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StatusPage } from "../src/pages/status-page";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubFetchWith(body: unknown, status: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { "content-type": "application/json" },
        }),
    ),
  );
}

describe("StatusPage", () => {
  it("shows a loading state first, then the live status on success", async () => {
    stubFetchWith(
      { status: "ok", service: "addat-api", timestamp: "2026-11-29T12:00:00.000Z" },
      200,
    );

    render(<StatusPage />);

    expect(screen.getByText(/checking service status/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /service status/i })).toBeInTheDocument();
    });
    expect(screen.getByText("ok")).toBeInTheDocument();
    expect(screen.getByText("addat-api")).toBeInTheDocument();
    expect(screen.getByText("2026-11-29T12:00:00.000Z")).toBeInTheDocument();
  });

  it("shows an error state when the API is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    render(<StatusPage />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByText(/could not reach the api/i)).toBeInTheDocument();
  });

  it("shows an error state when the API returns an unexpected payload", async () => {
    stubFetchWith({ unexpected: true }, 200);

    render(<StatusPage />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByText(/unexpected payload/i)).toBeInTheDocument();
  });

  it("shows an error state when the API responds with an error status", async () => {
    stubFetchWith({ error: "boom" }, 500);

    render(<StatusPage />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByText(/http 500/i)).toBeInTheDocument();
  });
});
