import { createClient } from "@supabase/supabase-js";
import config from "../config/index.js";

const BATCH_SIZE = 1000;
const CACHE_TTL = 30 * 1000;
const cache = new Map();
let client = null;

function database() {
  const { url, secretKey } = config.newspaperSupabase;
  if (!url || !secretKey) throw new Error("The newspaper database is not configured.");
  client ??= createClient(url, secretKey);
  return client;
}

async function fetchAll(buildQuery) {
  const rows = [];
  while (true) {
    const { data, error, count } = await buildQuery(database().from("responses"))
      .range(rows.length, rows.length + BATCH_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (!data.length || rows.length >= count) return rows;
  }
}

async function cached(key, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.fetchedAt < CACHE_TTL) return hit.data;
  const data = await load();
  cache.set(key, { data, fetchedAt: Date.now() });
  return data;
}

export const getResponses = (issueId) => fetchAll((table) => table
  .select("id, data, created_at", { count: "exact" })
  .eq("issue_id", issueId)
  .order("created_at", { ascending: false })
  .order("id", { ascending: false })
);

export const hasKey = (response, key) => (
  Object.hasOwn(Object(response.data), key)
);

export const getIssues = () => cached("issues", async () => {
  const rows = await fetchAll((table) => table
    .select("issue_id", { count: "exact" })
    .order("issue_id", { ascending: false })
    .order("id", { ascending: false })
  );
  const issues = new Map();
  for (const { issue_id } of rows) {
    issues.set(issue_id, (issues.get(issue_id) ?? 0) + 1);
  }
  return [...issues];
});

export const getKeys = (issueId) => cached(`keys:${issueId}`, async () => {
  const keys = new Map();
  for (const { data } of await getResponses(issueId)) {
    for (const key of Object.keys(Object(data))) {
      keys.set(key, (keys.get(key) ?? 0) + 1);
    }
  }
  return [...keys].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
});
