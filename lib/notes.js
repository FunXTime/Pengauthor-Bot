import {
  createNote, getNote, getNotes, modifyNote, noteExists
} from "./supabase.js";

const CODE_LENGTH = 4;
const CHARSET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const EXPIRE_AFTER = 90;

function randomCode() {
  let result = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    result += CHARSET[Math.floor(Math.random() * CHARSET.length)];
  }
  return result;
}

async function generateUniqueCode() {
  while (true) {
    const code = randomCode();
    if (!(await noteExists(code))) return code;
  }
}

function normalizeNote(note) {
  return {
    title: note.title?.trim() || "Untitled Note",
    author: note.author?.trim() || "Unknown Author",
    content: note.content,
    date: note.date ?? new Date().toISOString()
  };
}

export async function createShortLink(note) {
  const code = await generateUniqueCode();
  const savedNote = normalizeNote(note);
  await createNote({
    code,
    note: savedNote,
    expire_at: new Date(
      Date.now() + 1000 * 60 * 60 * 24 * EXPIRE_AFTER
    ).toISOString()
  });
  return { code, note: savedNote };
}

export async function resolveCode(code) {
  const row = await getNote(code);
  return row?.note ?? null;
}

export async function listNotes(columns = ["code", "note"]) {
  return getNotes(columns);
}

export async function renameCode(code, newCode) {
  if (!(await getNote(code))) return { error: "NOT_FOUND" };
  if (await noteExists(newCode)) return { error: "TAKEN" };
  await modifyNote(code, { code: newCode });
  return { code: newCode };
}
