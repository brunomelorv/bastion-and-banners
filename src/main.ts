import './styles/main.css';
import { SoundEngine } from './game/audio/SoundEngine';
import { GameController } from './game/core/GameController';
import { mountPhaserGame } from './game/phaser/PhaserHost';
import { GameUI } from './ui/GameUI';

function bootstrap(): void {
  const controller = new GameController();
  const sound = new SoundEngine();
  const { scene } = mountPhaserGame('phaser-container', controller, sound);
  new GameUI(controller, sound, scene);
}

bootstrap();
