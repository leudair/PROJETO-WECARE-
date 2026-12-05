// Pessoas do escritorio: roupa, cabelo, oculos e poses feitas por codigo
// (sentado digitando, tchauzinho, apontando para o telao).
import * as T from 'three';

const ID = new T.Quaternion();
const qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion(), qr = new T.Quaternion(), qt = new T.Quaternion();
const va = new T.Vector3(), vb = new T.Vector3(), vd = new T.Vector3();
const UP = new T.Vector3(0, 1, 0);

// Personagens do Rocketbox (3ds Max Biped): nomes dos ossos no padrao do Mixamo
const BIP = { Bip01_Pelvis: 'Hips', Bip01_Spine: 'Spine', Bip01_Spine1: 'Spine1', Bip01_Spine2: 'Spine2', Bip01_Neck: 'Neck',
  Bip01_Head: 'Head', Bip01_LEye: 'LeftEye', Bip01_REye: 'RightEye' };
for (const [s, side] of [['L', 'Left'], ['R', 'Right']]) {
  Object.assign(BIP, { [`Bip01_${s}_Clavicle`]: side + 'Shoulder', [`Bip01_${s}_UpperArm`]: side + 'Arm', [`Bip01_${s}_Forearm`]: side + 'ForeArm',
    [`Bip01_${s}_Hand`]: side + 'Hand', [`Bip01_${s}_Finger2`]: side + 'HandMiddle1', [`Bip01_${s}_Thigh`]: side + 'UpLeg',
    [`Bip01_${s}_Calf`]: side + 'Leg', [`Bip01_${s}_Foot`]: side + 'Foot', [`Bip01_${s}_Toe0`]: side + 'ToeBase' });
}

// nome do osso no padrao do Mixamo, sem prefixo
export const std = (n) => BIP[n] ?? n.replace(/^mixamorig:?/, '');

/* ---------------- roupa: troca as cores da textura ---------------- */

