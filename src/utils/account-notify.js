'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MessageFlags,
  TextDisplayBuilder,
} = require('discord.js');

const accounts = require('./accounts-store');
const emojis = require('./emojis');

const V2 = MessageFlags.IsComponentsV2;
const API = 'https://discord.com/api/v10';
const FILE = path.join(__dirname, '..', 'db', 'revoked.json');

function read() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

    if (data && typeof data === 'object' && data.accounts && typeof data.accounts === 'object') return data;
  } catch {}

  return { accounts: {} };
}

function write(data) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

function fingerprint(token) {
  return crypto.createHash('sha256').update(token).digest('hex').slice(0, 16);
}

function plain(value) {
  return String(value ?? '');
}

function text(content) {
  return new TextDisplayBuilder().setContent(content);
}

function button(customId, label, { emoji, style = ButtonStyle.Secondary } = {}) {
  const builder = new ButtonBuilder().setCustomId(customId).setStyle(style).setLabel(label);
  const icon = emojis.resolve(emoji);

  if (icon) builder.setEmoji(icon);

  return builder;
}

function row(...components) {
  return new ActionRowBuilder().addComponents(...components);
}

function payload(components) {
  const container = new ContainerBuilder();

  for (const component of components) {
    if (component instanceof TextDisplayBuilder) container.addTextDisplayComponents(component);
    else if (component instanceof ActionRowBuilder) container.addActionRowComponents(component);
  }

  return { components: [container], flags: V2, allowedMentions: { parse: [] } };
}

function notice(account) {
  return payload([
    text([
      '# Conta desconectada',
      `O token da conta **@${plain(account.username)}** foi revogado ou expirou, então as ferramentas dela pararam de funcionar.`,
      '-# Adicione a conta novamente com um token novo para continuar usando as ferramentas.',
    ].join('\n')),
    row(button(`flow:account:revoked:remove:${account.id}`, 'Remover conta')),
  ]);
}

function confirm(account) {
  return payload([
    text(`# Remover\n\n**@${plain(account.username)}**`),
    row(
      button(`flow:account:revoked:confirm:${account.id}`, 'Confirmar', { style: ButtonStyle.Danger }),
      button(`flow:account:revoked:cancel:${account.id}`, 'Cancelar'),
    ),
  ]);
}

function removed(account) {
  if (!account) return payload([text('# Remover\n\n-# Esta conta já não está na Flow.')]);

  return payload([text(`# Remover\n\n**@${plain(account.username)}**\n\n-# Conta removida da Flow.`)]);
}

async function state(token) {
  try {
    const response = await fetch(`${API}/users/@me`, {
      headers: { Authorization: token },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });

    if (response.status === 401 || response.status === 403) return 'revoked';
    if (response.ok) return 'other';
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

async function send(client, userId, body) {
  if (!client?.users?.fetch) return false;

  try {
    const user = await client.users.fetch(userId);

    await user.send(body);
    return true;
  } catch {
    return false;
  }
}

async function revoked(client, account) {
  if (!account?.id) return [];

  const owners = [...new Set(accounts.every()
    .filter((item) => item.id === account.id)
    .map((item) => item.addedById))];
  const data = read();
  const sent = [];

  for (const userId of owners) {
    let token = null;

    try { token = accounts.getToken(userId, account.id); } catch {}

    if (!token) continue;

    const hash = fingerprint(token);

    if (data.accounts[account.id]?.[userId] === hash) continue;
    if (await state(token) !== 'revoked') continue;
    if (!await send(client, userId, notice(account))) continue;

    data.accounts[account.id] = { ...(data.accounts[account.id] ?? {}), [userId]: hash };
    sent.push(userId);
  }

  if (sent.length) write(data);

  return sent;
}

module.exports = { revoked, notice, confirm, removed };
