import { z } from "zod";

/**
 * A uuid from the URL, body or query, normalised to lower case.
 * Ids are stored as `text` (no @db.Uuid), so the database compares them case-sensitively.
 */
export const idSchema = z.uuid().transform((v) => v.toLowerCase());
