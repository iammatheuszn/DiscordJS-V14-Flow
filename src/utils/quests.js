'use strict';

const accounts = require('./accounts-store');
const history = require('./quest-history');
const { describe } = require('./rest');

const ENDPOINT = 'https://discord.com/api/v9';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) discord/1.0.9236 Chrome/138.0.7204.251 Electron/37.6.0 Safari/537.36';
const GAME_INTERVAL = [15000, 20000];
const VIDEO_INTERVAL = [4000, 5500];
const MAX_ATTEMPTS = 400;
const TASKS = [
  'PLAY_ON_DESKTOP',
  'PLAY_ACTIVITY',
  'WATCH_VIDEO',
  'WATCH_VIDEO_ON_MOBILE',
  'PLAY_ON_XBOX',
  'PLAY_ON_PLAYSTATION',
  'STREAM_ON_DESKTOP',
];

const PROPERTIES = Buffer.from(JSON.stringify({
  os: 'Windows',
  browser: 'Discord Client',
  device: '',
  system_locale: 'pt-BR',
  client_version: '1.0.9236',
  os_version: '10.0.19045',
  os_arch: 'x64',
  app_arch: 'x64',
  release_channel: 'stable',
  has_client_mods: false,
  browser_user_agent: USER_AGENT,
  browser_version: '37.6.0',
  os_sdk_version: '19045',
  client_build_number: 690964,
  native_build_number: 81687,
  client_event_source: null,
  client_app_state: 'focused',
})).toString('base64');

const runs = new Map();

function sleep(ms) {
  return new Promise((resolve) => {
    const handle = setTimeout(resolve, ms);
    handle.unref?.();
  });
}

function day(value) {
  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? 'data não informada' : date.toLocaleDateString('pt-BR');
}

function gap(range) {
  const [min, max] = range;

  return Math.round(min + Math.random() * (max - min));
}

function watchStamp(quest) {
  const base = Number(quest.watchBase) || 0;
  const elapsed = (Date.now() - Number(quest.watchStart ??= Date.now())) / 1000;

  return Math.min(quest.target, Number((base + elapsed).toFixed(6)));
}

function taskOf(config) {
  const tasks = config.task_config_v2?.tasks ?? config.task_config?.tasks ?? {};

  for (const name of TASKS) {
    if (tasks[name]) {
      return { name, target: Number(tasks[name].target) || 0 };
    }
  }

  return null;
}

function assetUrl(config, key) {
  const value = config.assets?.[key];

  if (!value || value === 'PLACEHOLDER') return null;
  if (/^https?:/.test(value)) return value;

  return `https://cdn.discordapp.com/${value}`;
}

function normalize(entry) {
  const config = entry.config ?? {};
  const task = taskOf(config);

  if (!task) return null;
  if (Date.parse(config.expires_at) < Date.now()) return null;

  const status = entry.user_status ?? null;
  const progress = Number(
    status?.progress?.[task.name]?.value
    ?? status?.stream_progress_seconds
    ?? 0,
  ) || 0;
  const video = task.name.startsWith('WATCH') || task.name.startsWith('STREAM');
  const brand = config.messages?.game_publisher ?? config.messages?.game_title;
  const reward = config.rewards_config?.rewards?.[0] ?? null;

  return {
    id: entry.id,
    name: config.messages?.quest_name ?? config.application?.name ?? 'Missão',
    game: (video ? brand : null) ?? config.application?.name ?? 'Discord',
    kind: video ? 'video' : 'game',
    task: task.name,
    target: task.target,
    progress: Math.min(progress, task.target),
    enrolled: Boolean(status?.enrolled_at),
    completed: Boolean(status?.completed_at) || progress >= task.target,
    orbs: Number(reward?.orb_quantity) > 0 ? Math.floor(Number(reward.orb_quantity)) : 0,
    premiumOrbs: Number(reward?.premium_orb_quantity) > 0 ? Math.floor(Number(reward.premium_orb_quantity)) : 0,
    reward: typeof reward?.messages?.name === 'string' ? reward.messages.name : null,
    claimed: Number(status?.orb_quantity_claimed) > 0 ? Math.floor(Number(status.orb_quantity_claimed)) : 0,
    appId: config.application?.id ?? null,
    link: config.cta_config?.link ?? null,
    image: assetUrl(config, 'game_tile')
      ?? assetUrl(config, 'game_tile_light')
      ?? assetUrl(config, 'hero')
      ?? assetUrl(config, 'quest_bar_hero'),
  };
}