// suit: cor do terno/roupa colorida; shirt: cor da camisa (partes claras e sem cor)
export function recolor(map, { suit, shirt, yellow } = {}) {
  const im = map.image;
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(im, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height), px = d.data;
  for (let k = 0; k < px.length; k += 4) {
    const r = px[k], g = px[k + 1], b = px[k + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx ? (mx - mn) / mx : 0;
    const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    if (yellow) {
      // calca amarela da moca: troca por outra cor, mantendo o sombreado
      const isY = r > 150 && g > 120 && b < 110 && r - b > 90 ? 1 : 0;
      if (isY) {
        const v = lum / 205;
        px[k] = yellow[0] * v; px[k + 1] = yellow[1] * v; px[k + 2] = yellow[2] * v;
      }
      continue;
    }
    const t = Math.min(1, Math.max(0, (sat - 0.12) / 0.18));
    if (suit && t > 0) {
      const v = lum / 160;
      px[k] = r * (1 - t) + suit[0] * v * t;
      px[k + 1] = g * (1 - t) + suit[1] * v * t;
      px[k + 2] = b * (1 - t) + suit[2] * v * t;
    }
    if (shirt && t < 1 && lum > 150) {
      const s = (1 - t) * Math.min(1, (lum - 150) / 40);
      const v = lum / 235;
      px[k] = px[k] * (1 - s) + shirt[0] * v * s;
      px[k + 1] = px[k + 1] * (1 - s) + shirt[1] * v * s;
      px[k + 2] = px[k + 2] * (1 - s) + shirt[2] * v * s;
    }
  }
  ctx.putImageData(d, 0, 0);
  const out = new T.CanvasTexture(c);
  out.colorSpace = T.SRGBColorSpace; out.flipY = map.flipY; out.anisotropy = 4;
  return out;
}

/* ---------------- esqueleto e poses ---------------- */

export class Poser {
  // frame: o grupo que define a frente do personagem (+z) e a altura
  constructor(model, frame) {
    this.model = model; this.frame = frame;
    this.b = {};
    model.traverse((o) => {
      if (!o.isBone) return;
      this.b[std(o.name)] = o;
    });
    this.rest = [];
    for (const k in this.b) this.rest.push([this.b[k], this.b[k].quaternion.clone()]);
  }
  reset() {
    for (const [bone, q] of this.rest) bone.quaternion.copy(q);
    this.model.updateMatrixWorld(true);
  }
  // gira o osso para o filho ficar na direcao pedida (no referencial do personagem, ou do mundo)
  aim(name, child, dir, w = 1, world = false) {
    const bone = this.b[name], c = this.b[child];
    if (!bone || !c || w <= 0) return;
    va.setFromMatrixPosition(bone.matrixWorld);
    vb.setFromMatrixPosition(c.matrixWorld).sub(va).normalize();
    vd.set(dir[0] ?? dir.x, dir[1] ?? dir.y, dir[2] ?? dir.z).normalize();
    if (!world) vd.applyQuaternion(this.frame.getWorldQuaternion(qr));
    qa.setFromUnitVectors(vb, vd);
    if (w < 1) qa.slerpQuaternions(ID, qt.copy(qa), w);
    this.applyWorld(bone, qa);
  }
  // roda o osso no espaco do mundo
  applyWorld(bone, q) {
    bone.getWorldQuaternion(qb);
    bone.parent.getWorldQuaternion(qc);
    bone.quaternion.copy(qc.invert().multiply(qb.premultiply(q)));
    bone.updateMatrixWorld(true);
  }
  // inclina o osso para frente (+) ou para tras (-), em radianos
  tilt(name, angle, w = 1) {
    const bone = this.b[name];
    if (!bone || !angle) return;
    const f = va.set(0, 0, 1).applyQuaternion(this.frame.getWorldQuaternion(qr));
    qa.setFromAxisAngle(vb.set(f.z, 0, -f.x).normalize(), angle * w);
    this.applyWorld(bone, qa);
  }
  // vira a cabeca (pescoco e cabeca) para um ponto do mundo
  lookAt(target, w = 1) {
    const neck = this.b.Neck, head = this.b.Head;
    if (!neck || !head || w <= 0) return;
    const f = va.set(0, 0, 1).applyQuaternion(this.frame.getWorldQuaternion(qr));
    head.getWorldPosition(vb);
    vd.copy(target).sub(vb);
    const yaw = T.MathUtils.clamp(Math.atan2(vd.x, vd.z) - Math.atan2(f.x, f.z), -1.1, 1.1);
    const ny = ((yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const pitch = T.MathUtils.clamp(Math.atan2(vd.y, Math.hypot(vd.x, vd.z)), -0.5, 0.4);
    const side = vb.set(f.z, 0, -f.x).normalize(); // eixo lateral: angulo + inclina para frente
    qa.setFromAxisAngle(UP, ny * 0.45 * w); this.applyWorld(neck, qa);
    qa.setFromAxisAngle(UP, ny * 0.55 * w);
    qb.setFromAxisAngle(side, -pitch * 0.8 * w);
    this.applyWorld(head, qa.multiply(qb));
  }
}

// Sentado na cadeira, digitando. t = tempo em segundos
export function poseSeated(p, t, look = 0.25) {
  p.reset();
  p.aim('Spine', 'Spine1', [0, 1, 0.1]);
  p.aim('Spine2', 'Neck', [0, 1, 0.16]);
  for (const s of [1, -1]) {
    const side = s > 0 ? 'Left' : 'Right';
    p.aim(side + 'UpLeg', side + 'Leg', [s * 0.14, -0.1, 1]);
    p.aim(side + 'Leg', side + 'Foot', [s * 0.03, -1, 0.14]);
    p.aim(side + 'Foot', side + 'ToeBase', [0, -0.35, 1]);
    p.aim(side + 'Arm', side + 'ForeArm', [s * 0.3, -0.82, 0.36]);
    const tap = Math.sin(t * 11 + s * 1.7) * 0.05 + Math.sin(t * 17 + s) * 0.03;
    p.aim(side + 'ForeArm', side + 'Hand', [-s * 0.34, -0.1 + tap, 1]);
    p.aim(side + 'Hand', side + 'HandMiddle1', [-s * 0.1, -0.3 + tap, 1]);
  }
  p.tilt('Head', look);
}

// Em pe, de bracos soltos (para quem nao tem animacao)
export function poseStanding(p) {
  p.reset();
  for (const s of [1, -1]) {
    const side = s > 0 ? 'Left' : 'Right';
    p.aim(side + 'Arm', side + 'ForeArm', [s * 0.14, -1, 0.02]);
    p.aim(side + 'ForeArm', side + 'Hand', [s * 0.05, -1, 0.12]);
  }
}

// Tchauzinho com a mao direita (por cima da pose atual). w = 0..1
export function wave(p, t, w) {
  if (w <= 0) return;
  const sw = Math.sin(t * 9) * 0.38;
  p.aim('RightShoulder', 'RightArm', [-1, 0.25, 0], w * 0.6);
  p.aim('RightArm', 'RightForeArm', [-0.7, 0.42, 0.32], w);
  p.aim('RightForeArm', 'RightHand', [-0.18 + sw, 1, 0.2], w);
  p.aim('RightHand', 'RightHandMiddle1', [-0.15 + sw * 1.2, 1, 0.3], w);
}

// Aponta para um ponto do mundo com a mao do lado do alvo. w = 0..1
export function point(p, target, w) {
  if (w <= 0) return;
  const f = va.set(0, 0, 1).applyQuaternion(p.frame.getWorldQuaternion(qr));
  p.frame.getWorldPosition(vb);
  const right = vd.set(-f.z, 0, f.x);
  const side = (target.x - vb.x) * right.x + (target.z - vb.z) * right.z > 0 ? 'Right' : 'Left';
  const sh = p.b[side + 'Arm'];
  if (!sh) return;
  sh.getWorldPosition(va);
  const dir = vd.copy(target).sub(va).normalize();
  const d = [dir.x, dir.y, dir.z];
  p.aim(side + 'Arm', side + 'ForeArm', [d[0], d[1] - 0.1, d[2]], w, true);
  p.aim(side + 'ForeArm', side + 'Hand', [d[0], d[1] + 0.06, d[2]], w, true);
  p.aim(side + 'Hand', side + 'HandMiddle1', [d[0], d[1] + 0.04, d[2]], w, true);
}

/* ---------------- medidas da cabeca, cabelo e oculos ---------------- */

// Precisa do personagem em pe, na pose de descanso, sem rotacao
export function measureHead(model, poser, skip = /Eye|Teeth|Beard/) {
  model.updateMatrixWorld(true);
  const head = poser.b.Head.getWorldPosition(new T.Vector3());
  const top = poser.b.HeadTop_End ? poser.b.HeadTop_End.getWorldPosition(new T.Vector3()) : head.clone().setY(head.y + 0.25);
  let eyeY;
  if (poser.b.LeftEye) eyeY = poser.b.LeftEye.getWorldPosition(new T.Vector3()).y;
  else eyeY = head.y + (top.y - head.y) * 0.47;
  const box = new T.Box3();
  let front = -1e9;
  const v = new T.Vector3();
  model.traverse((o) => {
    if (!o.isSkinnedMesh || skip.test(o.name) || skip.test(o.material?.name ?? '')) return;
    const pos = o.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      o.getVertexPosition(k, v).applyMatrix4(o.matrixWorld);
      if (v.y > eyeY - 0.05 && v.y < top.y + 0.05 && Math.abs(v.x) < 0.13) box.expandByPoint(v);
      if (Math.abs(v.y - eyeY) < 0.012 && Math.abs(v.x) < 0.012 && v.z > front) front = v.z;
    }
  });
  if (!poser.b.HeadTop_End) top.y = box.max.y;
  return { head, top, eyeY, box, front };
}

export function makeHair(m, color = 0x17110e) {
  const g = new T.Group();
  const mat = new T.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.05 });
  const size = m.box.getSize(new T.Vector3()), c = m.box.getCenter(new T.Vector3());
  const cap = new T.Mesh(new T.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, 1.32), mat);
  cap.scale.set(size.x * 0.5 * 1.04, (m.top.y - m.eyeY) * 0.98, size.z * 0.5 * 1.08);
  cap.rotation.x = -0.32;
  cap.position.set(c.x, m.eyeY + 0.005, c.z - 0.004);
  // topete curto na frente
  const quiff = new T.Mesh(new T.SphereGeometry(1, 24, 12), mat);
  quiff.scale.set(size.x * 0.34, 0.026, size.z * 0.2);
  quiff.position.set(c.x + 0.008, m.top.y - 0.022, c.z + size.z * 0.24);
  quiff.rotation.set(-0.35, 0, -0.08);
  g.add(cap, quiff);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function ringShape(w, h, r, th) {
  const rect = (W, H, R) => {
    const s = new T.Shape();
    s.moveTo(-W / 2 + R, -H / 2); s.lineTo(W / 2 - R, -H / 2); s.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + R);
    s.lineTo(W / 2, H / 2 - R); s.quadraticCurveTo(W / 2, H / 2, W / 2 - R, H / 2);
    s.lineTo(-W / 2 + R, H / 2); s.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - R);
    s.lineTo(-W / 2, -H / 2 + R); s.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + R, -H / 2);
    return s;
  };
  const outer = rect(w, h, r);
  outer.holes.push(rect(w - th * 2, h - th * 2, Math.max(0.002, r - th)));
  return [outer, rect(w - th * 2, h - th * 2, Math.max(0.002, r - th))];
}

