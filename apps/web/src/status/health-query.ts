import { healthResponseSchema } from "@repo/schemas/health-response";
import { queryOptions } from "@tanstack/react-query";

export const healthQuery = queryOptions({
  queryKey: ["health"],
  networkMode: "always",
  retry: false,
  queryFn: async ({ signal }) => {
    const response = await fetch("/api/health", { signal });
    if (!response.ok) {
      throw new Error(`API responded with HTTP ${response.status}`);
    }
    const body: unknown = await response.json();
    const parsed = healthResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new Error("API returned an unexpected payload");
    }
    return parsed.data;
  },
});
