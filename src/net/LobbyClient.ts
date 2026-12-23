import type { DifficultyId } from '../data/difficulty';
import type { RaceId } from '../data/types';
import type { MatchEndReason, OnlineMatch, PeerMessage } from '../game/core/OnlineMatch';

export interface LobbyPlayer {
  name: string;
  host: boolean;
  you: boolean;
  race: RaceId | null;
  ready: boolean;
  online: boolean;
}

export interface LobbyRoom {
  code: string;
  isPublic: boolean;
  difficulty: DifficultyId;
  speed: 1 | 2;
  playing: boolean;
  players: LobbyPlayer[];
}

export interface OpenRoom {
  code: string;
  host: string;
  difficulty: DifficultyId;
  speed: 1 | 2;
}

export interface RoomOptions {
  isPublic?: boolean;
  difficulty?: DifficultyId;
  speed?: 1 | 2;
}

type ServerMatchMessage =
  | { k: 'start'; seed: number; side: 0 | 1; difficulty: DifficultyId; speed: 1 | 2; race: RaceId; opponent: { name: string; race: RaceId } }
  | { k: 'prep'; step: number; until: number }
  | { k: 'go'; step: number }
  | { k: 'peer'; d: unknown }
  | { k: 'peerReady'; step: number }
  | { k: 'round'; winner: 0 | 1; wins: [number, number] }
  | { k: 'result'; winner: 0 | 1; reason: MatchEndReason };

export type LobbyStatus = 'offline' | 'connecting' | 'online' | 'reconnecting';

export interface LobbyHandlers {
  onStatus(status: LobbyStatus): void;
  onList(rooms: OpenRoom[]): void;
  onRoom(room: LobbyRoom | null): void;
  onError(text: string): void;
  onStart(match: OnlineMatch): void;
  onPrep(step: number, msLeft: number): void;
  onGo(step: number): void;
  onPeer(data: unknown): void;
  onPeerReady(): void;
  onPeerOnline(online: boolean): void;
  /** resultado de uma Arena; se decidir a partida, `onResult` vem logo depois */
  onRound(winner: 0 | 1, wins: [number, number]): void;
  onResult(winner: 0 | 1, reason: MatchEndReason): void;
  /** a sessão não pôde ser recuperada */
  onLost(): void;
}

const RETRY_MS = [500, 1000, 2000, 3000];
const GIVE_UP_MS = 60_000;

/** Conexão com o servidor de salas, com retomada automática após quedas de rede. */
export class LobbyClient {
  private ws: WebSocket | null = null;
  private status: LobbyStatus = 'offline';
  private name = '';
  private token: string | null = null;
  private clockOffset = 0;
  private attempts = 0;
  private lostAt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  // Mensagens de partida são numeradas nos dois sentidos, para nada se perder numa queda
  private sent = 0;
  private received = 0;
  private outbox: Array<{ n: number; m: unknown }> = [];

  constructor(private readonly url: string, private readonly handlers: LobbyHandlers) {}

  getStatus(): LobbyStatus {
    return this.status;
  }

  connect(name: string): void {
    this.name = name;
    if (this.ws) {
      this.rename(name);
      return;
    }
    this.setStatus('connecting');
    this.open();
  }

  disconnect(): void {
    clearTimeout(this.retryTimer);
    const ws = this.ws;
    this.reset();
    this.setStatus('offline');
    ws?.close(1000);
  }

  rename(name: string): void {
    this.name = name;
    this.send({ t: 'name', name });
  }

  create(options: RoomOptions): void {
    this.send({ t: 'create', ...options });
  }

  join(code: string): void {
    this.send({ t: 'join', code });
  }

  leave(): void {
    this.send({ t: 'leave' });
  }

  setOptions(options: RoomOptions): void {
    this.send({ t: 'options', ...options });
  }

  setRace(race: RaceId): void {
    this.send({ t: 'race', race });
  }

  setReady(ready: boolean): void {
    this.send({ t: 'ready', ready });
  }

