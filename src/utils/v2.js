'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MessageFlags,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  ThumbnailBuilder,
} = require('discord.js');

const emojis = require('./emojis');

const V2 = MessageFlags.IsComponentsV2;
const MEDIA = path.join(__dirname, '..', 'assets', 'media');
const BLURPLE = 0x5865f2;
const RED = 0xed4245;
const FILES = { flow: 'flow.webp' };

function text(content) {
  return new TextDisplayBuilder().setContent(content);
}

function divider({ large = false } = {}) {
  const builder = new SeparatorBuilder();

  if (large) builder.setSpacing(SeparatorSpacingSize.Large);

  return builder;
}

function row(...components) {
  return new ActionRowBuilder().addComponents(...components);
}

function file(key) {
  const name = FILES[key];
  const source = name ? path.join(MEDIA, name) : null;

  if (!source || !fs.existsSync(source)) return null;

  return { name, attachment: new AttachmentBuilder(source, { name }) };
}

function thumbFile(key, description = '') {
  const asset = file(key);

  if (!asset) return { builder: null, file: null };

  const builder = new ThumbnailBuilder().setURL(`attachment://${asset.name}`);

  if (description) builder.setDescription(description);

  return { builder, file: asset.attachment };
}

function button({ customId = null, label = '', emoji = null, style = ButtonStyle.Secondary, url = null, disabled = false }) {
  const builder = new ButtonBuilder().setStyle(style);
  const icon = emoji ? emojis.resolve(emoji) : null;

  if (url) builder.setURL(url);
  else builder.setCustomId(customId);

  if (label) builder.setLabel(label);
  if (icon) builder.setEmoji(icon);
  if (disabled) builder.setDisabled(true);
  if (!label && !icon) builder.setLabel('Abrir');

  return builder;
}

function payload(container, { ephemeral = false, media = null } = {}) {
  const files = [];

  for (const item of Array.isArray(media) ? media : [media]) {
    if (item?.file) files.push(item.file);
    else if (item?.attachment) files.push(item.attachment);
  }

  return {
    components: [container],
    files,
    flags: V2 | (ephemeral ? MessageFlags.Ephemeral : 0),
    allowedMentions: { parse: [] },
  };
}

function noticeBox({ title, description, accent = null, ephemeral = true, footer = null } = {}) {
  const container = new ContainerBuilder();

  if (accent !== null) container.setAccentColor(accent);

  container.addTextDisplayComponents(text(`## ${title}`));

  if (description) container.addTextDisplayComponents(text(description));
  if (footer) container.addTextDisplayComponents(text(footer));

  return payload(container, { ephemeral });
}

module.exports = {
  BLURPLE,
  RED,
  V2,
  button,
  divider,
  payload,
  row,
  text,
  thumbFile,
};
