# Flow

Um bot de Discord para farmar missões pelo token da conta, com painel em **Components V2**. Você conecta a conta, escolhe as missões e acompanha tudo pelo próprio painel.

## O que ele faz

- `/panel` publica o painel principal.
- **Conectar** salva o token da conta com criptografia.
- **Auto Quest** mostra a conta, o histórico, as missões abertas e o farm em andamento.
- As missões podem rodar em paralelo: `1x`, `2x`, `3x`, `5x` ou `50x`.
- O painel privado é atualizado a cada 5 segundos.
- O canal de notificações recebe **Em andamento** e depois **Concluído** ou **Falhou**.
- `configurar` abre o painel de notificações para o dono do bot ou administradores.

## Requisitos

- Node.js **22.4 ou superior**
- Um token de **conta** do Discord, não de bot
- Permissões no canal: **Ver canais**, **Enviar mensagens**, **Anexar arquivos** e **Ler histórico**

## Instalação

```bash
git clone https://github.com/iammatheuszn/DiscordJS-V14-Flow.git
cd DiscordJS-V14-Flow
npm install
copy config.json.example config.json
```

No Windows, também pode usar o `iniciar.bat` depois de configurar o `config.json`.

## Configuração

Preencha o `config.json`:

| Campo | O que é |
| --- | --- |
| `token` | Token do bot |
| `ownerId` | Seu ID do Discord |
| `botName` | Nome exibido no console e nas notificações. O padrão é `Flow` |
| `guildId` | Servidor onde os comandos serão registrados. Se ficar vazio, eles são globais |

Depois, inicie:

```bash
npm start
```

## Como usar

1. Use `/panel` no servidor.
2. Clique em **Conectar** e cole o token da conta.
3. Clique em **Auto Quest**.
4. No dashboard, escolha o grupo e clique em **Iniciar**.
5. Na tela **Escolher Missoes**, selecione as missões, ajuste o paralelo e clique em **Iniciar N missoes**.
6. Acompanhe o **Farm em andamento**. Se quiser parar, clique em **Parar**.

Ao terminar, o painel mostra **Farm finalizado**, os resultados e o saldo de Orbs com a diferença do farm.

### Configurar notificações

Digite `configurar` no campo de token do modal **Adicionar Conta - Token**.

Só o dono do bot ou um administrador do servidor consegue abrir o painel. Quem não tiver permissão recebe `Token formato invalido`.

No painel de configuração, escolha o **Canal de notificação**. O select e o botão **Voltar** editam a mesma mensagem.

## Segurança

- O token da conta fica em `src/db/accounts.json`, cifrado com AES-256-GCM.
- A chave fica em `src/db/accounts.key`.
- O token não aparece em log, painel ou DM.
- Contas com token revogado são avisadas por DM.
- O bot não usa Message Content Intent.
- `configurar` não responde nem faz requisição para quem não é dono ou administrador.

## Limitações

- O progresso é creditado pela Discord em tempo real. O bot não acelera missões.
- Missões de jogo podem ser sinalizadas pela Discord. Use por sua conta e risco.
- As recompensas precisam ser resgatadas no cliente oficial, porque o resgate pede hCaptcha.
- O bot precisa ficar online enquanto o farm estiver rodando.

## Estrutura

```text
index.js
config.json.example
iniciar.bat
src/
  assets/       imagens e emojis
  commands/     /panel
  events/       eventos do bot
  functions/    painel, login, configuração e missões
  utils/        contas, notificações, quests, histórico e Components V2
  db/           dados locais, ignorados pelo git
```

## Licença

MIT. Veja o arquivo `LICENSE`.
