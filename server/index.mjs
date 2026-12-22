import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachLobby } from './lobby.mjs';

/** Serve o jogo pronto (dist/) e as salas online na mesma porta. */
const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const PORT = Number(process.env.PORT) || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const server = createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(DIST, path === '/' ? 'index.html' : path));
    if (!file.startsWith(DIST + sep) || !(await stat(file)).isFile()) throw new Error('fora do dist');
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Não encontrado');
  }
});

attachLobby(server);
server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? `A porta ${PORT} já está em uso. Tente: PORT=9000 npm start` : err.message);
  process.exit(1);
});

await stat(join(DIST, 'index.html')).catch(() => {
  console.error('Falta gerar o jogo. Rode: npm run online');
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`\nBastion & Banners no ar:\n  neste computador  http://localhost:${PORT}`);
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) console.log(`  na mesma rede     http://${net.address}:${PORT}`);
    }
  }
  console.log('');
});
