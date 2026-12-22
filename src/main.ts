import './styles/main.css';
import { SoundEngine } from './game/audio/SoundEngine';
import { GameController } from './game/core/GameController';
import { mountPhaserGame } from './game/phaser/PhaserHost';
import { GameUI } from './ui/GameUI';
import { LobbyUI } from './ui/LobbyUI';

function bootstrap(): void {
  const controller = new GameController();
  const sound = new SoundEngine();
  const { scene } = mountPhaserGame('phaser-container', controller, sound);
  const ui = new GameUI(controller, sound, scene);
  new LobbyUI(controller, ui);
}

bootstrap();