function detail(error) {
  const message = error?.message || 'Não foi possível falar com a Discord agora.';

  return message.startsWith('Falha: ') ? message : `Falha: ${message}`;
}

function failure(status, data) {
  const reason = describe(status, data);

  return new Error(reason);
}

async function call(token, endpoint, { method = 'GET', body } = {}) {
  let response;

  try {
    response = await fetch(`${ENDPOINT}${endpoint}`, {
      method,
      headers: {
        authorization: token,
        'user-agent': USER_AGENT,
        'x-super-properties': PROPERTIES,
        'x-discord-locale': 'pt-BR',
        origin: 'https://discord.com',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error('Não foi possível falar com a Discord agora. Tente novamente em instantes.');
  }

  const text = await response.text().catch(() => '');
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) throw failure(response.status, data);

  return data;
}

async function list(token) {
  const data = await call(token, '/quests/@me');

  if (!data) throw new Error('A Discord não devolveu a lista de missões desta conta.');

  const quests = (data.quests ?? []).map(normalize).filter(Boolean);

  return {
    quests,
    blocked: data.quest_enrollment_blocked_until ?? data.quest_access_suspended_until ?? null,
  };
}

function tokenFor(userId, accountId) {
  const token = accounts.getToken(userId, accountId);

  if (!token) throw new Error('O token desta conta não está disponível. Remova a conta e adicione novamente.');

  return token;
}

async function enroll(token, quest) {
  try {
    await call(token, `/quests/${quest.id}/enroll`, { method: 'POST', body: { location: 11 } });
  } catch (error) {
    if (!/HTTP 400/.test(error.message)) throw error;

    await call(token, `/quests/${quest.id}/enroll`, { method: 'POST', body: {} });
  }

  quest.enrolled = true;
}

function readProgress(quest, data) {
  const value = Number(
    data?.progress?.[quest.task]?.value
    ?? data?.stream_progress_seconds
    ?? NaN,
  );

  if (Number.isFinite(value)) quest.progress = Math.min(value, quest.target);

  return Boolean(data?.completed_at) || quest.progress >= quest.target;
}

function notify(run) {
  try {
    run.onUpdate?.(status(run.accountId));
  } catch {}
}

function questSnapshot(quest) {
  return {
    id: quest.id,
    name: quest.name,
    game: quest.game,
    kind: quest.kind,
    image: quest.image,
    progress: quest.progress ?? 0,
    target: quest.target ?? 0,
    stage: quest.stage ?? 'running',
  };
}

function snapshot(run) {
  const activeQuests = [...run.active.values()].map(questSnapshot);
  const primary = activeQuests[0] ?? null;

  return {
    active: !run.finished,
    stopping: run.stopping,
    index: run.index,
    total: run.queue.length,
    parallel: run.parallel,
    name: primary?.name ?? null,
    game: primary?.game ?? null,
    kind: primary?.kind ?? null,
    image: primary?.image ?? null,
    progress: primary?.progress ?? 0,
    target: primary?.target ?? 0,
    stage: run.stage,
    startedAt: run.startedAt,
    error: run.error,
    completed: run.completed,
    failed: run.failed,
    aborted: run.aborted,
    activeQuests,
    results: run.results.slice(-20),
    finished: run.finished,
  };
}

function status(accountId) {
  const run = runs.get(accountId);

  return run ? snapshot(run) : null;
}

function update(accountId, onUpdate) {
  const run = runs.get(accountId);

  if (run) run.onUpdate = onUpdate;

  return Boolean(run);
}

async function step(run, quest) {
  if (quest.kind === 'video') {
    const timestamp = watchStamp(quest);
    const data = await call(run.token, `/quests/${quest.id}/video-progress`, {
      method: 'POST',
      body: { timestamp },
    });

    quest.progress = Math.max(quest.progress, timestamp);
    return readProgress(quest, data);
  }

  const data = await call(run.token, `/quests/${quest.id}/heartbeat`, {
    method: 'POST',
    body: { application_id: quest.appId, terminal: false },
  });

  return readProgress(quest, data);
}

async function finish(run, quest) {
  if (quest.kind === 'video') return;

  await call(run.token, `/quests/${quest.id}/heartbeat`, {
    method: 'POST',
    body: { application_id: quest.appId, terminal: true },
  }).catch(() => null);
}

async function questRun(run, quest) {
  if (run.stopping) return;

  run.index += 1;
  quest.stage = 'preparing';
  run.active.set(quest.id, quest);
  history.attempt(run.accountId);
  notify(run);

  try {
    if (!quest.enrolled) await enroll(run.token, quest);

    quest.watchStart = Date.now();
    quest.watchBase = quest.progress;
    quest.stage = 'running';
    run.stage = 'running';
    notify(run);

    let attempts = 0;

    while (!run.stopping && !quest.completed && attempts < MAX_ATTEMPTS) {
      attempts += 1;

      const done = await step(run, quest);

      if (done) {
        quest.completed = true;
        break;
      }

      notify(run);

      if (run.stopping) break;

      const wait = gap(quest.kind === 'video' ? VIDEO_INTERVAL : GAME_INTERVAL);
      const remaining = Math.max(0, quest.target - quest.progress) * 1000;

      await sleep(Math.max(750, Math.min(wait, remaining + 250)));
    }

    if (!run.stopping && !quest.completed) {
      throw new Error('A missão não foi concluída dentro do tempo limite.');
    }

    if (!run.stopping) {
      await finish(run, quest);
      quest.completed = true;
      run.completed += 1;
      history.completed(run.accountId);
      run.results.push({ id: quest.id, name: quest.name || quest.game, status: 'done' });
    } else {
      run.aborted += 1;
      run.results.push({ id: quest.id, name: quest.name || quest.game, status: 'aborted' });
    }
  } catch (error) {
    run.error = detail(error);
    run.failed += 1;
    history.failed(run.accountId);
    run.results.push({ id: quest.id, name: quest.name || quest.game, status: 'failed', error: run.error });
  } finally {
    run.active.delete(quest.id);
    notify(run);
  }
}

async function worker(run) {
  while (!run.stopping) {
    const quest = run.queue[run.nextIndex];

    if (!quest) return;

    run.nextIndex += 1;
    await questRun(run, quest);
  }
}

async function loop(run) {
  const guard = await list(run.token).catch(() => null);

  if (guard?.blocked) {
    run.error = `Falha: esta conta está com missões suspensas até ${day(guard.blocked)}.`;
    run.stage = 'error';
    run.finished = true;
    notify(run);

    if (runs.get(run.accountId) === run) runs.delete(run.accountId);

    return;
  }

  const workers = Array.from(
    { length: Math.max(1, Math.min(run.parallel, run.queue.length)) },
    () => worker(run),
  );

  await Promise.all(workers);

  if (run.stopping) run.stage = 'stopped';
  else if (run.failed > 0) run.stage = 'error';
  else run.stage = 'done';

  run.finished = true;
  notify(run);

  if (runs.get(run.accountId) === run) runs.delete(run.accountId);
}

function start({ userId, accountId, queue, parallel = 1, onUpdate = null }) {
  if (runs.has(accountId)) throw new Error('Já existe uma missão em andamento nesta conta.');

  if (!Array.isArray(queue) || !queue.length) throw new Error('Nenhuma missão selecionada.');

  const token = tokenFor(userId, accountId);
  const unique = [...new Map(queue.map((quest) => [quest.id, quest])).values()];
  const links = Math.max(1, Math.min(50, Math.floor(Number(parallel) || 1)));
  const run = {
    userId,
    accountId,
    token,
    queue: unique.map((quest) => ({ ...quest })),
    nextIndex: 0,
    index: 0,
    active: new Map(),
    results: [],
    stage: 'preparing',
    startedAt: Date.now(),
    error: null,
    completed: 0,
    failed: 0,
    aborted: 0,
    parallel: links,
    stopping: false,
    finished: false,
    onUpdate,
  };

  runs.set(accountId, run);
  loop(run).catch((error) => {
    run.error = detail(error);
    run.stage = 'error';
    run.finished = true;
    notify(run);

    if (runs.get(run.accountId) === run) runs.delete(run.accountId);
  });
  return snapshot(run);
}

function stop(accountId) {
  const run = runs.get(accountId);

  if (!run) return null;

  run.stopping = true;
  run.stage = 'stopping';
  notify(run);

  return snapshot(run);
}

function forget(accountId) {
  const run = runs.get(accountId);

  if (!run) return;

  run.stopping = true;
  run.finished = true;
  runs.delete(accountId);
}

module.exports = { list, enroll, start, stop, status, update, forget, detail, MAX_ATTEMPTS };
