'use strict';

const {
  ActionRowBuilder,
  ButtonStyle,
  ContainerBuilder,
  MessageFlags,
  SectionBuilder,
  TextDisplayBuilder,
} = require('discord.js');

const {
  button,
  divider,
  payload,
  text,
  thumbFile,
  V2,
} = require('../utils/v2');

const INTRO = [
  '# Farm de Missões',
  '> - **Auto Quest** · Acompanhe suas missões do Discord.',
  '> - **Conectar** · Vincule sua conta.',
  '> - **Auto Quest** · Escolha suas missões e acompanhe seu progresso no painel privado.',
].join('\n');

function panelPayload({ ephemeral = false } = {}) {
  const image = thumbFile('flow', 'Imagem');
  const section = new SectionBuilder().addTextDisplayComponents(text(INTRO));

  if (image.builder) section.setThumbnailAccessory(image.builder);

  const container = new ContainerBuilder()
    .addSectionComponents(section)
    .addSeparatorComponents(divider({ large: true }))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      button({
        customId: 'flow:panel:connect',
        label: 'Conectar',
        emoji: 'quest_conectar',
        style: ButtonStyle.Secondary,
      }),
      button({
        customId: 'flow:panel:autoquest',
        label: 'Auto Quest',
        emoji: 'quest_foguete',
        style: ButtonStyle.Primary,
      }),
    ));

  return payload(container, { ephemeral, media: image });
}

function noticePayload({ title, description, accent = null }, { ephemeral = false } = {}) {
  const parts = [new TextDisplayBuilder().setContent(`### ${title}`)];

  if (description) parts.push(new TextDisplayBuilder().setContent(description));

  const container = new ContainerBuilder();

  if (accent !== null) container.setAccentColor(accent);

  container.addTextDisplayComponents(...parts);

  return {
    components: [container],
    flags: V2 | (ephemeral ? MessageFlags.Ephemeral : 0),
    allowedMentions: { parse: [] },
  };
}

function plainNoticePayload(content, { ephemeral = false } = {}) {
  return {
    components: [new TextDisplayBuilder().setContent(content)],
    flags: V2 | (ephemeral ? MessageFlags.Ephemeral : 0),
    allowedMentions: { parse: [] },
  };
}

module.exports = { INTRO, panelPayload, noticePayload, plainNoticePayload };
