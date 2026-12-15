# Flow

Bot de Discord em **discord.js v14** para executar missões do Discord pelo token da conta, com painel em **Components V2**.

- `/panel` publica o painel principal.
- **Conectar** salva o token da conta (criptografado em disco).
- **Auto Quest** lista as missões abertas e executa a escolhida.
- O andamento vai para a DM e para um canal público de notificações.

## Requisitos

- Node.js **22.4+**
- Permissões no canal: **Ver canais**, **Enviar mensagens**, **Anexar arquivos** e **Ler histórico**
- Token de **conta** do Discord, não de bot

## Instalação

```bash
git clone https://github.com/iammatheuszn/DiscordJS-V14-Flow.git
cd DiscordJS-V14-Flow
npm install
copy config.json.example config.json
```

Preencha o `config.json`:

| Campo | O que é |
| --- | --- |
| `token` | Token do bot |
| `ownerId` | Seu ID do Discord; libera o `/panel` e o `configurar` |
| `botName` | Nome exibido no console e nas notificações; padrão `Flow` |
| `guildId` | Servidor onde os comandos são registrados; vazio registra globalmente |

Depois:

```bash
npm start
```

No Windows também dá para usar `iniciar.bat`.

## Painel

`/panel` é restrito ao dono e a administradores do servidor. Ele publica uma mensagem com:

| Elemento | Conteúdo |
| --- | --- |
| Título | `# Farm de Missões` |
| Descrição | `Auto Quest`, `Conectar` e o que cada botão faz |
| Botões | **Conectar** (cinza) e **Auto Quest** (azul) |

### Conectar

Abre o modal **Adicionar Conta - Token**, com o campo **Token do Discord**.

- O token é validado em `GET /users/@me` antes de ser salvo.
- Tokens de bot são recusados.
- O token fica em `src/db/accounts.json`, cifrado com **AES-256-GCM**; a chave fica em `src/db/accounts.key`.
- Limite de **5 contas** por usuário.
- **Desconectar** remove a conta e abre o modal novamente.

### Auto Quest

Sem conta, mostra a tela `Auto Quest` com o botão **Conectar** (azul).
Com conta, lista as missões abertas:

- tipo: `Jogar` ou `Assistir`
- duração em minutos
- recompensa real da missão (`700 Orbs`, item etc.)
- **Atualizar missões** e **Voltar**

Ao selecionar uma missão:

- o bot faz o `enroll` e começa o heartbeat;
- a DM recebe uma mensagem única, editada durante a execução;
- o canal de notificação recebe **Em andamento**, que é apagada no fim;
- no fim, entra **Concluído** ou **Falhou**.

O resgate da recompensa continua no cliente oficial: o `claim-reward` pede hCaptcha e não é automatizado.

## Notificações

O canal público é configurado por servidor em `src/db/notifications.json`.

Para abrir o painel de configuração, digite `configurar` no campo de token do modal **Adicionar Conta - Token**.

- Só o dono do bot ou um administrador do servidor abre o painel.
- Qualquer outra pessoa recebe o mesmo aviso de **Token invalido**.
- O painel tem o select **Canal de notificação** e o botão **Voltar**.
- Ao escolher o canal, o valor é salvo na hora e o painel é atualizado.

Cada execução publica:

```
# <emoji> Farm Missões
**Em andamento** no Flow.
```

No fim, essa mensagem é apagada e substituída por **Concluído** ou **Falhou**, com membro, conta, horário e detalhes.

## Estrutura

```
index.js
config.json.example
iniciar.bat
src/
  assets/          banners e emojis locais
  commands/        /panel
  events/          clientReady e interactionCreate
  functions/       painel, login, config, missões
  utils/           contas, emojis, notificações, motor de quests, Components V2
  db/              banco local (ignorado pelo git)
```

## Segurança

- Tokens de conta ficam apenas em disco, cifrados.
- O token nunca aparece em log, painel ou DM.
- Contas com token revogado são avisadas por DM.
- O bot não usa Message Content Intent.
- `configurar` não responde nem cria requisição para quem não é dono ou administrador.

## Limites

- O progresso é creditado pela Discord por tempo real; o bot não acelera a missão.
- Missões de jogo podem ser sinalizadas pela Discord por automação. Use por sua conta e risco.
- Recompensas precisam ser resgatadas no cliente oficial.
- O bot precisa de um host ligado enquanto a missão roda.

## Créditos

- Desenvolvimento: iammatheuszn
- Stack: discord.js v14
- Licença: MIT
