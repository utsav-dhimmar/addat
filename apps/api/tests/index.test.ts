import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "@repo/schemas/health-response";
import { weekInfoResponseSchema } from "@repo/schemas/week-info";
import app from "../src/index";

describe("GET /api/health", () => {
  it("returns 200 with a schema-valid JSON body, without credentials", async () => {
    const res = await app.request("/api/health");

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");

    const body: unknown = await res.json();
    const parsed = healthResponseSchema.parse(body);
    expect(parsed.status).toBe("ok");
    expect(parsed.service).toBe("addat-api");
  });
});

describe("GET /api/week-info", () => {
  it("returns typed week info for a valid date", async () => {
    const res = await app.request("/api/week-info?date=2026-01-01");

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");

    const body: unknown = await res.json();
    expect(weekInfoResponseSchema.parse(body)).toEqual({
      date: "2026-01-01",
      weekNumber: 1,
      weekYear: 2026,
      label: "2026-W01",
    });
  });

  it("returns 400 JSON when the date is missing", async () => {
    const res = await app.request("/api/week-info");

    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toContain("application/json");

    const body: unknown = await res.json();
    expect(body).toEqual({ error: "Invalid query: 'date' must be an ISO date (YYYY-MM-DD)" });
  });

  it("returns 400 JSON when the date is not ISO-formatted", async () => {
    const res = await app.request("/api/week-info?date=01/01/2026");

    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toContain("application/json");
  });

  it("uses the first date when the query repeats it", async () => {
    const response = await app.request("/api/week-info?date=2026-01-01&date=invalid");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ date: "2026-01-01" });
    expect((await app.request("/api/week-info?date=invalid&date=2026-01-01")).status).toBe(400);
  });
});

describe("unknown /api/* paths", () => {
  it("returns JSON 404 and never HTML", async () => {
    const res = await app.request("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/json");

    const text = await res.text();
    expect(text).not.toContain("<html");
    expect(JSON.parse(text)).toHaveProperty("error");
  });
});
