import { MessageFlags, ButtonStyle, ComponentType } from "discord.js";
import config from "../config/index.js";
import { logger } from "./utils.js";

export { MessageFlags };

let cachedEmojis = [];
export async function loadEmojis(client) {
  const application = await client.application.fetch(config.clientId);
  cachedEmojis = await application.emojis.fetch();
  logger.info(`Loaded emoji (${cachedEmojis.size} emojis)`);
}

let cachedCommands = [];
export async function loadCommands(client) {
  cachedCommands = await client.application.commands.fetch();
  for (const command of cachedCommands.values()) {
    client.application.commands.cache.set(command.id, command);
  }
  logger.info(`Cached command data (${cachedCommands.size} commands)`);
}

export function emoji(query) {
  return cachedEmojis.find((emoji) => emoji.name === query || emoji.id === query);
}

export function timestamp(date = new Date(), format = "") {
  if (typeof date === "string") date = new Date(date);
  return `<t:${Math.floor(date.getTime() / 1000)}${format ? `:${format}` : ""}>`;
}

export function commandMention(client, commandName, subcommand) {
  const slashCommand = client.application.commands.cache.find(
    (command) => command.name === commandName
  );
  if (!slashCommand) return `\`/${commandName}\``;
  if (subcommand) return `</${slashCommand.name} ${subcommand}:${slashCommand.id}>`;
  return `</${slashCommand.name}:${slashCommand.id}>`;
}

export function container(components = [], options = {}) {
  if (!Array.isArray(components)) {
    if (components?.type) components = [components];
    else {
      options = components;
      components = options.components || [];
    }
  }
  const { accent_color = null, spoiler = false } = options;
  const component = {
    type: ComponentType.Container,
    components: components.flat()
  };
  if (accent_color !== null) component.accent_color = accent_color;
  if (spoiler) component.spoiler = spoiler;
  return component;
}

export function section(components = [], options = {}) {
  if (!Array.isArray(components)) {
    if (components?.type) components = [components];
    else {
      options = components;
      components = options.components || [];
    }
  }
  const { accessory = null } = options;
  if (!accessory) return components;
  return {
    type: ComponentType.Section,
    components,
    accessory
  };
}

export function separator({ divider = true, spacing = 1 } = {}) {
  return {
    type: ComponentType.Separator,
    divider,
    spacing
  };
}

export function text(content = "") {
  if (typeof content === "object") content = content.content || "";
  return {
    type: ComponentType.TextDisplay,
    content
  };
}

export function media(items = []) {
  if (typeof items === "string") items = [{
    media: { url: items }
  }];
  if (!Array.isArray(items)) items = items.items || [];
  return {
    type: ComponentType.MediaGallery,
    items
  };
}

export function thumbnail(url = "") {
  if (typeof url === "object") url = url.url || "";
  return {
    type: ComponentType.Thumbnail,
    media: { url }
  };
}

export function actionRow(components = [], options = {}) {
  if (!Array.isArray(components)) {
    if (components?.type) components = [components];
    else {
      options = components;
      components = options.components || [];
    }
  }
  return {
    type: ComponentType.ActionRow,
    components
  };
}

export function button({
  custom_id = "",
  label = "",
  style = ButtonStyle.Primary,
  emoji = null,
  disabled = false,
  url = null
} = {}) {
  const component = {
    type: ComponentType.Button,
    custom_id,
    label,
    style,
    disabled
  };
  if (emoji) component.emoji = typeof emoji === "string"
    ? { name: emoji } : { id: emoji.id, name: emoji.name };
  if (url !== null) {
    delete component.custom_id;
    component.url = url;
  }
  return component;
}

export function overflowMenu(groups = []) {
  if (!Array.isArray(groups)) {
    if (groups?.components) groups = [groups];
    else groups = groups.groups || [];
  }
  return {
    type: ComponentType.OverflowMenu,
    groups
  };
}

export const MenuActionItemStyle = { Default: 1, Danger: 2, Link: 3 };
export function menuActionItem({
  custom_id = "",
  label = "",
  style = MenuActionItemStyle.Default,
  url = null
} = {}) {
  const component = {
    type: ComponentType.MenuActionItem,
    custom_id,
    label,
    style
  };
  if (url !== null) {
    delete component.custom_id;
    component.style = MenuActionItemStyle.Link;
    component.url = url;
  }
  return component;
}

export function menuGroup(label = null, items = []) {
  if (label !== null && typeof label === "object") {
    ({ label = null, components: items = [] } = label);
  }
  if (!Array.isArray(items)) items = [items];
  const group = { components: items.flat() };
  if (label) group.label = label;
  return group;
}

export function collapsible(items = []) {
  if (!Array.isArray(items)) {
    if (items?.label !== undefined) items = [items];
    else items = items.items || [];
  }
  return {
    type: ComponentType.Collapsible,
    items
  };
}

export function collapsibleItem(label = "", components = [], options = {}) {
  if (typeof label === "object") {
    options = label;
    ({ label = "", components = [] } = options);
  } else if (!Array.isArray(components) && !components?.type) {
    options = components;
    components = options.components || [];
  }
  if (!Array.isArray(components)) components = [components];
  const { expanded = false } = options;
  const item = { label, components: components.flat() };
  if (expanded) item.expanded = expanded;
  return item;
}
