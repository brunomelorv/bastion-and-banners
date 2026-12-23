# Bastion & Banners

Tower defense com auto battler em um mundo de fantasia. Escolha uma raça, monte seu exército e defenda a cidadela por 30 waves, enquanto um reino rival enfrenta as mesmas hordas ao seu lado. O rival pode ser o computador ou outra pessoa, em uma sala online. A cada 10 waves os exércitos se encontram na arena, e quem vencer duas ganha a partida.

Feito com TypeScript, Phaser 3 e Vite. Personagens, cenários, efeitos e sons são gerados por código, sem arquivos de imagem ou áudio.

![Combate contra Azgaroth na wave 20](docs/combate.png)

## Como rodar

Você precisa do [Node.js](https://nodejs.org) 18 ou mais recente.

```bash
git clone https://github.com/brunomelorv/bastion-and-banners.git
cd bastion-and-banners
npm install
npm run dev
```

Depois, abra http://localhost:5173.

| Comando | O que faz |
|---|---|
| `npm run dev` | Inicia o servidor de desenvolvimento |
| `npm run dev -- --host` | Também libera o acesso para outros aparelhos da mesma rede |
| `npm run online` | Gera a versão final e inicia o jogo com as salas online, em http://localhost:8080 |
| `npm start` | Inicia o servidor sem gerar de novo (a porta muda com `PORT=9000 npm start`) |
| `npm run build` | Verifica os tipos e gera a versão final em `dist/` |
| `npm run preview` | Serve a versão gerada em `dist/` |

## Jogar online

![Sala de espera](docs/sala.png)

1. Quem hospeda roda `npm run online`. O terminal mostra os endereços do jogo.
2. Na mesma rede, a outra pessoa abre o endereço `http://192.168...` mostrado. Pela internet, é preciso liberar a porta no roteador, usar um túnel ou hospedar o servidor.
3. Clique em **Jogar online**, crie uma sala e mande o código ou o link do convite. Salas abertas também aparecem na lista.
4. Cada pessoa escolhe a raça em segredo e confirma. Quem criou a sala define a dificuldade e o ritmo.

As waves começam ao mesmo tempo para os dois, quando ambos estiverem prontos ou o tempo acabar. Se a conexão cair, há 45 segundos para voltar sem perder a partida. Recarregar ou fechar a página conta como desistência.

O servidor (`server/`) precisa ficar ligado, então hospedagens só de arquivos, como o GitHub Pages, servem apenas para jogar contra o computador. As salas ficam na memória e somem quando ele reinicia. A simulação roda nos navegadores, sem proteção contra trapaça: jogue com quem você confia.

## Como jogar

1. Escolha a raça e a dificuldade: Normal, Difícil ou Pesadelo.
2. Compre tropas e posicione em qualquer ponto livre do campo. O limite é de 20.
3. Inicie a wave. O combate é automático, mas você ainda pode recrutar reforços.
4. Entre as waves, use o ouro para evoluir tropas até o nível 3, com novos atributos, visual e magias mais fortes, ou invocar um guardião para a próxima batalha.
5. Sabote o rival: pague para mandar monstros extras na próxima wave dele.
6. Vença duas das três arenas (depois das waves 10, 20 e 30), ou antes disso, se a cidadela do rival cair.

### Controles

| Entrada | Ação |
|---|---|
| Clique | Posiciona ou seleciona uma tropa; no campo do rival, só inspeciona |
| Botão direito ou Esc | Cancela a compra ou o reposicionamento |
| ◀ ▶ | Move a câmera entre o seu reino e o do rival |
| ▲ / ▼ | Mostra os dois reinos / aproxima |
| U | Evolui a tropa selecionada |
| M | Liga ou desliga o som |

![Visão dos dois reinos](docs/dois-reinos.png)

## Raças

![Escolha entre as 12 raças](docs/racas.png)

| Raça | Estilo | Passiva |
|---|---|---|
| Orcs | Força bruta | Quanto menos vida, mais dano |
| Vampiros | Sustentação | Roubo de vida; invocam morcegos |
| Elfos | Precisão | Alcance, velocidade de ataque e críticos |
| Paladinos | Defesa e cura | Redução de dano, curas mais fortes e regeneração |
| Mortos-vivos | Invocação | Cada tropa volta uma vez por batalha; necromantes ressuscitam aliados |
| Anões | Resistência | Armadura pesada; engenheiros constroem torretas |
| Draconianos | Dano em área | Ataques queimam e magias alcançam mais longe |
| Demônios | Sacrifício | Mais dano a cada aliado morto; diabretes explosivos |
| Elementais | Controle | Elementos diferentes no mesmo alvo causam uma reação |
| Feras | Velocidade | Movimento e ataque mais rápidos |
| Elfos Negros | Assassinato | Mais dano contra alvos isolados; veneno e invisibilidade |
| Celestiais | Suporte divino | Escudo periódico para o exército inteiro |

Cada raça tem seis tropas: tank, DPS, healer, ranged, support e assassin. Morcegos, esqueletos, diabretes e torretas são temporários e não contam no limite de 20.

## Guardiões

Criaturas poderosas compradas com ouro. Lutam uma única batalha e não ocupam vaga no exército.

| Guardião | Preço | Papel |
|---|---|---|
| Golem Guardião | 350 | Ganha escudo e provoca os inimigos |
| Espírito da Aurora | 500 | Cura o exército |
| Dragão Ancestral | 900 | Meteoros em área; bom contra chefes e na arena |

## Sabotagem

Monstros pagos com ouro que reforçam a próxima wave do rival. Ele vê o que está chegando e não ganha ouro ao derrotá-los. São até 3 por wave, sem cancelamento, e não dá para sabotar a etapa da arena. O rival do computador também sabota.

| Sabotagem | A partir da wave | Quantidade (waves 1–10 / 11–20 / 21–30) | Preço |
|---|---|---|---|
| Praga Explosiva | 3 | 3 / 7 / 10 carniçais | 80 / 220 / 360 |
| Revoada | 4 | 4 / 8 / 12 gárgulas | 150 / 340 / 520 |
| Colosso de Cerco | 7 | 1 / 2 / 3 colossos | 280 / 480 / 700 |

## Inimigos para ficar de olho

- **Carniçal Explosivo:** explode ao morrer e fere as tropas próximas.
- **Gárgula Alada:** voa direto para a cidadela. Só ataques à distância e assassinos a alcançam.
- **Grukk, o Quebra-Muralhas:** mini-chefe da wave 5, que chama goblins quando está ferido.
- **Lorde Dragão Malakor:** chefe da wave 10, com uma segunda fase abaixo de metade da vida.
- **Colosso de Cerco:** lento, mas destrói a cidadela em poucos golpes.
- **Arauto do Vazio:** deixa grupos de tropas lentos e vulneráveis.
- **Rainha Lich Veyra:** chefe da wave 15, congela tropas agrupadas.
- **Azgaroth, Devorador de Reinos:** chefe da wave 20.
- **Ignar, Senhor das Cinzas:** chefe da wave 25, queima tropas agrupadas de longe.
- **Nihil, o Último Rei:** chefe final da wave 30, que chama colossos quando está ferido.

## Estrutura do código

```
src/
├── data/          Raças, tropas, inimigos, waves, dificuldade e balanceamento
├── game/
│   ├── core/      Regras e simulação, sem depender do Phaser
│   ├── phaser/    Cena, câmera, arte procedural e efeitos
│   └── audio/     Sons sintetizados com Web Audio
├── net/           Conexão com as salas online
├── ui/            Interface em HTML
└── styles/
server/            Servidor das salas e do jogo pronto
```

Para mexer no balanceamento, comece por `src/data/balance.ts`, `src/data/difficulty.ts` e `src/data/sabotage.ts`.

## Estado atual

As partidas, contra o computador ou online, não são salvas ao recarregar a página.
