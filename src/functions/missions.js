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
const emojis = require('../utils/emojis');
const notification = require('../utils/notification');
const profile = require('../utils/profile');
const quests = require('../utils/quests');
const v2 = require('../utils/v2');
const login = require('./login');

const SELECT = 'flow:quests:pick';
const BLOCKS = 12;

function name(quest) {
  return quest.game || quest.name || 'Missão';
}

function kindLabel(quest) {
  return quest.kind === 'video' ? 'Assistir' : 'Jogar';
}

function minutes(quest) {
  return Math.max(1, Math.round((Number(quest.target) || 0) / 60));
}

function rewardLabel(quest, premium = false) {
  const amount = premium && Number(quest.premiumOrbs) > 0 ? Number(quest.premiumOrbs) : Number(quest.orbs);

  if (amount > 0) return `${amount} Orbs`;
  if (quest.reward) return quest.reward;

  return 'Recompensa não informada';
}

function clock(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));

  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function bar(percent) {
  const filled = Math.min(BLOCKS, Math.max(0, Math.round((percent / 100) * BLOCKS)));

  return '▰'.repeat(filled) + '▱'.repeat(BLOCKS - filled);
}

function tokenFor(userId) {
  const [account] = accounts.list(userId);

  if (!account) return null;

  const token = accounts.getToken(userId, account.id);

  return token ? { account, token } : null;
}

function header(description) {
  const image = v2.thumbFile('flow', 'Imagem');
  const section = new SectionBuilder()
    .addTextDisplayComponents(
      v2.text('# Farm Missões'),
      v2.text(description),
    );

  if (image.builder) section.setThumbnailAccessory(image.builder);

  return { section, media: image };
}

async function screen(userId, user) {
  const saved = tokenFor(userId);

  if (!saved) return login.loginRequired(user);

  let data;
  let premium;

  try {
    [data, premium] = await Promise.all([
      quests.list(saved.token),
      profile.premium(saved.token).catch(() => false),
    ]);
  } catch (error) {
    return v2.noticeBox({
      title: 'Falha ao consultar missões',
      description: quests.detail(error),
      accent: v2.RED,
    });
  }

  const open = data.quests.filter((quest) => !quest.completed && quest.progress < quest.target);
  const image = header(`> **${open.length}** missões disponíveis`);
  const container = new ContainerBuilder().addSectionComponents(image.section);

  container.addSeparatorComponents(v2.divider({ large: true }));

  const select = new StringSelectMenuBuilder()
    .setCustomId(SELECT)
    .setPlaceholder(open.length ? 'Selecione uma missão' : 'Nenhuma missão disponível')
    .setDisabled(!open.length)
    .setMinValues(1)
    .setMaxValues(1);

  for (const quest of open.slice(0, 25)) {
    const option = new StringSelectMenuOptionBuilder()
      .setLabel(name(quest).slice(0, 100))
      .setValue(quest.id)
      .setDescription(`${kindLabel(quest)} · ${minutes(quest)} minutos · ${rewardLabel(quest, premium)}`);
    const icon = emojis.resolve('quest_foguete');

    if (icon) option.setEmoji(icon);

    select.addOptions(option);
  }

  container
    .addActionRowComponents(v2.row(select))
    .addActionRowComponents(v2.row(
      v2.button({
        customId: 'flow:quests:refresh',
        label: 'Atualizar missões',
        style: ButtonStyle.Secondary,
      }),
      v2.button({
        customId: 'flow:quests:back',
        label: 'Voltar',
        style: ButtonStyle.Secondary,
      }),
    ))
    .addTextDisplayComponents(v2.text('-# Flow'));

  return v2.payload(container, { ephemeral: true, media: image.media });
}

function started(quest, dmChannelId) {
  const container = new ContainerBuilder()
    .addTextDisplayComponents(v2.text(`-# Missão iniciada\n### ${name(quest)}`))
    .addTextDisplayComponents(v2.text('Acompanhe o andamento nas mensagens diretas do bot.'));

  if (dmChannelId) {
    container.addActionRowComponents(v2.row(v2.button({
      url: `https://discord.com/channels/@me/${dmChannelId}`,
      label: 'Acompanhar na DM',
      style: ButtonStyle.Link,
    })));
  }

  container
    .addSeparatorComponents(v2.divider())
    .addTextDisplayComponents(v2.text('-# **Flow** · Acompanhamento de missão'));

  return v2.payload(container, { ephemeral: true });
}

