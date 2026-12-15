'use strict';

const fs = require('node:fs');
const path = require('node:path');

const FILE = path.join(__dirname, '..', 'db', 'emojis.json');

function registry() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    return {};
  }
}

function resolve(name) {
  const emoji = registry()[name];

  if (!emoji?.id) return null;

  return { id: String(emoji.id), name, animated: Boolean(emoji.animated) };
}

function format(name) {
  const emoji = resolve(name);

  if (!emoji) return '';

  return `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>`;
}

module.exports = { resolve, format };
