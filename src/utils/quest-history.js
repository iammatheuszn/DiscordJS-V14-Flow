'use strict';

const fs = require('node:fs');
const path = require('node:path');

const FILE = path.join(__dirname, '..', 'db', 'history.json');

function read() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

    if (data && typeof data === 'object' && data.accounts && typeof data.accounts === 'object') return data;
  } catch {}

  return { accounts: {} };
}

function write(data) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, `${JSON.stringify(data, null, 2)}\n`);
}

function normalize(entry) {
  return {
    attempts: Math.max(0, Number(entry?.attempts) || 0),
    completed: Math.max(0, Number(entry?.completed) || 0),
    failed: Math.max(0, Number(entry?.failed) || 0),
  };
}

function stats(accountId) {
  return normalize(read().accounts[accountId]);
}

function change(accountId, field, amount = 1) {
  const data = read();
  const entry = normalize(data.accounts[accountId]);

  entry[field] += amount;
  data.accounts[accountId] = { ...entry, updatedAt: new Date().toISOString() };
  write(data);

  return entry;
}

function attempt(accountId) {
  return change(accountId, 'attempts');
}

function completed(accountId) {
  return change(accountId, 'completed');
}

function failed(accountId) {
  return change(accountId, 'failed');
}

module.exports = { attempt, completed, failed, stats };
