import { getPortraitUrl } from '../game/phaser/CharacterArt';
import { BALANCE_CONFIG } from '../data/balance';
import { DIFFICULTIES, DIFFICULTY_LIST, DifficultyId } from '../data/difficulty';
import { ENEMIES } from '../data/enemies';
import { RACE_LIST, RACES } from '../data/races';
import { ArmySnapshot, BattleSummary, RaceId, SpecialAbilityDef, UnitDef, UnitLevel } from '../data/types';
import { CLASS_LABELS, getUnitsByRace, UNIT_MAP } from '../data/units';
import { GUARDIAN_LIST } from '../data/guardians';
import { getSabotageCost, getSabotageCount, MAX_SABOTAGES_PER_WAVE, SABOTAGE_LIST, SabotageId, SABOTAGES } from '../data/sabotage';
import { ARENAS_TO_WIN, TOTAL_ARENAS } from '../data/schedule';
import { describeRider, getLeveledDef, getUpgradeCost, MAX_LEVEL } from '../data/upgrades';
import { CombatUnit } from '../game/core/CombatUnit';
import { SoundEngine } from '../game/audio/SoundEngine';
import { RivalStatus, StateChangedPayload } from '../game/core/EventBus';
import { GameController } from '../game/core/GameController';
import type { BattleScene, CameraView } from '../game/phaser/BattleScene';
import { escapeHtml } from './html';

const ATTACK_TYPE_LABELS: Record<string, string> = {
  melee: 'Corpo a Corpo',
  ranged: 'Distância',
  magic: 'Mágico',
  heal: 'Cura / Apoio',
};

/** Linha com o efeito persistente da magia, se houver. */
function riderLine(ability: SpecialAbilityDef): string {
  return ability.rider ? `<p class="rider-line">${describeRider(ability.rider)}</p>` : '';
}

function describeArmy(army: ArmySnapshot): string {
  const top = army.units.filter((u) => u.level === MAX_LEVEL).length;
  const guardian = GUARDIAN_LIST.find((g) => g.id === army.guardian);
  return `<span>🛡️ ${army.units.length} tropas (${top} nível 3)</span>${guardian ? `<span>${guardian.icon} ${guardian.name}</span>` : ''}`;
}

export class GameUI {
  private selectedRaceCandidate: RaceId | null = null;
  private difficultyId: DifficultyId = 'normal';
  private cameraView: CameraView = 'home';
  private hoveredShopUnitId: string | null = null;
  private bannerTimeout?: number;
  private pvpCountdownInterval?: number;
  private leaveArmed = false;
  /** saída de uma partida online: volta para a sala em vez da escolha de raça */
  onLeaveOnline: () => void = () => {};

  // Referências DOM
  private topBar = document.getElementById('top-bar')!;
  private gameLayout = document.getElementById('game-layout')!;
  private screenRace = document.getElementById('screen-race-select')!;
  private screenPvpIntro = document.getElementById('screen-pvp-intro')!;
  private screenResult = document.getElementById('screen-result')!;

  private raceCardsGrid = document.getElementById('race-cards-grid')!;
  private raceDetail = document.getElementById('race-detail')!;
  private btnConfirmRace = document.getElementById('btn-confirm-race') as HTMLButtonElement;

  private hudRaceBadge = document.getElementById('hud-race-badge')!;
  private hudRaceName = document.getElementById('hud-race-name')!;
  private hudPhaseLabel = document.getElementById('hud-phase-label')!;
  private hudGold = document.getElementById('hud-gold')!;
  private hudBaseBar = document.getElementById('hud-base-bar')!;
  private hudBaseHp = document.getElementById('hud-base-hp')!;
  private hudWave = document.getElementById('hud-wave')!;
  private hudUnitCap = document.getElementById('hud-unit-cap')!;
  private btnSpeed = document.getElementById('btn-speed') as HTMLButtonElement;
  private btnStartWave = document.getElementById('btn-start-wave') as HTMLButtonElement;
  private btnRestartTop = document.getElementById('btn-restart-top') as HTMLButtonElement;

  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private difficultyPicker = document.getElementById('difficulty-picker')!;
  private rivalChip = document.getElementById('rival-chip')!;
  private rivalName = document.getElementById('rival-name')!;
  private rivalInfo = document.getElementById('rival-info')!;
  private rivalBar = document.getElementById('rival-base-bar')!;
  private btnView = document.getElementById('btn-view') as HTMLButtonElement;
  private btnOverview = document.getElementById('btn-overview') as HTMLButtonElement;

  private stageBanner = document.getElementById('stage-banner')!;
  private stageHint = document.getElementById('stage-hint')!;

  private previewTitle = document.getElementById('preview-title')!;
  private previewBadge = document.getElementById('preview-badge')!;
  private previewDesc = document.getElementById('preview-desc')!;
  private previewEnemies = document.getElementById('preview-enemies')!;

  private shopSection = document.getElementById('shop-section')!;
  private shopPassivePill = document.getElementById('shop-passive-pill')!;
  private unitShopList = document.getElementById('unit-shop-list')!;

  private guardianSection = document.getElementById('guardian-section')!;
  private guardianList = document.getElementById('guardian-list')!;

  private sabotageSection = document.getElementById('sabotage-section')!;
  private sabotageList = document.getElementById('sabotage-list')!;
  private sabotageCount = document.getElementById('sabotage-count')!;
  private hudScore = document.getElementById('hud-score')!;

  private inspectorTitle = document.getElementById('inspector-title')!;
  private inspectorClassBadge = document.getElementById('inspector-class-badge')!;
  private inspectorBody = document.getElementById('inspector-body')!;
  private inspectorActions = document.getElementById('inspector-actions')!;
  private btnUpgradeUnit = document.getElementById('btn-upgrade-unit') as HTMLButtonElement;
  private btnMoveUnit = document.getElementById('btn-move-unit') as HTMLButtonElement;
  private btnSellUnit = document.getElementById('btn-sell-unit') as HTMLButtonElement;