// Oculos: thick = armacao grossa (estilo nerd)
export function makeGlasses(m, { thick = false, color = 0x15171c } = {}) {
  const g = new T.Group();
  const halfW = m.box.getSize(new T.Vector3()).x / 2;
  const lw = thick ? 0.054 : 0.05, lh = thick ? 0.04 : 0.033, th = thick ? 0.0065 : 0.0028;
  const gap = 0.016;
  const frame = new T.MeshStandardMaterial({ color, roughness: thick ? 0.45 : 0.3, metalness: thick ? 0.1 : 0.75 });
  const lens = new T.MeshPhysicalMaterial({ color: 0xdde8f0, roughness: 0.05, transparent: true, opacity: 0.14, depthWrite: false });
  const [ring, inner] = ringShape(lw, lh, thick ? 0.012 : 0.01, th);
  const rg = new T.ExtrudeGeometry(ring, { depth: thick ? 0.005 : 0.0025, bevelEnabled: false, curveSegments: 6 });
  const lg = new T.ShapeGeometry(inner, 6);
  for (const s of [1, -1]) {
    const x = s * (gap / 2 + lw / 2);
    const r = new T.Mesh(rg, frame); r.position.set(x, 0, 0); r.rotation.y = s * 0.12;
    const l = new T.Mesh(lg, lens); l.position.set(x, 0, 0.001); l.rotation.y = s * 0.12;
    // haste ate a orelha, abrindo um pouco para tras
    const len = Math.min(0.11, Math.max(0.07, m.front - m.box.getCenter(new T.Vector3()).z));
    const temple = new T.Mesh(new T.BoxGeometry(th * 0.9, th * (thick ? 1.4 : 1.2), len), frame);
    const open = 0.12;
    temple.rotation.y = -s * open;
    temple.position.set(s * (gap / 2 + lw - 0.002 + Math.sin(open) * len / 2), lh * 0.22, -len / 2 - 0.004);
    g.add(r, l, temple);
  }
  const bridge = new T.Mesh(new T.BoxGeometry(gap + 0.004, th * 0.9, th * 0.9), frame);
  bridge.position.set(0, lh * 0.22, 0.001);
  g.add(bridge);
  g.position.set(0, m.eyeY - 0.002, m.front - 0.006);
  return g;
}
