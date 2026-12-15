'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  ActivityType,
  OAuth2Scopes,
  PermissionFlagsBits,
  REST,
  Routes,
} = require('discord.js');

const { add } = require('../utils/add-emojis');
const { start: startUsernameSync } = require('../utils/username-sync');

module.exports = {
  name: 'clientReady',
  once: true,

  async execute(client) {
    await add(client).catch((error) => console.warn(`[flow] emojis: ${error.message}`));

    startUsernameSync(client);

    const avatar = fs.readFileSync(path.join(__dirname, '..', 'assets', 'media', 'flow.webp'));

    await client.user.setAvatar(avatar).catch((error) => console.warn(`[flow] avatar: ${error.message}`));

    client.user.setPresence({
      status: 'online',
      activities: [{ name: 'by TH - iammatheuszn', state: 'by TH - iammatheuszn', type: ActivityType.Custom }],
    });

    const rest = new REST({ version: '10' }).setToken(client.token);
    const route = client.config.guildId
      ? Routes.applicationGuildCommands(client.user.id, client.config.guildId)
      : Routes.applicationCommands(client.user.id);

    try {
      await rest.put(route, {
        body: [...client.commands.values()].map((command) => command.data.toJSON()),
      });
    } catch (error) {
      if (error.code !== 50001) throw error;

      console.warn(`[flow] o bot nao esta no servidor ${client.config.guildId}. use o convite abaixo e reinicie.`);
    }

    const invite = client.generateInvite({
      scopes: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands],
      permissions: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.AttachFiles,
      PermissionFlagsBits.ReadMessageHistory,
      ],
    });

    console.log(`[flow] online como ${client.user.username}`);
    console.log(`[flow] convite: ${invite}`);
  },
};
