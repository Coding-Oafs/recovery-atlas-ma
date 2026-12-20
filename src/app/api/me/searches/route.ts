import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { member, privateHeaders } from "@/lib/member";
import { sameOrigin, rateLimit } from "@/lib/security";
import {
  savedSearchChangeSchema,
  savedSearchLimit,
  savedSearchListSchema,
} from "@/lib/saved-search";

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: privateHeaders });

function accountChanged(request: NextRequest, userId: string) {
  const expected = request.headers.get("x-atlas-account");
  return expected !== null && expected !== userId;
}
export async function GET(request: NextRequest) {
  try {
    const user = await member();
    if (!user)
      return reply({ error: "Sign in to see your saved searches." }, 401);
    if (accountChanged(request, user.id))
      return reply(
        { error: "Your account changed. Refresh before continuing." },
        409,
      );
    const searches =
      await db()`SELECT id,name,criteria FROM atlas_saved_search WHERE user_id=${user.id} ORDER BY updated_at DESC,id`;
    return reply(savedSearchListSchema.parse({ searches }));
  } catch {
    return reply({ error: "Saved searches are temporarily unavailable." }, 503);
  }
}

export async function POST(request: NextRequest) {
  if (!(await sameOrigin())) return reply({ error: "Invalid origin." }, 403);
  try {
    const user = await member();
    if (!user)
      return reply({ error: "Sign in to save searches to your account." }, 401);
    if (accountChanged(request, user.id))
      return reply(
        { error: "Your account changed. Refresh before continuing." },
        409,
      );
    if (!(await rateLimit("saved-searches:" + user.id, 120, 10)))
      return reply(
        { error: "Please wait before changing saved searches again." },
        429,
      );
    const input = savedSearchChangeSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success)
      return reply(
        { error: "Invalid search name or filters. Check them and try again." },
        400,
      );
    const body = input.data;
    const sql = db();
    if (body.action === "create") {
      // Serialize creates for this account so concurrent devices respect the cap.
      const [, rows] = await sql.transaction([
        sql`SELECT id FROM atlas_user WHERE id=${user.id} FOR UPDATE`,
        sql`INSERT INTO atlas_saved_search(user_id,name,criteria)
            SELECT ${user.id},${body.name},${JSON.stringify(body.criteria)}::jsonb
            WHERE (SELECT count(*) FROM atlas_saved_search WHERE user_id=${user.id})<${savedSearchLimit}
            ON CONFLICT(user_id,name) DO NOTHING RETURNING id,name,criteria`,
      ]);
      if (!rows.length)
        return reply(
          {
            error:
              "Choose a new name or remove an existing search. You can keep up to 50 searches.",
          },
          409,
        );
      return reply({ search: rows[0] }, 201);
    }
    const rows =
      body.action === "rename"
        ? await sql`UPDATE atlas_saved_search SET name=${body.name},updated_at=now() WHERE id=${body.id}::uuid AND user_id=${user.id} RETURNING id,name,criteria`
        : body.action === "replace"
          ? await sql`UPDATE atlas_saved_search SET criteria=${JSON.stringify(body.criteria)}::jsonb,updated_at=now() WHERE id=${body.id}::uuid AND user_id=${user.id} RETURNING id,name,criteria`
          : await sql`DELETE FROM atlas_saved_search WHERE id=${body.id}::uuid AND user_id=${user.id} RETURNING id`;
    if (!rows.length) return reply({ error: "Saved search not found." }, 404);
    return reply(body.action === "delete" ? { ok: true } : { search: rows[0] });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    )
      return reply({ error: "A saved search already uses that name." }, 409);
    return reply(
      { error: "Could not update saved searches. Please try again." },
      503,
    );
  }
}
