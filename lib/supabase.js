import { createClient } from "@supabase/supabase-js";
import config from "../config/index.js";

const supabase = createClient(
  config.supabase.url,
  config.supabase.secretKey
);

export async function getMeta(key) {
  const { data, error } = await supabase
    .from("meta").select("value").eq("key", key).single();
  if (error) throw error;
  return data;
}

export async function modifyMeta(key, updates) {
  const { data, error } = await supabase
    .from("meta").update(updates).eq("key", key).select().single();
  if (error) throw error;
  return data;
}

export async function schedulePost({ options }) {
  const { data, error } = await supabase
    .from("posts").insert(options).select().single();
  if (error) throw error;
  return data;
}

export async function unschedulePost(id) {
  const { data, error } = await supabase
    .from("posts").delete().eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function getPost(id) {
  const { data, error } = await supabase
    .from("posts").select("*").eq("id", id).single();
  if (error) throw error;
  return data;
}

export async function getPosts(sort = "due") {
  const { data, error } = await supabase
    .from("posts").select("*").order(sort, { ascending: true });
  if (error) throw error;
  return data;
}

export async function modifyPost(id, options) {
  const { data, error } = await supabase
    .from("posts").update(options).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function createNote(options) {
  const { data, error } = await supabase
    .from("notes").insert(options).select().single();
  if (error) throw error;
  clearNotesCache();
  return data;
}

export async function modifyNote(code, updates) {
  const { data, error } = await supabase
    .from("notes").update(updates).eq("code", code).select().single();
  if (error) throw error;
  clearNotesCache();
  return data;
}

export async function getNote(code) {
  const { data, error } = await supabase
    .from("notes").select("*").eq("code", code)
    .or(`expire_at.is.null,expire_at.gt.${new Date().toISOString()}`).maybeSingle();
  if (error) throw error;
  return data;
}

export async function noteExists(code) {
  const { data, error } = await supabase
    .from("notes").select("code").eq("code", code).maybeSingle();
  if (error) throw error;
  return data !== null;
}

const NOTES_CACHE_TTL = 30 * 1000;
let notesCache = null;

export function clearNotesCache() {
  notesCache = null;
}

export async function getNotes(columns = "*") {
  const select = Array.isArray(columns) ? columns.join(",") : columns;
  const now = Date.now();
  if (
    notesCache &&
    notesCache.select === select &&
    now - notesCache.fetchedAt < NOTES_CACHE_TTL
  ) return notesCache.data;
  const { data, error } = await supabase
    .from("notes").select(select)
    .or(`expire_at.is.null,expire_at.gt.${new Date().toISOString()}`)
    .order("expire_at", {
      ascending: false,
      nullsFirst: false
    });
  if (error) throw error;
  notesCache = { select, data, fetchedAt: now };
  return data;
}

export default supabase;
