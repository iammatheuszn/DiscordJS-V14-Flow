# Flow

Farm de missões do Discord pelo token da conta. O bot mostra as quests disponíveis, roda o progresso e deixa o resultado no painel privado.

## O que ele faz

- `/panel` manda o painel no canal.
- `Conectar` salva o token da conta. O token fica criptografado.
- `Auto Quest` mostra a conta, o histórico, as missões e o farm atual.
- Dá pra rodar mais de uma missão ao mesmo tempo, de 1x até 50x.
- O painel atualiza a cada 5 segundos.
- Cada missão concluída publica uma notificação em imagem no canal configurado.

## Antes de rodar

Você precisa de:

- Node.js 22.4 ou mais novo.
- Token de uma conta Discord. Token de bot não serve.
- Permissão para ver canal, enviar mensagem, anexar arquivo e ler histórico.

A conta também precisa ter acesso às missões. Sem isso, o bot não tem o que farmar.

## Instalação

```bash
git clone https://github.com/iammatheuszn/DiscordJS-V14-Flow-Quest-Bot.git
cd DiscordJS-V14-Flow-Quest-Bot
npm install
copy config.json.example config.json
```

No Linux ou macOS, troque `copy` por `cp`.

Abra o `config.json` e preencha:

```json
{
  "token": "token do bot",
  "ownerId": "seu id",
  "botName": "Flow",
  "guildId": ""
}
```

`guildId` é opcional. Se deixar vazio, os comandos são globais. Se colocar o ID de um servidor, o registro é só ali.

Depois:

```bash
npm start
```

No Windows também dá pra usar `iniciar.bat`.

## Usando

1. Rode `/panel` no servidor.
2. Clique em `Conectar` e cole o token da conta.
3. Abra `Auto Quest`.
4. Escolha o grupo e clique em `Iniciar`.
5. Marque as missões, ajuste o paralelo e confirme.
6. Acompanhe em `Farm em andamento`. Se quiser parar, use `Parar`.

No fim aparece `Farm finalizado`, com os resultados e a diferença de Orbs. O acompanhamento fica só no painel privado.

## Configurar notificações

1. Abra o painel e clique em `Conectar`.
2. Digite `configurar` no campo de token e envie.
3. Escolha o canal no seletor `Canal de logs`.

Só o dono (`ownerId`) e administradores abrem essa tela. O botão `Voltar` retorna ao painel.

A cada missão concluída, o bot envia uma imagem no canal: nome da missão, apelido e avatar de quem iniciou o farm, com o horário de Brasília. A mensagem é só a imagem, sem texto, embed ou botões.

O canal fica salvo por servidor em `src/db/notifications.json`. Sem canal configurado, nenhuma notificação é enviada.

## Segurança

O token fica em `src/db/accounts.json`, cifrado com AES-256-GCM. A chave fica em `src/db/accounts.key`.

O token não aparece no painel, nos logs ou em DM. Se a conta tiver o token revogado, o bot avisa por DM.

O bot não usa Message Content Intent.

## Limites

O progresso é contado pela Discord em tempo real. Correr com o heartbeat não acelera a missão.

Missão de jogo pode ser vista como automação pela Discord. Use numa conta sua e aceite o risco.

A recompensa não é resgatada pelo bot. O `claim-reward` pede hCaptcha, então isso fica no cliente oficial.

O bot precisa ficar online enquanto o farm roda.

## Licença

MIT.
