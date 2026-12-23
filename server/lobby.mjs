import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';

/**
 * Servidor de salas. Junta duas pessoas, sincroniza o começo de cada wave,
 * repassa as ordens de um lado para o outro e declara o resultado.
 * A simulação em si roda nos navegadores.
 */

export const WS_PATH = '/lobby';

const RACES = ['orcs', 'vampires', 'elves', 'paladins', 'undead', 'dwarves', 'draconians', 'demons', 'elementals', 'beasts', 'darkelves', 'celestials'];
const DIFFICULTIES = ['normal', 'hard', 'nightmare'];
/** Mesmo calendário de src/data/schedule.ts: 10 waves, uma Arena, e assim por diante. */
const WAVES_PER_ARENA = 10;
const ARENAS_TO_WIN = 2;
const isArena = (step) => step % (WAVES_PER_ARENA + 1) === 0;
/** Sem letras e números que se confundem (0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_ROOMS = 200;
const MAX_CONNECTIONS = 500;
const MAX_MESSAGES_PER_SECOND = 80;
const MAX_OUTBOX = 3000;

const DEFAULT_TIMING = {
  firstPrepMs: 90_000,
  prepMs: 40_000,
  arenaPrepMs: 40_000,
  /** tempo para reconectar antes de perder a partida ou o lugar na sala */
  graceMs: 45_000,
  /** espera pelo fim da Arena na outra tela antes de seguir só com o primeiro resultado */
  arenaResultMs: 15_000,
  heartbeatMs: 10_000,
};

const cleanName = (raw) =>
  String(raw ?? '')
    .replace(/[\p{C}<>]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16) || 'Comandante';

