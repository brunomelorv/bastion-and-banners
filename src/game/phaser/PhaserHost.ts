import Phaser from 'phaser';
import { BALANCE_CONFIG } from '../../data/balance';
import { SoundEngine } from '../audio/SoundEngine';
import { GameController } from '../core/GameController';
import { BattleScene } from './BattleScene';
import { RENDER_SCALE } from './SpriteFactory';

export function mountPhaserGame(
  parentElementId: string,
  controller: GameController,
  sound: SoundEngine
): { game: Phaser.Game; scene: BattleScene } {
  const battleScene = new BattleScene();
  battleScene.setController(controller, sound);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: parentElementId,
    width: BALANCE_CONFIG.grid.canvasWidth * RENDER_SCALE,
    height: BALANCE_CONFIG.grid.canvasHeight * RENDER_SCALE,
    backgroundColor: '#111814',
    antialias: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [battleScene],
  });
  return { game, scene: battleScene };
}
