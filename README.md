# Flow

Bot de Discord em **discord.js v14** para executar missões do Discord pelo token da conta, com painel em **Components V2**.

- `/panel` publica o painel principal.
- **Conectar** salva o token da conta (criptografado em disco).
- **Auto Quest** abre o dashboard da conta e o seletor de missões.
- O andamento aparece no painel privado e em um canal público de notificações.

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
- Depois de salvar, a tela **Conta conectada** mostra nome, usuário, ID, data de criação e saldo de Orbs.

### Auto Quest

Sem conta, mostra a tela `Auto Quest` com o botão **Conectar** (azul).

Com conta, o dashboard mostra:

- nome, usuário, ID, data de criação e saldo de Orbs da conta;
- **Histórico recente** com tentativas registradas, concluídas e falhas;
- select de grupo (`Todas as missoes`, `So Videos`, `So Jogos`);
- botão **Iniciar**, que abre o seletor.

Na tela **Escolher Missoes**:

- lista de missões abertas, com tipo, duração e recompensa real;
- marcação `[X]` para as missões selecionadas;
- filtros **Todas**, **Só vídeos** e **Só jogos**;
- concorrência **1x**, **2x**, **3x**, **5x** ou **50x (max)**;
- multi-select para ajustar a seleção manualmente;
- **Iniciar N missoes**, **Atualizar** e **Voltar**.

Durante a execução:

- **Farm em andamento** mostra `Progresso: X/Y concluidas | Tempo: ... | Paralelo: ...x`, a missão em execução e os resultados recentes;
- a mensagem privada é atualizada automaticamente a cada 5 segundos;
- **Parar** interrompe o farm e abre **Farm finalizado**;
- **Farm finalizado** mostra os resultados e `Orbs: ... (+delta)`, com botão **Atualizar**.

O resgate da recompensa continua no cliente oficial: o `claim-reward` pede hCaptcha e não é automatizado.

## Notificações

O canal público é configurado por servidor em `src/db/notifications.json`.

Para abrir o painel de configuração, digite `configurar` no campo de token do modal **Adicionar Conta - Token**.

- Só o dono do bot ou um administrador do servidor abre o painel.
- Qualquer outra pessoa recebe o mesmo aviso de **Token formato invalido**.
- O painel tem o select **Canal de notificação** e o botão **Voltar**.
- Ao escolher o canal, o valor é salvo na hora e o painel edita a mesma mensagem.

Cada execução publica uma mensagem **Em andamento** no Flow. No fim, essa mensagem é apagada e substituída por **Concluído** ou **Falhou**, com membro, conta, horário, detalhes e botão **Abrir Painel**.

## Estrutura

```
index.js
config.json.example
iniciar.bat
src/
  assets/          banner, avatar e emojis locais
  commands/        /panel
  events/          clientReady e interactionCreate
  functions/       painel, login, config, missões
  utils/           contas, emojis, notificações, motor de quests, histórico, Components V2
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
