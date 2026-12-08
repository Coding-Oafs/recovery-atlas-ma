"use server";
import { db } from "@/lib/db";
import { correctionSubmissionSchema } from "@/lib/corrections";
import { rateLimit, sameOrigin } from "@/lib/security";

export async function submitCorrection(input: unknown) {
  if (!(await sameOrigin()))
    return { error: "Please submit from this website." };
  const parsed = correctionSubmissionSchema.safeParse(input);
  if (!parsed.success)
    return {
      error:
        typeof input === "object" &&
        input !== null &&
        "issue" in input &&
        input.issue
          ? "Check the listing and any source link, then try again."
          : "Add at least 15 characters and a valid https source link, if provided.",
    };
  try {
    if (!(await rateLimit("submission", 6)))
      return { error: "Too many submissions. Please try again later." };
    const { kind, resourceId, issue, message, sourceUrl } = parsed.data;
    const [saved] = await db()`
      INSERT INTO submissions(resource_id, kind, issue, message, source_url)
      SELECT ${resourceId || null}, ${kind}, ${issue ?? null}, ${message}, ${sourceUrl}
      WHERE ${kind} = 'new'
        OR EXISTS(SELECT 1 FROM resources WHERE id = ${resourceId} AND published)
      RETURNING id
    `;
    return saved
      ? { success: true }
      : { error: "This listing is no longer published." };
  } catch {
    return {
      error:
        "The review inbox is temporarily unavailable. Please try again later.",
    };
  }
}
