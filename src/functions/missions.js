'use strict';

const {
  ButtonStyle,
  ContainerBuilder,
  SectionBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ThumbnailBuilder,
} = require('discord.js');

const accounts = require('../utils/accounts-store');
const history = require('../utils/quest-history');
const notification = require('../utils/notification');
const profileStore = require('../utils/profile');
const quests = require('../utils/quests');
const v2 = require('../utils/v2');
const login = require('./login');

const SELECT = 'flow:quests:pick';
const GROUP = 'flow:quests:group';
const FILTERS = {
  all: {
    label: 'Todas',
    choice: 'Todas as missoes',
    description: 'Executa quests de video e jogos',
  },
  video: {
    label: 'Só vídeos',
    choice: 'So Videos',
    description: 'Apenas quests do tipo WATCH_VIDEO',
  },
  game: {
    label: 'Só jogos',
    choice: 'So Jogos',
    description: 'Apenas quests do tipo PLAY_',
  },
};
const PARALLEL = [1, 2, 3, 5, 50];
const VIEWS = new Map();

function viewOf(userId) {
  if (!VIEWS.has(userId)) {
    VIEWS.set(userId, {
      filter: 'all',
      selectionFilter: 'all',
      selected: new Set(),
      parallel: 1,
      initialized: false,
      account: null,
      token: null,
      profile: null,
      premium: false,
      quests: [],
      stats: { attempts: 0, completed: 0, failed: 0 },
      completedIds: new Set(),
      latest: null,
      final: null,
      finalBalance: null,
      startOrbs: null,
      message: null,
      timer: null,
      log: null,
      logDone: false,
      syncing: false,
      pending: false,
      ready: false,
    });
  }

  return VIEWS.get(userId);
}

function name(quest) {
  return quest.name || quest.game || 'Missão';
}

function seconds(quest) {
  return Math.max(0, Math.round(Number(quest.target) || 0));
}

function typeLabel(quest) {
  return quest.kind === 'video' ? 'Video' : 'Jogar';
}

function rewardLabel(quest, premium = false) {
  const amount = premium && Number(quest.premiumOrbs) > 0 ? Number(quest.premiumOrbs) : Number(quest.orbs);

  if (amount > 0) return `${amount} Orbs`;
  if (quest.reward) return quest.reward;

  return 'Recompensa não informada';
}

function number(value) {
  return Number.isFinite(value) ? value.toLocaleString('pt-BR') : 'Indisponível';
}

function openMissions(view, filter = 'all') {
  return view.quests.filter((quest) => !quest.completed
    && quest.progress < quest.target
    && (filter === 'all' || quest.kind === filter));
}

function visibleMissions(view) {
  return view.quests.filter((quest) => view.completedIds.has(quest.id)
    || (!quest.completed && quest.progress < quest.target));
}

function selectedMissions(view) {
  const open = new Map(openMissions(view).map((quest) => [quest.id, quest]));

  return [...view.selected].map((id) => open.get(id)).filter(Boolean);
}

function setFilter(view, filter) {
  if (!FILTERS[filter]) return;

  view.filter = filter;
  view.selectionFilter = filter;
  view.selected = new Set(openMissions(view, filter).map((quest) => quest.id));
}

function syncSelection(view) {
  const open = new Map(view.quests.map((quest) => [quest.id, quest]));

  for (const id of [...view.selected]) {
    const quest = open.get(id);

    if (!quest || quest.completed || quest.progress >= quest.target) view.selected.delete(id);
  }

  if (!view.initialized || view.selectionFilter !== view.filter) {
    view.selectionFilter = view.filter;
    view.selected = new Set(openMissions(view, view.filter).map((quest) => quest.id));
    view.initialized = true;
  }
}

function tokenFor(userId) {
  const [account] = accounts.list(userId);

  if (!account) return null;

  const token = accounts.getToken(userId, account.id);

  return token ? { account, token } : null;
}

function accountBlock(profile, account, view) {
  const filter = FILTERS[view.filter]?.label ?? 'Todas';
  const created = profile.createdAt
    ? `<t:${Math.floor(profile.createdAt / 1000)}:D>`
    : 'data não informada';

  return [
    `**Conta** · ${profile.displayName ?? profile.username}`,
    `**Usuário** · @${profile.username}`,
    `**ID da conta** · \`${account.id}\``,
    `**Conta criada em** · ${created}`,
    `**Orbs** · ${number(profile.orbs)}`,
    `**Missões** · ${filter}`,
  ].map((line) => `> ${line}`).join('\n');
}

