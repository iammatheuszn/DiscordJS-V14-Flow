'use strict';

const {
  ButtonStyle,
  ContainerBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  SectionBuilder,
  TextInputBuilder,
  TextInputStyle,
  ThumbnailBuilder,
} = require('discord.js');

const accounts = require('../utils/accounts-store');
const profileStore = require('../utils/profile');
const rest = require('../utils/rest');
const v2 = require('../utils/v2');
const config = require('./config');
const { panelPayload } = require('./painel-principal');

const MODAL = 'flow:modal:connect';
const TOKEN_FIELD = 'flow:modal:connect:token';

function modal() {
  const input = new TextInputBuilder()
    .setCustomId(TOKEN_FIELD)
    .setLabel('Token do Discord')
    .setPlaceholder('Cole o token aqui (criptografado)')
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(0)
    .setMaxLength(200)
    .setRequired(true);

  return new ModalBuilder()
    .setCustomId(MODAL)
    .setTitle('Adicionar Conta - Token')
    .addComponents(v2.row(input));
}

function loginRequired(user) {
  const section = new SectionBuilder()
    .addTextDisplayComponents(
      v2.text('### Auto Quest'),
      v2.text('> Conecte uma conta para iniciar.'),
    );

  if (user?.displayAvatarURL) {
    section.setThumbnailAccessory(new ThumbnailBuilder()
      .setURL(user.displayAvatarURL({ extension: 'webp', size: 128 }))
      .setDescription('Imagem'));
  }

  const container = new ContainerBuilder()
    .addSectionComponents(section)
    .addSeparatorComponents(v2.divider())
    .addActionRowComponents(v2.row(v2.button({
      customId: 'flow:autoquest:connect',
      label: 'Conectar',
      style: ButtonStyle.Primary,
    })));

  return v2.payload(container, { ephemeral: true });
}

function invalidToken() {
  return v2.noticeBox({
    title: 'Token invalido',
    description: 'o Discord recusou esse token. copie o token da conta, nao do bot.',
    accent: v2.RED,
  });
}

function connected({ account, profile }) {
  const avatar = profile.avatar;
  const container = new ContainerBuilder()
    .addSectionComponents(v2.thumbnail(avatar, 'Imagem')
      .addTextDisplayComponents(v2.text(`-# Conta conectada\n### ${profile.username}`)))
    .addSeparatorComponents(v2.divider())
    .addTextDisplayComponents(v2.text([
      `**Nitro:** ${profile.nitro}  ·  **Servidores:** ${profile.guilds}`,
      `-# ${profile.email ?? 'E-mail indisponível'}`,
      `-# ID \`${account.id}\``,
    ].join('\n')))
    .addActionRowComponents(v2.row(
      v2.button({
        customId: 'flow:account:disconnect',
        label: 'Desconectar',
        style: ButtonStyle.Secondary,
      }),
      v2.button({
        customId: 'flow:account:back',
        label: 'Voltar',
        style: ButtonStyle.Secondary,
      }),
    ))
    .addSeparatorComponents(v2.divider())
    .addTextDisplayComponents(v2.text('-# **Flow** · Gerenciamento da conta'));

  return v2.payload(container, { ephemeral: true });
}

async function panel(userId) {
  const [account] = accounts.list(userId);

  if (!account) return panelPayload({ ephemeral: true });

  const token = accounts.getToken(userId, account.id);

  if (!token) return panelPayload({ ephemeral: true });

  const profile = await profileStore.profile(token);

  if (!profile) return panelPayload({ ephemeral: true });

  return connected({ account, profile });
}

function admin(interaction) {
  return interaction.user.id === interaction.client.config.ownerId
    || Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.Administrator));
}

function fromEphemeral(interaction) {
  return Boolean(interaction.message?.flags?.has(MessageFlags.Ephemeral));
}

async function submit(interaction) {
  const value = interaction.fields.getTextInputValue(TOKEN_FIELD).trim();

  if (value === 'configurar') {
    if (!admin(interaction) || !interaction.guildId) {
      return interaction.reply(invalidToken());
    }

    if (fromEphemeral(interaction)) {
      await interaction.deferUpdate();
      return interaction.editReply(config.panel(interaction.guildId));
    }

    return interaction.reply(config.panel(interaction.guildId));
  }

  if (!value || /\s/.test(value)) return interaction.reply(invalidToken());

  const me = await rest.api(value, '/users/@me');

  if (!me.ok || !me.data?.id || me.data.bot) return interaction.reply(invalidToken());

  const saved = accounts.save(
    { id: interaction.user.id, username: interaction.user.username },
    { id: me.data.id, username: me.data.username },
    value,
  );

  if (!saved) {
    return interaction.reply(v2.noticeBox({
      title: 'Limite de contas',
      description: `Esta conta já está no limite de ${accounts.MAX_ACCOUNTS} contas salvas.`,
      accent: v2.RED,
    }));
  }

  const next = await panel(interaction.user.id);

  if (fromEphemeral(interaction)) {
    await interaction.deferUpdate();
    return interaction.editReply(next);
  }

  return interaction.reply(next);
}

async function disconnect(interaction) {
  const [account] = accounts.list(interaction.user.id);

  if (account) accounts.remove(interaction.user.id, account.id);

  return interaction.showModal(modal());
}

module.exports = {
  MODAL,
  TOKEN_FIELD,
  admin,
  connected,
  disconnect,
  invalidToken,
  loginRequired,
  modal,
  panel,
  submit,
};
