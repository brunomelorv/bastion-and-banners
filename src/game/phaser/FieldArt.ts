/** Pintura dos cenários (campo de batalha, arena e cidadela) em Canvas 2D. */

type Ctx = CanvasRenderingContext2D;

function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function softBlob(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, alpha: number): void {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(1, `rgba(${color},0)`);
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, rx, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function rock(c: Ctx, x: number, y: number, r: number): void {
  c.fillStyle = 'rgba(0,0,0,0.28)';
  c.beginPath();
  c.ellipse(x + 1, y + r * 0.5, r * 1.15, r * 0.45, 0, 0, Math.PI * 2);
  c.fill();
  const g = c.createLinearGradient(x, y - r, x, y + r * 0.6);
  g.addColorStop(0, '#a3a99c');
  g.addColorStop(1, '#565c55');
  c.fillStyle = g;
  c.strokeStyle = '#30352f';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x - r, y + r * 0.45);
  c.lineTo(x - r * 0.75, y - r * 0.4);
  c.lineTo(x - r * 0.05, y - r * 0.75);
  c.lineTo(x + r * 0.75, y - r * 0.3);
  c.lineTo(x + r, y + r * 0.45);
  c.closePath();
  c.fill();
  c.stroke();
}

function deadTree(c: Ctx, x: number, y: number, h: number, rnd: () => number): void {
  c.lineCap = 'round';
  const branch = (bx: number, by: number, a: number, len: number, w: number) => {
    const ex = bx + Math.cos(a) * len;
    const ey = by + Math.sin(a) * len;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(bx, by);
    c.lineTo(ex, ey);
    c.stroke();
    if (w < 1.3) return;
    branch(ex, ey, a - 0.3 - rnd() * 0.4, len * 0.68, w * 0.6);
    branch(ex, ey, a + 0.3 + rnd() * 0.4, len * 0.68, w * 0.6);
  };
  c.strokeStyle = '#130f1d';
  branch(x, y, -Math.PI / 2 + (rnd() - 0.5) * 0.2, h * 0.42, h * 0.14);
}

