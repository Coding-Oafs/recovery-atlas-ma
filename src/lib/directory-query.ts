import "server-only";
import { bundledResources } from "./catalog";
import { catalogQuery } from "./catalog-query";
import { db } from "./db";
import type { Filters } from "./types";
import { meetingTimeBounds, hasMeetingTimeFilter } from "./meeting-time";
async function queryDatabaseDirectory(
  f: Filters,
  saved: string[],
  limit: number,
  options: {
    map?: { bounds: number[]; zoom: number };
    selection?: { bounds: number[]; offset: number };
    offset?: number;
    asOf?: string;
  } = {},
) {
  const values: unknown[] = [];
  const param = (v: unknown) => {
    values.push(v);
    return "$" + values.length;
  };
  const searchTime = options.asOf ? new Date(options.asOf) : new Date();
  const where = [
    "published=true",
    `(resource_kind<>'meeting' OR NULLIF(data->'meeting'->>'endsOn','') IS NULL OR (data->'meeting'->>'endsOn')::date >= (${param(searchTime.toISOString())}::timestamptz AT TIME ZONE COALESCE(data->'meeting'->>'timezone','UTC'))::date)`,
  ];
  const includeOnline = !f.format || f.format === "online";
  const online =
    "(resource_kind='meeting' AND data->'formats' ? 'online' AND NOT(data->'formats' ? 'hybrid'))";
  const withOnline = (condition: string, national = false) =>
    includeOnline
      ? `(${condition} OR (${national ? "resource_state='US' AND " : ""}${online}))`
      : condition;
  if (f.city)
    where.push(
      withOnline(`lower(trim(data->>'city'))=lower(trim(${param(f.city)}))`),
    );
  if (f.countyFips)
    where.push(
      withOnline(
        `id IN(SELECT resource_id FROM atlas_resource_county WHERE county_fips=${param(f.countyFips)})`,
      ),
    );
  if (f.state) where.push(withOnline(`resource_state=${param(f.state)}`, true));
  if (f.category === "meetings" || f.fellowship || hasMeetingTimeFilter(f))
    where.push(`resource_kind='meeting'`);
  const has = (path: string, value: string) => `${path} ? ${param(value)}`;
  if (f.category !== "all") where.push(has("data->'categories'", f.category));
  if (f.fellowship) where.push(`data->>'fellowship'=${param(f.fellowship)}`);
  const evidence: string[] = [],
    unknowns: string[] = [];
  function evidenceFilter(match: string, unknown: string) {
    evidence.push(
      f.uncertainOnly ? "(" + match + " OR " + unknown + ")" : match,
    );
    unknowns.push(unknown);
  }
  if (f.format) {
    const formats =
      f.format === "online"
        ? ["online", "hybrid"]
        : f.format === "in-person"
          ? ["in-person", "hybrid"]
          : [f.format];
    evidenceFilter(
      "(" + formats.map((s) => has("data->'formats'", s)).join(" OR ") + ")",
      "jsonb_array_length(COALESCE(data->'formats','[]'))=0",
    );
  }
  if (f.payment) {
    const p = param(f.payment);
    evidenceFilter(
      "(data->'payment' ? " +
        p +
        " OR EXISTS(SELECT 1 FROM jsonb_array_elements(data->'insurance') i WHERE i->>'name'=" +
        p +
        "))",
      "(jsonb_array_length(COALESCE(data->'payment','[]'))=0 AND jsonb_array_length(COALESCE(data->'insurance','[]'))=0)",
    );
  }
  if (f.language)
    evidenceFilter(
      has("data->'languages'", f.language),
      "jsonb_array_length(COALESCE(data->'languages','[]'))=0",
    );
  if (f.accessibility)
    evidenceFilter(
      has("data->'accessibility'", "Wheelchair access"),
      "jsonb_array_length(COALESCE(data->'accessibility','[]'))=0",
    );
  where.push(...evidence);
  if (f.uncertainOnly)
    where.push(unknowns.length ? "(" + unknowns.join(" OR ") + ")" : "false");
  if (f.service) where.push(has("data->'services'", f.service));
  if (f.population) where.push(has("data->'populations'", f.population));
  if (f.day !== "")
    where.push(
      `data->'meeting'->'days' @> ${param(JSON.stringify([Number(f.day)]))}::jsonb`,
    );
  if (f.savedOnly) where.push(`id=ANY(${param(saved)}::text[])`);
  for (const word of f.query.trim().split(/\s+/).filter(Boolean).slice(0, 10)) {
    const escaped = word.replace(/[\\%_]/g, "\\$&");
    where.push(
      `concat_ws(' ',data->>'name',data->>'city',data->>'address',data->>'description',data->>'fellowship',data->>'services',data->>'languages',data->>'populations',data->>'payment',data->>'insurance') ILIKE ${param("%" + escaped + "%")}`,
    );
  }
  let distance = "NULL::float8";
  if (f.center) {
    const lng = param(f.center.lng),
      lat = param(f.center.lat);
    const point = `ST_SetSRID(ST_MakePoint(${lng}::float8,${lat}::float8),4326)::geography`;
    distance = `ST_Distance(location,${point})/1609.344`;
    where.push(
      withOnline(
        `ST_DWithin(location,${point},${param(f.radius * 1609.344)}::float8)`,
      ),
    );
  }
  if (f.bounds) {
    const [w, s, e, n] = f.bounds;
    where.push(
      withOnline(
        `ST_Intersects(location::geometry,ST_MakeEnvelope(${param(w)}::float8,${param(s)}::float8,${param(e)}::float8,${param(n)}::float8,4326))`,
      ),
    );
  }
  const unfiltered =
    where.length === 2 && !f.uncertainOnly && !hasMeetingTimeFilter(f);
  const view = options.map?.bounds ?? options.selection?.bounds;
  if (view) {
    const [w, s, e, n] = view;
    where.push(
      `ST_Intersects(location::geometry,ST_MakeEnvelope(${param(w)}::float8,${param(s)}::float8,${param(e)}::float8,${param(n)}::float8,4326))`,
    );
  }
  const meetingOrder =
    f.category === "meetings" ||
    f.format === "online" ||
    hasMeetingTimeFilter(f);
  const bounds = meetingTimeBounds(f, searchTime),
    start = meetingOrder ? param(bounds.start.toISOString()) : "now()",
    end = bounds.end ? param(bounds.end.toISOString()) : null;
  const zone =
    "COALESCE(NULLIF(data->'meeting'->>'timezone',''),'America/New_York')";
  const wallTime = "(d::date + (data->'meeting'->>'time')::time)";
  const candidate = `(${wallTime} AT TIME ZONE ${zone})`;
  const conditions = [
    `${candidate} >= ${start}::timestamptz`,
    `(${candidate} AT TIME ZONE ${zone}) = ${wallTime}`,
  ];
  conditions.push(
    "(NULLIF(data->'meeting'->>'startsOn','') IS NULL OR d::date >= (data->'meeting'->>'startsOn')::date)",
  );
  conditions.push(
    "(NULLIF(data->'meeting'->>'endsOn','') IS NULL OR d::date <= (data->'meeting'->>'endsOn')::date)",
  );
  if (end) conditions.push(candidate + "<" + end + "::timestamptz");
  if (f.day) conditions.push("extract(dow from d)=" + param(Number(f.day)));
  if (f.startAfter || f.startBefore) {
    const local =
      "(" +
      candidate +
      " AT TIME ZONE " +
      param(f.timeZone || "America/New_York") +
      ")::time";
    const after = f.startAfter
        ? local + ">=" + param(f.startAfter) + "::time"
        : null,
      before = f.startBefore
        ? local + "<" + param(f.startBefore) + "::time"
        : null;
    conditions.push(
      after && before
        ? "(" +
            after +
            (f.startAfter! > f.startBefore! ? " OR " : " AND ") +
            before +
            ")"
        : (after || before)!,
    );
  }
  const firstSourceDay = `(${start}::timestamptz AT TIME ZONE ${zone})::date`;
  const lastSourceDay = end
    ? `LEAST(${firstSourceDay}+34, (${end}::timestamptz AT TIME ZONE ${zone})::date)`
    : `${firstSourceDay}+34`;
  const next = `(SELECT min(${candidate}) FROM generate_series(${firstSourceDay}, ${lastSourceDay}, interval '1 day') d WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(data->'meeting'->'exceptions','[]'::jsonb)) e WHERE e->>'date'=d::date::text AND e->>'cancelled'='true') AND data->'meeting'->'days' @> to_jsonb(ARRAY[extract(dow from d)::int]) AND ${conditions.join(" AND ")})`;
  const nextColumn = meetingOrder
    ? `CASE WHEN data->'meeting' IS NOT NULL AND data->'meeting' <> 'null'::jsonb THEN ${next} ELSE NULL END`
    : "NULL::timestamptz";
  const baseOrder = meetingOrder
    ? "next_meeting NULLS LAST, name"
    : f.center
      ? "distance NULLS LAST, name"
      : "name";
  const order =
    (f.prioritizeRecovery !== false ? "registry_rank," : "") + baseOrder;
  const base = `WITH matched AS NOT MATERIALIZED(SELECT id,data,location,CASE WHEN resource_source LIKE 'NPPES%' THEN 1 ELSE 0 END AS registry_rank,resource_name AS name,resource_kind AS kind,${distance} AS distance,${nextColumn} AS next_meeting FROM resources WHERE ${where.join(" AND ")}),filtered AS NOT MATERIALIZED(SELECT * FROM matched ${hasMeetingTimeFilter(f) ? "WHERE next_meeting IS NOT NULL" : ""})`;
  if (options.map) {
    const zoom = Math.floor(options.map.zoom),
      size = ((40075016.68557849 / 2 ** zoom) * (zoom >= 14 ? 12 : 55)) / 512;
    const grouped = `,grouped AS(
      SELECT ST_X(cell) AS x,ST_Y(cell) AS y,min(id) AS id,min(kind) AS kind,
        sum(weight)::int AS count,sum(lat*weight)/sum(weight) AS lat,
        sum(lng*weight)/sum(weight) AS lng,
        ARRAY[min(lng)-0.0000001,min(lat)-0.0000001,max(lng)+0.0000001,max(lat)+0.0000001] AS bounds
      FROM projected GROUP BY cell
    ), points AS(
      SELECT CASE WHEN count=1 THEN id ELSE 'group-'||x||'-'||y END AS id,
        CASE WHEN count=1 THEN kind ELSE 'cluster' END AS kind,count,lat,lng,bounds
      FROM grouped
    ) SELECT COALESCE(jsonb_agg(to_jsonb(p)),'[]') AS pins,
      COALESCE(sum(count),0)::int AS represented`;
    if (unfiltered && zoom <= 6) {
      const [cached] = await db().query(
        `WITH snapshot AS(SELECT data FROM atlas_directory_stats WHERE id='map-points'),
        projected AS(
          SELECT p.*,ST_SnapToGrid(ST_Transform(ST_SetSRID(ST_MakePoint(p.lng,p.lat),4326),3857),$5::float8) AS cell
          FROM snapshot CROSS JOIN LATERAL jsonb_to_recordset(data) AS p(lng float8,lat float8,id text,kind text,weight int)
          WHERE p.lng BETWEEN $1 AND $3 AND p.lat BETWEEN $2 AND $4
        )${grouped}, EXISTS(SELECT 1 FROM snapshot) AS cached FROM points p`,
        [...options.map.bounds, size],
      );
      if (cached.cached)
        return { pins: cached.pins, represented: Number(cached.represented) };
    }
    const cell = param(size);
    const query = `${base},projected AS(
      SELECT id,kind,ST_X(location::geometry) AS lng,ST_Y(location::geometry) AS lat,
        1 AS weight,ST_SnapToGrid(ST_Transform(location::geometry,3857),${cell}::float8) AS cell
      FROM filtered WHERE location IS NOT NULL
    )${grouped} FROM points p`;
    const [row] = await db().query(query, values);
    return { pins: row.pins, represented: Number(row.represented) };
  }
  const countRows =
    "SELECT count(*) AS total,count(*) FILTER(WHERE location IS NULL) AS online_or_unmapped,count(location) AS mapped FROM filtered";
  const counts =
    unfiltered && !view
      ? `SELECT (data->>'total')::bigint AS total,(data->>'total')::bigint-(data->>'mapped')::bigint AS online_or_unmapped,(data->>'mapped')::bigint AS mapped FROM atlas_directory_stats WHERE id='coverage' UNION ALL SELECT fallback.* FROM (${countRows}) fallback WHERE NOT EXISTS(SELECT 1 FROM atlas_directory_stats WHERE id='coverage')`
      : countRows;
  const query = `${base},page AS(SELECT data,row_number() OVER(ORDER BY ${order},id) AS position FROM filtered ORDER BY ${order},id LIMIT ${param(limit)} OFFSET ${param(options.selection?.offset ?? options.offset ?? 0)}),counts AS(${counts}) SELECT counts.*,COALESCE((SELECT jsonb_agg(data ORDER BY position) FROM page),'[]') AS resources FROM counts`;
  const rows = await db().query(query, values);
  return {
    ...rows[0],
    total: Number(rows[0].total),
    mapped: Number(rows[0].mapped),
    online_or_unmapped: Number(rows[0].online_or_unmapped),
  };
}

export async function queryDirectory(
  f: Filters,
  saved: string[],
  limit: number,
  options: Parameters<typeof queryDatabaseDirectory>[3] = {},
) {
  if (!process.env.DATABASE_URL)
    return catalogQuery(bundledResources(), f, saved, limit, options);
  return queryDatabaseDirectory(f, saved, limit, options);
}
