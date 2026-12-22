import { defineConfig, type Plugin } from 'vite';
// @ts-expect-error módulo JavaScript sem tipos, compartilhado com o servidor de produção
import { attachLobby } from './server/lobby.mjs';

/** Salas online também no servidor de desenvolvimento, na mesma porta. */
const lobby: Plugin = {
  name: 'lobby',
  configureServer(server) {
    if (!server.httpServer) return;
    const handle = attachLobby(server.httpServer);
    server.httpServer.once('close', () => handle.close());
  },
};

export default defineConfig({
  base: './',
  plugins: [lobby],
  server: {
    port: 5173,
    open: false,
  },
  build: {
    target: 'es2020',
  },
});