export function paintTdField(c: Ctx, w: number, h: number): void {
  const rnd = seeded(20261);

  // Gradiente: terra corrompida ao norte -> campina ao sul
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1d1729');
  g.addColorStop(0.09, '#2c2838');
  g.addColorStop(0.24, '#435a3c');
  g.addColorStop(0.5, '#52803f');
  g.addColorStop(1, '#5f9149');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);

  // Variações suaves de tom e manchas de terra pisada
  for (let i = 0; i < 170; i++) {
    const y = 70 + rnd() * (h - 60);
    const r = 24 + rnd() * 70;
    softBlob(c, rnd() * w, y, r, r * 0.6, rnd() < 0.5 ? '20,45,22' : '148,178,88', 0.1 + rnd() * 0.08);
  }
  for (let i = 0; i < 20; i++) {
    const r = 30 + rnd() * 46;
    softBlob(c, rnd() * w, 110 + rnd() * 400, r, r * 0.5, '104,82,52', 0.34);
  }

  // Avenida central pisoteada pelos invasores, do norte até o portão
  const mid = w / 2;
  const halfAt = (y: number) => 262 - 150 * Math.max(0, (y - h * 0.45) / (h * 0.55)) ** 1.3;
  for (let y = 40; y < h - 60; y += 9) {
    const half = halfAt(y);
    softBlob(c, mid + (rnd() - 0.5) * 24, y, half * 1.06, 34, '138,108,70', 0.27);
    for (const s of [-1, 1]) softBlob(c, mid + s * half * (0.45 + rnd() * 0.4), y, 46, 15, '84,62,40', 0.2);
  }
  for (let i = 0; i < 260; i++) {
    const y = 70 + rnd() * (h - 190);
    const x = mid + (rnd() - 0.5) * 2 * halfAt(y) * 0.92;
    c.fillStyle = 'rgba(52,38,24,0.34)';
    c.beginPath();
    c.ellipse(x, y, 1.7, 3.1, (rnd() - 0.5) * 0.5, 0, Math.PI * 2);
    c.ellipse(x + 4.5, y + 5, 1.7, 3.1, (rnd() - 0.5) * 0.5, 0, Math.PI * 2);
    c.fill();
  }

  // Tufos de capim
  c.lineCap = 'round';
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * w;
    const y = 88 + rnd() * (h - 88);
    if (Math.abs(x - mid) < halfAt(y) * 0.85 && y < h - 90 && rnd() < 0.72) continue;
    const dry = y < 190 && rnd() < 0.6;
    c.strokeStyle = dry
      ? `rgba(128,120,92,${0.25 + rnd() * 0.25})`
      : rnd() < 0.5
        ? `rgba(28,58,28,${0.3 + rnd() * 0.25})`
        : `rgba(142,180,88,${0.25 + rnd() * 0.3})`;
    c.lineWidth = 1.1;
    const s = 3 + rnd() * 4;
    c.beginPath();
    for (const d of [-0.5, 0, 0.5]) {
      c.moveTo(x + d * 2, y);
      c.lineTo(x + d * 6, y - s);
    }
    c.stroke();
  }

  // Flores e pedras
  const petals = ['#f4e9b8', '#f0b6c8', '#bcd8f5', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    const x = rnd() * w;
    const y = 270 + rnd() * (h - 280);
    c.fillStyle = petals[Math.floor(rnd() * petals.length)];
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.arc(x + Math.cos((k * Math.PI) / 2) * 1.5, y + Math.sin((k * Math.PI) / 2) * 1.5, 1.1, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#e8b23a';
    c.beginPath();
    c.arc(x, y, 0.9, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < 34; i++) rock(c, rnd() * w, 100 + rnd() * (h - 120), 2.5 + rnd() * 4.5);

  // Fissuras corrompidas brilhando ao norte
  for (let i = 0; i < 16; i++) {
    let x = rnd() * w;
    let y = 44 + rnd() * 26;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (rnd() - 0.5) * 30;
      y += 6 + rnd() * 11;
      c.lineTo(x, y);
    }
    c.strokeStyle = 'rgba(168,85,247,0.14)';
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = 'rgba(200,130,255,0.38)';
    c.lineWidth = 1.2;
    c.stroke();
  }

  // Floresta morta na borda norte
  c.fillStyle = '#0d0a15';
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(w, 0);
  c.lineTo(w, 20);
  for (let x = w; x >= 0; x -= 16) c.lineTo(x, 12 + rnd() * 14);
  c.closePath();
  c.fill();
  for (let i = 0; i < 34; i++) deadTree(c, (i + rnd()) * (w / 34), 26 + rnd() * 14, 36 + rnd() * 22, rnd);

  // Praça de pedra em volta da cidadela
  const cx = w / 2;
  const cy = h - 40;
  softBlob(c, cx, cy, 185, 120, '70,60,44', 1);
  softBlob(c, cx, cy, 185, 120, '70,60,44', 0.8);
  for (let ring = 0; ring < 9; ring++) {
    const rx = 34 + ring * 13;
    const n = Math.round(rx / 2.5);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.37;
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * rx * 0.62;
      if (y > h || (ring > 6 && rnd() < (ring - 6) * 0.35)) continue;
      const v = Math.round(112 + rnd() * 42);
      c.fillStyle = `rgb(${v},${v - 5},${v - 18})`;
      c.strokeStyle = 'rgba(38,32,24,0.65)';
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(x, y, 7.4 + rnd() * 1.6, 4.6 + rnd(), a + Math.PI / 2, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  }

  // Vinheta
  const v = c.createRadialGradient(w / 2, h * 0.55, h * 0.45, w / 2, h * 0.55, w * 0.66);
  v.addColorStop(0, 'rgba(8,10,16,0)');
  v.addColorStop(1, 'rgba(8,10,16,0.38)');
  c.fillStyle = v;
  c.fillRect(0, 0, w, h);
}

/** Copas de árvores vistas do alto; o desenho se repete sem emendas nas bordas. */
export function paintForest(c: Ctx, w: number, h: number): void {
  const rnd = seeded(913);
  c.fillStyle = '#0f1a14';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 95; i++) {
    const x = rnd() * w;
    const y = (i / 95) * h;
    const r = 15 + rnd() * 13;
    const tone = Math.round(rnd() * 16);
    for (const dx of [-w, 0, w]) {
      for (const dy of [-h, 0, h]) {
        softBlob(c, x + dx + 3, y + dy + 7, r * 1.25, r * 1.1, '0,0,0', 0.5);
        const g = c.createRadialGradient(x + dx - r * 0.3, y + dy - r * 0.4, r * 0.1, x + dx, y + dy, r);
        g.addColorStop(0, `rgb(${50 + tone},${82 + tone},${50 + tone})`);
        g.addColorStop(1, `rgb(${20 + tone / 2},${38 + tone / 2},${28 + tone / 2})`);
        c.fillStyle = g;
        c.beginPath();
        for (let k = 0; k <= 14; k++) {
          const a = (k / 14) * Math.PI * 2;
          const rr = r * (k % 2 ? 1 : 0.86);
          c.lineTo(x + dx + Math.cos(a) * rr, y + dy + Math.sin(a) * rr);
        }
        c.closePath();
        c.fill();
      }
    }
  }
}

