import { z } from "zod";
import { filtersSchema } from "./search-input";

export const savedSearchLimit = 50;
export const savedSearchNameSchema = z.string().trim().min(1).max(60);

// Only search criteria are saved: not results, bookmark IDs, page/scroll state,
// or the clock used to anchor pagination. Relative windows run afresh.
export const savedSearchCriteriaSchema = z.object({
  version: z.literal(1),
  filters: filtersSchema,
  locationLabel: z.string().max(500).default(""),
});
export type SavedSearchCriteria = z.infer<typeof savedSearchCriteriaSchema>;
export const savedSearchSchema = z.object({
  id: z.uuid(),
  name: savedSearchNameSchema,
  criteria: savedSearchCriteriaSchema,
});
export type SavedSearch = z.infer<typeof savedSearchSchema>;
export const savedSearchListSchema = z.object({
  searches: z.array(savedSearchSchema).max(savedSearchLimit),
});
export const savedSearchChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    name: savedSearchNameSchema,
    criteria: savedSearchCriteriaSchema,
  }),
  z.object({
    action: z.literal("rename"),
    id: z.uuid(),
    name: savedSearchNameSchema,
  }),
  z.object({
    action: z.literal("replace"),
    id: z.uuid(),
    criteria: savedSearchCriteriaSchema,
  }),
  z.object({ action: z.literal("delete"), id: z.uuid() }),
]);
export type SavedSearchChange = z.infer<typeof savedSearchChangeSchema>;
export function savedSearchLink(id: string) {
  return "/#saved-search=" + encodeURIComponent(id);
}
export function savedSearchIdFromHash(hash: string) {
  const id = new URLSearchParams(hash.slice(1)).get("saved-search");
  return z.uuid().safeParse(id).success ? id : null;
}
