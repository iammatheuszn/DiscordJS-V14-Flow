'use strict';

const rest = require('./rest');

function nitroLabel(type) {
  if (type === 1) return 'nitro classic';
  if (type === 2) return 'nitro';
  if (type === 3) return 'nitro basic';

  return 'nenhum';
}

const premiumCache = new Map();
const PREMIUM_TTL = 5 * 60 * 1000;

async function premium(token) {
  const cached = premiumCache.get(token);

  if (cached && Date.now() - cached.at < PREMIUM_TTL) return cached.value;

  const me = await rest.api(token, '/users/@me');

  if (!me.ok) return false;

  const value = Number(me.data?.premium_type) > 0;

  premiumCache.set(token, { value, at: Date.now() });

  return value;
}

async function profile(token) {
  const [me, guilds] = await Promise.all([
    rest.api(token, '/users/@me'),
    rest.api(token, '/users/@me/guilds?limit=200'),
  ]);

  if (!me.ok || !me.data?.id) return null;

  const avatar = typeof me.data.avatar === 'string' && me.data.avatar
    ? `https://cdn.discordapp.com/avatars/${me.data.id}/${me.data.avatar}.png?size=128`
    : `https://cdn.discordapp.com/embed/avatars/${Number(me.data.id) % 5}.png`;

  return {
    id: me.data.id,
    username: me.data.username,
    avatar,
    email: typeof me.data.email === 'string' && me.data.email ? me.data.email : null,
    premium: Number(me.data.premium_type) > 0,
    nitro: nitroLabel(me.data.premium_type),
    guilds: Array.isArray(guilds.data) ? guilds.data.length : 0,
  };
}

module.exports = { nitroLabel, premium, profile };
