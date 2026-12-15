'use strict';

const accounts = require('./accounts-store');
const rest = require('./rest');
const accountNotify = require('./account-notify');

const INTERVAL = 5 * 60 * 1000;

let timer = null;
let running = false;

async function check(client) {
  if (running) return [];
  running = true;

  const changed = [];

  try {
    const groups = new Map();

    for (const account of accounts.every()) {
      if (!groups.has(account.id)) groups.set(account.id, []);

      groups.get(account.id).push(account);
    }

    for (const [id, records] of groups) {
      let username = null;
      const tried = new Set();

      for (const record of records) {
        let token = null;

        try {
          token = accounts.getToken(record.addedById, id);
        } catch {
          token = null;
        }

        if (!token || tried.has(token)) continue;

        tried.add(token);

        const result = await rest.api(token, '/users/@me', { timeout: 15000 });

        if (result.ok && typeof result.data?.username === 'string' && result.data.username) {
          username = result.data.username;
          break;
        }
      }

      if (!username) {
        await accountNotify.revoked(client, records[0]).catch(() => {});
        continue;
      }
      if (records.every((record) => record.username === username)) continue;

      accounts.rename(records[0].addedById, id, username);
      changed.push({ id, from: records[0].username, to: username });
    }
  } finally {
    running = false;
  }

  for (const item of changed) {
    console.log(`[flow] @${item.from} agora é @${item.to}`);
  }

  return changed;
}

function start(client) {
  if (timer) return timer;

  check(client).catch((error) => console.warn(`[flow] nomes: ${error.message}`));
  timer = setInterval(() => {
    check(client).catch((error) => console.warn(`[flow] nomes: ${error.message}`));
  }, INTERVAL);
  timer.unref?.();

  return timer;
}

module.exports = { check, start, INTERVAL };
