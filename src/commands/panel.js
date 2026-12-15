'use strict';

const {
  InteractionContextType,
  SlashCommandBuilder,
} = require('discord.js');

const painel = require('../functions/painel');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('panel')
    .setDescription('Envia o painel de ferramentas da Flow.')
    .setContexts(InteractionContextType.Guild),
  execute: painel.execute,
};