  private reset(): void {
    this.ws = null;
    this.token = null;
    this.sent = 0;
    this.received = 0;
    this.outbox = [];
    this.attempts = 0;
    this.lostAt = 0;
  }

  private setStatus(status: LobbyStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.handlers.onStatus(status);
  }

  private open(): void {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => this.send({ t: 'hello', name: this.name, token: this.token, ack: this.received });
    ws.onmessage = (e) => {
      if (this.ws === ws) this.onMessage(JSON.parse(String(e.data)));
    };
    ws.onclose = () => {
      if (this.ws === ws) this.onClose();
    };
  }

  private onClose(): void {
    if (!this.token) {
      this.reset();
      this.setStatus('offline');
      this.handlers.onError('Não consegui falar com o servidor de salas.');
      return;
    }
    this.lostAt ||= Date.now();
    if (Date.now() - this.lostAt > GIVE_UP_MS) {
      this.loseSession();
      return;
    }
    this.setStatus('reconnecting');
    const wait = RETRY_MS[Math.min(this.attempts, RETRY_MS.length - 1)];
    this.attempts += 1;
    this.retryTimer = setTimeout(() => this.open(), wait);
  }

  private loseSession(): void {
    const ws = this.ws;
    this.reset();
    this.setStatus('offline');
    ws?.close(1000);
    this.handlers.onLost();
  }

  private send(msg: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private sendMatch(m: unknown): void {
    this.sent += 1;
    this.outbox.push({ n: this.sent, m });
    this.send({ t: 'm', n: this.sent, ack: this.received, m });
  }

  private onMessage(msg: Record<string, any>): void {
    switch (msg.t) {
      case 'welcome':
        if (this.token && !msg.resumed) {
          this.loseSession();
          return;
        }
        this.token = msg.token;
        this.clockOffset = msg.now - Date.now();
        this.attempts = 0;
        this.lostAt = 0;
        this.outbox = this.outbox.filter((o) => o.n > msg.received);
        for (const o of this.outbox) this.send({ t: 'm', ...o, ack: this.received });
        this.setStatus('online');
        break;
      case 'list':
        this.handlers.onList(msg.rooms);
        break;
      case 'room':
        this.handlers.onRoom(msg.room);
        break;
      case 'error':
        this.handlers.onError(msg.text);
        break;
      case 'peerOnline':
        this.handlers.onPeerOnline(msg.online);
        break;
      case 's':
        if (msg.n !== this.received + 1) return;
        this.received = msg.n;
        if (this.received % 25 === 0) this.send({ t: 'ack', ack: this.received });
        this.onMatchMessage(msg.m);
        break;
    }
  }

  private onMatchMessage(m: ServerMatchMessage): void {
    switch (m.k) {
      case 'start':
        this.handlers.onStart({
          seed: m.seed,
          side: m.side,
          difficulty: m.difficulty,
          speed: m.speed,
          raceId: m.race,
          opponent: { name: m.opponent.name, raceId: m.opponent.race },
          send: (d: PeerMessage) => this.sendMatch({ k: 'peer', d }),
          ready: (step) => this.sendMatch({ k: 'ready', step }),
          waveDone: (step) => this.sendMatch({ k: 'done', step }),
          citadelFell: () => this.sendMatch({ k: 'down' }),
          arenaResult: (winner) => this.sendMatch({ k: 'arena', winner }),
        });
        break;
      case 'prep':
        this.handlers.onPrep(m.step, Math.max(0, m.until - Date.now() - this.clockOffset));
        break;
      case 'go':
        this.handlers.onGo(m.step);
        break;
      case 'peer':
        this.handlers.onPeer(m.d);
        break;
      case 'peerReady':
        this.handlers.onPeerReady();
        break;
      case 'round':
        this.handlers.onRound(m.winner, m.wins);
        break;
      case 'result':
        this.handlers.onResult(m.winner, m.reason);
        break;
    }
  }
}
