import { DIFFICULTIES } from '../../data/difficulty';
import { SabotageId } from '../../data/sabotage';
import { RaceId } from '../../data/types';
import { UNIT_MAP } from '../../data/units';
import { CombatUnit } from './CombatUnit';
import { EventBus } from './EventBus';
import { Kingdom } from './Kingdom';
import { ONLINE_STEP, OnlineMatch, PeerMessage, WireArmy, WireUnit } from './OnlineMatch';
import { roundSeed, seededRng } from './Rng';

/** Passos de folga (~0,25 s) para a rede oscilar sem a imagem travar. */
const BUFFER_TICKS = 15;

/**
 * Reino de outra pessoa. Repete aqui a mesma simulação do computador dela, com a
 * mesma semente e as mesmas ordens, sempre um pouco atrás do que já foi confirmado.
 */
export class RemoteKingdom extends Kingdom {
  readonly raceId: RaceId;
  readonly name: string;
  private readonly side: 0 | 1;
  private queue: PeerMessage[] = [];
  private tick = 0;
  /** última wave encerrada e wave em andamento */
  private lastWave = 0;
  private currentWave = 0;
  /** último passo confirmado pelo dono do reino */
  private knownTick = 0;
  private buffering = true;
  private arenaArmy: WireArmy | null = null;
  /** avisa quais sabotagens entraram na wave que acabou de começar */
  onSabotaged: (ids: SabotageId[]) => void = () => {};

  constructor(private readonly match: OnlineMatch, events: EventBus, offsetX: number) {
    super(DIFFICULTIES[match.difficulty], events, offsetX);
    this.raceId = match.opponent.raceId;
    this.name = match.opponent.name;
    this.side = match.side === 0 ? 1 : 0;
  }

  receive(msg: PeerMessage): void {
    this.queue.push(msg);
  }

  /** Exército enviado para a Arena que está abrindo; cada um só vale uma vez. */
  takeArenaArmy(): WireArmy | null {
    const army = this.arenaArmy;
    this.arenaArmy = null;
    return army;
  }

  /** Avança a repetição; acelera se estiver muito atrás. */
  step(): void {
    this.drain();
    if (!this.fighting) return;
    const ended = this.queue.some((m) => m.k === 'end');
    // Conta também o que ainda está na fila, atrás de uma ordem que espera a sua hora
    const newest = this.queue.reduce((max, m) => ('tick' in m ? Math.max(max, m.tick) : max), this.knownTick);
    const lag = newest - this.tick;
    if (this.buffering && !ended && lag < BUFFER_TICKS) return;
    this.buffering = false;
    // Outra wave ou a Arena já começou por lá: termina esta imediatamente
    const stale = this.queue.some((m) => m.k === 'wave' || m.k === 'arena');
    const steps = stale ? Infinity : lag > 600 ? 8 : lag > 45 ? 2 : 1;
    this.muted = stale;
    for (let i = 0; i < steps && this.fighting; i++) {
      if (this.tick >= this.knownTick) {
        this.buffering = true;
        break;
      }
      this.stepWave(ONLINE_STEP);
      this.tick += 1;
      this.drain();
    }
    this.muted = false;
    if (stale) this.notify();
  }

  /** Executa as ordens cuja hora já chegou, na ordem em que foram dadas. */
  private drain(): void {
    while (this.queue.length > 0) {
      const msg = this.queue[0];
      if (msg.k === 'tick') {
        this.knownTick = Math.max(this.knownTick, msg.tick);
      } else if (msg.k === 'recruit') {
        this.knownTick = Math.max(this.knownTick, msg.tick);
        if (this.fighting && this.tick < msg.tick) return;
        this.units.push(this.createUnit(msg.unit));
        this.notify();
      } else if (msg.k === 'end') {
        this.knownTick = Math.max(this.knownTick, msg.tick);
        if (this.fighting && this.tick < msg.tick) return;
        this.baseHp = msg.baseHp;
        if (this.fighting) this.endWave();
        this.lastWave = this.currentWave;
      } else if (msg.k !== 'sabotage') {
        if (this.fighting) return;
        if (msg.k === 'arena') this.arenaArmy = msg.army;
        this.applyArmy(msg.army);
        if (msg.k === 'wave') this.startWave(msg.wave, msg.baseHp, msg.sabotage);
      }
      this.queue.shift();
    }
  }

  private startWave(wave: number, baseHp: number, sabotage: SabotageId[]): void {
    this.baseHp = baseHp;
    this.currentWave = wave;
    this.arenaArmy = null;
    this.tick = 0;
    this.knownTick = 0;
    this.buffering = true;
    const rng = seededRng(roundSeed(this.match.seed, this.side, wave));
    this.map.setRng(rng);
    this.simulator.setRng(rng);
    this.waves.jumpTo(wave);
    this.sabotage = sabotage;
    this.onSabotaged(sabotage);
    this.beginWave();
  }

  private createUnit([id, level, col, row]: WireUnit): CombatUnit {
    const pos = this.map.cellToWorld(col, row);
    return CombatUnit.fromPlayerUnit(UNIT_MAP[id], 'player', pos.x, pos.y, { col, row }, level);
  }

  /** Troca o exército mantendo as tropas que não mudaram, para não piscarem na tela. */
  private applyArmy(army: WireArmy): void {
    if (army.guardian !== (this.guardian?.defId ?? null)) {
      if (army.guardian) this.summonGuardian(army.guardian, this.lastWave + 1);
      else this.guardian = null;
    }
    const old = [...this.units];
    this.units = army.units.map((wire) => {
      const [id, level, col, row] = wire;
      const i = old.findIndex(
        (u) => u.defId === id && u.level === level && u.anchorCell.col === col && u.anchorCell.row === row
      );
      if (i === -1) {
        const born = this.createUnit(wire);
        const before = old.find((u) => u.defId === id && u.level < level && u.anchorCell.col === col && u.anchorCell.row === row);
        if (before) {
          this.events.emit('unitUpgraded', { x: born.x + this.offsetX, y: born.y, color: born.accentColor, race: born.race });
        }
        return born;
      }
      return old.splice(i, 1)[0];
    });
    this.notify();
  }
}