  private pvpMatchup = document.getElementById('pvp-matchup')!;
  private btnBeginPvp = document.getElementById('btn-begin-pvp') as HTMLButtonElement;
  private pvpCountdown = document.getElementById('pvp-countdown')!;
  private pvpEyebrow = document.getElementById('pvp-eyebrow')!;
  private pvpSubtitle = document.getElementById('pvp-subtitle')!;

  private resultEmblem = document.getElementById('result-emblem')!;
  private resultEyebrow = document.getElementById('result-eyebrow')!;
  private resultTitle = document.getElementById('result-title')!;
  private resultSubtitle = document.getElementById('result-subtitle')!;
  private resultStats = document.getElementById('result-stats')!;
  private resultMvp = document.getElementById('result-mvp')!;
  private btnPlayAgain = document.getElementById('btn-play-again') as HTMLButtonElement;

  constructor(
    private readonly controller: GameController,
    private readonly sound: SoundEngine,
    private readonly scene: BattleScene
  ) {
    this.renderRaceSelectionCards();
    this.renderDifficultyPicker();
    this.renderMuteButton();
    this.bindDomEvents();
    this.bindControllerEvents();
    this.renderState(this.controller.getStateSnapshot());
  }

  private bindDomEvents(): void {
    this.btnConfirmRace.addEventListener('click', () => {
      if (!this.selectedRaceCandidate) return;
      this.controller.selectRaceAndStart(this.selectedRaceCandidate, this.difficultyId);
    });

    this.btnMute.addEventListener('click', () => this.toggleMute());
    this.btnView.addEventListener('click', () => {
      this.scene.setView(this.cameraView === 'rival' ? 'home' : 'rival');
      this.btnView.blur();
    });
    this.btnOverview.addEventListener('click', () => {
      this.scene.setView(this.cameraView === 'overview' ? 'home' : 'overview');
      this.btnOverview.blur();
    });

    this.btnSpeed.addEventListener('click', () => {
      this.controller.toggleGameSpeed();
    });

    this.btnStartWave.addEventListener('click', () => {
      this.controller.startNextWave();
    });

    this.btnRestartTop.addEventListener('click', () => {
      if (this.controller.isOnline()) {
        this.confirmLeave();
        return;
      }
      this.clearPvpTimer();
      this.controller.restartToRaceSelect();
    });

    this.btnUpgradeUnit.addEventListener('click', () => {
      this.controller.upgradeSelectedUnit();
    });

    this.btnMoveUnit.addEventListener('click', () => {
      this.controller.startMovingSelectedUnit();
    });

    this.btnSellUnit.addEventListener('click', () => {
      this.controller.sellSelectedUnit();
    });

    this.btnBeginPvp.addEventListener('click', () => {
      this.clearPvpTimer();
      this.screenPvpIntro.classList.add('hidden');
      this.controller.beginPvpCombat();
    });

    this.btnPlayAgain.addEventListener('click', () => {
      this.clearPvpTimer();
      this.screenResult.classList.add('hidden');
      const online = this.controller.isOnline();
      this.controller.restartToRaceSelect();
      if (online) this.onLeaveOnline();
    });

    // O relógio da preparação online anda mesmo sem mudanças no jogo
    window.setInterval(() => {
      const state = this.controller.getStateSnapshot();
      if (state.online) this.renderWaveButton(state);
    }, 250);

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') {
        this.controller.cancelPlacementOrMove();
      } else if (e.key.toLowerCase() === 'u' && !e.repeat && !e.ctrlKey && !e.metaKey) {
        this.controller.upgradeSelectedUnit();
      } else if (e.key.toLowerCase() === 'm' && !e.repeat && !e.ctrlKey && !e.metaKey) {
        this.toggleMute();
      }
    });
  }

  /** Sair de uma partida online conta como derrota: pede um segundo clique. */
  private confirmLeave(): void {
    if (!this.leaveArmed) {
      this.leaveArmed = true;
      this.btnRestartTop.textContent = 'Desistir?';
      this.btnRestartTop.classList.add('btn-danger');
      window.setTimeout(() => this.disarmLeave(), 3000);
      return;
    }
    this.disarmLeave();
    this.clearPvpTimer();
    this.controller.restartToRaceSelect();
    this.onLeaveOnline();
  }

  private disarmLeave(): void {
    this.leaveArmed = false;
    this.btnRestartTop.textContent = '↺';
    this.btnRestartTop.classList.remove('btn-danger');
  }

  private toggleMute(): void {
    this.sound.toggleMute();
    this.renderMuteButton();
  }

  private renderMuteButton(): void {
    const muted = this.sound.isMuted();
    this.btnMute.textContent = muted ? '🔇' : '🔊';
    this.btnMute.title = `${muted ? 'Ligar' : 'Desligar'} som (tecla M)`;
  }

  private renderDifficultyPicker(): void {
    this.difficultyPicker.innerHTML = '';
    for (const d of DIFFICULTY_LIST) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `difficulty-option ${d.id === this.difficultyId ? 'selected' : ''}`;
      btn.dataset.difficulty = d.id;
      btn.setAttribute('aria-pressed', String(d.id === this.difficultyId));
      btn.textContent = `${d.icon} ${d.name}`;
      btn.title = d.description;
      btn.addEventListener('click', () => {
        this.difficultyId = d.id;
        this.renderDifficultyPicker();
      });
      this.difficultyPicker.appendChild(btn);
    }
    const hint = document.createElement('span');
    hint.className = 'difficulty-hint';
    hint.textContent = DIFFICULTIES[this.difficultyId].description;
    this.difficultyPicker.appendChild(hint);
  }

  private renderRival(rival: RivalStatus): void {
    const race = RACES[rival.raceId];
    const pct = Math.max(0, Math.round((rival.baseHp / rival.baseMaxHp) * 100));
    this.rivalName.textContent = `${race.icon} ${rival.name}`;
    this.rivalBar.style.width = `${pct}%`;
    this.rivalBar.classList.toggle('low', pct <= 30);
    const guardian = GUARDIAN_LIST.find((g) => g.id === rival.guardian);
    this.rivalInfo.textContent = [
      `🏰 ${rival.baseHp}`,
      `🛡️ ${rival.unitCount}/${rival.maxUnits}${guardian ? ` ${guardian.icon}` : ''}`,
      rival.fighting ? `${rival.enemiesRemaining} inimigos` : 'preparando',
    ].join(' • ');
  }

  private renderCameraButtons(view: CameraView): void {
    this.cameraView = view;
    this.btnView.textContent = view === 'rival' ? '◀ Meu reino' : 'Ver rival ▶';
    this.btnOverview.textContent = view === 'overview' ? '🔍' : '🗺️';
    this.btnOverview.title =
      view === 'overview' ? 'Aproximar (seta para baixo)' : 'Ver os dois reinos (seta para cima)';
  }

  private bindControllerEvents(): void {
    this.controller.events.on('rivalChanged', (rival) => this.renderRival(rival));
    this.controller.events.on('cameraMoved', ({ view }) => this.renderCameraButtons(view));
    this.controller.events.on('stateChanged', (state) => this.renderState(state));
    this.controller.events.on('bannerMessage', ({ text, tone }) => this.showBanner(text, tone));
    this.controller.events.on('pvpIntroReady', ({ playerArmy, rivalArmy }) => {
      this.showPvpIntro(playerArmy, rivalArmy);
    });
    this.controller.events.on('battleFinished', (summary) => {
      this.clearPvpTimer();
      this.screenPvpIntro.classList.add('hidden');
      this.showResultModal(summary);
    });
  }

  private renderRaceSelectionCards(): void {
    this.raceCardsGrid.innerHTML = '';

    for (const race of RACE_LIST) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'race-card';
      card.dataset.race = race.id;
      card.style.setProperty('--race', race.cssColor);
      card.style.setProperty('--race-accent', race.cssAccent);
      const champion = getUnitsByRace(race.id).find((u) => u.unitClass === 'dps')!;
      card.innerHTML = `
        <img src="${getPortraitUrl(champion.id, 2)}" alt="" />
        <span class="race-card-text">
          <strong>${race.icon} ${race.shortName}</strong>
          <small>${race.epithet}</small>
        </span>
      `;
      card.addEventListener('click', () => this.selectRaceCard(race.id));
      card.addEventListener('mouseenter', () => this.renderRaceDetail(race.id));
      card.addEventListener('focus', () => this.renderRaceDetail(race.id));
      this.raceCardsGrid.appendChild(card);
    }
    // Ao sair da grade, os detalhes voltam para a raça escolhida
    this.raceCardsGrid.addEventListener('mouseleave', () => {
      if (this.selectedRaceCandidate) this.renderRaceDetail(this.selectedRaceCandidate);
    });
    this.selectRaceCard(RACE_LIST[0].id);
  }

  private selectRaceCard(raceId: RaceId): void {
    this.selectedRaceCandidate = raceId;
    this.raceCardsGrid.querySelectorAll<HTMLElement>('.race-card').forEach((el) => {
      const selected = el.dataset.race === raceId;
      el.classList.toggle('selected', selected);
      el.setAttribute('aria-pressed', String(selected));
    });
    this.btnConfirmRace.disabled = false;
    this.btnConfirmRace.textContent = `Jogar com ${RACES[raceId].shortName}`;
    this.renderRaceDetail(raceId);
  }

  private renderRaceDetail(raceId: RaceId): void {
    const race = RACES[raceId];
    this.raceDetail.style.setProperty('--race', race.cssColor);
    this.raceDetail.style.setProperty('--race-accent', race.cssAccent);
    this.raceDetail.innerHTML = `
      <h2>${race.icon} ${race.name}</h2>
      <p class="race-desc">${race.description}</p>
      <div class="race-passive-box">
        <strong>Passiva: ${race.passive.name}</strong>
        <span>${race.passive.description}</span>
      </div>
      <ul class="race-units">
        ${getUnitsByRace(raceId)
          .map(
            (u) => `
          <li title="${u.ability.description}">
            <img src="${getPortraitUrl(u.id)}" alt="" />
            <span>
              <strong>${u.name}</strong>
              <small>${CLASS_LABELS[u.unitClass].icon} ${CLASS_LABELS[u.unitClass].name} · ${u.cost}g</small>
              <em>✨ ${u.ability.name}</em>
            </span>
          </li>`
          )
          .join('')}
      </ul>
    `;
  }

  private renderState(state: StateChangedPayload): void {
    const inRaceSelect = state.phase === 'race_select';
    this.screenRace.classList.toggle('hidden', !inRaceSelect);
    this.topBar.classList.toggle('hidden', inRaceSelect);
    this.gameLayout.classList.toggle('hidden', inRaceSelect);

    if (inRaceSelect) {
      this.screenPvpIntro.classList.add('hidden');
      this.screenResult.classList.add('hidden');
      return;
    }

    // Identidade da Raça no Top HUD
    if (state.raceId) {
      const race = RACES[state.raceId];
      this.hudRaceBadge.textContent = race.icon;
      this.hudRaceBadge.style.borderColor = race.cssAccent;
      this.hudRaceName.textContent = race.name;
      this.shopPassivePill.textContent = `★ ${race.passive.name}`;
      this.shopPassivePill.title = race.passive.description;
    }

    this.rivalChip.classList.toggle('hidden', state.phase !== 'prep' && state.phase !== 'wave_combat');

    // A volta da Arena pode acontecer com a apresentação ainda aberta
    if (state.phase === 'prep' && this.pvpCountdownInterval) {
      this.clearPvpTimer();
      this.screenPvpIntro.classList.add('hidden');
    }

    // Fase atual
    const phaseLabels: Record<string, string> = {
      prep: 'Fase de Preparação',
      wave_combat: `Combate • ${state.enemiesRemaining} inimigos`,
      pvp_intro: `Arena ${state.arenaNumber}`,
      pvp_combat: `Arena ${state.arenaNumber} • ${state.pvpPlayerAlive ?? 0} vs ${state.pvpRivalAlive ?? 0}`,
      victory: 'Vitória!',
      defeat: 'Derrota',
    };
    this.hudPhaseLabel.textContent = phaseLabels[state.phase] ?? '';

    // Métricas
    this.hudGold.textContent = `${state.gold}`;
    const hpPct = Math.max(0, Math.round((state.baseHp / state.baseMaxHp) * 100));
    this.hudBaseBar.style.width = `${hpPct}%`;
    this.hudBaseBar.classList.toggle('low', hpPct <= 30);
    this.hudBaseHp.textContent = `${state.baseHp}/${state.baseMaxHp}`;

    const isPvp = state.phase === 'pvp_intro' || state.phase === 'pvp_combat';
    this.hudWave.textContent = isPvp || state.arenaNext ? `ARENA ${state.arenaNumber}` : `${state.currentWave} / ${state.totalWaves}`;
    this.hudScore.textContent = `${state.score[0]} x ${state.score[1]}`;
    this.hudUnitCap.textContent = `${state.unitCount} / ${state.maxUnits}`;

    // Velocidade
    this.btnSpeed.textContent = `${state.gameSpeed}x`;
    this.btnSpeed.disabled = state.online !== null;
    this.btnSpeed.title = state.online ? 'O ritmo é o da sala' : 'Alternar velocidade de combate';
    this.btnRestartTop.title = state.online ? 'Desistir da partida' : 'Reiniciar partida';
    this.btnSpeed.classList.toggle('active-speed', state.gameSpeed === 2);

    this.renderWaveButton(state);

    // Dica inferior contextual
    if (state.movingUnitId) {
      this.stageHint.textContent =
        'Clique em uma célula verde para mover a unidade selecionada (Botão direito ou ESC cancela).';
    } else if (state.selectedShopUnitId) {
      const def = UNIT_MAP[state.selectedShopUnitId];
      this.stageHint.textContent = `Posicionando ${def?.name ?? 'unidade'}: clique em uma célula verde no mapa (Botão direito ou ESC cancela).`;
    } else if (state.phase === 'prep') {
      this.stageHint.textContent =
        'Posicione tropas em qualquer ponto livre. Setas ◀ ▶ movem a câmera até o rival; ▲ mostra os dois reinos.';
    } else if (state.phase === 'wave_combat') {
      this.stageHint.textContent =
        'Combate em andamento! Use as setas ◀ ▶ para espiar o rival. Você ainda pode recrutar reforços.';
    } else if (isPvp) {
      this.stageHint.textContent =
        'Fase PvP: os exércitos batalham automaticamente com suas habilidades e passivas raciais.';
    }

    this.renderWaveOrPvpPreview(state);
    this.renderShop(state);
    this.renderGuardians(state);
    this.renderSabotage(state);
    this.renderInspector(state);
  }

  private renderWaveButton(state: StateChangedPayload): void {
    const btn = this.btnStartWave;
    const { online } = state;
    let text: string;
    let enabled = false;
    if (state.phase === 'prep' && online) {
      const left = online.deadline === null ? null : Math.max(0, Math.ceil((online.deadline - this.controller.clock()) / 1000));
      const clock = left === null ? '' : ` (${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')})`;
      const what = state.arenaNext ? `Arena ${state.arenaNumber}` : `Wave ${state.currentWave}`;
      if (!online.connected) text = 'Reconectando...';
      else if (!online.opponentOnline) text = 'Rival sem conexão, aguardando...';
      else if (left === null) text = online.ready ? 'Pronto! Rival ainda em combate' : `Pronto para a ${what}`;
      else if (online.ready) text = `Aguardando rival${clock}`;
      else text = `${online.opponentReady ? 'Rival pronto! ' : ''}Pronto para a ${what}${clock}`;
      enabled = !online.ready && online.connected;
    } else if (state.phase === 'prep') {
      const wave = this.controller.getNextWavePreview();
      text = !wave ? `Entrar na Arena ${state.arenaNumber}` : `Iniciar Wave ${wave.waveNumber}${wave.isBossWave ? ' (CHEFE)' : ''}`;
      enabled = true;
    } else if (state.phase === 'wave_combat') {
      text = `Wave ${state.currentWave} em andamento...`;
    } else if (state.phase === 'pvp_intro' || state.phase === 'pvp_combat') {
      text = 'Confronto PvP Automático';
    } else {
      text = 'Partida Encerrada';
    }
    if (btn.textContent !== text) btn.textContent = text;
    btn.disabled = !enabled;
    btn.classList.toggle('pulse', enabled && state.unitCount > 0);
  }

  private renderWaveOrPvpPreview(state: StateChangedPayload): void {
    const isPvp = state.phase === 'pvp_intro' || state.phase === 'pvp_combat';
    if (isPvp) {
      const rival = this.controller.getRivalArmy();
      this.previewTitle.textContent = `Arena ${state.arenaNumber} de ${TOTAL_ARENAS}`;
      this.previewBadge.textContent = 'AUTO BATTLER';
      this.previewBadge.className = 'badge boss-badge';
      this.previewDesc.textContent = rival
        ? `Enfrentando ${rival.ownerName} (${RACES[rival.raceId].name}). Sem controle manual — o último exército de pé vence.`
        : 'Combate automático entre exércitos.';
      this.previewEnemies.innerHTML = `
        <span class="enemy-chip">Seu Exército: ${state.pvpPlayerAlive ?? 0} vivos</span>
        <span class="enemy-chip boss">Rival: ${state.pvpRivalAlive ?? 0} vivos</span>
      `;
      return;
    }

    const wave = this.controller.getNextWavePreview();
    if (!wave) {
      const [own, foe] = state.score;
      const decisive = Math.max(own, foe) === ARENAS_TO_WIN - 1;
      this.previewTitle.textContent = `Arena ${state.arenaNumber} de ${TOTAL_ARENAS}`;
      this.previewBadge.textContent = `${own} x ${foe}`;
      this.previewBadge.className = 'badge boss-badge';
      this.previewDesc.textContent = `Seu exército contra o do rival. ${
        decisive ? 'Esta pode decidir a partida!' : `Vence a partida quem ganhar ${ARENAS_TO_WIN} Arenas.`
      } Prepare as tropas e, se der, invoque um guardião.`;
      this.previewEnemies.innerHTML = '';
      return;
    }

    this.previewTitle.textContent = wave.name;
    this.previewBadge.textContent = wave.isBossWave
      ? `BOSS • +${wave.completionReward}g`
      : `Wave ${wave.waveNumber} • +${wave.completionReward}g`;
    this.previewBadge.className = wave.isBossWave ? 'badge boss-badge' : 'badge';
    this.previewDesc.textContent = wave.description;

    // Agrupa inimigos por tipo para exibição limpa
    const counts = new Map<string, number>();
    for (const g of wave.groups) {
      counts.set(g.enemyId, (counts.get(g.enemyId) ?? 0) + g.count);
    }

    this.previewEnemies.innerHTML = Array.from(counts.entries())
      .map(([enemyId, count]) => {
        const def = ENEMIES[enemyId];
        if (!def) return '';
        const trait = def.flying ? ' 🪽' : def.deathBlast ? ' 💥' : '';
        return `<span class="enemy-chip ${def.isBoss ? 'boss' : ''}" title="${def.description}"><img src="${getPortraitUrl(enemyId)}" alt="" />${count}x ${def.name}${trait}</span>`;
      })
      .join('');
    // Reforços pagos pelo rival
    this.previewEnemies.innerHTML += state.incomingSabotage
      .map((id) => {
        const { enemyId, name, description } = SABOTAGES[id];
        return `<span class="enemy-chip sabotage" title="Sabotagem: ${name}. ${description}">😈 <img src="${getPortraitUrl(enemyId)}" alt="" />+${getSabotageCount(id, wave.waveNumber)}x ${ENEMIES[enemyId].name}</span>`;
      })
      .join('');
  }

  private renderShop(state: StateChangedPayload): void {
    const canShop = state.phase === 'prep' || state.phase === 'wave_combat';
    this.shopSection.classList.toggle('hidden', !canShop);
    if (!canShop) this.hoveredShopUnitId = null;
    if (!canShop || !state.raceId) return;

    const units = getUnitsByRace(state.raceId);
    this.unitShopList.innerHTML = '';

    for (const u of units) {
      const cls = CLASS_LABELS[u.unitClass];
      const deployCheck = this.controller.economy.canDeployUnit(u, state.unitCount);
      const isSelected = state.selectedShopUnitId === u.id;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `shop-card ${isSelected ? 'selected' : ''} ${!deployCheck.ok ? 'disabled' : ''}`;
      card.innerHTML = `
        <div class="shop-card-top">
          <span class="shop-class-tag" style="color: ${cls.color};">${cls.icon} ${cls.name}</span>
          <span class="shop-cost">${u.cost}g</span>
        </div>
        <div class="shop-identity">
          <img class="shop-portrait" src="${getPortraitUrl(u.id)}" alt="" draggable="false" />
          <div class="shop-name">${u.name}</div>
        </div>
        <div class="shop-mini-stats">
          <span>❤️ ${u.maxHp}</span>
          <span>⚔️ ${u.damage}</span>
          <span>🎯 ${u.range}</span>
        </div>
      `;

      card.addEventListener('mouseenter', () => {
        this.hoveredShopUnitId = u.id;
        this.renderInspector(this.controller.getStateSnapshot());
      });

      card.addEventListener('mouseleave', () => {
        if (this.hoveredShopUnitId === u.id) {
          this.hoveredShopUnitId = null;
          this.renderInspector(this.controller.getStateSnapshot());
        }
      });

      card.addEventListener('click', () => {
        if (!deployCheck.ok) {
          this.showBanner(deployCheck.reason ?? 'Não é possível comprar agora.', 'warning');
          return;
        }
        this.controller.selectShopUnit(u.id);
      });

      this.unitShopList.appendChild(card);
    }
  }

  private renderGuardians(state: StateChangedPayload): void {
    this.guardianSection.classList.toggle('hidden', state.phase !== 'prep');
    if (state.phase !== 'prep') return;
    this.guardianList.innerHTML = '';
    for (const g of GUARDIAN_LIST) {
      const active = state.guardian === g.id;
      const check = this.controller.canSummonGuardian(g.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `guardian-card ${active ? 'selected' : ''} ${!check.ok && !active ? 'disabled' : ''}`;
      card.dataset.guardian = g.id;
      card.setAttribute('aria-pressed', String(active));
      card.title = `${g.description}\n${g.ability.name}: ${g.ability.description}${active ? '\nClique para cancelar e recuperar o ouro.' : ''}`;
      card.innerHTML = `
        <img src="${getPortraitUrl(g.id)}" alt="" draggable="false" />
        <strong>${g.name}</strong>
        <span class="shop-cost">${active ? '✓ invocado' : `${g.cost}g`}</span>
      `;
      card.addEventListener('click', () => this.controller.toggleGuardian(g.id));
      this.guardianList.appendChild(card);
    }
  }

  private renderSabotage(state: StateChangedPayload): void {
    const show = state.phase === 'prep' && !state.arenaNext;
    this.sabotageSection.classList.toggle('hidden', !show);
    if (!show) return;
    const wave = state.currentWave;
    this.sabotageCount.textContent = `${state.sentSabotage.length} / ${MAX_SABOTAGES_PER_WAVE}`;
    this.sabotageList.innerHTML = '';
    const sentOf = (id: SabotageId) => state.sentSabotage.filter((s) => s === id).length;
    for (const s of SABOTAGE_LIST) {
      const check = this.controller.canSabotage(s.id);
      const sent = sentOf(s.id);
      const locked = wave < s.minWave;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `guardian-card sabotage-card ${sent ? 'selected' : ''} ${check.ok ? '' : 'disabled'}`;
      card.dataset.sabotage = s.id;
      card.title = `${s.name}: ${s.description}\nNão dá ouro ao rival e não pode ser cancelada.${check.reason ? `\n${check.reason}` : ''}`;
      card.innerHTML = `
        <img src="${getPortraitUrl(s.enemyId)}" alt="" draggable="false" />
        <strong>${getSabotageCount(s.id, wave)}x ${s.name}</strong>
        <span class="shop-cost">${locked ? `🔒 Wave ${s.minWave}` : `${getSabotageCost(s.id, wave)}g`}${sent ? ` • ${sent} ✓` : ''}</span>
      `;
      card.addEventListener('click', () => this.controller.sabotage(s.id));
      this.sabotageList.appendChild(card);
    }
  }

  private renderInspector(state: StateChangedPayload): void {
    this.btnUpgradeUnit.classList.add('hidden');
    const fieldUnit = this.controller.getSelectedFieldUnit();
    const shopPreviewId = this.hoveredShopUnitId ?? state.selectedShopUnitId;
    const shopDef: UnitDef | null = shopPreviewId ? UNIT_MAP[shopPreviewId] ?? null : null;

    // Prioriza hover da loja, depois unidade selecionada na loja, depois unidade no campo
    if (this.hoveredShopUnitId && shopDef) {
      this.renderShopDefInspector(shopDef);
      return;
    }

    if (fieldUnit) {
      this.renderFieldUnitInspector(fieldUnit, state.phase === 'prep' && this.controller.isOwnUnit(fieldUnit));
      return;
    }

    if (shopDef) {
      this.renderShopDefInspector(shopDef);
      return;
    }

    this.inspectorTitle.textContent = 'Detalhes da Unidade';
    this.inspectorClassBadge.classList.add('hidden');
    this.inspectorActions.classList.add('hidden');
    this.inspectorBody.innerHTML = `
      <p class="muted-hint">
        Passe o mouse sobre uma tropa na loja ou clique em uma unidade no campo para ver atributos, passiva racial e habilidade especial.
      </p>
    `;
  }

  private renderShopDefInspector(def: UnitDef): void {
    const cls = CLASS_LABELS[def.unitClass];
    const race = RACES[def.race];
    const p = race.passive;
    const effHp = Math.round(def.maxHp * (p.hpMultiplier ?? 1));
    const effDmg = Math.round(def.damage * (p.damageMultiplier ?? 1));
    const effAspd = (def.attackSpeed * (p.attackSpeedMultiplier ?? 1)).toFixed(2);
    const effRange = Math.round(def.range * (p.rangeMultiplier ?? 1));

    this.inspectorTitle.textContent = def.name;
    this.inspectorClassBadge.textContent = `${cls.icon} ${cls.name}`;
    this.inspectorClassBadge.classList.remove('hidden');
    this.inspectorActions.classList.add('hidden');

    this.inspectorBody.innerHTML = `
      <p class="inspector-desc">${def.description}</p>
      <div class="stats-grid">
        <div class="stat-box"><span>Vida</span><strong>${effHp}</strong></div>
        <div class="stat-box"><span>Dano</span><strong>${effDmg}</strong></div>
        <div class="stat-box"><span>Vel. Atq</span><strong>${effAspd}/s</strong></div>
        <div class="stat-box"><span>Alcance</span><strong>${effRange}px</strong></div>
        <div class="stat-box"><span>Movimento</span><strong>${Math.round(def.moveSpeed * (p.moveSpeedMultiplier ?? 1))}</strong></div>
        <div class="stat-box"><span>Tipo</span><strong>${ATTACK_TYPE_LABELS[def.attackType]}</strong></div>
      </div>
      <div class="ability-box">
        <div class="ability-box-title">
          <span>✨ ${def.ability.name}</span>
          <span>CD ${def.ability.cooldown}s</span>
        </div>
        <p>${def.ability.description}</p>
        ${riderLine(def.ability)}
      </div>
      <p class="muted-hint">Função: ${cls.role}. Custo: <strong style="color:#fde047">${def.cost} ouro</strong>.</p>
    `;
  }

  private renderFieldUnitInspector(unit: CombatUnit, canEdit: boolean): void {
    const cls = CLASS_LABELS[unit.unitClass];
    const refund = this.controller.economy.getSellRefund(unit.cost);

    this.inspectorTitle.textContent = unit.name;
    this.inspectorClassBadge.textContent = `${cls.icon} ${cls.name}`;
    this.inspectorClassBadge.classList.remove('hidden');

    const levelPreview = this.renderUpgradeOption(unit, canEdit);
    this.inspectorBody.innerHTML = `
      ${levelPreview}
      <div class="stats-grid">
        <div class="stat-box"><span>Vida</span><strong>${unit.hp}/${unit.maxHp}</strong></div>
        <div class="stat-box"><span>Dano</span><strong>${unit.getEffectiveDamage()}</strong></div>
        <div class="stat-box"><span>Vel. Atq</span><strong>${unit.getEffectiveAttackSpeed().toFixed(2)}/s</strong></div>
        <div class="stat-box"><span>Alcance</span><strong>${unit.attackRange}px</strong></div>
        <div class="stat-box"><span>Movimento</span><strong>${Math.round(unit.getEffectiveMoveSpeed())}</strong></div>
        <div class="stat-box"><span>Tipo</span><strong>${ATTACK_TYPE_LABELS[unit.attackType]}</strong></div>
      </div>
      ${
        unit.ability
          ? `
        <div class="ability-box">
          <div class="ability-box-title">
            <span>✨ ${unit.ability.name}</span>
            <span>CD ${unit.ability.cooldown}s</span>
          </div>
          <p>${unit.ability.description}</p>
          ${riderLine(unit.ability)}
        </div>
      `
          : ''
      }
      <div class="combat-telemetry">
        <span>⚔️ Dano: <strong>${Math.round(unit.damageDealt)}</strong></span>
        <span>💚 Cura: <strong>${Math.round(unit.healingDone)}</strong></span>
        <span>💀 Abates: <strong>${unit.kills}</strong></span>
      </div>
    `;

    if (canEdit && unit.team === 'player') {
      this.inspectorActions.classList.remove('hidden');
      this.btnSellUnit.textContent = `Vender (+${refund}g)`;
    } else {
      this.inspectorActions.classList.add('hidden');
    }
  }

  /** Botão de evolução e comparação com o próximo nível (vazio se a tropa não puder evoluir). */
  private renderUpgradeOption(unit: CombatUnit, canEdit: boolean): string {
    if (unit.team !== 'player') return '';
    if (unit.level === MAX_LEVEL) return '<div class="level-tag">★★★ Nível máximo</div>';
    if (!canEdit) return '';
    const nextLevel = (unit.level + 1) as UnitLevel;

    const def = UNIT_MAP[unit.defId];
    const cost = getUpgradeCost(def, unit.level);
    const check = this.controller.canUpgradeUnit(unit);
    this.btnUpgradeUnit.classList.remove('hidden');
    this.btnUpgradeUnit.disabled = !check.ok;
    this.btnUpgradeUnit.title = check.reason ?? 'Atalho: tecla U';
    this.btnUpgradeUnit.textContent = `⬆ Evoluir para Nível ${nextLevel} (${cost}g)`;

    const next = CombatUnit.fromPlayerUnit(def, 'player', 0, 0, unit.anchorCell, nextLevel);
    const ability = getLeveledDef(def, nextLevel).ability;
    return `
      <div class="upgrade-preview">
        <div class="upgrade-skins">
          <img src="${getPortraitUrl(unit.defId, unit.level)}" alt="Nível ${unit.level}" />
          <span>➜</span>
          <img src="${getPortraitUrl(unit.defId, nextLevel)}" alt="Nível ${nextLevel}" />
          <ul>
            <li>Vida ${unit.maxHp} ➜ <strong>${next.maxHp}</strong></li>
            <li>Dano ${unit.baseAttackDamage} ➜ <strong>${next.baseAttackDamage}</strong></li>
            <li>Vel. ${unit.baseAttackSpeed.toFixed(2)} ➜ <strong>${next.baseAttackSpeed.toFixed(2)}</strong></li>
          </ul>
        </div>
        <p><strong>${ability.name}:</strong> ${ability.description}</p>
        ${riderLine(ability)}
      </div>
    `;
  }

  private showBanner(text: string, tone: 'info' | 'warning' | 'boss' | 'victory'): void {
    this.stageBanner.textContent = text;
    this.stageBanner.className = `stage-banner tone-${tone}`;
    this.stageBanner.classList.remove('hidden');

    if (this.bannerTimeout) window.clearTimeout(this.bannerTimeout);
    this.bannerTimeout = window.setTimeout(() => {
      this.stageBanner.classList.add('hidden');
    }, tone === 'boss' ? 4500 : 3200);
  }

  private showPvpIntro(playerArmy: ArmySnapshot, rivalArmy: ArmySnapshot): void {
    const pRace = RACES[playerArmy.raceId];
    const rRace = RACES[rivalArmy.raceId];
    const { arenaNumber, score } = this.controller.getStateSnapshot();
    this.pvpEyebrow.textContent = `ARENA ${arenaNumber} DE ${TOTAL_ARENAS} — PLACAR ${score[0]} x ${score[1]}`;
    this.pvpSubtitle.textContent =
      score[0] === ARENAS_TO_WIN - 1 && score[1] === ARENAS_TO_WIN - 1
        ? 'Tudo empatado: quem vencer agora leva a partida!'
        : `Combate automático entre os dois exércitos. Vence a partida quem ganhar ${ARENAS_TO_WIN} Arenas.`;

    this.pvpMatchup.innerHTML = `
      <div class="army-card player-side">
        <div class="icon">${pRace.icon}</div>
        <h3>${playerArmy.ownerName}</h3>
        <div class="race-sub">${pRace.name}</div>
        <div class="army-metrics">
          ${describeArmy(playerArmy)}
          <span>🪙 ${playerArmy.totalGoldValue}g valor</span>
        </div>
      </div>
      <div class="vs-emblem">VS</div>
      <div class="army-card rival-side">
        <div class="icon">${rRace.icon}</div>
        <h3>${escapeHtml(rivalArmy.ownerName)}</h3>
        <div class="race-sub">${rRace.name}</div>
        <div class="army-metrics">
          ${describeArmy(rivalArmy)}
          <span>🪙 ${rivalArmy.totalGoldValue}g valor</span>
        </div>
      </div>
    `;

    this.screenPvpIntro.classList.remove('hidden');
    // Online a contagem é igual para os dois
    this.btnBeginPvp.classList.toggle('hidden', this.controller.isOnline());
    this.clearPvpTimer();

    let secondsLeft: number = BALANCE_CONFIG.combat.pvpAutoStartSeconds;
    this.pvpCountdown.textContent = `Iniciando automaticamente em ${secondsLeft}s...`;

    this.pvpCountdownInterval = window.setInterval(() => {
      secondsLeft -= 1;
      if (secondsLeft <= 0) {
        this.clearPvpTimer();
        this.screenPvpIntro.classList.add('hidden');
        this.controller.beginPvpCombat();
      } else {
        this.pvpCountdown.textContent = `Iniciando automaticamente em ${secondsLeft}s...`;
      }
    }, 1000);
  }

  private showResultModal(summary: BattleSummary): void {
    const isVictory = summary.outcome === 'victory';
    this.resultEmblem.textContent = isVictory ? '🏆' : '💀';
    this.resultEyebrow.textContent =
      summary.reason === 'base_destroyed'
        ? 'CIDADELA DESTRUÍDA'
        : summary.reason === 'opponent_left'
        ? 'O RIVAL DEIXOU A PARTIDA'
        : summary.reason === 'rival_destroyed'
          ? 'CIDADELA RIVAL DESTRUÍDA'
          : isVictory
          ? 'RESULTADO DO CONFRONTO PVP — CAMPEÃO'
          : 'RESULTADO DO CONFRONTO PVP — DERROTA';

    this.resultTitle.textContent = summary.reason === 'opponent_left'
      ? 'Vitória por Desistência'
      : summary.reason === 'rival_destroyed'
      ? 'O Rival Não Resistiu!'
      : isVictory
      ? 'Vitória Gloriosa na Arena!'
      : summary.reason === 'base_destroyed'
        ? 'Sua Base Foi Destruída'
        : 'Seu Exército Caiu na Arena PvP';

    const playerRaceName = RACES[summary.playerRace].name;
    const rivalRaceName = summary.rivalRace ? RACES[summary.rivalRace].name : '';

    if (summary.reason === 'base_destroyed') {
      this.resultSubtitle.textContent = `Os invasores romperam as defesas de ${playerRaceName} durante a Wave ${summary.wavesCompleted + 1}. Ajuste sua composição de Tanks, Healers e DPS e tente novamente!`;
    } else if (summary.reason === 'opponent_left') {
      this.resultSubtitle.textContent = `${summary.rivalName} saiu ou perdeu a conexão por tempo demais.`;
    } else if (summary.reason === 'rival_destroyed') {
      this.resultSubtitle.textContent = `Os invasores derrubaram a cidadela de ${summary.rivalName} (${rivalRaceName}), enquanto a sua continua de pé. Vitória de ${playerRaceName}!`;
    } else if (isVictory) {
      this.resultSubtitle.textContent = `Seu exército de ${playerRaceName} derrotou ${summary.rivalName} (${rivalRaceName}) na Arena PvP com ${summary.playerSurvivors ?? 0} tropas sobreviventes!`;
    } else {
      this.resultSubtitle.textContent = `${summary.rivalName} (${rivalRaceName}) venceu a Arena decisiva com ${summary.rivalSurvivors ?? 0} tropas restantes contra seu exército de ${playerRaceName}.`;
    }

    this.resultStats.innerHTML = `
      <div class="result-stat-card">
        <span>Waves (${summary.difficultyName})</span>
        <strong>${summary.wavesCompleted} / ${summary.totalWaves}</strong>
      </div>
      <div class="result-stat-card">
        <span>Placar das Arenas</span>
        <strong>${summary.score[0]} x ${summary.score[1]}</strong>
      </div>
      <div class="result-stat-card">
        <span>Inimigos Abatidos</span>
        <strong>${summary.totalEnemiesSlain}</strong>
      </div>
      <div class="result-stat-card">
        <span>Ouro Acumulado</span>
        <strong>${summary.totalGoldEarned}g</strong>
      </div>
      <div class="result-stat-card">
        <span>Vida da Base</span>
        <strong>${summary.baseHpRemaining} / ${summary.baseMaxHp}</strong>
      </div>
      <div class="result-stat-card">
        <span>Última Arena (vivos)</span>
        <strong>${summary.playerSurvivors !== undefined && summary.rivalSurvivors !== undefined ? `${summary.playerSurvivors} x ${summary.rivalSurvivors}` : '—'}</strong>
      </div>
    `;

    if (summary.mvpUnit) {
      const cls = CLASS_LABELS[summary.mvpUnit.unitClass];
      this.resultMvp.classList.remove('hidden');
      this.resultMvp.innerHTML = `
        ⭐ <strong>MVP da Partida:</strong> ${cls.icon} ${summary.mvpUnit.name} —
        <strong>${summary.mvpUnit.damageDealt}</strong> dano causado •
        <strong>${summary.mvpUnit.healingDone}</strong> cura •
        <strong>${summary.mvpUnit.kills}</strong> abates
      `;
    } else {
      this.resultMvp.classList.add('hidden');
    }

    this.btnPlayAgain.textContent = summary.online ? 'Voltar para a sala' : 'Nova Partida';
    this.screenResult.classList.remove('hidden');
  }

  private clearPvpTimer(): void {
    if (this.pvpCountdownInterval) {
      window.clearInterval(this.pvpCountdownInterval);
      this.pvpCountdownInterval = undefined;
    }
  }
}
