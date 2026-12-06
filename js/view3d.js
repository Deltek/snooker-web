// Vue 3D : la caméra se place derrière la blanche et tourne autour d'elle.
// Toutes les distances sont en millimètres ; la table occupe le plan XZ
// (x de la table -> x, y de la table -> z), l'axe Y est vertical.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { W, H, R, BAULK_X, D_RADIUS, CUSHION as J, RAIL, BALLS, SPOTS } from './constants.js';
import { CUSHIONS, POCKETS, predict } from './physics.js';
import { isBallOn } from './rules.js';

const DEG = Math.PI / 180;
const CUSHION_H = 36;
const WOOD_TOP = 48;
const WOOD_BOTTOM = -80;
const CAM_LIMITS = { minDist: 300, maxDist: 4000, minElev: 3 * DEG, maxElev: 85 * DEG };

const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Extrude un contour 2D (coordonnées de table) en volume vertical, de top jusqu'à bottom. */
function extrude(shape, top, bottom, material) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false, curveSegments: 24 });
  geo.rotateX(Math.PI / 2); // y du contour -> z du monde, épaisseur vers le bas
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = top;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Plan horizontal centré en (cx, cz) à la hauteur y. */
function flatPlane(w, h, material, cx, y, cz) {
  const geo = new THREE.PlaneGeometry(w, h);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(cx, y, cz);
  return mesh;
}

