'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MAX_ACCOUNTS = 5;

function createStore(directory) {
  const file = path.join(directory, 'accounts.json');
  const keyFile = path.join(directory, 'accounts.key');
  const sharedFile = path.join(directory, 'shared-accounts.json');

  function read() {
    let data;

    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return { version: 1, accounts: [] };
      throw error;
    }

    if (data?.version !== 1 || !Array.isArray(data.accounts)
      || data.accounts.some((account) => !account
        || !['id', 'username', 'addedById', 'addedByUsername', 'addedAt'].every((field) => typeof account[field] === 'string')
        || account.token?.algorithm !== 'aes-256-gcm'
        || !['iv', 'tag', 'ciphertext'].every((field) => typeof account.token[field] === 'string'))) {
      throw new Error('Banco de contas inválido. Os dados existentes não foram alterados.');
    }

    return data;
  }

  function key(data) {
    let value;

    try {
      value = fs.readFileSync(keyFile);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      if (data.accounts.length) throw new Error('Chave de criptografia das contas não encontrada.');

      fs.mkdirSync(directory, { recursive: true });
      value = crypto.randomBytes(32);

      try {
        fs.writeFileSync(keyFile, value, { flag: 'wx', mode: 0o600 });
      } catch (writeError) {
        if (writeError.code !== 'EEXIST') throw writeError;
        value = fs.readFileSync(keyFile);
      }
    }

    if (value.length !== 32) throw new Error('Chave de criptografia das contas inválida.');

    return value;
  }

  function write(data) {
    fs.mkdirSync(directory, { recursive: true });
    const temporary = `${file}.${crypto.randomBytes(8).toString('hex')}.tmp`;

    fs.writeFileSync(temporary, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx', mode: 0o600 });

    try {
      fs.renameSync(temporary, file);
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }

  function seal(data, aad, value) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key(data), iv);
    cipher.setAAD(Buffer.from(aad));
    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);

    return {
      algorithm: 'aes-256-gcm',
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    };
  }

  function open(data, aad, sealed) {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(data), Buffer.from(sealed.iv, 'base64'));
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(Buffer.from(sealed.tag, 'base64'));

    return Buffer.concat([
      decipher.update(Buffer.from(sealed.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  function sharedRead() {
    let data;

    try {
      data = JSON.parse(fs.readFileSync(sharedFile, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return { version: 1, accounts: {} };
      throw error;
    }

    if (data?.version !== 1 || !data.accounts || typeof data.accounts !== 'object') {
      return { version: 1, accounts: {} };
    }

    return data;
  }

  function sharedWrite(data) {
    fs.mkdirSync(directory, { recursive: true });

    const temporary = `${sharedFile}.${crypto.randomBytes(8).toString('hex')}.tmp`;
    fs.writeFileSync(temporary, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx', mode: 0o600 });

    try {
      fs.renameSync(temporary, sharedFile);
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }

  function owned(accountId) {
    return read().accounts.some((account) => account.id === accountId);
  }

  function setting(accountId, field) {
    const shared = sharedRead();
    const saved = shared.accounts[accountId];

    if (saved && Object.prototype.hasOwnProperty.call(saved, field)) {
      return structuredClone(saved[field] ?? null);
    }

    const legacy = read().accounts.find((account) => account.id === accountId)?.[field];

    if (legacy === undefined) return null;

    shared.accounts[accountId] = { ...(saved ?? {}), [field]: structuredClone(legacy) };
    sharedWrite(shared);

    return structuredClone(legacy ?? null);
  }

  function setSetting(accountId, field, value) {
    if (!owned(accountId)) throw new Error('Esta conta não está mais disponível.');

    const shared = sharedRead();
    shared.accounts[accountId] = { ...(shared.accounts[accountId] ?? {}), [field]: structuredClone(value) };
    sharedWrite(shared);
  }

  function list(userId) {
    return read().accounts.filter((account) => account.addedById === userId)
      .map(({ id, username }) => ({ id, username }));
  }

  function save(user, account, token) {
    if (!user?.id || !user.username || !account?.id || !account.username || typeof token !== 'string' || !token) {
      throw new Error('Dados da conta incompletos.');
    }

    const data = read();
    const index = data.accounts.findIndex((item) => item.addedById === user.id && item.id === account.id);

    if (index === -1 && data.accounts.filter((item) => item.addedById === user.id).length >= MAX_ACCOUNTS) {
      return false;
    }

    const record = {
      ...(index === -1 ? {} : data.accounts[index]),
      token: seal(data, `${user.id}:${account.id}`, token),
      addedByUsername: user.username,
      addedById: user.id,
      username: account.username,
      id: account.id,
      addedAt: index === -1 ? new Date().toISOString() : data.accounts[index].addedAt,
    };

    if (index === -1) data.accounts.push(record);
    else data.accounts[index] = record;

    write(data);
    return true;
  }

  function getToken(userId, accountId) {
    const data = read();
    const account = data.accounts.find((item) => item.addedById === userId && item.id === accountId);

    if (!account) return null;

    return open(data, `${userId}:${accountId}`, account.token);
  }

  function remove(userId, accountId) {
    const data = read();
    const remaining = data.accounts.filter((account) => account.addedById !== userId || account.id !== accountId);

    if (remaining.length === data.accounts.length) return false;

    write({ ...data, accounts: remaining });

    if (!remaining.some((account) => account.id === accountId)) {
      const shared = sharedRead();

      if (shared.accounts[accountId]) {
        delete shared.accounts[accountId];
        sharedWrite(shared);
      }
    }

    return true;
  }

  function every() {
    return read().accounts.map((account) => ({
      id: account.id,
      username: account.username,
      addedById: account.addedById,
      addedByUsername: account.addedByUsername,
      richPresence: structuredClone(setting(account.id, 'richPresence') ?? {}),
      statusRotation: structuredClone(setting(account.id, 'statusRotation') ?? {}),
      platformSpoofer: structuredClone(setting(account.id, 'platformSpoofer') ?? {}),
    }));
  }

  function rename(userId, accountId, username) {
    if (!username || typeof username !== 'string') return false;

    const data = read();
    let changed = false;

    for (const account of data.accounts) {
      if (account.id !== accountId || account.username === username) continue;

      account.username = username;
      changed = true;
    }

    if (!changed) return false;

    write(data);
    return true;
  }

  function getWatcher(userId, accountId) {
    const saved = setting(accountId, 'watcher') ?? {};

    return {
      active: saved.active === true,
      targetId: typeof saved.targetId === 'string' ? saved.targetId : null,
    };
  }

  function saveWatcher(userId, accountId, patch) {
    const saved = setting(accountId, 'watcher') ?? {};

    setSetting(accountId, 'watcher', {
      active: patch.active === true,
      targetId: typeof patch.targetId === 'string' ? patch.targetId : (saved.targetId ?? null),
    });
  }

  function getRichPresence(userId, accountId) {
    if (!owned(accountId)) return null;

    return structuredClone(setting(accountId, 'richPresence') ?? {});
  }

  function saveRichPresence(userId, accountId, config) {
    setSetting(accountId, 'richPresence', config);
  }

  function getStatusRotation(userId, accountId) {
    if (!owned(accountId)) return null;

    return structuredClone(setting(accountId, 'statusRotation') ?? {});
  }

  function saveStatusRotation(userId, accountId, config) {
    setSetting(accountId, 'statusRotation', config);
  }

  function getBadgeFarm(userId, accountId) {
    const saved = setting(accountId, 'badgeFarm') ?? {};

    return {
      lastRoundAt: Number.isFinite(saved.lastRoundAt) ? saved.lastRoundAt : 0,
      lastCategory: saved.lastCategory === 'time' || saved.lastCategory === 'variety' ? saved.lastCategory : null,
      lastTier: typeof saved.lastTier === 'string' ? saved.lastTier : null,
    };
  }

  function saveBadgeFarm(userId, accountId, patch) {
    setSetting(accountId, 'badgeFarm', { ...getBadgeFarm(userId, accountId), ...patch });
  }

  function getFarmCall(userId, accountId) {
    const saved = setting(accountId, 'farmCall') ?? {};
    const text = (value) => (typeof value === 'string' && value ? value : null);
    const number = (value) => (Number.isFinite(value) && value > 0 ? value : 0);

    return {
      guildId: text(saved.guildId),
      guildName: text(saved.guildName),
      channelId: text(saved.channelId),
      channelName: text(saved.channelName),
      selfMute: saved.selfMute !== false,
      selfDeaf: saved.selfDeaf !== false,
      autoReconnect: saved.autoReconnect === true,
      autoLeaveHours: number(saved.autoLeaveHours),
      smart: saved.smart === true,
      antiKick: number(saved.antiKick),
      rotateChannels: Array.isArray(saved.rotateChannels)
        ? saved.rotateChannels.filter((item) => typeof item === 'string')
        : [],
      rotateMinutes: number(saved.rotateMinutes),
      reportMinutes: number(saved.reportMinutes),
    };
  }

  function saveFarmCall(userId, accountId, patch) {
    const merged = { ...getFarmCall(userId, accountId), ...patch };

    setSetting(accountId, 'farmCall', merged);

    return merged;
  }

  function getProfilePrivacy(userId, accountId) {
    const visibility = setting(accountId, 'profilePrivacy')?.visibility;

    return { visibility: ['private', 'group', 'public'].includes(visibility) ? visibility : 'public' };
  }

  function saveProfilePrivacy(userId, accountId, visibility) {
    setSetting(accountId, 'profilePrivacy', { visibility });
  }

  function getPlatformSpoofer(userId, accountId) {
    if (!owned(accountId)) return null;

    const saved = setting(accountId, 'platformSpoofer') ?? {};

    return {
      profile: typeof saved.profile === 'string' ? saved.profile : saved.vr === true ? 'vr' : null,
      lastToggleAt: Number.isFinite(saved.lastToggleAt) ? saved.lastToggleAt : 0,
    };
  }

  function savePlatformSpoofer(userId, accountId, patch) {
    const saved = setting(accountId, 'platformSpoofer') ?? {};

    setSetting(accountId, 'platformSpoofer', {
      ...saved,
      ...(typeof patch.profile === 'string' || patch.profile === null ? { profile: patch.profile } : {}),
      ...(Number.isFinite(patch.lastToggleAt) ? { lastToggleAt: patch.lastToggleAt } : {}),
    });
  }

  return {
    list,
    every,
    save,
    getToken,
    rename,
    remove,
    getRichPresence,
    saveRichPresence,
    getStatusRotation,
    saveStatusRotation,
    getPlatformSpoofer,
    savePlatformSpoofer,
    getProfilePrivacy,
    saveProfilePrivacy,
    getWatcher,
    saveWatcher,
    getFarmCall,
    saveFarmCall,
    getBadgeFarm,
    saveBadgeFarm,
  };
}

module.exports = { MAX_ACCOUNTS, createStore, ...createStore(path.join(__dirname, '..', 'db')) };
