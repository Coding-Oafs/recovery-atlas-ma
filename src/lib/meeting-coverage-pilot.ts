export const meetingCoveragePilots = [
  {
    label: "Greater Boston",
    counties: ["25025", "25017", "25021"],
    area: "Suffolk, Middlesex and Norfolk counties",
    publisher: "AA Boston Central Service Office",
    url: "https://aaboston.org/meetings",
  },
  {
    label: "Alameda County",
    counties: ["06001"],
    area: "Alameda County",
    publisher: "East Bay Intergroup AA",
    url: "https://eastbayaa.org/meetings",
  },
] as const;

export type MeetingCoverageRow = {
  fips: string;
  county: string;
  boundaryDate: string;
  available: boolean;
  fellowship: string | null;
  meetings: number;
  withAddress: number;
  oldestReview: string | null;
  newestReview: string | null;
};

export const meetingCoverageSql = `
WITH pilot_counties AS (
  SELECT fips, name, state, boundary, source_date
  FROM atlas_county
  WHERE fips = ANY($1::text[])
)
SELECT c.fips, c.name AS county, c.source_date::text AS "boundaryDate",
  c.boundary IS NOT NULL AS available,
  counts.fellowship, COALESCE(counts.meetings, 0) AS meetings,
  COALESCE(counts.with_address, 0) AS "withAddress",
  counts.oldest_review AS "oldestReview", counts.newest_review AS "newestReview"
FROM pilot_counties c
LEFT JOIN LATERAL (
  SELECT r.data->>'fellowship' AS fellowship,
    count(DISTINCT r.id)::int AS meetings,
    count(DISTINCT r.id) FILTER (WHERE NULLIF(btrim(r.data->>'address'), '') IS NOT NULL)::int AS with_address,
    min(r.data->>'sourceCheckedAt') AS oldest_review,
    max(r.data->>'sourceCheckedAt') AS newest_review
  FROM resources r
  WHERE r.published AND r.resource_kind = 'meeting' AND r.resource_state = c.state
    AND (r.data->'formats' ? 'in-person' OR r.data->'formats' ? 'hybrid')
    AND r.data->>'coordinateAccuracy' = 'address'
    AND r.location IS NOT NULL
    AND ST_Contains(c.boundary, r.location::geometry)
  GROUP BY 1
) counts ON true
ORDER BY c.name, counts.fellowship NULLS LAST`;

export const nationalMeetingCoverageSql = `
SELECT count(*)::int AS meetings,
  count(*) FILTER (WHERE data->'meeting'->>'joinUrl' LIKE 'https://%')::int AS "withJoin",
  min(data->>'sourceCheckedAt') AS "oldestReview",
  max(data->>'sourceCheckedAt') AS "newestReview"
FROM resources
WHERE published AND resource_kind = 'meeting' AND resource_state = 'US'
  AND data->'formats' ? 'online'`;
