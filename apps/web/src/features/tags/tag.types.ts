import type { CreateTag } from "@repo/schemas/tag";

/** Validated inputs for one tag write, discriminated by operation. */
export type TagChange =
  | { method: "POST"; value: CreateTag }
  | { method: "PATCH"; id: string; value: CreateTag }
  | { method: "DELETE"; id: string };