export function paintPvpArena(c: Ctx, w: number, h: number): void {
  const rnd = seeded(77);
  // Muralha externa
  c.fillStyle = '#2a2622';
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) {
    for (let x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) {
      const v = 46 + Math.round(rnd() * 16);
      c.fillStyle = `rgb(${v + 8},${v + 2},${v - 4})`;
      c.fillRect(x + 1, y + 1, 30, 14);
    }
  }
  // Areia
  c.save();
  c.beginPath();
  c.roundRect(50, 52, w - 100, h - 100, 46);
  c.shadowColor = 'rgba(0,0,0,0.8)';
  c.shadowBlur = 40;
  c.fillStyle = '#a8895a';
  c.fill();
  c.shadowBlur = 0;
  c.clip();
  const g = c.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(40,80,150,0.38)');
  g.addColorStop(0.42, 'rgba(40,80,150,0)');
  g.addColorStop(0.58, 'rgba(150,40,40,0)');
  g.addColorStop(1, 'rgba(150,40,40,0.38)');
  c.fillStyle = '#9a7d52';
  c.fillRect(0, 0, w, h);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) {
    const r = 20 + rnd() * 60;
    softBlob(c, rnd() * w, rnd() * h, r, r * 0.55, rnd() < 0.5 ? '62,44,24' : '214,184,130', 0.13);
  }
  for (let i = 0; i < 900; i++) {
    c.fillStyle = rnd() < 0.5 ? 'rgba(60,42,24,0.35)' : 'rgba(240,215,165,0.3)';
    c.fillRect(rnd() * w, rnd() * h, 1.4, 1.4);
  }
  for (let i = 0; i < 26; i++) rock(c, rnd() * w, rnd() * h, 2 + rnd() * 3);
  // Emblema central
  c.strokeStyle = 'rgba(72,48,22,0.6)';
  c.lineWidth = 4;
  for (const r of [92, 76]) {
    c.beginPath();
    c.arc(w / 2, h / 2, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate((i * Math.PI) / 4);
    c.beginPath();
    c.moveTo(-9, -22);
    c.lineTo(0, i % 2 ? -52 : -74);
    c.lineTo(9, -22);
    c.stroke();
    c.restore();
  }
  c.restore();
  c.strokeStyle = '#c9a24a';
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(50, 52, w - 100, h - 100, 46);
  c.stroke();
}

