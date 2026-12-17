'use strict';

const {
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  ContainerBuilder,
} = require('discord.js');

const notification = require('../utils/notification');
const v2 = require('../utils/v2');

const CUSTOM = 'flow:config:';

function panel(guildId, { ephemeral = true, notice = '' } = {}) {
  const channelId = guildId ? notification.channelOf(guildId) : null;
  const current = channelId
    ? `**Canal atual:** <#${channelId}>`
    : '**Canal atual:** nenhum canal selecionado.';

  const select = new ChannelSelectMenuBuilder()
    .setCustomId(`${CUSTOM}channel`)
    .setPlaceholder('Canal de notificação')
    .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    .setMinValues(1)
    .setMaxValues(1);

  if (channelId) select.setDefaultChannels(channelId);

  const container = new ContainerBuilder()
    .addTextDisplayComponents(v2.text('# Configurar'))
    .addSeparatorComponents(v2.divider())
    .addTextDisplayComponents(v2.text([
      'Escolha o canal onde a Flow publica as notificações das missões.',
      current,
      ...(notice ? [notice] : []),
    ].join('\n')))
    .addActionRowComponents(v2.row(select))
    .addActionRowComponents(v2.row(v2.button({
      customId: `${CUSTOM}back`,
      label: 'Voltar',
      style: ButtonStyle.Secondary,
    })));

  return v2.payload(container, { ephemeral });
}

module.exports = { CUSTOM, panel };
