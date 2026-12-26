import { z } from "zod";

/** Trims the display name while preserving its casing. */
export const tagNameSchema = z.string().trim().min(1).max(40);
/** Accepts six-digit hex and returns the canonical uppercase color. */
export const tagColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .toUpperCase();
/** Stable identifier used by the catalog and item routes. */
export const tagIdSchema = z.uuid();
/** Most tags one habit, task, template or milestone may carry. */
export const tagSelectionLimit = 5;
/**
 * The tags assigned to one item: zero to five distinct catalog IDs. UUID
 * letters are case-insensitive, so IDs are stored lowercase and two that
 * differ only in case are the same tag, which makes them a duplicate.
 */
export const tagSelectionSchema = z
  .array(tagIdSchema.toLowerCase())
  .max(tagSelectionLimit)
  .refine((ids) => new Set(ids).size === ids.length, "Choose each tag once")
  .meta({
    description:
      "Zero to five distinct tag IDs from your catalog, treated as a set. UUID letters are case-insensitive, so IDs that differ only in case are one tag.",
    uniqueItems: true,
  });
/** Path parameters for tag item routes; mirrors the habit params placement. */
export const tagParamsSchema = z.object({ tagId: tagIdSchema });

/** Produces the NFC and lowercase uniqueness key without changing the stored display name. */
export function normalizeTagName(name: string) {
  return name.trim().normalize("NFC").toLowerCase().normalize("NFC");
}

/** Validates and canonicalizes the editable fields for a new tag. */
export const createTagSchema = z.strictObject({
  name: tagNameSchema,
  color: tagColorSchema,
});

/** Requires at least one editable field. Omitted fields retain their persisted value. */
export const updateTagSchema = createTagSchema
  .partial()
  .refine(({ name, color }) => name !== undefined || color !== undefined, "Provide a name or color")
  .meta({ minProperties: 1 });

/** The persisted tag representation shared by API and SPA. */
export const tagSchema = createTagSchema.extend({ id: tagIdSchema });
/** Validates the complete catalog response, including an empty catalog. */
export const tagListSchema = z.array(tagSchema);

export type Tag = z.infer<typeof tagSchema>;
export type TagSelection = z.infer<typeof tagSelectionSchema>;
export type CreateTag = z.infer<typeof createTagSchema>;
export type UpdateTag = z.infer<typeof updateTagSchema>;
