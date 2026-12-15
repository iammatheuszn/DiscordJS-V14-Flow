'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MessageFlags,
  SectionBuilder,
  SeparatorBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
} = require('discord.js');

const accounts = require('./accounts-store');
const emojis = require('./emojis');

const V2 = MessageFlags.IsComponentsV2;
const FILE = path.join(__dirname, '..', 'db', 'notifications.json');
const AVATARS = new Map();

const TOOLS = {
  quests: { title: 'Farm Missões', emoji: 'destrito_menu_auto_quest' },
};

const RUNNING = 'Em andamento';
const DONE = 'Concluído';
const FAILED = 'Falhou';
const PRIVATE = 'Consulte os detalhes no painel privado.';

function read() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

    if (data && typeof data === 'object' && data.guilds && typeof data.guilds === 'object') return data;
  } catch {}

  return { guilds: {} };
}

function write(data) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, `${JSON.stringify(data, null, 2)}\n`);
}

function channelOf(guildId) {
  const entry = read().guilds[guildId];

  return typeof entry?.channelId === 'string' && /^\d{16,20}$/.test(entry.channelId) ? entry.channelId : null;
}

function setChannel(guildId, channelId) {
  const data = read();

  data.guilds[guildId] = { channelId, updatedAt: new Date().toISOString() };
  write(data);
}

function setPanel(guildId, channelId, messageId) {
  const data = read();
  const entry = data.guilds[guildId] ?? {};

  data.guilds[guildId] = { ...entry, panelChannelId: channelId, panelMessageId: messageId };
  write(data);
}

function panelUrl(guildId) {
  const entry = read().guilds[guildId] ?? {};

  if (/^\d{16,20}$/.test(entry.panelChannelId ?? '') && /^\d{16,20}$/.test(entry.panelMessageId ?? '')) {
    return `https://discord.com/channels/${guildId}/${entry.panelChannelId}/${entry.panelMessageId}`;
  }

  return `https://discord.com/channels/${guildId}`;
}

function text(content) {
  return new TextDisplayBuilder().setContent(content);
}

function icon(name) {
  return emojis.format(name);
}

function plain(value) {
  return String(value ?? '').replace(/[*_~`|\\<>]/g, '');
}

async function avatarOf(userId, account) {
  if (AVATARS.has(account.id)) return AVATARS.get(account.id);

  let url = `https://cdn.discordapp.com/embed/avatars/${Number(account.id) % 6}.png`;

  try {
    const token = accounts.getToken(userId, account.id);
    const response = token && await fetch('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: token },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);

    if (response?.ok) {
      const user = await response.json();

      if (user?.avatar && user?.id) {
        url = `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${user.avatar.startsWith('a_') ? 'gif' : 'png'}?size=128`;
      }
    }
  } catch {}

  AVATARS.set(account.id, url);

  return url;
}

function payload({ tool, status, brand, userId, account, details, avatar, url }) {
  const section = new SectionBuilder()
    .addTextDisplayComponents(
      text(`# ${icon(tool.emoji)} ${tool.title}`),
      text(`**${status}** no ${plain(brand)}.`),
    );

  if (avatar) {
    section.setThumbnailAccessory(new ThumbnailBuilder()
      .setURL(avatar)
      .setDescription('Imagem'));
  }

  const container = new ContainerBuilder()
    .addSectionComponents(section)
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(text([
      `${icon('destrito_ui_add')} **Membro:** <@${userId}>`,
      `${icon('destrito_tool_account')} **Conta:** @\u200b${plain(account.username)}`,
      `${icon('destrito_ui_clock')} **Quando:** <t:${Math.floor(Date.now() / 1000)}:F>`,
      `${icon('destrito_ui_info')} **Detalhes:** ${details}`,
    ].join('\n')))
    .addActionRowComponents(new ActionRowBuilder().addComponents(new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel('Abrir Painel')
      .setURL(url)));

  return { components: [container], flags: V2, allowedMentions: { parse: [] } };
}

async function begin(interaction, { tool, account, details }) {
  const guildId = interaction.guildId;
  const channelId = guildId ? channelOf(guildId) : null;

  if (!channelId) return null;

  const channel = await interaction.client.channels.fetch(channelId).catch(() => null);

  if (!channel || typeof channel.send !== 'function') return null;

  const info = TOOLS[tool] ?? { title: tool, emoji: 'destrito_ui_info' };
  const brand = interaction.client.config.botName ?? 'Flow';
  const avatar = await avatarOf(interaction.user.id, account);
  const build = (status, detail) => payload({
    tool: info,
    status,
    brand,
    userId: interaction.user.id,
    account,
    details: detail,
    avatar,
    url: panelUrl(guildId),
  });

  const message = await channel.send(build(RUNNING, details)).catch(() => null);

  return {
    async finish(status, detail) {
      if (message) await message.delete().catch(() => {});

      await channel.send(build(status === 'done' ? DONE : FAILED, detail ?? PRIVATE)).catch(() => {});
    },
  };
}

module.exports = {
  begin,
  channelOf,
  setChannel,
  setPanel,
  panelUrl,
  TOOLS,
  RUNNING,
  DONE,
  FAILED,
  PRIVATE,
};
