import type { CreateTag, Tag, UpdateTag } from "@repo/schemas/tag";

/**
 * Storage for one owner's tag catalog. The owner is fixed when the repository
 * is created, and every operation initializes the starter tags on first access.
 * Expected failures raise `TagRepositoryError`; storage and decoding errors
 * propagate unchanged.
 */
export interface TagRepository {
  /** Returns all persisted tags, ordered by display name. */
  list(): Promise<Tag[]>;
  /**
   * Reserves the normalized name and returns the new tag.
   * @throws {TagRepositoryError} If the name is in use.
   */
  create(input: CreateTag): Promise<Tag>;
  /**
   * Applies the supplied fields while preserving the tag ID.
   * @throws {TagRepositoryError} If the tag is missing or the name is in use.
   */
  update(id: string, input: UpdateTag): Promise<Tag>;
  /**
   * Releases the name for reuse.
   * @throws {TagRepositoryError} If the tag is missing.
   */
  remove(id: string): Promise<void>;
}
