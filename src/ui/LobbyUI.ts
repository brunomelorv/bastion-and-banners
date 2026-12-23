import { DIFFICULTY_LIST, DIFFICULTIES } from '../data/difficulty';
import { RACE_LIST, RACES } from '../data/races';
import { getUnitsByRace } from '../data/units';
import { GameController } from '../game/core/GameController';
import { getPortraitUrl } from '../game/phaser/CharacterArt';
import { LobbyClient, LobbyPlayer, LobbyRoom, LobbyStatus, OpenRoom, RoomOptions } from '../net/LobbyClient';
import type { GameUI } from './GameUI';
import { escapeHtml } from './html';

const NAME_KEY = 'bastion.name';
const ROOM_PARAM = 'sala';

const STATUS_LABEL: Record<LobbyStatus, string> = {
  offline: '⚪ Desconectado',
  connecting: '🟡 Conectando...',
  online: '🟢 Conectado',
  reconnecting: '🟠 Reconectando...',
};

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function lobbyUrl(): string {
  const url = new URL('lobby', location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  url.search = '';
  url.hash = '';
  return url.href;
}

/** Tela de salas online e ponte entre a conexão e a partida. */
export class LobbyUI {
  private readonly client: LobbyClient;
  private room: LobbyRoom | null = null;
  /** ação pedida antes de a conexão ficar pronta */
  private pending: (() => void) | null = null;

  private screen = byId('screen-lobby');
  private home = byId('lobby-home');
  private roomView = byId('lobby-room');
  private title = byId('lobby-title');
  private status = byId('lobby-status');
  private error = byId('lobby-error');
  private nameInput = byId<HTMLInputElement>('lobby-name');
  private codeInput = byId<HTMLInputElement>('lobby-code');
  private rooms = byId('lobby-rooms');
  private roomCode = byId('room-code');
  private copyBtn = byId<HTMLButtonElement>('room-copy');
  private players = byId('room-players');
  private options = byId('room-options');
  private races = byId('room-races');
  private hint = byId('room-hint');
  private readyBtn = byId<HTMLButtonElement>('room-ready');

  constructor(private readonly controller: GameController, gameUI: GameUI) {
    this.client = new LobbyClient(lobbyUrl(), {
      onStatus: (s) => this.onStatus(s),
      onList: (rooms) => this.renderList(rooms),
      onRoom: (room) => this.onRoom(room),
      onError: (text) => this.showError(text),
      onStart: (match) => {
        this.showError(null);
        this.screen.classList.add('hidden');
        controller.startOnline(match);
      },
      onPrep: (step, ms) => controller.onlinePrep(step, ms),
      onGo: (step) => controller.onlineGo(step),
      onPeer: (data) => controller.onlinePeerMessage(data),
      onPeerReady: () => controller.setOnlineFlags({ opponentReady: true }),
      onPeerOnline: (opponentOnline) => controller.setOnlineFlags({ opponentOnline }),
      onRound: (winner, wins) => controller.onlineRound(winner, wins),
      onResult: (winner, reason) => controller.onlineFinish(winner, reason),
      onLost: () => this.onLost(),
    });
    gameUI.onLeaveOnline = () => this.returnFromMatch();

    this.nameInput.value = localStorage.getItem(NAME_KEY) ?? '';
    this.renderRaces();
    this.bind();

    // Com a aba oculta o navegador para de desenhar; a partida continua por este relógio
    window.setInterval(() => {
      if (document.hidden && controller.isOnline()) controller.update(0);
    }, 500);

    const invite = new URLSearchParams(location.search).get(ROOM_PARAM);
    if (invite) {
      this.open();
      this.codeInput.value = invite.toUpperCase().slice(0, 4);
      if (this.nameInput.value) this.join(this.codeInput.value);
      else {
        this.showError(null);
        this.nameInput.focus();
      }
    }
  }

  private bind(): void {
    byId('btn-open-lobby').addEventListener('click', () => this.open());
    byId('lobby-back').addEventListener('click', () => this.back());
    byId('lobby-create-private').addEventListener('click', () => this.whenOnline(() => this.client.create({ isPublic: false })));
    byId('lobby-create-public').addEventListener('click', () => this.whenOnline(() => this.client.create({ isPublic: true })));
    byId('lobby-join-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.join(this.codeInput.value);
    });
    this.nameInput.addEventListener('change', () => {
      localStorage.setItem(NAME_KEY, this.nameInput.value.trim());
      this.client.rename(this.nameInput.value);
    });
    this.copyBtn.addEventListener('click', () => void this.copyInvite());
    this.readyBtn.addEventListener('click', () => this.client.setReady(!this.me()?.ready));
    window.addEventListener('beforeunload', (e) => {
      const phase = this.controller.getPhase();
      if (this.controller.isOnline() && phase !== 'victory' && phase !== 'defeat') e.preventDefault();
    });
  }

  private open(): void {
    this.showError(null);
    this.screen.classList.remove('hidden');
    this.client.connect(this.nameInput.value);
  }

  private back(): void {
    if (this.room) {
      this.client.leave();
      return;
    }
    this.client.disconnect();
    this.screen.classList.add('hidden');
    this.clearInviteParam();
  }

  private whenOnline(action: () => void): void {
    this.showError(null);
    localStorage.setItem(NAME_KEY, this.nameInput.value.trim());
    if (this.client.getStatus() === 'online') {
      this.client.rename(this.nameInput.value);
      action();
      return;
    }
    this.pending = action;
    this.client.connect(this.nameInput.value);
  }

  private join(code: string): void {
    const clean = code.trim().toUpperCase();
    if (clean.length !== 4) {
      this.showError('O código tem 4 letras ou números.');
      return;
    }
    this.whenOnline(() => this.client.join(clean));
  }

  private onStatus(status: LobbyStatus): void {
    this.status.textContent = STATUS_LABEL[status];
    this.controller.setOnlineFlags({ connected: status === 'online' });
    if (status === 'online' && this.pending) {
      const action = this.pending;
      this.pending = null;
      action();
    }
    if (status === 'offline') {
      this.pending = null;
      this.onRoom(null);
      this.renderList([]);
    }
  }

  private onLost(): void {
    if (this.controller.isOnline()) this.controller.restartToRaceSelect();
    this.screen.classList.remove('hidden');
    this.showError('A conexão caiu por tempo demais e a sala foi encerrada.');
  }

  /** Fim de uma partida: volta para a sala, ou abandona se ela ainda estiver em andamento. */
  private returnFromMatch(): void {
    if (this.room?.playing) this.client.leave();
    this.screen.classList.remove('hidden');
  }

  private showError(text: string | null): void {
    this.error.textContent = text ?? '';
    this.error.classList.toggle('hidden', !text);
  }

  private me(): LobbyPlayer | undefined {
    return this.room?.players.find((p) => p.you);
  }

  private clearInviteParam(): void {
    const url = new URL(location.href);
    url.searchParams.delete(ROOM_PARAM);
    history.replaceState(null, '', url);
  }

  private inviteLink(): string {
    const url = new URL(location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set(ROOM_PARAM, this.room?.code ?? '');
    return url.href;
  }

  private async copyInvite(): Promise<void> {
    const link = this.inviteLink();
    let copied = false;
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      // Fora de https/localhost a API moderna não existe: usa a seleção de um campo temporário
      const field = document.createElement('textarea');
      field.value = link;
      this.screen.append(field);
      field.select();
      copied = document.execCommand('copy');
      field.remove();
    }
    this.copyBtn.textContent = copied ? '✓ Link copiado' : link;
    window.setTimeout(() => (this.copyBtn.textContent = '🔗 Copiar link do convite'), copied ? 2000 : 15000);
  }

  // ==================== Desenho ====================

  private renderList(rooms: OpenRoom[]): void {
    this.rooms.innerHTML = '';
    if (rooms.length === 0) {
      this.rooms.innerHTML = '<p class="muted-hint">Nenhuma sala aberta agora. Que tal criar uma?</p>';
      return;
    }
    for (const r of rooms) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'room-row';
      const d = DIFFICULTIES[r.difficulty];
      row.innerHTML = `<strong>${escapeHtml(r.host)}</strong><span>${d.icon} ${d.name} · ${r.speed}x</span><em>Entrar</em>`;
      row.addEventListener('click', () => this.join(r.code));
      this.rooms.appendChild(row);
    }
  }

  private onRoom(room: LobbyRoom | null): void {
    const entered = room && room.code !== this.room?.code;
    this.room = room;
    this.home.classList.toggle('hidden', room !== null);
    this.roomView.classList.toggle('hidden', room === null);
    this.title.textContent = room ? 'Sala de Espera' : 'Jogar Online';
    if (!room) return;
    if (entered) {
      this.showError(null);
      this.clearInviteParam();
    }
    this.renderRoom(room);
  }

  private renderRoom(room: LobbyRoom): void {
    const me = this.me();
    const isHost = Boolean(me?.host);
    this.roomCode.textContent = room.code;

    const slot = (p: LobbyPlayer | undefined): string => {
      if (!p) return '<div class="room-player empty"><strong>Vaga livre</strong><span>Mande o link para alguém entrar</span></div>';
      const state = !p.online ? '🟠 sem conexão' : p.ready ? '✅ pronto' : p.you && !p.race ? 'escolha a raça' : '⏳ preparando';
      return `
        <div class="room-player ${p.ready ? 'ready' : ''}">
          <strong>${p.host ? '👑 ' : ''}${escapeHtml(p.name)}${p.you ? ' (você)' : ''}</strong>
          <span>${p.you && p.race ? `${RACES[p.race].icon} ${RACES[p.race].shortName} · ` : ''}${state}</span>
        </div>`;
    };
    this.players.innerHTML = `${slot(room.players[0])}<span class="vs-emblem">VS</span>${slot(room.players[1])}`;

    this.options.innerHTML = '';
    const addGroup = (label: string, items: Array<{ text: string; on: boolean; set: RoomOptions }>) => {
      const group = document.createElement('div');
      group.className = 'option-group';
      group.innerHTML = `<span class="field-label">${label}</span>`;
      for (const item of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `difficulty-option ${item.on ? 'selected' : ''}`;
        btn.textContent = item.text;
        btn.disabled = !isHost;
        btn.addEventListener('click', () => this.client.setOptions(item.set));
        group.appendChild(btn);
      }
      this.options.appendChild(group);
    };
    addGroup('Dificuldade', DIFFICULTY_LIST.map((d) => ({ text: `${d.icon} ${d.name}`, on: room.difficulty === d.id, set: { difficulty: d.id } })));
    addGroup('Ritmo', ([1, 2] as const).map((s) => ({ text: `${s}x`, on: room.speed === s, set: { speed: s } })));

    this.races.querySelectorAll<HTMLElement>('[data-race]').forEach((el) => {
      const selected = el.dataset.race === me?.race;
      el.classList.toggle('selected', selected);
      el.setAttribute('aria-pressed', String(selected));
    });

    const alone = room.players.length < 2;
    this.readyBtn.disabled = !me?.race;
    this.readyBtn.textContent = me?.ready ? 'Cancelar pronto' : 'Estou pronto!';
    this.hint.textContent = !me?.race
      ? 'Escolha sua raça para ficar pronto.'
      : alone
        ? 'Esperando a segunda pessoa entrar.'
        : me.ready
          ? 'Esperando o rival ficar pronto.'
          : 'A partida começa quando os dois estiverem prontos.';
  }

  private renderRaces(): void {
    for (const race of RACE_LIST) {
      const champion = getUnitsByRace(race.id).find((u) => u.unitClass === 'dps')!;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'race-card';
      btn.dataset.race = race.id;
      btn.title = `${race.passive.name}: ${race.passive.description}`;
      btn.style.setProperty('--race', race.cssColor);
      btn.style.setProperty('--race-accent', race.cssAccent);
      btn.innerHTML = `
        <img src="${getPortraitUrl(champion.id, 2)}" alt="" />
        <span class="race-card-text"><strong>${race.icon} ${race.shortName}</strong><small>${race.epithet}</small></span>`;
      btn.addEventListener('click', () => this.client.setRace(race.id));
      this.races.appendChild(btn);
    }
  }
}
