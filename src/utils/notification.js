'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createNotifyCard } = require('./notify-image');

const FILE = path.join(__dirname, '..', 'db', 'notifications.json');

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

function stamp() {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

async function questDone(source, { quest }) {
  if (!source?.client || !source.guildId) return null;

  const channelId = channelOf(source.guildId);

  if (!channelId) return null;

  const channel = await source.client.channels.fetch(channelId).catch(() => null);

  if (!channel || typeof channel.send !== 'function') return null;

  const attachment = await createNotifyCard({
    username: source.username,
    avatar: source.avatar,
    detail: quest ? `Quest: ${quest}` : null,
    timestamp: stamp(),
  }).catch(() => null);

  if (!attachment) return null;

  return channel.send({ files: [{ attachment, name: 'notify.png' }] }).catch(() => null);
}

module.exports = {
  channelOf,
  setChannel,
  questDone,
};
