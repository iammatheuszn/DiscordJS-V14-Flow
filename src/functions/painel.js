'use strict';

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { noticePayload, panelPayload, plainNoticePayload } = require('./painel-principal');

async function execute(interaction) {
  const owner = interaction.user.id === interaction.client.config.ownerId;

  if (!owner && !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply(plainNoticePayload(
      'Você não tem permissão para usar este comando.',
      { ephemeral: true },
    ));
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const requiredPermissions = [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles];
  const missingPermission = requiredPermissions.some((permission) => !interaction.appPermissions.has(permission));

  if (missingPermission) {
    return interaction.editReply(noticePayload({
      title: 'Permissão insuficiente',
      description: `Preciso de **Enviar mensagens** e **Anexar arquivos** em ${interaction.channel}.`,
    }, { ephemeral: true }));
  }

  try {
    await interaction.channel.send(panelPayload());

    await interaction.editReply(noticePayload({
      title: 'Painel enviado com sucesso',
      description: `Publicado em ${interaction.channel}.`,
    }, { ephemeral: true }));
  } catch (error) {
    console.error(error);

    await interaction.editReply(noticePayload({
      title: 'Falha ao enviar o painel',
      description: 'Confira minhas permissões no canal.',
    }, { ephemeral: true })).catch(() => {});
  }
}

module.exports = { execute };
