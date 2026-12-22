# Bastion & Banners

Tower defense com auto battler em um mundo de fantasia. Escolha uma raça, monte seu exército e defenda a cidadela por 10 waves, enquanto um reino rival enfrenta as mesmas hordas ao seu lado. Se os dois resistirem, os exércitos se encontram na arena.

Feito com TypeScript, Phaser 3 e Vite. Personagens, cenários, efeitos e sons são gerados por código, sem arquivos de imagem ou áudio.

![Combate na wave 7](docs/combate.png)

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
| `npm run build` | Verifica os tipos e gera a versão final em `dist/` |
| `npm run preview` | Serve a versão gerada em `dist/` |

## Como jogar

1. Escolha a raça e a dificuldade: Normal, Difícil ou Pesadelo.
2. Compre tropas e posicione em qualquer ponto livre do campo. O limite é de 12.
3. Inicie a wave. O combate é automático, mas você ainda pode recrutar reforços.
4. Entre as waves, use o ouro para evoluir tropas ao nível 2, com novos atributos, visual e magias mais fortes.
5. Vença destruindo o exército rival na arena, ou antes disso, se a cidadela dele cair.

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

| Raça | Passiva |
|---|---|
| Orcs da Horda de Ferro | Mais dano e mais vida |
| Vampiros da Corte Carmesim | Roubo de vida, velocidade de ataque e vida extra |
| Elfos da Floresta Estelar | Mais alcance, velocidade de ataque e críticos |
| Paladinos da Aurora Dourada | Redução de dano e curas mais fortes |

Cada raça tem seis tropas: tank, DPS, healer, ranged, support e assassin.

## Inimigos para ficar de olho

- **Carniçal Explosivo:** explode ao morrer e fere as tropas próximas.
- **Gárgula Alada:** voa direto para a cidadela. Só ataques à distância e assassinos a alcançam.
- **Grukk, o Quebra-Muralhas:** mini-chefe da wave 5, que chama goblins quando está ferido.
- **Lorde Dragão Malakor:** chefe da wave 10, com uma segunda fase abaixo de metade da vida.

## Estrutura do código

```
src/
├── data/          Raças, tropas, inimigos, waves, dificuldade e balanceamento
├── game/
│   ├── core/      Regras e simulação, sem depender do Phaser
│   ├── phaser/    Cena, câmera, arte procedural e efeitos
│   └── audio/     Sons sintetizados com Web Audio
├── ui/            Interface em HTML
└── styles/
```

Para mexer no balanceamento, comece por `src/data/balance.ts` e `src/data/difficulty.ts`.

## Estado atual

O rival é controlado pelo computador; ainda não há multiplayer online. A partida também não é salva ao recarregar a página.
