import crypto from "node:crypto";
import { actionRow, button, emoji } from "./components.js";

const SESSION_TTL = 60 * 60 * 1000;

export function createSessionStore(ttl = SESSION_TTL) {
  const sessions = new Map();
  const prune = () => {
    const cutoff = Date.now() - ttl;
    for (const [token, state] of sessions) {
      if (state.createdAt < cutoff) sessions.delete(token);
    }
  };

  return {
    create(data) {
      prune();
      const token = crypto.randomBytes(8).toString("hex");
      sessions.set(token, { ...data, page: 1, createdAt: Date.now() });
      return token;
    },
    get: (token) => sessions.get(token)
  };
}

export function paginate(items, page, perPage) {
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  const currentPage = Math.min(Math.max(page, 1), totalPages);
  const start = (currentPage - 1) * perPage;
  return {
    items: items.slice(start, start + perPage),
    page: currentPage,
    totalPages
  };
}

export function groupIntoPages(blocks, { perPage, maxLength }) {
  const pages = [[]];
  let length = 0;
  for (const block of blocks) {
    const current = pages.at(-1);
    if (
      current.length
      && (current.length >= perPage || length + block.length > maxLength)
    ) {
      pages.push([block]);
      length = block.length;
    } else {
      current.push(block);
      length += block.length;
    }
  }
  return pages;
}

export function paginationRow({ prefix, token, page, totalPages }) {
  return actionRow([
    button({
      emoji: emoji("Previous"),
      label: "Previous",
      custom_id: `${prefix}:previous:${token}`,
      style: 2,
      disabled: page <= 1
    }),
    button({
      label: `${page} of ${totalPages}`,
      custom_id: `nothing`,
      style: 2,
      disabled: true
    }),
    button({
      emoji: emoji("Next"),
      label: "Next",
      custom_id: `${prefix}:next:${token}`,
      style: 2,
      disabled: page >= totalPages
    })
  ]);
}
