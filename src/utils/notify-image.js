'use strict';

const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const fs = require('node:fs');
const path = require('node:path');

const FONTS_DIR = path.join(__dirname, '..', 'assets', 'fonts');

for (const name of ['Regular', 'Medium', 'Semibold', 'Bold']) {
  GlobalFonts.registerFromPath(path.join(FONTS_DIR, `gg-sans-${name}.ttf`), `gg sans ${name}`);
}

const LAYOUT = {
  width: 560,
  height: 188,
  radius: 13,
  background: '#111214',
  divider: { x: 24, y: 51, w: 512, h: 2, color: '#1e2023' },
  avatar: { x: 24, y: 70, size: 76 },
  title: { font: 'gg sans Medium', size: 20, x: 24.5, baseline: 35, color: '#f2f2f4' },
  username: { font: 'gg sans Semibold', size: 19.5, x: 118.5, baseline: 91, color: '#e6e6e8' },
  message: { font: 'gg sans Medium', size: 13.5, x: 118, baseline: 115, color: '#9a9ba2' },
  detail: { font: 'gg sans Regular', size: 13.5, x: 118, baseline: 138, color: '#c7c8cd' },
  timestamp: { font: 'gg sans Medium', size: 11.5, x: 25, baseline: 169, color: '#767982' },
};

const SCALE = 2;
const DEFAULT_AVATAR = path.join(__dirname, '..', 'assets', 'notify-avatar.png');

function formatTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');

  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function resolveAvatar(source) {
  if (source) {
    try {
      return await loadImage(source);
    } catch {}
  }

  return loadImage(DEFAULT_AVATAR);
}

async function createNotifyCard(options = {}) {
  const opts = {
    title: 'Notify - Quest',
    username: 'usuario',
    message: 'Concluiu uma quest',
    detail: null,
    avatar: DEFAULT_AVATAR,
    timestamp: null,
    timezoneLabel: 'Horário de Brasília',
    colors: {},
    ...options,
  };

  const W = LAYOUT.width;
  const H = LAYOUT.height;
  const u = (v) => v * SCALE;
  const hi = createCanvas(u(W), u(H));
  const ctx = hi.getContext('2d');
  const r = u(LAYOUT.radius);

  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(u(W), 0, u(W), u(H), r);
  ctx.arcTo(u(W), u(H), 0, u(H), r);
  ctx.arcTo(0, u(H), 0, 0, r);
  ctx.arcTo(0, 0, u(W), 0, r);
  ctx.closePath();
  ctx.fillStyle = opts.colors.background || LAYOUT.background;
  ctx.fill();

  ctx.textBaseline = 'alphabetic';

  const maxRight = u(LAYOUT.divider.x + LAYOUT.divider.w);
  const drawText = (role, text) => {
    if (!text) return;

    const L = LAYOUT[role];
    let size = u(L.size);

    ctx.font = `${size}px "${L.font}"`;

    const maxWidth = maxRight - u(L.x);

    while (size > u(8) && ctx.measureText(text).width > maxWidth) {
      size -= 1;
      ctx.font = `${size}px "${L.font}"`;
    }

    ctx.fillStyle = opts.colors[role] || L.color;
    ctx.fillText(text, u(L.x), u(L.baseline));
  };

  drawText('title', opts.title);

  ctx.fillStyle = opts.colors.divider || LAYOUT.divider.color;
  ctx.fillRect(u(LAYOUT.divider.x), u(LAYOUT.divider.y), u(LAYOUT.divider.w), u(LAYOUT.divider.h));

  drawText('username', opts.username);
  drawText('message', opts.message);
  drawText('detail', opts.detail);

  const ts = opts.timestamp || formatTimestamp(new Date());
  const tsText = opts.timezoneLabel ? `${ts} · ${opts.timezoneLabel}` : ts;

  drawText('timestamp', tsText);

  const out = createCanvas(W, H);
  const octx = out.getContext('2d');

  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(hi, 0, 0, W, H);

  const a = LAYOUT.avatar;
  const avatarImg = await resolveAvatar(opts.avatar);

  octx.save();
  octx.beginPath();
  octx.arc(a.x + a.size / 2, a.y + a.size / 2, a.size / 2, 0, Math.PI * 2);
  octx.closePath();
  octx.clip();

  const fit = Math.max(a.size / avatarImg.width, a.size / avatarImg.height);
  const dw = avatarImg.width * fit;
  const dh = avatarImg.height * fit;

  octx.drawImage(avatarImg, a.x + (a.size - dw) / 2, a.y + (a.size - dh) / 2, dw, dh);
  octx.restore();

  return out.toBuffer('image/png');
}

module.exports = { createNotifyCard, LAYOUT };