function progress({ title, value, target, questId, footer, reward, image }) {
  const total = Math.max(1, Number(target) || 1);
  const done = Math.min(Math.max(0, Number(value) || 0), total);
  const percent = Math.floor((done / total) * 100);
  const section = new SectionBuilder()
    .addTextDisplayComponents(
      v2.text('# Farm Missões'),
      v2.text(`### ${title}`),
    );

  const fallback = image ? null : v2.file('flow');
  const thumbnailUrl = image ?? (fallback ? `attachment://${fallback.name}` : null);

  if (thumbnailUrl) {
    section.setThumbnailAccessory(new ThumbnailBuilder()
      .setURL(thumbnailUrl)
      .setDescription('Imagem'));
  }

  const container = new ContainerBuilder()
    .addSectionComponents(section)
    .addSeparatorComponents(v2.divider())
    .addTextDisplayComponents(v2.text(`-# ${footer}\n**${percent}%**  ${bar(percent)}\n-# ${clock(done)} de ${clock(total)} · ${clock(total - done)} restantes`))
    .addSeparatorComponents(v2.divider())
    .addTextDisplayComponents(v2.text(`-# Recompensa da missão\n**${reward || 'Detalhes indisponíveis'}**`))
    .addSeparatorComponents(v2.divider())
    .addTextDisplayComponents(v2.text(`-# Flow · Missão \`${questId}\``));

  return v2.payload(container, { media: fallback });
}

async function refresh(interaction) {
  await interaction.deferUpdate();

  return interaction.editReply(await screen(interaction.user.id, interaction.user));
}

async function back(interaction) {
  await interaction.deferUpdate();

  return interaction.editReply(await login.panel(interaction.user.id));
}

async function pick(interaction) {
  await interaction.deferUpdate();

  const saved = tokenFor(interaction.user.id);

  if (!saved) return interaction.editReply(login.loginRequired(interaction.user));

  const questId = interaction.values[0];
  let data;
  let premium;

  try {
    [data, premium] = await Promise.all([
      quests.list(saved.token),
      profile.premium(saved.token).catch(() => false),
    ]);
  } catch (error) {
    return interaction.editReply(v2.noticeBox({
      title: 'Falha ao consultar missões',
      description: quests.detail(error),
      accent: v2.RED,
    }));
  }

  const quest = data.quests.find((item) => item.id === questId);

  if (!quest) return interaction.editReply(await screen(interaction.user.id, interaction.user));

  if (quests.status(saved.account.id)) {
    return interaction.followUp(v2.noticeBox({
      title: 'Missão em andamento',
      description: 'Esta conta já está executando uma missão. Aguarde terminar.',
      accent: v2.BLURPLE,
    }));
  }

  const dm = await interaction.user.createDM().catch(() => null);

  await interaction.editReply(started(quest, dm?.id));

  const message = dm
    ? await dm.send(progress({
      title: name(quest),
      value: 0,
      target: quest.target,
      questId: quest.id,
      footer: 'Missão em andamento',
      image: quest.image,
    })).catch(() => null)
    : null;

  let publicLog = null;

  try {
    publicLog = await notification.begin(interaction, {
      tool: 'quests',
      account: saved.account,
      details: '1 missão selecionada',
    });
  } catch {}

  let chain = Promise.resolve();
  let last = '';
  let finished = false;

  const apply = (snapshot) => {
    const done = snapshot.finished === true;
    const failed = snapshot.stage === 'error' || snapshot.stage === 'stopped';
    const footer = done
      ? failed ? 'Missão interrompida' : 'Missão concluída'
      : 'Missão em andamento';
    const value = done && !failed ? Math.max(snapshot.progress, snapshot.target) : snapshot.progress;
    const key = `${footer}|${value}|${snapshot.target}|${snapshot.error ?? ''}`;

    if (key === last) return;

    last = key;

    chain = chain.then(async () => {
      if (message) {
        const consequence = failed && snapshot.error ? ` · ${snapshot.error}` : '';

        await message.edit(progress({
          title: name({ game: snapshot.game, name: snapshot.name }),
          value,
          target: snapshot.target,
          questId,
          footer: `${footer}${consequence}`,
          reward: rewardLabel(quest, premium),
          image: quest.image,
        })).catch(() => {});
      }

      if (!done || finished) return;

      finished = true;

      if (publicLog) {
        await publicLog.finish(
          failed ? 'failed' : 'done',
          failed ? notification.PRIVATE : '1 missão concluída',
        ).catch(() => {});
      }
    }).catch(() => {});
  };

  try {
    quests.start({
      userId: interaction.user.id,
      accountId: saved.account.id,
      queue: [quest],
      onUpdate: apply,
    });
  } catch (error) {
    if (message) {
      await message.edit(v2.noticeBox({
        title: 'Falha ao iniciar',
        description: error.message,
        accent: v2.RED,
      })).catch(() => {});
    }

    if (publicLog) await publicLog.finish('failed').catch(() => {});
  }
}

module.exports = { SELECT, back, pick, progress, refresh, screen, started };