export function paintCitadel(c: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const base = h - 14;
  const stone = (x: number, y: number, ww: number, hh: number, light: string, dark: string) => {
    const g = c.createLinearGradient(x, 0, x + ww, 0);
    g.addColorStop(0, light);
    g.addColorStop(1, dark);
    c.fillStyle = g;
    c.strokeStyle = '#1c2230';
    c.lineWidth = 2.4;
    c.beginPath();
    c.rect(x, y, ww, hh);
    c.stroke();
    c.fill();
    c.strokeStyle = 'rgba(28,34,48,0.3)';
    c.lineWidth = 1;
    c.beginPath();
    for (let r = 0, yy = y + 8; yy < y + hh; yy += 8, r++) {
      c.moveTo(x, yy);
      c.lineTo(x + ww, yy);
      for (let xx = x + (r % 2 ? 5 : 11); xx < x + ww; xx += 12) {
        c.moveTo(xx, yy);
        c.lineTo(xx, Math.min(yy + 8, y + hh));
      }
    }
    c.stroke();
  };
  const crenels = (x: number, y: number, ww: number, n: number) => {
    const s = ww / (n * 2 - 1);
    for (let i = 0; i < n; i++) stone(x + i * 2 * s, y - 7, s, 8, '#b4bfd0', '#8792a6');
  };
  const roof = (x: number, y: number, ww: number, hh: number) => {
    const g = c.createLinearGradient(x - ww / 2, 0, x + ww / 2, 0);
    g.addColorStop(0, '#5b8df0');
    g.addColorStop(0.5, '#2f5fc9');
    g.addColorStop(1, '#183474');
    c.fillStyle = g;
    c.strokeStyle = '#0f1c3d';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(x - ww / 2, y);
    c.quadraticCurveTo(x - ww * 0.16, y - hh * 0.45, x, y - hh);
    c.quadraticCurveTo(x + ww * 0.16, y - hh * 0.45, x + ww / 2, y);
    c.closePath();
    c.stroke();
    c.fill();
    c.fillStyle = '#facc15';
    c.beginPath();
    c.arc(x, y - hh, 2.6, 0, Math.PI * 2);
    c.fill();
  };
  const windowAt = (x: number, y: number) => {
    softBlob(c, x, y, 11, 11, '255,200,90', 0.55);
    c.fillStyle = '#ffdf8a';
    c.strokeStyle = '#2a2030';
    c.lineWidth = 1.4;
    c.beginPath();
    c.roundRect(x - 2.6, y - 5, 5.2, 10, [2.6, 2.6, 0, 0]);
    c.fill();
    c.stroke();
  };

  softBlob(c, cx, base, 84, 20, '0,0,0', 0.65);

  // Torre central
  stone(cx - 20, 54, 40, 60, '#aab5c7', '#6b778c');
  crenels(cx - 23, 54, 46, 4);
  roof(cx, 50, 42, 34);
  windowAt(cx, 74);

  // Muralha frontal
  stone(cx - 46, base - 56, 92, 56, '#a3aec0', '#6f7b90');
  crenels(cx - 46, base - 56, 92, 7);

  // Torres laterais
  for (const s of [-1, 1]) {
    const x = cx + s * 50;
    stone(x - 15, base - 84, 30, 84, '#b9c4d4', '#69758a');
    crenels(x - 18, base - 84, 36, 4);
    roof(x, base - 90, 40, 38);
    windowAt(x, base - 62);
    windowAt(x, base - 34);
  }

  // Portão
  c.fillStyle = '#2b1a10';
  c.strokeStyle = '#d9a43a';
  c.lineWidth = 2.6;
  c.beginPath();
  c.roundRect(cx - 15, base - 38, 30, 38, [15, 15, 0, 0]);
  c.fill();
  c.stroke();
  c.strokeStyle = '#7a4a22';
  c.lineWidth = 3;
  for (const x of [-9, -3, 3, 9]) {
    c.beginPath();
    c.moveTo(cx + x, base - 1);
    c.lineTo(cx + x, base - 33 + Math.abs(x) * 0.8);
    c.stroke();
  }

  // Estandartes
  for (const s of [-1, 1]) {
    const x = cx + s * 27;
    c.fillStyle = '#b91c1c';
    c.strokeStyle = '#4c0a0a';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(x - 6, base - 50);
    c.lineTo(x + 6, base - 50);
    c.lineTo(x + 6, base - 22);
    c.lineTo(x, base - 28);
    c.lineTo(x - 6, base - 22);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#facc15';
    c.beginPath();
    c.arc(x, base - 40, 3, 0, Math.PI * 2);
    c.fill();
  }
}
