import { escapeMarkdown } from "discord.js";
import {
  MessageFlags, container, text, separator, emoji, timestamp
} from "./components.js";
import { createSessionStore, groupIntoPages, paginationRow } from "./pagination.js";
import { getResponses, hasKey } from "./newspaper-db.js";

const PAGE = { perPage: 5, maxLength: 3200 };
const BLOCK_LENGTH = 3000;
const LINE_LENGTH = 900;
const MAX_KEY_LENGTH = 150;
const sessions = createSessionStore();

const escape = (value) => escapeMarkdown(value, {
  heading: true, bulletedList: true, numberedList: true, maskedLink: true
});

const shorten = (value, max) => value.length > max
  ? `${value.slice(0, max - 1)}…`
  : value;

const label = (key) => escape(shorten(key.replace(/\s+/g, " "), MAX_KEY_LENGTH));

function stringify(value) {
  if (value === null || value === "") return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(stringify).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function wrap(line) {
  const parts = [];
  while (line.length > LINE_LENGTH) {
    let end = line.lastIndexOf(" ", LINE_LENGTH);
    if (end < LINE_LENGTH / 2) end = LINE_LENGTH;
    if (/[\uD800-\uDBFF\\]/.test(line[end - 1])) end--;
    parts.push(line.slice(0, end));
    line = line.slice(end);
  }
  return [...parts, line];
}

const quote = (value) => {
  const content = stringify(value).trim();
  if (!content) return ["> _No answer_"];
  return escape(content).split(/\r?\n/).flatMap(wrap).map((line) => `> ${line}`);
};

function toBlocks(response, key) {
  const { data } = response;
  const isObject = data !== null && typeof data === "object" && !Array.isArray(data);
  const pairs = key
    ? [[key, data[key]]]
    : isObject ? Object.entries(data) : [["response", data]];
  const heading = `-# Response #${response.id} • ${timestamp(response.created_at, "f")}`;

  const lines = pairs.flatMap(([name, value]) => [
    ...(key ? [] : [`**${label(name)}**`]),
    ...quote(value)
  ]);
  if (!lines.length) lines.push("> _Empty submission_");

  const blocks = [heading];
  for (const line of lines) {
    if (blocks.at(-1).length + line.length + 1 > BLOCK_LENGTH) {
      blocks.push(`${heading} (continued)`);
    }
    blocks[blocks.length - 1] += `\n${line}`;
  }
  return blocks;
}

export async function startResponseSession({ userId, issueId, key }) {
  let responses = await getResponses(issueId);
  if (key) responses = responses.filter((response) => hasKey(response, key));

  const pages = groupIntoPages(
    responses.flatMap((response) => toBlocks(response, key)),
    PAGE
  );
  return sessions.create({
    userId, issueId, key, pages, total: responses.length
  });
}

export const getResponseSession = (token) => sessions.get(token);

export function createResponsesReply(token) {
  const { issueId, key, pages, page, total } = sessions.get(token);

  const body = total
    ? pages[page - 1].flatMap((block, index) => [
      ...(index ? [separator()] : []),
      text(block)
    ])
    : [
      text(
        `${emoji("Error")} **No responses were found!**\n`
      + (key
        ? `Nothing in this issue uses that key. Keys are case-sensitive.`
        : `Check the issue ID and try again.`)
      )
    ];

  return {
    components: [
      container([
        text(
          `## ${emoji("Instructions")} Responses: Issue ${issueId}`
        + (key ? `\n**Key:** ${label(key)}` : "")
        ),
        ...body,
        text(`-# CPA Newspaper • ${total} response${total === 1 ? "" : "s"} • Latest first`),
        paginationRow({ prefix: "newspaper", token, page, totalPages: pages.length })
      ])
    ],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] }
  };
}
