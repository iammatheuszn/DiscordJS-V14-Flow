'use strict';

const { MessageFlags, PermissionFlagsBits } = require('discord.js');

const accounts = require('../utils/accounts-store');
const accountNotify = require('../utils/account-notify');
const notification = require('../utils/notification');
const config = require('../functions/config');
const login = require('../functions/login');
const missions = require('../functions/missions');
const { noticePayload, panelPayload } = require('../functions/painel-principal');

const closed = new Set([10062, 40060]);

function admin(interaction) {
  return interaction.user.id === interaction.client.config.ownerId
    || Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.Administrator));
}

async function configure(interaction, selection) {
  if (!admin(interaction) || !interaction.guildId) {
    return interaction.reply(noticePayload({
      title: 'Sem permissão',
      description: 'Apenas administradores podem configurar a Flow.',
    }, { ephemeral: true }));
  }

  await interaction.deferUpdate();

  if (interaction.customId === `${config.CUSTOM}back`) {
    return interaction.editReply(panelPayload({ ephemeral: true }));
  }

  if (!selection) return;

  notification.setChannel(interaction.guildId, selection);

  return interaction.editReply(config.panel(interaction.guildId));
}

async function fail(interaction, error) {
  if (closed.has(error?.code)) return;

  console.error(error);

  const payload = noticePayload({
    title: 'Algo deu errado',
    description: 'Tente novamente em instantes.',
  }, { ephemeral: true });

  if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
  else await interaction.reply(payload).catch(() => {});
}

async function button(interaction) {
  const { customId } = interaction;

  if (customId.startsWith(config.CUSTOM)) {
    return configure(interaction);
  }

  if (customId === 'flow:panel:connect') {
    return interaction.showModal(login.modal());
  }

  if (customId === 'flow:panel:autoquest') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const message = await interaction.editReply(await missions.screen(interaction));

    return missions.attach(interaction, message);
  }

  if (customId === 'flow:autoquest:connect') {
    return interaction.showModal(login.modal());
  }

  if (customId === 'flow:quests:open') {
    return missions.open(interaction);
  }

  if (customId === 'flow:quests:start') {
    return missions.start(interaction);
  }

  if (customId === 'flow:quests:stop') {
    return missions.stop(interaction);
  }

  if (customId === 'flow:quests:sync') {
    return missions.sync(interaction);
  }

  if (customId === 'flow:quests:refresh') {
    return missions.refresh(interaction);
  }

  if (customId === 'flow:quests:back') {
    return missions.back(interaction);
  }

  if (customId.startsWith('flow:quests:filter:')) {
    return missions.filter(interaction);
  }

  if (customId.startsWith('flow:quests:parallel:')) {
    return missions.parallel(interaction);
  }

  if (customId.startsWith('flow:account:revoked:')) {
    const [, , , action, accountId] = customId.split(':');
    const account = accounts.every().find((item) => item.id === accountId);

    if (!account) {
      return interaction.reply(noticePayload({
        title: 'Conta não encontrada',
        description: 'Adicione a conta novamente pelo painel.',
      }, { ephemeral: true }));
    }

    if (action === 'remove') return interaction.reply(accountNotify.confirm(account));

    if (action === 'confirm') {
      accounts.remove(interaction.user.id, account.id);

      return interaction.update(accountNotify.removed(account));
    }

    return interaction.update(accountNotify.notice(account));
  }

  return interaction.reply(noticePayload({
    title: 'Componente expirado',
    description: 'Use `/panel` para enviar um painel novo.',
  }, { ephemeral: true }));
}

async function select(interaction) {
  const { customId } = interaction;

  if (customId.startsWith(config.CUSTOM)) {
    const [value] = interaction.values;

    return configure(interaction, value);
  }

  if (customId === missions.SELECT) {
    return missions.pick(interaction);
  }

  if (customId === missions.GROUP) {
    return missions.group(interaction);
  }

  return interaction.reply(noticePayload({
    title: 'Componente expirado',
    description: 'Use `/panel` para enviar um painel novo.',
  }, { ephemeral: true }));
}

module.exports = {
  name: 'interactionCreate',

  async execute(interaction) {
    try {
      if (interaction.isChatInputCommand()) {
        const command = interaction.client.commands.get(interaction.commandName);

        if (command) await command.execute(interaction);

        return;
      }

      if (interaction.isButton()) await button(interaction);
      else if (interaction.isAnySelectMenu()) await select(interaction);
      else if (interaction.isModalSubmit() && interaction.customId === login.MODAL) {
        await login.submit(interaction);
      }
    } catch (error) {
      await fail(interaction, error);
    }
  },
};