function historyBlock(view) {
  return [
    `**Tentativas registradas** · ${number(view.stats.attempts)}`,
    `**Concluídas** · ${number(view.stats.completed)}`,
    `**Falhas** · ${number(view.stats.failed)}`,
  ].map((line) => `> ${line}`).join('\n');
}

function section(profile, title, block) {
  return new SectionBuilder()
    .addTextDisplayComponents(v2.text(`### ${title}`), v2.text(block))
    .setThumbnailAccessory(new ThumbnailBuilder()
      .setURL(profile?.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png')
      .setDescription('Imagem'));
}

function groupSelect(view) {
  const builder = new StringSelectMenuBuilder()
    .setCustomId(GROUP)
    .setPlaceholder('Todas as missoes')
    .setMinValues(1)
    .setMaxValues(1);

  for (const [key, info] of Object.entries(FILTERS)) {
    builder.addOptions(new StringSelectMenuOptionBuilder()
      .setLabel(info.choice)
      .setDescription(info.description)
      .setValue(key)
      .setDefault(view.filter === key));
  }

  return v2.row(builder);
}

function missionSelect(view) {
  const open = openMissions(view).slice(0, 25);
  const builder = new StringSelectMenuBuilder()
    .setCustomId(SELECT)
    .setPlaceholder('Selecionar missões')
    .setMinValues(0)
    .setMaxValues(Math.max(1, Math.min(25, open.length)))
    .setDisabled(!open.length);

  for (const quest of open) {
    builder.addOptions(new StringSelectMenuOptionBuilder()
      .setLabel(name(quest).slice(0, 100))
      .setValue(quest.id)
      .setDescription(`${seconds(quest)}s | ${rewardLabel(quest, view.premium)}`)
      .setDefault(view.selected.has(quest.id)));
  }

  return v2.row(builder);
}

function dashboard(view) {
  view.mode = 'dashboard';
  const container = new ContainerBuilder()
    .addSectionComponents(section(view.profile, 'Auto Quest', accountBlock(view.profile, view.account, view)))
    .addSeparatorComponents(v2.divider({ large: true }))
    .addTextDisplayComponents(v2.text('### Histórico recente'), v2.text(historyBlock(view)))
    .addSeparatorComponents(v2.divider())
    .addActionRowComponents(groupSelect(view))
    .addActionRowComponents(v2.row(v2.button({
      customId: 'flow:quests:open',
      label: 'Iniciar',
      style: ButtonStyle.Primary,
      disabled: !openMissions(view).length,
    })));

  return v2.payload(container, { ephemeral: true });
}

function chooser(view) {
  view.mode = 'chooser';
  const open = openMissions(view);
  const visible = visibleMissions(view);
  const selected = selectedMissions(view);
  const active = view.account ? quests.status(view.account.id) : null;
  const list = visible.length
    ? visible.map((quest, index) => {
      const mark = view.selected.has(quest.id) || view.completedIds.has(quest.id) ? '[X]' : '[ ]';

      return `${index + 1}. ${mark} ${name(quest)} | ${typeLabel(quest)} | ${seconds(quest)}s | ${rewardLabel(quest, view.premium)}`;
    }).join('\n')
    : 'Nenhuma missão disponível.';

  const container = new ContainerBuilder()
    .addTextDisplayComponents(v2.text('Escolher Missoes'))
    .addSeparatorComponents(v2.divider({ large: true }))
    .addTextDisplayComponents(v2.text(`Selecao: ${FILTERS[view.filter].label} | ${selected.length} de ${visible.length} | Paralelo: ${view.parallel}x`))
    .addSeparatorComponents(v2.divider())
    .addTextDisplayComponents(v2.text(list))
    .addSeparatorComponents(v2.divider())
    .addActionRowComponents(groupSelect(view))
    .addActionRowComponents(v2.row(...Object.entries(FILTERS).map(([key, info]) => v2.button({
      customId: `flow:quests:filter:${key}`,
      label: info.label,
      style: view.filter === key ? ButtonStyle.Success : ButtonStyle.Primary,
    }))))
    .addActionRowComponents(v2.row(...PARALLEL.map((value) => v2.button({
      customId: `flow:quests:parallel:${value}`,
      label: value === 50 ? '50x (max)' : `${value}x`,
      style: view.parallel === value ? ButtonStyle.Success : ButtonStyle.Primary,
    }))))
    .addActionRowComponents(missionSelect(view))
    .addActionRowComponents(v2.row(
      v2.button({
        customId: 'flow:quests:start',
        label: `Iniciar ${selected.length} missoes`,
        style: ButtonStyle.Success,
        disabled: !selected.length || Boolean(active),
      }),
      v2.button({
        customId: 'flow:quests:refresh',
        label: 'Atualizar',
        style: ButtonStyle.Primary,
      }),
      v2.button({
        customId: 'flow:quests:back',
        label: 'Voltar',
        style: ButtonStyle.Primary,
      }),
    ));

  return v2.payload(container, { ephemeral: true });
}

function resultLine(result) {
  if (result.status === 'done') return `[OK] ${result.name} - done`;
  if (result.status === 'aborted') return `[PARADO] ${result.name} - aborted`;

  return `[FALHA] ${result.name} - failed`;
}

function farm(snapshot, view, { final = false, balance = null, delta = 0 } = {}) {
  view.mode = 'farm';
  const total = Math.max(0, Number(snapshot.total) || 0);
  const completed = Math.max(0, Number(snapshot.completed) || 0);
  const elapsed = Math.max(0, (Date.now() - Number(snapshot.startedAt || Date.now())) / 1000).toFixed(1);
  const active = Array.isArray(snapshot.activeQuests) && snapshot.activeQuests.length
    ? snapshot.activeQuests.map((quest) => {
      const target = Math.max(1, Number(quest.target) || 1);
      const progress = Math.min(Math.max(0, Number(quest.progress) || 0), target);
      const percent = Math.floor((progress / target) * 100);

      return `> ${quest.name || quest.game} - ${progress}/${quest.target} (${percent}%)`;
    }).join('\n')
    : '> Preparando...';
  const results = Array.isArray(snapshot.results) ? snapshot.results.slice(-6) : [];

  const container = new ContainerBuilder()
    .addTextDisplayComponents(v2.text(final ? 'Farm finalizado' : 'Farm em andamento'))
    .addSeparatorComponents(v2.divider({ large: true }))
    .addTextDisplayComponents(v2.text(`Progresso: ${completed}/${total} concluidas | Tempo: ${elapsed}s | Paralelo: ${snapshot.parallel || 1}x`));

  if (!final) {
    container
      .addSeparatorComponents(v2.divider())
      .addTextDisplayComponents(v2.text(`Em execucao:\n${active}`));
  }

  if (results.length) {
    container
      .addSeparatorComponents(v2.divider())
      .addTextDisplayComponents(v2.text(`Resultados recentes:\n${results.map(resultLine).join('\n')}`));
  }

  if (final) {
    const value = Number.isFinite(balance) ? balance : null;
    container
      .addSeparatorComponents(v2.divider())
      .addTextDisplayComponents(v2.text(value === null
        ? 'Orbs: indisponível'
        : `Orbs: ${number(value)} (${delta >= 0 ? '+' : ''}${delta})`))
      .addSeparatorComponents(v2.divider())
      .addActionRowComponents(v2.row(v2.button({
        customId: 'flow:quests:sync',
        label: 'Atualizar',
        style: ButtonStyle.Primary,
      })));
    return v2.payload(container, { ephemeral: true });
  }

  container
    .addSeparatorComponents(v2.divider())
    .addActionRowComponents(v2.row(
      v2.button({
        customId: 'flow:quests:stop',
        label: 'Parar',
        style: ButtonStyle.Danger,
        disabled: Boolean(snapshot.stopping),
      }),
      v2.button({
        customId: 'flow:quests:sync',
        label: 'Atualizar',
        style: ButtonStyle.Primary,
      }),
    ));

  return v2.payload(container, { ephemeral: true });
}

function clearTicker(view) {
  if (!view.timer) return;

  clearInterval(view.timer);
  view.timer = null;
}

function ensureTicker(view) {
  if (view.timer || !view.message) return;

  view.timer = setInterval(() => {
    syncView(view).catch(() => clearTicker(view));
  }, 5000);
  view.timer.unref?.();
}

function finishLog(view, snapshot) {
  if (!view.log || view.logDone) return;

  view.logDone = true;

  const broken = Number(snapshot.failed) > 0 || Boolean(snapshot.error);
  const aborted = Number(snapshot.aborted) > 0 || Boolean(snapshot.stopping);
  const detail = aborted
    ? 'Interrompido antes do fim'
    : broken ? notification.PRIVATE : `${snapshot.completed} missões concluídas`;

  view.log.finish(broken || aborted ? 'failed' : 'done', detail).catch(() => {});
}

async function syncView(view, { force = false, freshBalance = false } = {}) {
  if (!view.message || !view.ready) return;
  if (view.syncing && !force) {
    view.pending = true;
    return;
  }

  view.syncing = true;

  try {
    const snapshot = view.final ?? quests.status(view.account?.id) ?? view.latest;

    if (!snapshot) return;

    if (snapshot.finished) {
      view.final = snapshot;

      for (const result of snapshot.results ?? []) {
        if (result.status === 'done') view.completedIds.add(result.id);
      }

      if (freshBalance || !Number.isFinite(view.finalBalance)) {
        view.finalBalance = await profileStore.balance(view.token).catch(() => null);
      }

      const balance = view.finalBalance ?? view.profile?.orbs ?? null;
      const delta = Number.isFinite(balance) && Number.isFinite(view.startOrbs)
        ? balance - view.startOrbs
        : 0;

      await view.message.edit(farm(snapshot, view, { final: true, balance, delta }));
      clearTicker(view);
      return;
    }

    await view.message.edit(farm(snapshot, view));
  } catch {
    clearTicker(view);
  } finally {
    view.syncing = false;

    if (view.pending) {
      view.pending = false;
      setTimeout(() => syncView(view).catch(() => {}), 100);
    }
  }
}

async function load(interaction) {
  const saved = tokenFor(interaction.user.id);

  if (!saved) return { error: login.loginRequired(interaction.user) };

  let data;
  let profile;
  let premium;

  try {
    [data, profile, premium] = await Promise.all([
      quests.list(saved.token),
      profileStore.profile(saved.token),
      profileStore.premium(saved.token).catch(() => false),
    ]);
  } catch (error) {
    return {
      error: v2.noticeBox({
        title: 'Falha ao consultar missões',
        description: quests.detail(error),
        accent: v2.RED,
      }),
    };
  }

  if (!profile) {
    return {
      error: v2.noticeBox({
        title: 'Falha ao consultar a conta',
        description: 'O token não devolveu o perfil da conta. Tente novamente.',
        accent: v2.RED,
      }),
    };
  }

  const view = viewOf(interaction.user.id);

  view.account = saved.account;
  view.token = saved.token;
  view.profile = profile;
  view.premium = premium;
  view.quests = data.quests;
  view.stats = history.stats(saved.account.id);
  syncSelection(view);

  return { view, data };
}

async function screen(interaction) {
  const loaded = await load(interaction);

  if (loaded.error) return loaded.error;

  const { view } = loaded;
  const active = quests.status(view.account.id);

  if (active) {
    view.latest = active;
    view.final = null;
    view.finalBalance = null;

    if (!Number.isFinite(view.startOrbs)) view.startOrbs = view.profile.orbs;

    return farm(active, view);
  }

  view.farm = null;
  view.final = null;
  view.finalBalance = null;

  return dashboard(view);
}

function attach(interaction, message) {
  const view = viewOf(interaction.user.id);

  if (!view.account || !message || typeof message.edit !== 'function') return;

  view.message = message;
  view.ready = true;

  if (quests.status(view.account.id) || view.final) ensureTicker(view);
}

async function refresh(interaction) {
  await interaction.deferUpdate();

  const loaded = await load(interaction);

  if (loaded.error) return interaction.editReply(loaded.error);

  const view = loaded.view;
  const active = quests.status(view.account.id);

  if (active) {
    view.latest = active;

    return interaction.editReply(farm(active, view));
  }

  return interaction.editReply(chooser(view));
}

async function group(interaction) {
  await interaction.deferUpdate();

  const view = viewOf(interaction.user.id);

  if (!view.account) return interaction.editReply(await screen(interaction));

  setFilter(view, interaction.values[0]);

  return interaction.editReply(view.mode === 'dashboard' ? dashboard(view) : chooser(view));
}

async function pick(interaction) {
  await interaction.deferUpdate();

  const view = viewOf(interaction.user.id);

  if (!view.account) return interaction.editReply(await screen(interaction));

  const open = new Set(openMissions(view).map((quest) => quest.id));

  view.selected = new Set(interaction.values.filter((id) => open.has(id)));

  return interaction.editReply(chooser(view));
}

async function filter(interaction) {
  await interaction.deferUpdate();

  const view = viewOf(interaction.user.id);

  if (!view.account) return interaction.editReply(await screen(interaction));

  setFilter(view, interaction.customId.split(':').pop());

  return interaction.editReply(chooser(view));
}

async function parallel(interaction) {
  await interaction.deferUpdate();

  const view = viewOf(interaction.user.id);
  const value = Math.max(1, Math.min(50, Number(interaction.customId.split(':').pop()) || 1));

  view.parallel = value;

  return interaction.editReply(chooser(view));
}

function snapshot(view, value) {
  view.latest = value;

  if (!value.finished) return;

  view.final = value;

  for (const result of value.results ?? []) {
    if (result.status === 'done') view.completedIds.add(result.id);
  }

  view.stats = history.stats(view.account.id);
  finishLog(view, value);
  syncView(view).catch(() => {});
}

async function open(interaction) {
  const view = viewOf(interaction.user.id);

  if (!view.account) return interaction.reply(await screen(interaction));

  view.message = interaction.message;

  const active = quests.status(view.account.id);

  if (active) {
    view.latest = active;
    view.ready = false;
    await interaction.update(farm(active, view));
    view.ready = true;
    ensureTicker(view);
    return;
  }

  return interaction.update(chooser(view));
}

async function start(interaction) {
  const view = viewOf(interaction.user.id);

  if (!view.account) return interaction.reply(await screen(interaction));

  const queue = selectedMissions(view).map((quest) => ({ ...quest }));

  if (!queue.length) {
    return interaction.reply(v2.noticeBox({
      title: 'Nenhuma missão selecionada',
      description: 'Escolha pelo menos uma missão para iniciar.',
      accent: v2.BLURPLE,
    }));
  }

  if (quests.status(view.account.id)) {
    return interaction.reply(v2.noticeBox({
      title: 'Farm em andamento',
      description: 'Já existe um farm em execução nesta conta. Pare o atual antes de iniciar outro.',
      accent: v2.BLURPLE,
    }));
  }

  view.completedIds = new Set();
  view.final = null;
  view.latest = null;
  view.ready = false;
  view.finalBalance = null;
  view.startOrbs = view.profile?.orbs ?? null;
  view.logDone = false;

  let current;

  try {
    current = quests.start({
      userId: interaction.user.id,
      accountId: view.account.id,
      queue,
      parallel: view.parallel,
      onUpdate: (value) => snapshot(view, value),
    });
  } catch (error) {
    return interaction.reply(v2.noticeBox({
      title: 'Falha ao iniciar',
      description: error.message,
      accent: v2.RED,
    }));
  }

  view.message = interaction.message;

  const log = notification.begin(interaction, {
    tool: 'quests',
    account: view.account,
    details: `${queue.length} missões selecionadas`,
  }).catch(() => null);

  await interaction.update(farm(current, view));
  view.ready = true;
  view.log = await log;

  if (view.final) {
    finishLog(view, view.final);
    await syncView(view);
  }

  ensureTicker(view);
}

async function stop(interaction) {
  const view = viewOf(interaction.user.id);

  if (!view.account) return interaction.reply(await screen(interaction));

  await interaction.deferUpdate();

  const current = quests.stop(view.account.id);

  view.message = interaction.message;

  if (current) {
    view.latest = current;
    await syncView(view);
  }
}

async function sync(interaction) {
  const view = viewOf(interaction.user.id);

  await interaction.deferUpdate();

  view.message = interaction.message;
  view.finalBalance = null;

  if (view.final) view.stats = history.stats(view.account.id);

  await syncView(view, { freshBalance: Boolean(view.final) });
}

async function back(interaction) {
  await interaction.deferUpdate();

  const loaded = await load(interaction);

  if (loaded.error) return interaction.editReply(loaded.error);

  return interaction.editReply(dashboard(loaded.view));
}

module.exports = {
  GROUP,
  SELECT,
  attach,
  back,
  filter,
  group,
  parallel,
  open,
  pick,
  refresh,
  screen,
  start,
  stop,
  sync,
};
