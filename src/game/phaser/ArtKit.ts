/** Traços básicos de desenho em Canvas 2D, compartilhados por personagens e criaturas. */

export type Ctx = CanvasRenderingContext2D;

export const STEEL = 0xb8c4d4;
export const DARK_STEEL = 0x4b5566;
export const WOOD = 0x7a4a22;
export const BONE = 0xe8e0cc;

export function shade(color: number, amount: number): string {
  const target = amount > 0 ? 255 : 0;
  const k = Math.abs(amount);
  const ch = (shift: number) => {
    const v = (color >> shift) & 0xff;
    return Math.round(v + (target - v) * k);
  };
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

export function rgba(color: number, alpha: number): string {
  return `rgba(${(color >> 16) & 0xff},${(color >> 8) & 0xff},${color & 0xff},${alpha})`;
}

/** Preenche o caminho atual com luz vindo de cima-esquerda e contorno escuro na própria cor. */
export function paint(c: Ctx, color: number, top: number, bottom: number, outline = 1.5): void {
  const g = c.createLinearGradient(-6, top, 5, bottom);
  g.addColorStop(0, shade(color, 0.32));
  g.addColorStop(0.45, shade(color, 0));
  g.addColorStop(1, shade(color, -0.42));
  c.fillStyle = g;
  if (outline > 0) {
    c.lineWidth = outline * 2;
    c.strokeStyle = shade(color, -0.8);
    c.lineJoin = 'round';
    c.stroke();
  }
  c.fill();
}

export function poly(c: Ctx, pts: number[]): void {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
}

export function ell(c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

export function line(c: Ctx, color: string, width: number, pts: number[]): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.stroke();
}

export function glowDot(c: Ctx, x: number, y: number, r: number, color: number): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r * 2.6);
  g.addColorStop(0, rgba(color, 0.85));
  g.addColorStop(0.4, rgba(color, 0.35));
  g.addColorStop(1, rgba(color, 0));
  c.fillStyle = g;
  ell(c, x, y, r * 2.6, r * 2.6);
  c.fill();
  c.fillStyle = shade(color, 0.7);
  ell(c, x, y, r * 0.55, r * 0.55);
  c.fill();
}

export function at(c: Ctx, x: number, y: number, rot: number, draw: () => void): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  draw();
  c.restore();
}