/** Liga o servidor de salas a um servidor HTTP já existente. */
export function attachLobby(httpServer, timing = {}) {
  const T = { ...DEFAULT_TIMING, ...timing };
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  const rooms = new Map();
  const players = new Map(); // token -> jogador

  httpServer.on('upgrade', (req, socket, head) => {
    if (new URL(req.url, 'http://x').pathname !== WS_PATH) return;
    if (wss.clients.size >= MAX_CONNECTIONS) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws));
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, T.heartbeatMs);
  heartbeat.unref?.();

  // ==================== Envio ====================

  const raw = (ws, msg) => {
    if (ws?.readyState === 1) ws.send(JSON.stringify(msg));
  };

  /** Mensagem de partida: numerada e guardada até ser confirmada, para sobreviver a quedas. */
  function reliable(p, m) {
    p.sent += 1;
    p.outbox.push({ n: p.sent, m });
    // Cliente que nunca confirma nada não pode acumular memória aqui
    if (p.outbox.length > MAX_OUTBOX) return p.ws?.terminate();
    raw(p.ws, { t: 's', n: p.sent, m });
  }

  const other = (room, p) => room.players.find((q) => q !== p);

  function roomView(room, viewer) {
    return {
      code: room.code,
      isPublic: room.isPublic,
      difficulty: room.difficulty,
      speed: room.speed,
      playing: Boolean(room.match),
      players: room.players.map((p, i) => ({
        name: p.name,
        host: i === 0,
        you: p === viewer,
        // A raça do rival só é revelada quando a partida começa
        race: p === viewer ? p.race : null,
        ready: p.ready,
        online: Boolean(p.ws),
      })),
    };
  }

  function sendRoom(room) {
    for (const p of room.players) raw(p.ws, { t: 'room', room: roomView(room, p) });
    sendList();
  }

  function openRooms() {
    return [...rooms.values()]
      .filter((r) => r.isPublic && !r.match && r.players.length === 1 && r.players[0].ws)
      .slice(0, 30)
      .map((r) => ({ code: r.code, host: r.players[0].name, difficulty: r.difficulty, speed: r.speed }));
  }

  function sendList(only) {
    const list = { t: 'list', rooms: openRooms() };
    if (only) return raw(only.ws, list);
    for (const p of players.values()) if (!p.room) raw(p.ws, list);
  }

  // ==================== Salas ====================

  function createCode() {
    let code;
    do code = Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    while (rooms.has(code));
    return code;
  }

  function enter(room, p) {
    p.room = room;
    p.ready = false;
    room.players.push(p);
    sendRoom(room);
  }

  function leave(p) {
    const room = p.room;
    if (!room) return;
    if (room.match) finish(room, 1 - room.match.players.indexOf(p), 'left');
    room.players = room.players.filter((q) => q !== p);
    p.room = null;
    p.ready = false;
    if (room.players.length === 0) rooms.delete(room.code);
    else {
      for (const q of room.players) q.ready = false;
      sendRoom(room);
    }
    raw(p.ws, { t: 'room', room: null });
    sendList();
  }

  function setOptions(room, m) {
    if (DIFFICULTIES.includes(m.difficulty)) room.difficulty = m.difficulty;
    if (m.speed === 1 || m.speed === 2) room.speed = m.speed;
    if (typeof m.isPublic === 'boolean') room.isPublic = m.isPublic;
  }

  // ==================== Partida ====================

  function start(room) {
    const [a, b] = room.players;
    room.match = {
      players: [a, b],
      step: 0,
      readyFor: [0, 0],
      done: [0, 0],
      timer: null,
      wins: [0, 0],
      arenaResults: [null, null],
      resultTimer: null,
      expired: false,
    };
    const seed = randomInt(2 ** 32);
    room.players.forEach((p, side) => {
      const foe = other(room, p);
      reliable(p, {
        k: 'start',
        seed,
        side,
        difficulty: room.difficulty,
        speed: room.speed,
        race: p.race,
        opponent: { name: foe.name, race: foe.race },
      });
    });
    sendRoom(room);
    openPrep(room, 1);
  }

  function openPrep(room, step) {
    const match = room.match;
    match.step = step;
    match.expired = false;
    match.going = false;
    const ms = step === 1 ? T.firstPrepMs : isArena(step) ? T.arenaPrepMs : T.prepMs;
    const until = Date.now() + ms;
    for (const p of match.players) reliable(p, { k: 'prep', step, until });
    clearTimeout(match.timer);
    match.timer = setTimeout(() => {
      match.expired = true;
      tryGo(room);
    }, ms);
    tryGo(room);
  }

  function tryGo(room) {
    const match = room.match;
    if (!match || match.going) return;
    const bothReady = match.readyFor.every((s) => s >= match.step);
    // Ninguém começa uma wave com o outro desconectado
    if (!(bothReady || match.expired) || match.players.some((p) => !p.ws)) return;
    match.going = true;
    clearTimeout(match.timer);
    for (const p of match.players) reliable(p, { k: 'go', step: match.step });
  }

  /** Encerra a Arena atual: abre a próxima etapa ou, com duas vitórias, termina a partida. */
  function finishArena(room) {
    const match = room.match;
    if (!match) return;
    clearTimeout(match.resultTimer);
    match.resultTimer = null;
    // Os dois calculam o mesmo combate; em caso de divergência vale o do anfitrião
    const winner = match.arenaResults[0] ?? match.arenaResults[1];
    match.arenaResults = [null, null];
    match.wins[winner] += 1;
    for (const p of match.players) reliable(p, { k: 'round', winner, wins: match.wins });
    if (match.wins[winner] >= ARENAS_TO_WIN) return finish(room, winner, 'arena');
    match.done = [match.step, match.step];
    openPrep(room, match.step + 1);
  }

  function finish(room, winner, reason) {
    const match = room.match;
    if (!match) return;
    clearTimeout(match.timer);
    clearTimeout(match.resultTimer);
    room.match = null;
    for (const p of match.players) {
      p.ready = false;
      reliable(p, { k: 'result', winner, reason });
    }
    sendRoom(room);
  }

  function onMatchMessage(p, m) {
    const room = p.room;
    const match = room?.match;
    if (!match) return;
    const side = match.players.indexOf(p);
    const foe = match.players[1 - side];
    switch (m?.k) {
      case 'peer':
        return reliable(foe, { k: 'peer', d: m.d });
      case 'ready':
        // Só vale para a etapa atual ou, para quem terminou antes, a seguinte
        if (m.step !== match.step && m.step !== match.done[side] + 1) return;
        match.readyFor[side] = m.step;
        reliable(foe, { k: 'peerReady', step: m.step });
        return tryGo(room);
      case 'done':
        if (!match.going || m.step !== match.step || isArena(match.step)) return;
        match.done[side] = m.step;
        if (match.done.every((w) => w === match.step)) openPrep(room, match.step + 1);
        return;
      case 'down':
        return finish(room, 1 - side, 'citadel');
      case 'arena':
        if (!isArena(match.step) || !match.going || (m.winner !== 0 && m.winner !== 1)) return;
        match.arenaResults[side] ??= m.winner;
        if (match.arenaResults.every((w) => w !== null)) return finishArena(room);
        match.resultTimer ??= setTimeout(() => finishArena(room), T.arenaResultMs);
        return;
    }
  }

  // ==================== Conexões ====================

  function onConnection(ws) {
    ws.isAlive = true;
    let p = null;
    let windowStart = 0;
    let count = 0;

    ws.on('pong', () => (ws.isAlive = true));
    ws.on('error', () => {});
    ws.on('message', (data) => {
      const now = Date.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count > MAX_MESSAGES_PER_SECOND * (p?.resumedAt > now - 5000 ? 20 : 1)) return ws.close(1008, 'mensagens demais');
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'hello') {
        if (!p) p = hello(ws, msg);
      } else if (p && p.ws === ws) {
        onMessage(p, msg);
      }
    });

    ws.on('close', (code) => {
      if (!p || p.ws !== ws) return;
      p.ws = null;
      const drop = () => {
        players.delete(p.token);
        leave(p);
      };
      // 1000/1001: a pessoa fechou ou recarregou a página; não há como voltar
      if (!p.room || code === 1000 || code === 1001) return drop();
      p.dropTimer = setTimeout(drop, T.graceMs);
      if (p.room.match) raw(other(p.room, p)?.ws, { t: 'peerOnline', online: false });
      sendRoom(p.room);
    });
  }

  function hello(ws, msg) {
    const known = typeof msg.token === 'string' ? players.get(msg.token) : null;
    if (known) {
      clearTimeout(known.dropTimer);
      const stale = known.ws;
      known.ws = ws;
      known.resumedAt = Date.now();
      stale?.terminate();
      raw(ws, { t: 'welcome', token: known.token, now: Date.now(), resumed: true, received: known.received });
      confirm(known, msg.ack);
      for (const item of known.outbox) raw(ws, { t: 's', ...item });
      if (known.room) {
        sendRoom(known.room);
        const foe = other(known.room, known);
        if (known.room.match) {
          raw(foe?.ws, { t: 'peerOnline', online: true });
          raw(ws, { t: 'peerOnline', online: Boolean(foe?.ws) });
          tryGo(known.room);
        }
      } else raw(ws, { t: 'room', room: null });
      return known;
    }
    const p = {
      token: randomBytes(16).toString('hex'),
      name: cleanName(msg.name),
      ws,
      room: null,
      race: null,
      ready: false,
      sent: 0,
      received: 0,
      outbox: [],
      dropTimer: null,
      resumedAt: 0,
    };
    players.set(p.token, p);
    raw(ws, { t: 'welcome', token: p.token, now: Date.now(), resumed: false, received: 0 });
    sendList(p);
    return p;
  }

  const confirm = (p, ack) => {
    if (Number.isInteger(ack)) while (p.outbox.length && p.outbox[0].n <= ack) p.outbox.shift();
  };

  function onMessage(p, msg) {
    const fail = (text) => raw(p.ws, { t: 'error', text });
    const room = p.room;
    switch (msg.t) {
      case 'm':
        confirm(p, msg.ack);
        // Repetida ou fora de ordem (reenvio após queda): ignora
        if (msg.n !== p.received + 1) return;
        p.received = msg.n;
        return onMatchMessage(p, msg.m);
      case 'ack':
        return confirm(p, msg.ack);
      case 'name':
        p.name = cleanName(msg.name);
        if (room && !room.match) sendRoom(room);
        return;
      case 'create': {
        if (room) return;
        if (rooms.size >= MAX_ROOMS) return fail('Há salas demais abertas agora. Tente de novo em instantes.');
        const created = { code: createCode(), isPublic: true, difficulty: 'normal', speed: 1, players: [], match: null };
        setOptions(created, msg);
        rooms.set(created.code, created);
        return enter(created, p);
      }
      case 'join': {
        if (room) return;
        const target = rooms.get(String(msg.code ?? '').trim().toUpperCase());
        if (!target) return fail('Sala não encontrada. Confira o código.');
        if (target.match || target.players.length >= 2) return fail('Essa sala já está cheia.');
        return enter(target, p);
      }
      case 'leave':
        return leave(p);
      case 'options':
        if (!room || room.match || room.players[0] !== p) return;
        setOptions(room, msg);
        // Mudou a regra: quem já estava pronto precisa confirmar de novo
        for (const q of room.players) q.ready = false;
        return sendRoom(room);
      case 'race':
        if (!room || room.match || !RACES.includes(msg.race)) return;
        p.race = msg.race;
        p.ready = false;
        return sendRoom(room);
      case 'ready':
        if (!room || room.match || !p.race) return;
        p.ready = Boolean(msg.ready);
        if (room.players.length === 2 && room.players.every((q) => q.ready && q.ws)) return start(room);
        return sendRoom(room);
    }
  }

  return {
    close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };
}
