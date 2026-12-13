import { healthResponseSchema } from "@repo/schemas/health-response";
import { queryOptions } from "@tanstack/react-query";
import { requestPublic } from "@/shared/http/request";
import { RequestError } from "@/shared/http/request.types";

/** Public status read: no credentials, validated body and safe failure messages. */
export const healthQuery = queryOptions({
  queryKey: ["health"],
  staleTime: 0,
  networkMode: "always",
  retry: false,
  queryFn: async ({ signal }) => {
    try {
      return await requestPublic("/api/health", {
        signal,
        parse: (body) => {
          const parsed = healthResponseSchema.safeParse(body);
          if (!parsed.success) throw new Error("API returned an unexpected payload");
          return parsed.data;
        },
      });
    } catch (error) {
      if (error instanceof RequestError) {
        throw new Error(`API responded with HTTP ${error.status}`, { cause: error });
      }
      throw error;
    }
  },
});
