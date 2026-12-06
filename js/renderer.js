import { W, H, R, BAULK_X, D_RADIUS, CUSHION as J, RAIL, BALLS, SPOTS } from './constants.js';
import { CUSHIONS, POCKETS, predict } from './physics.js';
import { isBallOn } from './rules.js';

const TOTAL_W = W + 2 * RAIL;
const TOTAL_H = H + 2 * RAIL;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bg = document.createElement('canvas');
    this.scale = 1;
    this.dpr = 1;
  }

  /** Ajuste la taille du canvas à l'espace disponible. */
  resize(availW, availH) {
    let cssW = availW;
    let cssH = (cssW * TOTAL_H) / TOTAL_W;
    if (cssH > availH) { cssH = availH; cssW = (cssH * TOTAL_W) / TOTAL_H; }
    this.dpr = window.devicePixelRatio || 1;
    this.scale = cssW / TOTAL_W;
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.canvas.width = this.bg.width = Math.round(cssW * this.dpr);
    this.canvas.height = this.bg.height = Math.round(cssH * this.dpr);
    this.drawTable(this.bg.getContext('2d'));
  }

  /** Convertit un événement pointeur en coordonnées de table (mm). */
  toTable(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / this.scale - RAIL,
      y: (e.clientY - r.top) / this.scale - RAIL,
    };
  }

  setTransform(ctx) {
    const k = this.dpr * this.scale;
    ctx.setTransform(k, 0, 0, k, k * RAIL, k * RAIL);
  }

  drawTable(ctx) {
    this.setTransform(ctx);
    ctx.clearRect(-RAIL, -RAIL, TOTAL_W, TOTAL_H);

    // Cadre en bois
    const wood = ctx.createLinearGradient(0, -RAIL, 0, H + RAIL);
    wood.addColorStop(0, '#6b3416');
    wood.addColorStop(0.5, '#4a230d');
    wood.addColorStop(1, '#5d2c11');
    ctx.fillStyle = wood;
    roundRect(ctx, -RAIL, -RAIL, TOTAL_W, TOTAL_H, 70);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,170,0.18)';
    ctx.lineWidth = 4;
    roundRect(ctx, -RAIL + 14, -RAIL + 14, TOTAL_W - 28, TOTAL_H - 28, 56);
    ctx.stroke();

    // Fond des poches et gorges
    ctx.fillStyle = '#060606';
    ctx.fillRect(-J, -J, W + 2 * J, H + 2 * J);

    // Tapis
    const cloth = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * 0.62);
    cloth.addColorStop(0, '#1d8f4c');
    cloth.addColorStop(1, '#126b37');
    ctx.fillStyle = cloth;
    ctx.fillRect(0, 0, W, H);

    // Poches
    for (const p of POCKETS) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.draw, 0, Math.PI * 2);
      ctx.fillStyle = '#050505';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#2b2b2b';
      ctx.stroke();
    }

    // Bandes
    for (const poly of CUSHIONS) {
      ctx.beginPath();
      ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
      ctx.closePath();
      ctx.fillStyle = '#0d5a2c';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(poly[1].x, poly[1].y);
      ctx.lineTo(poly[2].x, poly[2].y);
      ctx.strokeStyle = 'rgba(120,230,150,0.35)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Marques : ligne de baulk, D, mouches
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(BAULK_X, 0);
    ctx.lineTo(BAULK_X, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(BAULK_X, H / 2, D_RADIUS, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (const s of Object.values(SPOTS)) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Diamants décoratifs sur le cadre
    ctx.fillStyle = 'rgba(240,225,190,0.7)';
    for (let i = 1; i < 8; i++) {
      if (i === 4) continue;
      const x = (W * i) / 8;
      diamond(ctx, x, -RAIL / 2 - J / 4);
      diamond(ctx, x, H + RAIL / 2 + J / 4);
    }
    for (let i = 1; i < 4; i++) {
      const y = (H * i) / 4;
      diamond(ctx, -RAIL / 2 - J / 4, y);
      diamond(ctx, W + RAIL / 2 + J / 4, y);
    }
  }

  draw(s) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.bg, 0, 0);
    this.setTransform(ctx);

    if (s.mode === 'placing') {
      ctx.beginPath();
      ctx.moveTo(BAULK_X, H / 2 - D_RADIUS);
      ctx.arc(BAULK_X, H / 2, D_RADIUS, -Math.PI / 2, Math.PI / 2, true);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
    }

    const showAim = s.mode === 'aiming';
    if (showAim) this.drawGuide(ctx, s);

    // Ombres puis billes
    for (const b of s.balls) {
      if (b.potted) continue;
      ctx.beginPath();
      ctx.ellipse(b.x + 7, b.y + 9, R * 1.02, R * 0.92, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();
    }
    const highlight = s.mode === 'aiming' || s.mode === 'placing';
    for (const b of s.balls) {
      if (b.potted) continue;
      const ghost = b.kind === 'cue' && s.mode === 'placing' && !s.placingValid;
      drawBall(ctx, b, ghost);
      if (highlight && isBallOn(b.kind, s.ballOn)) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, R + 6, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }

    if (showAim) this.drawCue(ctx, s.cue, s.aim, s.power);
  }

  drawGuide(ctx, s) {
    const { cue, aim } = s;
    const g = predict(s.balls, cue, aim);
    const dx = Math.cos(aim), dy = Math.sin(aim);
    ctx.save();
    ctx.setLineDash([14, 14]);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cue.x + dx * R, cue.y + dy * R);
    ctx.lineTo(g.x, g.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(g.x, g.y, R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.stroke();

    if (g.ball) {
      const nx = (g.ball.x - g.x) / (2 * R), ny = (g.ball.y - g.y) / (2 * R);
      const dot = dx * nx + dy * ny;
      // Trajectoire de la bille visée
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(g.ball.x, g.ball.y);
      ctx.lineTo(g.ball.x + nx * 450 * dot, g.ball.y + ny * 450 * dot);
      ctx.stroke();
      // Déviation de la blanche
      const tx = dx - dot * nx, ty = dy - dot * ny;
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.moveTo(g.x, g.y);
      ctx.lineTo(g.x + tx * 300, g.y + ty * 300);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawCue(ctx, cue, aim, power) {
    const dx = Math.cos(aim), dy = Math.sin(aim);
    const nx = -dy, ny = dx;
    const tipDist = R + 10 + power * 260;
    const len = 1450;
    const tx = cue.x - dx * tipDist, ty = cue.y - dy * tipDist;
    const bx = tx - dx * len, by = ty - dy * len;
    const wt = 5.5, wb = 15;

    ctx.beginPath();
    ctx.moveTo(tx + nx * wt + 10, ty + ny * wt + 14);
    ctx.lineTo(bx + nx * wb + 10, by + ny * wb + 14);
    ctx.lineTo(bx - nx * wb + 10, by - ny * wb + 14);
    ctx.lineTo(tx - nx * wt + 10, ty - ny * wt + 14);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fill();

    const grad = ctx.createLinearGradient(tx, ty, bx, by);
    grad.addColorStop(0, '#3e74c4');
    grad.addColorStop(0.006, '#3e74c4');
    grad.addColorStop(0.007, '#f3ecd8');
    grad.addColorStop(0.02, '#f3ecd8');
    grad.addColorStop(0.021, '#e3c28a');
    grad.addColorStop(0.62, '#b27a3e');
    grad.addColorStop(0.625, '#2a1407');
    grad.addColorStop(1, '#170a03');
    ctx.beginPath();
    ctx.moveTo(tx + nx * wt, ty + ny * wt);
    ctx.lineTo(bx + nx * wb, by + ny * wb);
    ctx.lineTo(bx - nx * wb, by - ny * wb);
    ctx.lineTo(tx - nx * wt, ty - ny * wt);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }
}

function drawBall(ctx, b, ghost) {
  const base = BALLS[b.kind].color;
  ctx.save();
  if (ghost) ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(b.x, b.y, R, 0, Math.PI * 2);
  ctx.fillStyle = base;
  ctx.fill();
  const g = ctx.createRadialGradient(b.x - R * 0.35, b.y - R * 0.4, R * 0.05, b.x, b.y, R);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.15)');
  g.addColorStop(0.7, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = g;
  ctx.fill();
  if (ghost) {
    ctx.strokeStyle = '#ff4d4d';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function diamond(ctx, x, y) {
  const s = 9;
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s, y);
  ctx.lineTo(x, y + s);
  ctx.lineTo(x - s, y);
  ctx.closePath();
  ctx.fill();
}