/** Arc de cercle échantillonné, dans le sens qui passe par l'angle "outward". */
function arcPoints(cx, cy, r, from, to, outward) {
  const a0 = Math.atan2(from.y - cy, from.x - cx);
  const a1 = Math.atan2(to.y - cy, to.x - cx);
  const TAU = Math.PI * 2;
  const ccw = (((a1 - a0) % TAU) + TAU) % TAU;
  const viaCcw = (((outward - a0) % TAU) + TAU) % TAU < ccw;
  const sweep = viaCcw ? ccw : ccw - TAU;
  const pts = [];
  for (let i = 1; i <= 24; i++) {
    const a = a0 + (sweep * i) / 24;
    pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  return pts;
}

function clothTexture() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = Math.round((2048 * H) / W);
  const ctx = c.getContext('2d');
  ctx.scale(c.width / W, c.height / H);
  const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, '#1f9450');
  g.addColorStop(1, '#14733b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(BAULK_X, 0);
  ctx.lineTo(BAULK_X, H);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(BAULK_X, H / 2, D_RADIUS, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (const s of Object.values(SPOTS)) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c110f');
    this.camera = new THREE.PerspectiveCamera(50, 1, 5, 30000);
    this.raycaster = new THREE.Raycaster();
    this.ballPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);

    // Réglages de caméra modifiables par le joueur.
    this.cam = { dist: 1100, elev: 14 * DEG };
    // Valeurs lissées pour des mouvements de caméra fluides.
    this.smooth = { yaw: 0, x: BAULK_X, z: H / 2, dist: this.cam.dist, elev: this.cam.elev };
    this.anchor = { x: BAULK_X, y: H / 2 };
    this.camPos = new THREE.Vector3(-1800, 1600, H / 2);
    this.camLook = new THREE.Vector3(W / 2, 0, H / 2);
    this.last = performance.now();

    this.buildLights();
    this.buildTable();
    this.buildCue();
    this.buildGuide();
    this.ballMeshes = [];
    this.ballGeo = new THREE.SphereGeometry(R, 32, 20);
    this.ringGeo = new THREE.RingGeometry(R + 5, R + 9, 40);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false });
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1410, 0.7));
    const sun = new THREE.DirectionalLight(0xfff6e8, 1.7);
    sun.position.set(W / 2 + 300, 3200, H / 2 + 700);
    sun.target.position.set(W / 2, 0, H / 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -2300, right: 2300, top: 2300, bottom: -2300, near: 500, far: 6000 });
    sun.shadow.bias = -0.0004;
    this.scene.add(sun, sun.target);
    // Lampes au-dessus de la table pour les reflets sur les billes.
    for (const fx of [0.2, 0.5, 0.8]) {
      const lamp = new THREE.PointLight(0xfff1d6, 0.5, 0, 0);
      lamp.position.set(W * fx, 1100, H / 2);
      this.scene.add(lamp);
    }
  }

  buildTable() {
    const s = this.scene;

    const floor = flatPlane(30000, 30000, new THREE.MeshStandardMaterial({ color: '#2a201a', roughness: 1 }), W / 2, -800, H / 2);
    floor.receiveShadow = true;
    s.add(floor);

    const bodyMat = new THREE.MeshStandardMaterial({ color: '#3a1b0a', roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(W + 2 * RAIL - 80, 720, H + 2 * RAIL - 80), bodyMat);
    body.position.set(W / 2, WOOD_BOTTOM - 360, H / 2);
    body.castShadow = body.receiveShadow = true;
    s.add(body);

    // Fond sombre (gorges des poches), puis tapis avec ses marques.
    s.add(flatPlane(W + 2 * J, H + 2 * J, new THREE.MeshBasicMaterial({ color: '#050505' }), W / 2, 0, H / 2));
    const cloth = flatPlane(W, H, new THREE.MeshStandardMaterial({ map: clothTexture(), roughness: 0.95 }), W / 2, 0.3, H / 2);
    cloth.receiveShadow = true;
    s.add(cloth);

    const pocketMat = new THREE.MeshBasicMaterial({ color: '#030303' });
    for (const p of POCKETS) {
      const geo = new THREE.CircleGeometry(p.draw, 40);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, pocketMat);
      m.position.set(p.x, 0.6, p.y);
      s.add(m);
    }

    const cushionMat = new THREE.MeshStandardMaterial({ color: '#0f6531', roughness: 0.9 });
    for (const poly of CUSHIONS) {
      const shape = new THREE.Shape(poly.map((p) => new THREE.Vector2(p.x, p.y)));
      s.add(extrude(shape, CUSHION_H, -5, cushionMat));
    }

    // Cadre en bois, découpé autour des poches.
    const o = RAIL, rr = 70;
    const outer = new THREE.Shape();
    outer.moveTo(-o + rr, -o);
    outer.lineTo(W + o - rr, -o);
    outer.quadraticCurveTo(W + o, -o, W + o, -o + rr);
    outer.lineTo(W + o, H + o - rr);
    outer.quadraticCurveTo(W + o, H + o, W + o - rr, H + o);
    outer.lineTo(-o + rr, H + o);
    outer.quadraticCurveTo(-o, H + o, -o, H + o - rr);
    outer.lineTo(-o, -o + rr);
    outer.quadraticCurveTo(-o, -o, -o + rr, -o);

    const [tl, tm, tr, bl, bm, br] = POCKETS;
    // Demi-corde d'un cercle de poche coupé par le bord intérieur du cadre (à J du tapis).
    const cut = (p, distToEdge) => Math.sqrt(p.draw * p.draw - distToEdge * distToEdge);
    const c1 = tl.x + cut(tl, J + tl.y); // coins : centre à (-20, -20)
    const m1 = cut(tm, J + tm.y);        // milieux : centre à 40 mm du bord
    const hole = [];
    const P = (x, y) => new THREE.Vector2(x, y);
    hole.push(P(c1, -J), P(W / 2 - m1, -J));
    hole.push(...arcPoints(tm.x, tm.y, tm.draw, P(W / 2 - m1, -J), P(W / 2 + m1, -J), -Math.PI / 2));
    hole.push(P(W - c1, -J));
    hole.push(...arcPoints(tr.x, tr.y, tr.draw, P(W - c1, -J), P(W + J, c1), -Math.PI / 4));
    hole.push(P(W + J, H - c1));
    hole.push(...arcPoints(br.x, br.y, br.draw, P(W + J, H - c1), P(W - c1, H + J), Math.PI / 4));
    hole.push(P(W / 2 + m1, H + J));
    hole.push(...arcPoints(bm.x, bm.y, bm.draw, P(W / 2 + m1, H + J), P(W / 2 - m1, H + J), Math.PI / 2));
    hole.push(P(c1, H + J));
    hole.push(...arcPoints(bl.x, bl.y, bl.draw, P(c1, H + J), P(-J, H - c1), (3 * Math.PI) / 4));
    hole.push(P(-J, c1));
    hole.push(...arcPoints(tl.x, tl.y, tl.draw, P(-J, c1), P(c1, -J), (-3 * Math.PI) / 4));
    hole.pop(); // le dernier point recoupe le premier
    outer.holes.push(new THREE.Path(hole));
    const woodMat = new THREE.MeshStandardMaterial({ color: '#5a2b10', roughness: 0.45, metalness: 0.05 });
    s.add(extrude(outer, WOOD_TOP, WOOD_BOTTOM, woodMat));
  }

  buildCue() {
    // La pointe est à l'origine, le corps s'étend vers -Z.
    const part = (rTip, rEnd, from, len, color) => {
      const geo = new THREE.CylinderGeometry(rTip, rEnd, len, 20);
      geo.translate(0, -from - len / 2, 0);
      geo.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
      m.castShadow = true;
      return m;
    };
    this.cue = new THREE.Group();
    this.cue.add(
      part(5.5, 5.5, 0, 8, '#3e74c4'),
      part(5.5, 5.8, 8, 22, '#f3ecd8'),
      part(5.8, 11, 30, 850, '#dcb57a'),
      part(11, 15, 880, 570, '#24110a'),
    );
    this.scene.add(this.cue);
  }

  buildGuide() {
    const line = (mat) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const l = new THREE.Line(geo, mat);
      l.frustumCulled = false;
      this.scene.add(l);
      return l;
    };
    this.aimLine = line(new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 18, gapSize: 14, transparent: true, opacity: 0.8 }));
    this.objLine = line(new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    this.cueLine = line(new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
    this.ghost = new THREE.Mesh(
      new THREE.SphereGeometry(R, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.scene.add(this.ghost);
  }

  setLine(l, ax, az, bx, bz) {
    const a = l.geometry.attributes.position;
    a.setXYZ(0, ax, 1.5, az);
    a.setXYZ(1, bx, 1.5, bz);
    a.needsUpdate = true;
    if (l.material.isLineDashedMaterial) l.computeLineDistances();
  }

  resize(availW, availH) {
    const w = Math.max(1, Math.floor(availW)), h = Math.max(1, Math.floor(availH));
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.gl.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Point de la table (mm) sous le pointeur, à la hauteur du centre des billes. */
  toTable(e) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const p = this.raycaster.ray.intersectPlane(this.ballPlane, new THREE.Vector3());
    return p ? { x: p.x, y: p.z } : { x: -1e4, y: -1e4 };
  }

  /** Hauteur de caméra : glisser verticalement. */
  orbit(dElev) {
    const c = this.cam;
    c.elev = Math.min(CAM_LIMITS.maxElev, Math.max(CAM_LIMITS.minElev, c.elev + dElev));
  }

  /** Distance de caméra : molette. */
  zoom(factor) {
    const c = this.cam;
    c.dist = Math.min(CAM_LIMITS.maxDist, Math.max(CAM_LIMITS.minDist, c.dist * factor));
  }

  syncBalls(balls) {
    while (this.ballMeshes.length < balls.length) {
      const mesh = new THREE.Mesh(this.ballGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }));
      mesh.castShadow = true;
      const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
      this.scene.add(mesh, ring);
      this.ballMeshes.push({ mesh, ring, kind: null });
    }
    this.ballMeshes.forEach((m, i) => {
      const b = balls[i];
      if (!b) { m.mesh.visible = m.ring.visible = false; return; }
      if (m.kind !== b.kind) {
        m.kind = b.kind;
        m.mesh.material.color.set(BALLS[b.kind].color);
      }
    });
  }

  draw(s) {
    const now = performance.now();
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    const { balls, cue, mode, aim } = s;

    // Billes
    this.syncBalls(balls);
    const highlight = mode === 'aiming' || mode === 'placing';
    balls.forEach((b, i) => {
      const { mesh, ring } = this.ballMeshes[i];
      mesh.visible = !b.potted;
      mesh.position.set(b.x, R, b.y);
      const invalid = b.kind === 'cue' && mode === 'placing' && !s.placingValid;
      mesh.material.transparent = invalid;
      mesh.material.opacity = invalid ? 0.45 : 1;
      mesh.material.emissive.set(invalid ? 0x661010 : 0x000000);
      ring.visible = !b.potted && highlight && isBallOn(b.kind, s.ballOn);
      ring.position.set(b.x, 1, b.y);
    });

    // Queue et ligne de visée
    const aiming = mode === 'aiming';
    this.cue.visible = this.aimLine.visible = this.ghost.visible = aiming;
    this.objLine.visible = this.cueLine.visible = false;
    if (aiming) {
      const dx = Math.cos(aim), dz = Math.sin(aim);
      const tip = R + 10 + s.power * 260;
      this.cue.position.set(cue.x - dx * tip, R + 4, cue.y - dz * tip);
      this.cue.rotation.set(6 * DEG, Math.PI / 2 - aim, 0, 'YXZ');

      const g = predict(balls, cue, aim);
      this.setLine(this.aimLine, cue.x + dx * R, cue.y + dz * R, g.x, g.y);
      this.ghost.position.set(g.x, R, g.y);
      if (g.ball) {
        const nx = (g.ball.x - g.x) / (2 * R), nz = (g.ball.y - g.y) / (2 * R);
        const dot = dx * nx + dz * nz;
        this.setLine(this.objLine, g.ball.x, g.ball.y, g.ball.x + nx * 450 * dot, g.ball.y + nz * 450 * dot);
        const tx = dx - dot * nx, tz = dz - dot * nz;
        this.setLine(this.cueLine, g.x, g.y, g.x + tx * 300, g.y + tz * 300);
        this.objLine.visible = this.cueLine.visible = true;
      }
      this.anchor = { x: cue.x, y: cue.y };
    }

    // Caméra
    const k = 1 - Math.exp(-dt * 12);
    const sm = this.smooth;
    sm.yaw += angleDiff(aim, sm.yaw) * k;
    sm.x += (this.anchor.x - sm.x) * k;
    sm.z += (this.anchor.y - sm.z) * k;
    sm.dist += (this.cam.dist - sm.dist) * k;
    sm.elev += (this.cam.elev - sm.elev) * k;

    let pos, look;
    if (mode === 'placing') {
      pos = new THREE.Vector3(BAULK_X - 1500, 1300, H / 2);
      look = new THREE.Vector3(BAULK_X + 200, 0, H / 2);
    } else {
      const dx = Math.cos(sm.yaw), dz = Math.sin(sm.yaw);
      const horiz = sm.dist * Math.cos(sm.elev);
      pos = new THREE.Vector3(sm.x - dx * horiz, Math.max(sm.dist * Math.sin(sm.elev), 70) + R, sm.z - dz * horiz);
      look = new THREE.Vector3(sm.x + dx * 300, 0, sm.z + dz * 300);
    }
    const k2 = 1 - Math.exp(-dt * 8);
    this.camPos.lerp(pos, k2);
    this.camLook.lerp(look, k2);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    this.gl.render(this.scene, this.camera);
  }
}
