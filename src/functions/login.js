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
const { plainNoticePayload } = require('./painel-principal');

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

  section.setThumbnailAccessory(new ThumbnailBuilder()
    .setURL(user?.displayAvatarURL?.({ extension: 'webp', size: 256 })
      ?? 'https://cdn.discordapp.com/embed/avatars/0.png')
    .setDescription('Imagem'));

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
  return plainNoticePayload('Token formato invalido', { ephemeral: true });
}

function number(value) {
  return Number.isFinite(value) ? value.toLocaleString('pt-BR') : 'Indisponível';
}

function connected({ account, profile }) {
  const name = String(profile.displayName ?? profile.username ?? account.username)
    .replace(/[*_~`|\\<>]/g, '');
  const section = new SectionBuilder().addTextDisplayComponents(
    v2.text('### Conta conectada'),
    v2.text(`> **${name}**\n> @${profile.username}`),
  );

  section.setThumbnailAccessory(new ThumbnailBuilder()
    .setURL(profile.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png')
    .setDescription('Imagem'));

  const created = profile.createdAt ? ` <t:${Math.floor(profile.createdAt / 1000)}:D>` : ' data não informada';

  const container = new ContainerBuilder()
    .addSectionComponents(section)
    .addSeparatorComponents(v2.divider({ large: true }))
    .addTextDisplayComponents(v2.text([
      `> - **ID da conta** · \`${account.id}\``,
      `> - **Conta criada em** ·${created}`,
      `> - **Saldo de Orbs** · ${number(profile.orbs)}`,
    ].join('\n')));

  return v2.payload(container, { ephemeral: true });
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

  const profile = await profileStore.profile(value);

  if (!profile) return interaction.reply(invalidToken());

  const next = connected({ account: { id: profile.id, username: profile.username }, profile });

  if (fromEphemeral(interaction)) {
    await interaction.deferUpdate();
    return interaction.editReply(next);
  }

  return interaction.reply(next);
}

module.exports = {
  MODAL,
  TOKEN_FIELD,
  admin,
  connected,
  invalidToken,
  loginRequired,
  modal,
  submit,
};
