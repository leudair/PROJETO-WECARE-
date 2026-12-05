// Escritorio 3D da WeCare: recepcao, corredor e uma sala por servico.
// Um personagem anda ate a porta de cada setor, a porta de vidro abre
// sozinha e ele entra. Mesma interface da galeria antiga (makeGallery),
// para o controlador (wecare.js) continuar igual.
import * as T from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import * as SkeletonUtils from '../vendor/utils/SkeletonUtils.js';
import { collection } from './collection.js';
import { createModel, disposeModel } from './models.js';
import { Poser, poseSeated, wave, point, measureHead, makeGlasses, std } from './pessoas.js';

const file = (name) => window.__EXPO_FILES?.[name] ?? '/images/b/' + name;
const compact = () => matchMedia('(max-width: 700px)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const V = (x, y, z) => new T.Vector3(x, y, z);

// Medidas (metros)
const CW = 1.8;          // meia largura do corredor
const H = 3.1;           // pe direito
const DOOR_W = 1.3, DOOR_H = 2.45;
const ROOM_D = 5.4, ROOM_L = 7.2;
const depthOf = (i) => (i === 5 ? 7.8 : ROOM_D); // a sala de vendas e maior
const END_Z = -28.4;
const doorZ = (i) => -4 - i * 4;
const sideOf = (i) => (i % 2 === 0 ? 1 : -1);
// Coordenadas dentro da sala: u = quanto entra na sala, w = ao longo do corredor
// as salas da direita sao a da esquerda girada 180 graus: todas ficam iguais vistas de dentro
const roomPoint = (i, u, y, w) => V(sideOf(i) * (CW + u), y, doorZ(i) - sideOf(i) * w);
// Coordenadas locais da sala (x = profundidade, z = lateral; +z fica a direita de quem entra)
const roomLocal = (i, x, y, z) => roomPoint(i, x, y, -z);

// Nomes das placas das portas
const PLACAS = {
  pt: ['Engajamento', 'Tráfego pago', 'Sites e aplicativos', 'Agente de atendimento no WhatsApp', 'Sistema financeiro', 'Sala de vendas'],
  en: ['Engagement', 'Paid traffic', 'Websites and apps', 'WhatsApp service agent', 'Financial system', 'Sales room'],
  es: ['Interacción', 'Tráfico pago', 'Sitios y aplicaciones', 'Agente de atención en WhatsApp', 'Sistema financiero', 'Sala de ventas'],
};

// Quem trabalha em cada sala (arquivos em /images/b/)
const EQUIPE = [
  [{ f: 'equipe-f4.glb' }],
  [{ f: 'equipe-m3.glb' }],
  [{ f: 'equipe-f2.glb' }],
  [{ f: 'equipe-f1.glb' }],
  [{ f: 'equipe-m2.glb', glasses: { thick: true } }],
  [{ f: 'equipe-f3.glb' }, { f: 'equipe-m4.glb' }, { f: 'equipe-f1.glb' }, { f: 'equipe-m3.glb' }, { f: 'equipe-f4.glb' }, { f: 'equipe-m2.glb' },
    { f: 'equipe-f2.glb' }, { f: 'equipe-m3.glb' }, { f: 'equipe-f3.glb' }],
];

// Disposicao de cada sala, em coordenadas locais
function layoutFor(i) {
  if (i === 5) {
    // sala de vendas: duas fileiras de mesas viradas para a porta
    const seats = [];
    for (const x of [3.0, 4.45, 5.9]) for (const z of [-2.55, -0.85, 0.85]) seats.push({ x, z, face: -Math.PI / 2 });
    return { screen: { x: 7.76, y: 2.0, z: -0.85, w: 3.6 }, hero: { x: 5.0, z: 2.35 }, seats, ped: { x: 6.9, z: 2.75 },
      plant: { x: 7.35, z: 3.15 }, pend: [] };
  }
  return { screen: { x: 5.36, y: 1.95, z: 0.5, w: 3.0 }, hero: { x: 3.95, z: -1.45 },
    seats: [{ x: 3.55, z: 2.55, face: Math.atan2(-1, -0.55) }], ped: { x: 3.0, z: 0.75 }, plant: { x: 5.0, z: -3.1 }, pend: [[3.2, 2.25]] };
}

const TXT = {
  pt: { alcance: 'Alcance', seg: 'Seguidores', eng: 'Engajamento', camp: 'Campanhas', cliques: 'Cliques', conv: 'Clientes',
    marca: 'Sua marca', botao: 'Fale com a gente', app: 'Seu app', c1: 'Olá! Queria saber sobre os serviços.',
    a1: 'Oi! Claro, já te explico tudo.', c2: 'Vocês atendem fora do Brasil?', a2: 'Sim, atendemos em vários países.',
    ent: 'Entradas', sai: 'Saídas', saldo: 'Saldo', painel: 'Painel', online: 'online', ia: 'Assistente WeCare',
    hoje: 'Hoje', msg: 'Mensagem', tagIA: 'Agente de IA', zap1: 'Atendimento no', zap2: 'WhatsApp com IA', zap3: 'Responde seus clientes a qualquer hora.',
    fin: 'Painel financeiro', mes: 'Novembro', rec: 'Receitas', desp: 'Despesas', lucro: 'Lucro', caixa: 'Em caixa', moeda: 'R$ ', sep: '.',
    cats: ['Equipe', 'Marketing', 'Sistemas', 'Outros'], ult: 'Últimas movimentações', tx: ['Venda de plano', 'Anúncios', 'Venda de plano', 'Ferramentas'],
    meses: ['Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov'], agente: 'Agente financeiro: 2 contas vencem esta semana.', exemplo: 'Valores de exemplo',
    equipe: 'Equipe WeCare', vendas: 'Sala de vendas' },
  en: { alcance: 'Reach', seg: 'Followers', eng: 'Engagement', camp: 'Campaigns', cliques: 'Clicks', conv: 'Customers',
    marca: 'Your brand', botao: 'Talk to us', app: 'Your app', c1: 'Hi! I would like to know about your services.',
    a1: 'Hi! Sure, I will explain everything.', c2: 'Do you work outside Brazil?', a2: 'Yes, we serve clients in many countries.',
    ent: 'Income', sai: 'Expenses', saldo: 'Balance', painel: 'Dashboard', online: 'online', ia: 'WeCare Assistant',
    hoje: 'Today', msg: 'Message', tagIA: 'AI agent', zap1: 'Customer service', zap2: 'on WhatsApp with AI', zap3: 'Answers your customers at any time.',
    fin: 'Finance dashboard', mes: 'November', rec: 'Revenue', desp: 'Expenses', lucro: 'Profit', caixa: 'Cash', moeda: '$', sep: ',',
    cats: ['Team', 'Marketing', 'Software', 'Other'], ult: 'Recent transactions', tx: ['Plan sale', 'Ads', 'Plan sale', 'Tools'],
    meses: ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'], agente: 'Finance agent: 2 bills are due this week.', exemplo: 'Sample values',
    equipe: 'WeCare team', vendas: 'Sales room' },
  es: { alcance: 'Alcance', seg: 'Seguidores', eng: 'Interacción', camp: 'Campañas', cliques: 'Clics', conv: 'Clientes',
    marca: 'Tu marca', botao: 'Habla con nosotros', app: 'Tu app', c1: '¡Hola! Quiero saber sobre los servicios.',
    a1: '¡Hola! Claro, te explico todo.', c2: '¿Atienden fuera de Brasil?', a2: 'Sí, atendemos en varios países.',
    ent: 'Ingresos', sai: 'Gastos', saldo: 'Saldo', painel: 'Panel', online: 'en línea', ia: 'Asistente WeCare',
    hoje: 'Hoy', msg: 'Mensaje', tagIA: 'Agente de IA', zap1: 'Atención en', zap2: 'WhatsApp con IA', zap3: 'Responde a tus clientes a cualquier hora.',
    fin: 'Panel financiero', mes: 'Noviembre', rec: 'Ingresos', desp: 'Gastos', lucro: 'Ganancia', caixa: 'En caja', moeda: '$', sep: ',',
    cats: ['Equipo', 'Marketing', 'Sistemas', 'Otros'], ult: 'Últimos movimientos', tx: ['Venta de plan', 'Anuncios', 'Venta de plan', 'Herramientas'],
    meses: ['Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov'], agente: 'Agente financiero: 2 cuentas vencen esta semana.', exemplo: 'Valores de ejemplo',
    equipe: 'Equipo WeCare', vendas: 'Sala de ventas' },
};

/* ---------------- texturas desenhadas ---------------- */

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}
function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function tex(c, renderer, repeat) {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

function woodCanvas(seed = 7, size = 1024, planks = 6, light = 1) {
  const [c, ctx] = canvas(size, size);
  const R = rand(seed);
  const pw = size / planks;
  for (let p = 0; p < planks; p++) {
    let y = -R() * size;
    while (y < size) {
      const len = size * (0.35 + R() * 0.5);
      const hue = 24 + R() * 7, sat = 34 + R() * 12, lum = (30 + R() * 11) * light;
      ctx.fillStyle = `hsl(${hue} ${sat}% ${lum}%)`;
      ctx.fillRect(p * pw, y, pw, len);
      // veios
      for (let g = 0; g < 26; g++) {
        const gx = p * pw + R() * pw, amp = 2 + R() * 5, ph = R() * 6;
        ctx.strokeStyle = `hsla(${hue - 4} ${sat + 8}% ${lum - 8 - R() * 8}% / ${0.18 + R() * 0.3})`;
        ctx.lineWidth = 0.6 + R() * 1.6;
        ctx.beginPath();
        for (let k = 0; k <= 24; k++) {
          const yy = y + (len * k) / 24;
          const xx = gx + Math.sin(k * 0.45 + ph) * amp;
          k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
        }
        ctx.stroke();
      }
      // brilho suave no centro da tabua
      const gr = ctx.createLinearGradient(p * pw, 0, (p + 1) * pw, 0);
      gr.addColorStop(0, 'rgba(0,0,0,.16)'); gr.addColorStop(0.5, 'rgba(255,225,190,.05)'); gr.addColorStop(1, 'rgba(0,0,0,.16)');
      ctx.fillStyle = gr; ctx.fillRect(p * pw, y, pw, len);
      ctx.fillStyle = 'rgba(12,7,4,.75)';
      ctx.fillRect(p * pw, y, pw, 2);
      y += len;
    }
    ctx.fillStyle = 'rgba(12,7,4,.8)';
    ctx.fillRect(p * pw, 0, 2, size);
  }
  return c;
}

function plasterCanvas(base, seed = 3) {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  const R = rand(seed);
  for (let i = 0; i < 2600; i++) {
    const a = R() * 0.05;
    ctx.fillStyle = R() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.4})`;
    ctx.fillRect(R() * 256, R() * 256, 1 + R() * 3, 1 + R() * 3);
  }
  return c;
}

function glowCanvas(color, inner = 0.0) {
  const [c, ctx] = canvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 256 * inner, 128, 128, 128);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  return c;
}

function fitText(ctx, text, weight, max, width) {
  let size = max;
  do { ctx.font = `${weight} ${size}px Sora, sans-serif`; size -= 2; } while (ctx.measureText(text).width > width && size > 10);
  return size + 2;
}

function signCanvas(num, name) {
  const [c, ctx] = canvas(1024, 300);
  const g = ctx.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, '#1a1c20'); g.addColorStop(1, '#0d0e11');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 300);
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, 1020, 296);
  ctx.textBaseline = 'middle';
  ctx.font = '700 40px Sora, sans-serif';
  const one = fitText(ctx, name, 700, 92, 860);
  let lines = [name];
  if (one < 70 && name.includes(' ')) {
    // nome comprido: quebra em duas linhas, no espaco mais perto do meio
    const words = name.split(' ');
    let best = 1, diff = 1e9;
    for (let k = 1; k < words.length; k++) {
      const d = Math.abs(words.slice(0, k).join(' ').length - words.slice(k).join(' ').length);
      if (d < diff) { diff = d; best = k; }
    }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  const two = lines.length > 1;
  ctx.fillStyle = '#d4112e'; ctx.fillRect(56, two ? 52 : 96, 8, two ? 196 : 108);
  ctx.font = `700 ${two ? 34 : 46}px Sora, sans-serif`; ctx.fillStyle = '#ff3b55';
  ctx.fillText(num, 96, two ? 72 : 104);
  ctx.fillStyle = '#ffffff';
  if (two) {
    const size = Math.min(...lines.map((l) => fitText(ctx, l, 700, 74, 860)));
    ctx.font = `700 ${size}px Sora, sans-serif`;
    ctx.fillText(lines[0], 96, 148); ctx.fillText(lines[1], 96, 228);
  } else {
    fitText(ctx, name, 700, 92, 860);
    ctx.fillText(name, 96, 196);
  }
  return c;
}

function screenBase(ctx, w, h, title) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#15171c'); g.addColorStop(1, '#0b0c10');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (title) {
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '700 34px Sora, sans-serif'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(title, 48, 70);
    ctx.fillStyle = '#d4112e'; rr(ctx, w - 170, 40, 122, 40, 20); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 20px Sora, sans-serif'; ctx.fillText('WeCare', w - 150, 67);
  }
}
function curve(ctx, x, y, w, h, pts, color, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => { const px = x + (w * i) / (pts.length - 1), py = y + h - h * p; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
  if (fill) {
    ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, fill); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fill();
  }
}
function card(ctx, x, y, w, h, label, pts, accent = '#ff3b55') {
  ctx.fillStyle = 'rgba(255,255,255,.05)'; rr(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.font = '600 24px Sora, sans-serif'; ctx.fillText(label, x + 24, y + 44);
  ctx.fillStyle = accent; ctx.font = '700 30px Sora, sans-serif'; ctx.fillText('↑', x + w - 46, y + 46);
  curve(ctx, x + 22, y + 66, w - 44, h - 90, pts, accent, 'rgba(212,17,46,.35)');
}
function bars(ctx, x, y, w, h, vals, color) {
  const bw = w / vals.length;
  vals.forEach((v, i) => {
    const g = ctx.createLinearGradient(0, y + h - h * v, 0, y + h);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(212,17,46,.15)');
    ctx.fillStyle = g; rr(ctx, x + i * bw + bw * 0.18, y + h - h * v, bw * 0.64, h * v, 6); ctx.fill();
  });
}


// Tela do WhatsApp: painel verde a esquerda e conversa com o agente de IA
function zapIcon(ctx, cx, cy, r) {
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx - r * 0.72, cy + r * 0.55); ctx.lineTo(cx - r * 0.95, cy + r * 1.0); ctx.lineTo(cx - r * 0.35, cy + r * 0.86); ctx.fill();
  ctx.fillStyle = '#25d366';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.translate(cx, cy); ctx.rotate(-0.75);
  rr(ctx, -r * 0.42, -r * 0.12, r * 0.84, r * 0.24, r * 0.12); ctx.fill();
  rr(ctx, -r * 0.48, -r * 0.32, r * 0.26, r * 0.44, r * 0.1); ctx.fill();
  rr(ctx, r * 0.22, -r * 0.32, r * 0.26, r * 0.44, r * 0.1); ctx.fill();
  ctx.restore();
}
function drawZap(ctx, w, h, L) {
  ctx.textBaseline = 'alphabetic';
  // painel verde
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#25d366'); g.addColorStop(1, '#128c4a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 400, h);
  zapIcon(ctx, 200, 150, 74);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.font = '800 36px Sora, sans-serif';
  ctx.fillText(L.zap1, 200, 300, 360); ctx.fillText(L.zap2, 200, 344, 360);
  ctx.font = '500 21px Sora, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.92)';
  wrapText(ctx, L.zap3, 200, 398, 320, 28);
  ctx.textAlign = 'left';
  // conversa
  const x0 = 400;
  ctx.fillStyle = '#efeae2'; ctx.fillRect(x0, 0, w - x0, h);
  const R = rand(4);
  ctx.fillStyle = 'rgba(120,110,90,.07)';
  for (let k = 0; k < 120; k++) { ctx.beginPath(); ctx.arc(x0 + R() * (w - x0), 90 + R() * (h - 90), 3 + R() * 6, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#008069'; ctx.fillRect(x0, 0, w - x0, 88);
  ctx.fillStyle = '#d4112e'; ctx.beginPath(); ctx.arc(x0 + 52, 44, 27, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '800 24px Sora, sans-serif'; ctx.fillText('W', x0 + 40, 53);
  ctx.font = '700 25px Sora, sans-serif'; ctx.fillText(L.ia, x0 + 94, 40);
  ctx.font = '500 18px Sora, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText(L.online, x0 + 94, 66);
  ctx.fillStyle = '#fff';
  rr(ctx, w - 128, 32, 30, 22, 5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w - 98, 43); ctx.lineTo(w - 86, 35); ctx.lineTo(w - 86, 51); ctx.fill();
  ctx.beginPath(); ctx.arc(w - 52, 43, 11, 0, 7); ctx.fill();
  // dia
  ctx.font = '600 17px Sora, sans-serif';
  const dw = ctx.measureText(L.hoje).width + 30;
  ctx.fillStyle = '#fff'; rr(ctx, x0 + (w - x0 - dw) / 2, 104, dw, 30, 9); ctx.fill();
  ctx.fillStyle = '#54656f'; ctx.fillText(L.hoje, x0 + (w - x0 - dw) / 2 + 15, 125);
  const msgs = [[0, L.c1, '09:41'], [1, L.a1, '09:41'], [0, L.c2, '09:42'], [1, L.a2, '09:42']];
  let y = 150;
  for (const [me, m, t] of msgs) {
    ctx.font = '500 21px Sora, sans-serif';
    const tw = Math.min(ctx.measureText(m).width, 430);
    const bw = tw + 104, bh = me ? 78 : 56;
    const bx = me ? w - bw - 26 : x0 + 26;
    ctx.fillStyle = 'rgba(0,0,0,.08)'; rr(ctx, bx, y + 2, bw, bh, 12); ctx.fill();
    ctx.fillStyle = me ? '#d9fdd3' : '#ffffff'; rr(ctx, bx, y, bw, bh, 12); ctx.fill();
    let ty = y + 36;
    if (me) {
      ctx.fillStyle = '#008069'; ctx.font = '700 15px Sora, sans-serif'; ctx.fillText(L.tagIA, bx + 16, y + 24);
      ty = y + 58;
    }
    ctx.fillStyle = '#111b21'; ctx.font = '500 21px Sora, sans-serif'; ctx.fillText(m, bx + 16, ty, 430);
    ctx.fillStyle = '#667781'; ctx.font = '500 14px Sora, sans-serif'; ctx.fillText(t, bx + bw - (me ? 78 : 56), y + bh - 10);
    if (me) { ctx.fillStyle = '#53bdeb'; ctx.font = '700 17px Sora, sans-serif'; ctx.fillText('✓✓', bx + bw - 34, y + bh - 9); }
    y += bh + 14;
  }
  // campo de mensagem
  ctx.fillStyle = '#f0f2f5'; ctx.fillRect(x0, h - 70, w - x0, 70);
  ctx.fillStyle = '#fff'; rr(ctx, x0 + 20, h - 56, w - x0 - 110, 42, 21); ctx.fill();
  ctx.fillStyle = '#8696a0'; ctx.font = '500 18px Sora, sans-serif'; ctx.fillText(L.msg, x0 + 44, h - 28);
  ctx.fillStyle = '#00a884'; ctx.beginPath(); ctx.arc(w - 46, h - 35, 23, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; rr(ctx, w - 52, h - 50, 12, 20, 6); ctx.fill(); ctx.fillRect(w - 47, h - 28, 2, 7);
}
function wrapText(ctx, text, x, y, max, lh) {
  const words = text.split(' ');
  let line = '';
  for (const wd of words) {
    const t = line ? line + ' ' + wd : wd;
    if (ctx.measureText(t).width > max && line) { ctx.fillText(line, x, y); y += lh; line = wd; } else line = t;
  }
  if (line) ctx.fillText(line, x, y);
}
function money(L, v) {
  const n = Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, L.sep);
  return L.moeda + n;
}
// Painel financeiro com valores de exemplo
function drawFinance(ctx, w, h, L) {
  ctx.textBaseline = 'alphabetic';
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#111318'); g.addColorStop(1, '#0a0b0e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff'; ctx.font = '800 30px Sora, sans-serif'; ctx.fillText(L.fin, 36, 54);
  ctx.font = '600 16px Sora, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillText(L.exemplo, 38, 78);
  ctx.fillStyle = 'rgba(255,255,255,.08)'; rr(ctx, w - 200, 26, 164, 40, 20); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '600 18px Sora, sans-serif'; ctx.fillText(L.mes, w - 178, 53);
  const big = L.moeda === 'R$ ' ? 1 : 0.2;
  const kpis = [[L.rec, 48250 * big, '#3ddc97', '+12%'], [L.desp, 21870 * big, '#ff5c73', '-4%'], [L.lucro, 26380 * big, '#e2b85c', '+18%'], [L.caixa, 112940 * big, '#7fb4ff', '']];
  const kw = (w - 72 - 3 * 16) / 4;
  kpis.forEach(([lb, v, col, d], k) => {
    const x = 36 + k * (kw + 16), y = 98;
    ctx.fillStyle = 'rgba(255,255,255,.055)'; rr(ctx, x, y, kw, 108, 16); ctx.fill();
    ctx.fillStyle = col; rr(ctx, x, y, 6, 108, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.font = '600 17px Sora, sans-serif'; ctx.fillText(lb, x + 22, y + 34);
    ctx.fillStyle = '#fff'; ctx.font = '800 29px Sora, sans-serif'; ctx.fillText(money(L, v), x + 22, y + 74, kw - 36);
    if (d) { ctx.fillStyle = col; ctx.font = '700 15px Sora, sans-serif'; ctx.fillText(d, x + 22, y + 98); }
  });
  // grafico de area
  const cx = 36, cy = 226, cw = 560, ch = 200;
  ctx.fillStyle = 'rgba(255,255,255,.04)'; rr(ctx, cx, cy, cw, 274, 16); ctx.fill();
  const gx = cx + 24, gy = cy + 22, gw = cw - 48, gh = ch - 20;
  ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1;
  for (let k = 0; k <= 4; k++) { ctx.beginPath(); ctx.moveTo(gx, gy + (gh * k) / 4); ctx.lineTo(gx + gw, gy + (gh * k) / 4); ctx.stroke(); }
  const inc = [0.42, 0.5, 0.47, 0.6, 0.7, 0.86], exp = [0.3, 0.33, 0.31, 0.35, 0.34, 0.37];
  const line = (vals, col, fill) => {
    const pt = (k) => [gx + (gw * k) / (vals.length - 1), gy + gh - gh * vals[k]];
    ctx.beginPath();
    vals.forEach((_, k) => {
      const [x, y] = pt(k);
      if (!k) ctx.moveTo(x, y); else { const [px, py] = pt(k - 1); const mx = (px + x) / 2; ctx.bezierCurveTo(mx, py, mx, y, x, y); }
    });
    ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.stroke();
    if (fill) {
      ctx.lineTo(gx + gw, gy + gh); ctx.lineTo(gx, gy + gh); ctx.closePath();
      const fg = ctx.createLinearGradient(0, gy, 0, gy + gh); fg.addColorStop(0, fill); fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg; ctx.fill();
    }
    const [lx, ly] = pt(vals.length - 1);
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(lx, ly, 7, 0, 7); ctx.fill();
  };
  line(exp, '#ff5c73', 'rgba(255,92,115,.16)');
  line(inc, '#3ddc97', 'rgba(61,220,151,.28)');
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = '600 15px Sora, sans-serif';
  L.meses.forEach((m, k) => ctx.fillText(m, gx + (gw * k) / 5 - 12, gy + gh + 26));
  [[L.rec, '#3ddc97'], [L.desp, '#ff5c73']].forEach(([lb, col], k) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(gx + 6 + k * 150, gy + gh + 50, 6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText(lb, gx + 20 + k * 150, gy + gh + 55);
  });
  // rosca de categorias
  const dx = 614, dw = w - dx - 36;
  ctx.fillStyle = 'rgba(255,255,255,.04)'; rr(ctx, dx, cy, dw, 150, 16); ctx.fill();
  const parts = [0.42, 0.26, 0.2, 0.12], cols = ['#e2b85c', '#ff5c73', '#7fb4ff', '#9aa3ad'];
  let a0 = -Math.PI / 2;
  parts.forEach((pp, k) => {
    ctx.beginPath(); ctx.arc(dx + 80, cy + 75, 48, a0, a0 + pp * Math.PI * 2 - 0.04);
    ctx.strokeStyle = cols[k]; ctx.lineWidth = 22; ctx.stroke(); a0 += pp * Math.PI * 2;
  });
  ctx.font = '600 16px Sora, sans-serif';
  L.cats.forEach((lb, k) => {
    ctx.fillStyle = cols[k]; rr(ctx, dx + 160, cy + 22 + k * 30, 14, 14, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.fillText(lb, dx + 184, cy + 35 + k * 30);
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillText(Math.round(parts[k] * 100) + '%', dx + dw - 58, cy + 35 + k * 30);
  });
  // movimentacoes
  const ty = cy + 166;
  ctx.fillStyle = 'rgba(255,255,255,.04)'; rr(ctx, dx, ty, dw, h - ty - 24, 16); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.font = '700 16px Sora, sans-serif'; ctx.fillText(L.ult, dx + 20, ty + 28);
  const vals = [1497, -620, 997, -180].map((v) => v * big);
  L.tx.slice(0, 3).forEach((lb, k) => {
    const y = ty + 60 + k * 32;
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '500 16px Sora, sans-serif'; ctx.fillText(lb, dx + 20, y);
    const v = vals[k];
    ctx.fillStyle = v > 0 ? '#3ddc97' : '#ff5c73'; ctx.font = '700 16px Sora, sans-serif';
    const t = (v > 0 ? '+ ' : '- ') + money(L, Math.abs(v));
    ctx.fillText(t, dx + dw - 20 - ctx.measureText(t).width, y);
  });
  // aviso do agente de IA
  ctx.fillStyle = 'rgba(226,184,92,.14)'; rr(ctx, 36, h - 60, cw, 36, 18); ctx.fill();
  ctx.fillStyle = '#e2b85c'; ctx.font = '600 15px Sora, sans-serif'; ctx.fillText('IA  ' + L.agente, 54, h - 36, cw - 36);
}

// Uma tela para cada setor. variant 0 = telão da parede, 1 e 2 = monitores
function drawScreen(kind, variant, L, imgs = {}) {
  const posts = imgs.posts;
  const w = 1024, h = 576;
  const [c, ctx] = canvas(w, h);
  const up = [0.12, 0.18, 0.16, 0.27, 0.33, 0.31, 0.45, 0.52, 0.6, 0.72, 0.84, 0.95];
  const up2 = [0.2, 0.24, 0.22, 0.3, 0.38, 0.36, 0.5, 0.56, 0.66, 0.7, 0.82, 0.9];
  if (kind === 'crescimento') {
    screenBase(ctx, w, h, variant === 0 ? L.painel : '');
    if (variant === 0) {
      if (posts) {
        // grade do perfil com posts reais
        const cw = posts.width / 3, ch = posts.height / 2;
        for (let i = 0; i < 6; i++) {
          const sx = (i % 3) * cw, sy = Math.floor(i / 3) * ch;
          ctx.drawImage(posts, sx, sy, cw, ch, 48 + (i % 3) * 142, 110 + Math.floor(i / 3) * 196, 136, 190);
        }
      }
      card(ctx, 500, 110, 476, 190, L.alcance, up);
      card(ctx, 500, 320, 228, 210, L.seg, up2);
      card(ctx, 748, 320, 228, 210, L.eng, [0.3, 0.28, 0.4, 0.46, 0.5, 0.62, 0.7, 0.86]);
    } else {
      card(ctx, 40, 40, w - 80, h - 80, variant === 1 ? L.seg : L.alcance, variant === 1 ? up2 : up);
    }
  } else if (kind === 'alvo') {
    screenBase(ctx, w, h, variant === 0 ? L.camp : '');
    const y0 = variant === 0 ? 110 : 40;
    // alvo
    const cx = variant === 0 ? 210 : 230, cy = y0 + 200;
    [150, 112, 74, 38].forEach((r, i) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = i % 2 ? '#f2f2f2' : '#d4112e'; ctx.fill(); });
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(cx + 160, cy - 120); ctx.lineTo(cx + 6, cy - 6); ctx.stroke();
    card(ctx, 430, y0, 546, 200, L.cliques, up);
    ctx.fillStyle = 'rgba(255,255,255,.05)'; rr(ctx, 430, y0 + 220, 546, 200, 18); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.font = '600 24px Sora, sans-serif'; ctx.fillText(L.conv, 454, y0 + 262);
    bars(ctx, 450, y0 + 280, 506, 126, [0.25, 0.32, 0.3, 0.45, 0.5, 0.62, 0.7, 0.85, 0.95], '#ff3b55');
  } else if (kind === 'telas') {
    if (variant === 1 || variant === 2) {
      // editor de codigo
      ctx.fillStyle = '#0d1016'; ctx.fillRect(0, 0, w, h);
      const R = rand(variant * 11 + 5);
      const cols = ['#ff5c73', '#7fd1ff', '#ffd27a', '#b7f0a5', '#c9b6ff', 'rgba(255,255,255,.55)'];
      for (let l = 0; l < 16; l++) {
        let x = 70 + Math.floor(R() * 4) * 36;
        ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.font = '500 18px monospace'; ctx.fillText(String(l + 1), 22, 52 + l * 32);
        const n = 2 + Math.floor(R() * 4);
        for (let k = 0; k < n; k++) {
          const ww = 40 + R() * 160;
          ctx.fillStyle = cols[Math.floor(R() * cols.length)]; rr(ctx, x, 38 + l * 32, ww, 14, 7); ctx.fill();
          x += ww + 14;
        }
      }
    } else {
      ctx.fillStyle = '#0b0c10'; ctx.fillRect(0, 0, w, h);
      // site
      ctx.fillStyle = '#f4f4f2'; rr(ctx, 40, 40, 640, 496, 18); ctx.fill();
      ctx.fillStyle = '#e3e3e0'; ctx.fillRect(40, 40, 640, 46);
      ['#ff5f57', '#febc2e', '#28c840'].forEach((cc, i) => { ctx.fillStyle = cc; ctx.beginPath(); ctx.arc(70 + i * 24, 63, 7, 0, 7); ctx.fill(); });
      ctx.fillStyle = '#121318'; ctx.font = '800 54px Sora, sans-serif'; ctx.fillText(L.marca, 84, 200);
      ctx.fillStyle = '#9a9ba0'; [0, 1, 2].forEach((k) => { rr(ctx, 84, 236 + k * 26, 380 - k * 90, 12, 6); ctx.fill(); });
      ctx.fillStyle = '#d4112e'; rr(ctx, 84, 340, 250, 60, 30); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 22px Sora, sans-serif'; ctx.fillText(L.botao, 104, 378);
      ctx.fillStyle = '#d9d9d5'; rr(ctx, 400, 300, 240, 200, 14); ctx.fill();
      const gg = ctx.createLinearGradient(400, 300, 640, 500); gg.addColorStop(0, '#d4112e'); gg.addColorStop(1, '#5a0613');
      ctx.fillStyle = gg; rr(ctx, 400, 300, 240, 200, 14); ctx.fill();
      // celular
      ctx.fillStyle = '#1b1d22'; rr(ctx, 730, 60, 250, 470, 36); ctx.fill();
      ctx.fillStyle = '#f4f4f2'; rr(ctx, 744, 74, 222, 442, 28); ctx.fill();
      ctx.fillStyle = '#121318'; ctx.font = '800 30px Sora, sans-serif'; ctx.fillText(L.app, 766, 140);
      for (let k = 0; k < 4; k++) { ctx.fillStyle = k === 0 ? '#d4112e' : '#e2e2df'; rr(ctx, 766, 170 + k * 82, 178, 68, 14); ctx.fill(); }
    }
  } else if (kind === 'zap') {
    drawZap(ctx, w, h, L);
  } else if (kind === 'vendas') {
    ctx.fillStyle = '#0b0c10'; ctx.fillRect(0, 0, w, h);
    const im = imgs.equipe;
    if (im) {
      const sc = Math.max(w / im.width, h / im.height);
      ctx.drawImage(im, (w - im.width * sc) / 2, (h - im.height * sc) / 2, im.width * sc, im.height * sc);
    }
    const gr = ctx.createLinearGradient(0, h * 0.55, 0, h);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.82)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d4112e'; ctx.fillRect(48, h - 118, 8, 72);
    ctx.fillStyle = '#fff'; ctx.font = '800 50px Sora, sans-serif'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(L.equipe, 76, h - 70);
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '600 24px Sora, sans-serif'; ctx.fillText(L.vendas, 78, h - 36);
  } else {
    drawFinance(ctx, w, h, L);
  }
  return c;
}

// Na previa os arquivos vem embutidos (data:). Le direto, sem fetch, que pode ser bloqueado.
function loadGlb(gl, src) {
  if (!src.startsWith('data:')) return gl.loadAsync(src);
  const bin = atob(src.slice(src.indexOf(',') + 1));
  const buf = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) buf[k] = bin.charCodeAt(k);
  return gl.parseAsync(buf.buffer, '');
}

/* ---------------- animacao: passos do Mixamo no avatar ---------------- */

function retarget(clip, root, animScene) {
  // passa a animacao do esqueleto do Mixamo para o avatar, comparando as poses no espaco do mundo
  const target = [];
  root.traverse((o) => { if (o.isSkinnedMesh) target.push(o); });
  const body = target.find((o) => /Body|body/.test(o.name + (o.material?.name ?? ''))) ?? target[0];
  animScene.updateMatrixWorld(true);
  const nodes = [];
  animScene.traverse((o) => { if (/^mixamorig/.test(o.name)) nodes.push(o); });
  root.updateMatrixWorld(true);
  // o avatar descansa em pose A: abre os bracos em T igual ao Mixamo antes de comparar
  const wp = (o) => o.getWorldPosition(new T.Vector3());
  for (const bone of body.skeleton.bones) {
    if (!/(Shoulder|Arm|ForeArm|UpLeg|Leg)$/.test(std(bone.name))) continue;
    const child = bone.children.find((c) => c.isBone && animScene.getObjectByName('mixamorig' + std(c.name)));
    const src = animScene.getObjectByName('mixamorig' + std(bone.name));
    if (!child || !src) continue;
    const srcChild = animScene.getObjectByName('mixamorig' + std(child.name));
    const dT = wp(child).sub(wp(bone)).normalize(), dS = wp(srcChild).sub(wp(src)).normalize();
    const turn = new T.Quaternion().setFromUnitVectors(dT, dS);
    const world = bone.getWorldQuaternion(new T.Quaternion());
    const parent = bone.parent.getWorldQuaternion(new T.Quaternion());
    bone.quaternion.copy(parent.invert().multiply(turn.multiply(world)));
    bone.updateMatrixWorld(true);
  }
  // diferenca entre as poses de descanso (as duas em T), osso por osso
  const localOffsets = {};
  const qa = new T.Quaternion(), qb = new T.Quaternion(), tmp = new T.Vector3(), tmp2 = new T.Vector3();
  for (const bone of body.skeleton.bones) {
    const src = animScene.getObjectByName('mixamorig' + std(bone.name));
    if (!src) continue;
    src.matrixWorld.decompose(tmp, qa, tmp2);
    bone.matrixWorld.decompose(tmp, qb, tmp2);
    localOffsets[bone.name] = new T.Matrix4().makeRotationFromQuaternion(qa.invert().multiply(qb));
  }
  const out = SkeletonUtils.retargetClip(body, getHelper(nodes, animScene), clip, {
    hip: 'mixamorigHips', getBoneName: (bone) => 'mixamorig' + std(bone.name), fps: 30, preserveBonePositions: true, localOffsets,
  });
  body.skeleton.pose();
  for (const tr of out.tracks) tr.name = tr.name.replace(/^\.bones\[([^\]]+)\]\./, '$1.');
  // posicao do quadril: so o balanco do passo, no lugar (no osso raiz do esqueleto)
  const hips = body.skeleton.bones.find((b) => !b.parent?.isBone) ?? root.getObjectByName('Hips');
  const k = hips ? hips.position.y / 104 : 0.0098;
  out.tracks = out.tracks.filter((tr) => !/\.position$/.test(tr.name));
  const src = clip.tracks.find((tr) => /Hips\.position$/.test(tr.name));
  if (src && hips) {
    const v = Float32Array.from(src.values);
    for (let j = 0; j < v.length; j += 3) { v[j] = (v[j] - 2.9) * k + hips.position.x; v[j + 1] *= k; v[j + 2] = hips.position.z; }
    out.tracks.push(new T.VectorKeyframeTrack(hips.name + '.position', src.times, v));
  }
  return out;
}
function getHelper(nodes, animScene) {
  const helper = new T.Object3D();
  helper.updateMatrixWorld = () => animScene.updateMatrixWorld(true);
  helper.skeleton = new T.Skeleton(nodes);
  // o mixer acha os ossos pelo nome dentro do esqueleto
  return helper;
}

/* ---------------- ambiente de reflexo ---------------- */

function environmentFor(renderer) {
  const env = new T.Scene();
  env.background = new T.Color(0x16130f);
  const add = (size, pos, color, power) => {
    const m = new T.Mesh(new T.PlaneGeometry(...size), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m);
  };
  add([1.2, 14], [0, 6, 0], 0xfff1de, 4.2);
  add([10, 3], [0, 2, -7], 0x3a3027, 1.0);
  add([10, 3], [0, 2, 7], 0x2c2620, 1.0);
  add([3, 2], [-6, 2, 0], 0xffe2c4, 1.6);
  add([3, 2], [6, 2, 2], 0xd4112e, 0.9);
  add([14, 14], [0, -5, 0], 0x3b2416, 0.8);
  const pmrem = new T.PMREMGenerator(renderer);
  const target = pmrem.fromScene(env, 0.03);
  pmrem.dispose();
  return target.texture;
}

/* ---------------- moveis ---------------- */

function makeKit(renderer) {
  const std = (o) => new T.MeshStandardMaterial(o);
  const wood = tex(woodCanvas(7), renderer);
  const woodDark = tex(woodCanvas(21, 512, 8, 0.62), renderer);
  const wall = tex(plasterCanvas('#2e3136'), renderer, [3, 1]);
  const M = {
    floor: std({ map: wood, roughness: 0.34, metalness: 0, envMapIntensity: 0.75 }),
    wall: std({ map: wall, color: 0xffffff, roughness: 0.9, metalness: 0 }),
    wallLight: std({ color: 0x3a3d42, roughness: 0.88 }),
    ceiling: std({ color: 0x141518, roughness: 0.95 }),
    black: std({ color: 0x0c0d0f, roughness: 0.38, metalness: 0.6 }),
    blackMatte: std({ color: 0x111214, roughness: 0.7, metalness: 0.2 }),
    walnut: std({ map: woodDark, roughness: 0.5 }),
    deskTop: std({ map: woodDark, roughness: 0.42 }),
    fabric: std({ color: 0x24262a, roughness: 0.92 }),
    chrome: std({ color: 0xcfd3d8, roughness: 0.18, metalness: 1 }),
    stone: std({ color: 0x8f8a84, roughness: 0.62, metalness: 0.05 }),
    ceramic: std({ color: 0x1d1e21, roughness: 0.45, metalness: 0.1 }),
    leaf: std({ color: 0x2d5a34, roughness: 0.55, side: T.DoubleSide }),
    led: new T.MeshBasicMaterial({ color: new T.Color(0xfff1de).multiplyScalar(1.5) }),
    ledRed: new T.MeshBasicMaterial({ color: new T.Color(0xff2440).multiplyScalar(2.0) }),
    glass: new T.MeshPhysicalMaterial({ color: 0xbfd0d6, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16,
      envMapIntensity: 1.6, depthWrite: false, side: T.DoubleSide }),
    frosted: new T.MeshStandardMaterial({ color: 0xe9edf0, roughness: 0.6, transparent: true, opacity: 0.32, depthWrite: false, side: T.DoubleSide }),
    bezel: std({ color: 0x050506, roughness: 0.3, metalness: 0.4 }),
  };
  const box = (w, h, d, m) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.castShadow = true; o.receiveShadow = true; return o; };
  const cyl = (r1, r2, h, m, seg = 32) => { const o = new T.Mesh(new T.CylinderGeometry(r1, r2, h, seg), m); o.castShadow = true; o.receiveShadow = true; return o; };
  return { M, box, cyl, wood };
}

function chair(K) {
  const g = new T.Group();
  const seat = K.box(0.5, 0.09, 0.48, K.M.fabric); seat.position.y = 0.48;
  const back = K.box(0.48, 0.56, 0.07, K.M.fabric); back.position.set(0, 0.86, 0.23); back.rotation.x = -0.1;
  const pole = K.cyl(0.025, 0.025, 0.38, K.M.chrome, 12); pole.position.y = 0.26;
  g.add(seat, back, pole);
  for (let k = 0; k < 5; k++) {
    const leg = K.box(0.3, 0.03, 0.04, K.M.black);
    leg.position.set(Math.cos(k * 1.2566) * 0.15, 0.06, Math.sin(k * 1.2566) * 0.15);
    leg.rotation.y = -k * 1.2566;
    g.add(leg);
  }
  return g;
}

function plant(K, leaves, matrix, scale = 1) {
  const g = new T.Group();
  const pot = K.cyl(0.2 * scale, 0.15 * scale, 0.5 * scale, K.M.ceramic, 24); pot.position.y = 0.25 * scale;
  g.add(pot);
  g.userData.leaves = [];
  const R = rand(Math.floor(matrix * 1000));
  for (let k = 0; k < 16; k++) {
    const a = R() * Math.PI * 2, tilt = 0.25 + R() * 0.55, len = (0.45 + R() * 0.35) * scale;
    g.userData.leaves.push({ a, tilt, len, y: 0.5 * scale });
  }
  leaves.push(g);
  return g;
}

/* ---------------- cena ---------------- */

export function makeGallery(host, hooks) {
  const canvasEl = document.createElement('canvas');
  const context = canvasEl.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!context) throw new Error('WebGL 2 is unavailable');
  const renderer = new T.WebGLRenderer({ canvas: canvasEl, context });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  canvasEl.setAttribute('aria-hidden', 'true');
  host.append(canvasEl);
  const fade = document.createElement('div');
  fade.style.cssText = 'position:absolute;inset:0;background:#0b0c0e;opacity:0;pointer-events:none;transition:opacity .32s ease';
  host.append(fade);

  const lang = (document.documentElement.lang || 'pt').slice(0, 2);
  const L = TXT[lang] ?? TXT.pt;
  const placa = (i) => (PLACAS[lang] ?? PLACAS.pt)[i] ?? collection[i].name;
  const scene = new T.Scene();
  scene.background = new T.Color(0x0c0d0f);
  scene.fog = new T.Fog(0x0c0d0f, 16, 34);
  scene.environment = environmentFor(renderer);
  scene.environmentIntensity = 0.55;
  const K = makeKit(renderer);
  const { M } = K;

  const hemi = new T.HemisphereLight(0xfff2e6, 0x2a1d14, 0.55);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff0e0, 1.25);
  sun.castShadow = true;
  const sm = compact() ? 1024 : 2048;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 20 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  /* --- piso e teto --- */
  const floorW = 2 * (CW + depthOf(5)) + 1, floorL = 36;
  const floor = new T.Mesh(new T.PlaneGeometry(floorW, floorL), M.floor);
  M.floor.map.wrapS = M.floor.map.wrapT = T.RepeatWrapping;
  M.floor.map.repeat.set(floorW / 1.2, floorL / 2.4);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 6 - floorL / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  const ceil = new T.Mesh(new T.PlaneGeometry(floorW, floorL), M.ceiling);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, 6 - floorL / 2);
  scene.add(ceil);

  const wallPlane = (w, h, pos, rotY, m = M.wall) => {
    const o = new T.Mesh(new T.PlaneGeometry(w, h), m);
    o.position.copy(pos); o.rotation.y = rotY; o.receiveShadow = true;
    scene.add(o); return o;
  };

  // faixa de LED no teto do corredor
  const stripL = 4.6 - END_Z - 0.4;
  const strip = K.box(0.04, 0.02, stripL, M.led); strip.castShadow = false;
  strip.position.set(0, H - 0.013, 4.6 - stripL / 2); scene.add(strip);
  for (const x of [-CW + 0.02, CW - 0.02]) {
    const bl = 5 - END_Z;
    const base = K.box(0.02, 0.08, bl, M.black); base.position.set(x, 0.04, 5 - bl / 2); scene.add(base);
  }

  /* --- recepcao --- */
  const RW = 3.4, RZ = 5.6;
  wallPlane(2 * RW, H, V(0, H / 2, RZ), Math.PI);
  wallPlane(RZ, H, V(-RW, H / 2, RZ / 2), Math.PI / 2);
  wallPlane(RZ, H, V(RW, H / 2, RZ / 2), -Math.PI / 2);
  for (const s of [-1, 1]) wallPlane(RW - CW, H, V(s * (RW + CW) / 2, H / 2, 0), 0);
  // painel de ripas com o logo na parede esquerda da recepcao
  const slats = new T.InstancedMesh(new T.BoxGeometry(0.05, H - 0.2, 0.04), M.walnut, 120);
  let slatCount = 0;
  const dummy = new T.Object3D();
  const addSlat = (x, y, z, rotY) => { dummy.position.set(x, y, z); dummy.rotation.set(0, rotY, 0); dummy.updateMatrix(); slats.setMatrixAt(slatCount++, dummy.matrix); };
  for (let k = 0; k < 44; k++) addSlat(-RW + 0.03, H / 2, 0.35 + k * 0.11, Math.PI / 2);
  // ripas na parede do fundo (atras do logo)
  for (let k = 0; k < 33; k++) addSlat(-CW + 0.06 + k * 0.11, H / 2, END_Z + 0.03, 0);
  slats.count = slatCount; slats.receiveShadow = true;
  scene.add(slats);
  // balcao
  const desk = new T.Group();
  const body = K.box(2.1, 1.02, 0.62, M.black); body.position.y = 0.53;
  const top = K.box(2.24, 0.05, 0.76, M.deskTop); top.position.y = 1.06;
  const ledRec = K.box(2.0, 0.02, 0.02, M.ledRed); ledRec.position.set(0, 0.05, 0.32); ledRec.castShadow = false;
  desk.add(body, top, ledRec);
  desk.position.set(2.55, 0, 2.6);
  scene.add(desk);

  /* --- parede do fundo com logo --- */
  const endWall = wallPlane(2 * CW, H, V(0, H / 2, END_Z), 0);
  const ledEnd = K.box(2 * CW - 0.1, 0.03, 0.03, M.ledRed); ledEnd.position.set(0, H - 0.18, END_Z + 0.12); ledEnd.castShadow = false; scene.add(ledEnd);
  const glow = new T.Mesh(new T.PlaneGeometry(4.2, 2.6), new T.MeshBasicMaterial({ map: tex(glowCanvas('rgba(212,17,46,.55)'), renderer),
    transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  glow.position.set(0, 1.9, END_Z + 0.08); scene.add(glow);
  const redLight = new T.PointLight(0xff2a40, 5, 7, 2); redLight.position.set(0, 2.0, END_Z + 1.0); scene.add(redLight);
  let logo;

  /* --- luzes do corredor --- */
  const lamps = [];
  for (const z of [2.6, -7, -16, -25]) {
    const p = new T.PointLight(0xffe4c8, 9, 9, 2); p.position.set(0, H - 0.35, z); scene.add(p); lamps.push(p);
  }

  /* --- folhas (todas as plantas numa malha so) --- */
  const plants = [];
  const addPlant = (x, z, scale = 1) => { const p = plant(K, plants, x * 7 + z * 3 + 11, scale); p.position.set(x, 0, z); scene.add(p); return p; };
  addPlant(-RW + 0.5, 4.7, 1.25);
  addPlant(-CW + 0.38, END_Z + 0.5, 1.2);
  addPlant(CW - 0.38, END_Z + 0.5, 1.2);

  /* --- quadros com fotos reais --- */
  const loader = new T.TextureLoader();
  const frames = [
    { src: 'equipe.jpg', w: 1.34, h: 0.76, z: -1.35 },
    { src: 'estrutura.jpg', w: 0.96, h: 0.72, z: -3.1 },
  ];
  const textures = [];
  for (const f of frames) {
    const fr = K.box(0.04, f.h + 0.08, f.w + 0.08, M.black); fr.position.set(-CW + 0.02, 1.6, f.z); scene.add(fr);
    const pic = new T.Mesh(new T.PlaneGeometry(f.w, f.h), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    pic.position.set(-CW + 0.045, 1.6, f.z); pic.rotation.y = Math.PI / 2; scene.add(pic);
    loader.load(file(f.src), (t) => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; pic.material.map = t; pic.material.needsUpdate = true; textures.push(t); invalidate(); });
    const spot = new T.Mesh(new T.PlaneGeometry(f.w + 0.6, 1.4), new T.MeshBasicMaterial({ map: tex(glowCanvas('rgba(255,228,196,.16)'), renderer), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    spot.position.set(-CW + 0.05, 1.75, f.z); spot.rotation.y = Math.PI / 2; scene.add(spot);
  }

  /* --- salas --- */
  const rooms = [];
  const clickable = [];
  let postsImg;
  const solidSpans = { 1: [], [-1]: [] };
  collection.forEach((item, i) => {
    const s = sideOf(i), z0 = doorZ(i);
    const rotIn = s > 0 ? -Math.PI / 2 : Math.PI / 2;   // plano olhando para o corredor
    const room = { i, s, z0, item, open: 0, light: null, screens: [] };
    solidSpans[s].push([z0 - ROOM_L / 2, z0 + ROOM_L / 2]);
    // parede do fundo e laterais
    const RD = depthOf(i);
    wallPlane(ROOM_L, H, roomPoint(i, RD, H / 2, 0), rotIn);
    wallPlane(RD, H, roomPoint(i, RD / 2, H / 2, -ROOM_L / 2), s > 0 ? Math.PI : 0, M.wallLight);
    wallPlane(RD, H, roomPoint(i, RD / 2, H / 2, ROOM_L / 2), s > 0 ? 0 : Math.PI, M.wallLight);
    // divisoria de vidro com montantes
    const half = (ROOM_L - DOOR_W) / 2;
    for (const dir of [-1, 1]) {
      const wc = dir * (DOOR_W / 2 + half / 2);
      const g = new T.Mesh(new T.PlaneGeometry(half, H), M.glass);
      g.position.copy(roomPoint(i, 0, H / 2, wc)); g.rotation.y = rotIn; scene.add(g);
      const band = new T.Mesh(new T.PlaneGeometry(half, 0.26), M.frosted);
      band.position.copy(roomPoint(i, 0.005, 1.12, wc)); band.rotation.y = rotIn; scene.add(band);
      for (let k = 0; k <= 3; k++) {
        const mw = dir * (DOOR_W / 2 + (half * k) / 3);
        const mull = K.box(0.05, H, 0.05, M.black); mull.position.copy(roomPoint(i, 0, H / 2, mw)); scene.add(mull);
      }
    }
    const transom = new T.Mesh(new T.PlaneGeometry(DOOR_W, H - DOOR_H), M.glass);
    transom.position.copy(roomPoint(i, 0, (H + DOOR_H) / 2, 0)); transom.rotation.y = rotIn; scene.add(transom);
    const head = K.box(0.06, 0.06, DOOR_W, M.black); head.position.copy(roomPoint(i, 0, DOOR_H, 0)); scene.add(head);
    const sill = K.box(0.06, 0.03, ROOM_L, M.black); sill.position.copy(roomPoint(i, 0, H - 0.015, 0)); scene.add(sill);
    // porta de correr
    const door = new T.Group();
    const pane = new T.Mesh(new T.PlaneGeometry(DOOR_W - 0.04, DOOR_H - 0.04), M.glass);
    pane.rotation.y = rotIn; pane.position.y = DOOR_H / 2;
    const handle = K.box(0.04, 1.1, 0.03, M.chrome); handle.position.set(-s * 0.04, 1.1, DOOR_W / 2 - 0.16);
    door.add(pane, handle);
    for (const yy of [0.02, DOOR_H - 0.02]) { const r = K.box(0.04, 0.04, DOOR_W, M.black); r.position.y = yy; door.add(r); }
    for (const ww of [-DOOR_W / 2 + 0.02, DOOR_W / 2 - 0.02]) { const r = K.box(0.04, DOOR_H, 0.04, M.black); r.position.set(0, DOOR_H / 2, ww); door.add(r); }
    door.position.copy(roomPoint(i, -0.06, 0, 0));
    scene.add(door);
    room.door = door;
    // placa pendurada (le-se de frente do corredor)
    const sign = new T.Group();
    const signTex = () => tex(signCanvas(item.id.replace('W—', ''), placa(i)), renderer);
    const st = signTex();
    const face = new T.Mesh(new T.PlaneGeometry(1.15, 0.34), new T.MeshBasicMaterial({ map: st }));
    const backFace = face.clone(); backFace.rotation.y = Math.PI;
    face.position.z = 0.012; backFace.position.z = -0.012;
    const plate = K.box(1.19, 0.38, 0.02, M.black);
    const rod = K.box(0.012, 0.36, 0.012, M.black); rod.position.set(-0.45, 0.37, 0);
    const rod2 = rod.clone(); rod2.position.x = 0.45;
    sign.add(plate, face, backFace, rod, rod2);
    sign.position.copy(roomPoint(i, -0.66, H - 0.55, DOOR_W / 2 + 0.2));
    room.signPos = sign.position.clone();
    sign.rotation.y = 0;
    scene.add(sign);
    face.userData.room = i; backFace.userData.room = i; room.signMat = face.material;
    clickable.push(face, backFace, pane);
    pane.userData.room = i;
    // interior em coordenadas locais (x = profundidade, z = lateral)
    const rg = new T.Group();
    rg.position.set(s * CW, 0, z0); rg.rotation.y = s > 0 ? 0 : Math.PI;
    scene.add(rg);
    const lay = layoutFor(i);
    room.layout = lay;
    const put = (o, x, y, z) => { o.position.set(x, y, z); rg.add(o); return o; };
    // telao na parede do fundo
    const S0 = lay.screen, sh = S0.w * 9 / 16;
    put(K.box(0.06, sh + 0.08, S0.w + 0.08, M.bezel), S0.x - 0.01, S0.y, S0.z);
    const screenMat = new T.MeshBasicMaterial({ color: 0xd8d8d8 });
    const sp = put(new T.Mesh(new T.PlaneGeometry(S0.w, sh), screenMat), S0.x - 0.045, S0.y, S0.z);
    sp.rotation.y = -Math.PI / 2;
    room.screens.push([screenMat, 0]);
    sp.userData.room = i; clickable.push(sp);
    room.screenCenter = roomLocal(i, S0.x - 0.05, S0.y, S0.z);
    const scrGlow = put(new T.Mesh(new T.PlaneGeometry(S0.w + 1.1, sh + 0.9), new T.MeshBasicMaterial({ map: tex(glowCanvas('rgba(140,160,190,.2)'), renderer), transparent: true, depthWrite: false, blending: T.AdditiveBlending })), S0.x - 0.02, S0.y, S0.z);
    scrGlow.rotation.y = -Math.PI / 2;
    // mesas com cadeira e notebook (a pessoa entra depois)
    room.seats = lay.seats.map((st) => {
      const ws = new T.Group();
      ws.position.set(st.x, 0, st.z); ws.rotation.y = st.face; rg.add(ws);
      const ch = chair(K); ch.rotation.y = Math.PI; ch.position.z = -0.06; ws.add(ch);
      const dt = K.box(1.36, 0.045, 0.7, M.deskTop); dt.position.set(0, 0.74, 0.66); ws.add(dt);
      for (const a of [-0.64, 0.64]) { const leg = K.box(0.04, 0.72, 0.62, M.black); leg.position.set(a, 0.36, 0.66); ws.add(leg); }
      const modesty = K.box(1.22, 0.36, 0.02, M.black); modesty.position.set(0, 0.5, 0.98); ws.add(modesty);
      // notebook virado para a pessoa
      const lap = new T.Group(); lap.position.set(0, 0.765, 0.52); ws.add(lap);
      const base = K.box(0.36, 0.016, 0.25, M.chrome); lap.add(base);
      const lid = new T.Group(); lid.position.set(0, 0.008, 0.125); lid.rotation.x = 0.3; lap.add(lid);
      const lidBox = K.box(0.36, 0.24, 0.01, M.chrome); lidBox.position.y = 0.12; lid.add(lidBox);
      const lmat = new T.MeshBasicMaterial({ color: 0xcfcfcf });
      const lscr = new T.Mesh(new T.PlaneGeometry(0.33, 0.21), lmat); lscr.rotation.y = Math.PI; lscr.position.set(0, 0.12, -0.0055); lid.add(lscr);
      room.screens.push([lmat, 1]);
      const dot = new T.Mesh(new T.CircleGeometry(0.022, 24), M.ledRed); dot.position.set(0, 0.13, 0.0056); lid.add(dot);
      const mug = K.cyl(0.04, 0.036, 0.1, M.stone, 20); mug.position.set(0.48, 0.81, 0.62); ws.add(mug);
      return { ws, x: st.x, z: st.z, face: st.face };
    });
    // pedestal com o objeto do servico
    const P0 = lay.ped;
    put(K.cyl(0.32, 0.36, 0.78, M.black, 40), P0.x, 0.39, P0.z);
    const pedTop = put(K.cyl(0.325, 0.325, 0.012, M.ledRed, 40), P0.x, 0.785, P0.z); pedTop.castShadow = false;
    const pivot = put(new T.Group(), P0.x, 0.79, P0.z);
    room.pivot = pivot;
    pivot.userData.room = i;
    // planta, luminarias e luz da sala
    const pw = roomLocal(i, lay.plant.x, 0, lay.plant.z);
    addPlant(pw.x, pw.z, 1.05);
    for (const [px, pz] of lay.pend) {
      const pend = put(K.cyl(0.24, 0.3, 0.12, M.black, 32), px, 2.35, pz); pend.castShadow = false;
      const pl = put(new T.Mesh(new T.CircleGeometry(0.26, 32), M.led), px, 2.289, pz); pl.rotation.x = Math.PI / 2;
      put(K.box(0.008, H - 2.4, 0.008, M.black), px, (H + 2.4) / 2, pz);
    }
    const pl = put(new T.PointLight(0xffdcbc, 7, 10, 1.6), 2.4, 2.6, 0.2);
    room.light = pl;
    if (i === 5) pl.position.set(4.6, 2.6, -0.4);
    room.people = [];
    const ledR = K.box(0.03, 0.03, ROOM_L - 0.3, M.ledRed); ledR.castShadow = false; ledR.position.copy(roomPoint(i, RD - 0.08, H - 0.12, 0)); scene.add(ledR);
    const ledRoom = K.box(0.04, 0.02, ROOM_L - 1.2, M.led); ledRoom.castShadow = false; ledRoom.position.copy(roomPoint(i, 1.4, H - 0.01, 0)); scene.add(ledRoom);
    rooms.push(room);
  });

  // paredes solidas do corredor onde nao ha sala
  for (const s of [-1, 1]) {
    const spans = solidSpans[s].sort((a, b) => b[1] - a[1]);
    let z = 0;
    for (const [a, b] of spans) { if (b < z - 0.01) wallPlane(z - b, H, V(s * CW, H / 2, (z + b) / 2), s > 0 ? -Math.PI / 2 : Math.PI / 2); z = a; }
    if (z > END_Z + 0.01) wallPlane(z - END_Z, H, V(s * CW, H / 2, (z + END_Z) / 2), s > 0 ? -Math.PI / 2 : Math.PI / 2);
  }

  // folhas: uma InstancedMesh para todas as plantas
  const leafGeo = new T.SphereGeometry(1, 10, 8);
  leafGeo.scale(0.07, 0.5, 0.014); leafGeo.translate(0, 0.5, 0);
  const totalLeaves = plants.reduce((n, p) => n + p.userData.leaves.length, 0);
  const leafMesh = new T.InstancedMesh(leafGeo, M.leaf, totalLeaves);
  leafMesh.castShadow = true;
  {
    let n = 0;
    for (const p of plants) {
      p.updateMatrixWorld(true);
      for (const l of p.userData.leaves) {
        dummy.position.set(0, l.y, 0); dummy.rotation.set(0, l.a, 0); dummy.rotateX(l.tilt);
        dummy.scale.setScalar(l.len); dummy.updateMatrix();
        dummy.matrix.premultiply(p.matrixWorld);
        leafMesh.setMatrixAt(n++, dummy.matrix);
      }
    }
  }
  scene.add(leafMesh);

  /* --- personagem --- */
  const hero = new T.Group();
  scene.add(hero);
  const blob = new T.Mesh(new T.PlaneGeometry(1.1, 1.1), new T.MeshBasicMaterial({ map: tex(glowCanvas('rgba(0,0,0,.55)'), renderer), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.004; hero.add(blob);
  let baseFov = 50, fovNow = null;
  let mixer, actions = {}, activeAction, heroPoser = null, pointW = 0, pointT0 = 0, time = 0, lastHold = null;

  /* --- camera --- */
  const camera = new T.PerspectiveCamera(50, 1, 0.05, 60);
  const eye = V(0, 1.6, 5), look = V(0, 1.4, -10);
  const eyeGoal = eye.clone(), lookGoal = look.clone();
  const pointer = new T.Vector2();
  const pointerSmooth = new T.Vector2();

  /* --- estado --- */
  const HOME = V(0.7, 0, 1.55);
  let route = 0, walking = null, arrived = true, heading = 0.35, headingGoal = 0.35;
  let heroReady = false;
  let visible = true, obscured = false, dirty = true, lastFrame = 0, viewport;
  const clock = { last: performance.now(), getDelta() { const n = performance.now(), d = (n - this.last) / 1000; this.last = n; return d; } };

  function standFor(r) {
    if (r === 0) return { p: HOME.clone(), face: compact() ? 0.1 : -0.12 };
    if (r === collection.length + 1) return { p: V(0, 0, END_Z + 2.0), face: 0 };
    const i = r - 1, lay = rooms[i].layout;
    const p = roomLocal(i, lay.hero.x, 0, lay.hero.z);
    // de frente para quem olha, um pouco virado para o telao
    const toCam = poseFor(r).eye.clone().sub(p).setY(0).normalize();
    const toScr = rooms[i].screenCenter.clone().sub(p).setY(0).normalize();
    const f = toCam.multiplyScalar(0.7).add(toScr.multiplyScalar(0.3));
    return { p, face: Math.atan2(f.x, f.z) };
  }

  // Cameras das salas, em coordenadas locais. Na previa da para ajustar com window.__camTune
  const CAMS = {
    desk: { eye: [0.3, 1.75, -2.4], look: [5.3, 1.4, 1.2], shift: 1.0 },
    mob: { eye: [0.25, 1.78, -3.1], look: [5.3, 1.0, 1.3], shift: 0, fov: 72 },
    deskV: { eye: [0.3, 2.0, 0.0], look: [7.0, 1.2, 1.2], shift: 1.0, fov: 54 },
    mobV: { eye: [0.3, 2.1, 1.0], look: [7.0, 0.95, 0.75], shift: 0, fov: 74 },
  };
  function poseFor(r) {
    const mob = compact();
    if (r === 0) return mob
      ? { eye: V(0.45, 1.55, 5.3), look: V(0.25, 1.0, -6) }
      : { eye: V(-0.35, 1.68, 5.2), look: V(0.1, 1.35, -8) };
    if (r === collection.length + 1) return mob
      ? { eye: V(0, 1.55, END_Z + 7.6), look: V(0, 1.2, END_Z) }
      : { eye: V(0.5, 1.6, END_Z + 6.6), look: V(0, 1.45, END_Z) };
    const i = r - 1;
    const key = (mob ? 'mob' : 'desk') + (i === 5 ? 'V' : '');
    const c = window.__camTune?.[key] ?? CAMS[key];
    const eyeR = roomLocal(i, ...c.eye);
    const lookR = roomLocal(i, ...c.look);
    if (c.shift) {
      // no computador o texto fica a esquerda: empurra a cena para a direita
      const fwd = lookR.clone().sub(eyeR).normalize();
      const right = new T.Vector3().crossVectors(fwd, V(0, 1, 0)).normalize();
      lookR.addScaledVector(right, -c.shift);
    }
    return { eye: eyeR, look: lookR, fov: c.fov };
  }

  function corridorZ(r) {
    if (r === 0) return 0.6;
    if (r === collection.length + 1) return END_Z + 3.4;
    return doorZ(r - 1);
  }

  function roomAt(p) {
    if (Math.abs(p.x) < CW - 0.05) return -1;
    let best = -1, bd = 1e9;
    rooms.forEach((r) => { const d = Math.abs(p.z - r.z0); if (Math.sign(p.x) === r.s && d < bd) { bd = d; best = r.i; } });
    return best;
  }

  function pathPoints(to, start) {
    lastHold = null;
    const pts = [start.clone()];
    const zB = corridorZ(to);
    const dir = Math.sign(zB - start.z) || -1;
    const last = collection.length + 1;
    const inRoom = roomAt(start);
    if (inRoom >= 0) {
      const i = inRoom, s = sideOf(i);
      const d2 = Math.sign(zB - doorZ(i)) || -1;
      pts.push(roomPoint(i, 0.75, 0, 0.15), roomPoint(i, -0.25, 0, 0), V(s * 0.35, 0, doorZ(i) + d2 * 0.95));
    } else if (start.z > 0.4) {
      pts.push(V(-0.1, 0, 0.2));
    }
    if (to >= 1 && to <= collection.length) {
      const i = to - 1, s = sideOf(i);
      const from = pts[pts.length - 1];
      const d3 = Math.sign(doorZ(i) - from.z) || dir;
      const front = V(s * 0.35, 0, doorZ(i) - d3 * 0.95);
      lastHold = { p: front, i, dir: d3 };
      pts.push(front, roomPoint(i, -0.25, 0, 0), roomPoint(i, 0.75, 0, 0.15));
    } else if (to === last) {
      pts.push(V(0, 0, END_Z + 3.6));
    } else {
      pts.push(V(-0.25, 0, 0.0));
    }
    pts.push(standFor(to).p);
    return pts.filter((p, k) => k === 0 || p.distanceTo(pts[k - 1]) > 0.25);
  }

  function setAction(name, time = 0.3) {
    const next = actions[name];
    if (!next || next === activeAction) return;
    next.reset().setEffectiveWeight(1).fadeIn(time).play();
    activeAction?.fadeOut(time);
    activeAction = next;
  }

  function move(next) {
    if (!heroReady) { route = next; return; }
    if (next === route && !walking) return;
    hooks.arrival?.(false, next);
    arrived = false;
    const pts = pathPoints(next, hero.position);
    if (pts.length < 2) pts.push(standFor(next).p.clone().add(V(0.01, 0, 0)));
    const curve = new T.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const length = curve.getLength();
    const speed = Math.min(2.6, Math.max(1.55, length / 6));
    walking = { curve, length, s: 0, speed, to: next, cut: false, hold: null };
    if (lastHold && !reduced.matches) {
      // acha o trecho do caminho em frente a porta: ali ele para e a camera mostra a placa
      let best = 0, bd = 1e9;
      for (let k = 0; k <= 240; k++) {
        const d = curve.getPointAt(k / 240).distanceTo(lastHold.p);
        if (d < bd) { bd = d; best = k / 240; }
      }
      walking.hold = { s: best * length, t: 0, i: lastHold.i, dir: lastHold.dir };
    }
    route = next;
    if (reduced.matches) {
      // sem animacao: vai direto
      walking.s = length;
    } else if (length > 13) {
      walking.cut = true;
      fade.style.opacity = '1';
      setTimeout(() => {
        if (!walking) return;
        walking.s = Math.max(0, length - 8.5);
        walking.cut = 'snap';
        fade.style.opacity = '0';
      }, 330);
    }
    setAction('walk', 0.25);
    invalidate();
  }

  const HOLD = 2.3; // segundos parado lendo a placa
  let holding = false;
  function step(dt) {
    holding = false;
    const mob = compact();
    if (walking && walking.cut !== true) {
      const w = walking;
      const hold = w.hold && w.s >= w.hold.s && w.hold.t < HOLD ? w.hold : null;
      holding = !!hold;
      if (hold) {
        const room = rooms[hold.i];
        if (hold.t === 0) setAction('idle', 0.25);
        hold.t += dt;
        headingGoal = Math.atan2(room.s, 0);
        eyeGoal.set(room.signPos.x * 0.3, 1.95, room.signPos.z - hold.dir * 2.7);
        lookGoal.copy(room.signPos).add(V(0, -0.05, 0));
        if (hold.t >= HOLD) setAction('walk', 0.25);
      }
      const remaining = w.length - w.s;
      const ease = Math.min(1, (w.s + 0.25) / 0.9, (remaining + 0.15) / 0.9);
      const v = hold ? 0 : w.speed * Math.max(0.35, ease);
      w.s = Math.min(w.length, w.s + v * dt);
      const u = w.s / w.length;
      const p = w.curve.getPointAt(u);
      hero.position.copy(p);
      const tg = w.curve.getTangentAt(Math.min(0.999, u + 0.01));
      if (remaining > 0.05 && !hold) headingGoal = Math.atan2(tg.x, tg.z);
      if (actions.walk && !hold) actions.walk.timeScale = v / 1.3;
      // camera atras do personagem (menos na pausa da placa)
      const fx = Math.sin(heading), fz = Math.cos(heading);
      const back = mob ? 2.9 : 2.7;
      if (!hold) {
        eyeGoal.set(p.x - fx * back + fz * 0.25, 1.78, p.z - fz * back - fx * 0.25);
        lookGoal.set(p.x + fx * 2.2, 1.2, p.z + fz * 2.2);
      }
      if (w.cut === 'snap') { w.cut = false; heading = headingGoal; eye.copy(eyeGoal); look.copy(lookGoal); }
      if (w.s >= w.length) {
        walking = null;
        setAction('idle', 0.35);
        headingGoal = standFor(route).face;
      }
    }
    let fovGoal = baseFov;
    if (!walking) {
      const pose = poseFor(route);
      eyeGoal.copy(pose.eye); lookGoal.copy(pose.look);
      fovGoal = pose.fov ?? baseFov;
      if (!arrived && Math.abs(angleDiff(headingGoal, heading)) < 0.08) {
        arrived = true;
        hooks.arrival?.(true, route);
        // quem esta na sala da tchauzinho; o personagem aponta para o telao
        const room = rooms[route - 1];
        if (room) {
          pointT0 = time;
          room.people.forEach((ps, k) => { if (room.i !== 5 || k % 2 === 0 || k === 1) ps.waveAt = time + 0.3 + k * 0.22; });
        }
      }
    }
    heading += angleDiff(headingGoal, heading) * (1 - Math.exp(-(walking ? 7 : 4) * dt));
    hero.rotation.y = heading;
    const k = holding ? 3.8 : walking ? 3.0 : 2.2;
    eye.x = damp(eye.x, eyeGoal.x, k, dt); eye.y = damp(eye.y, eyeGoal.y, k, dt); eye.z = damp(eye.z, eyeGoal.z, k, dt);
    look.x = damp(look.x, lookGoal.x, k * 1.2, dt); look.y = damp(look.y, lookGoal.y, k * 1.2, dt); look.z = damp(look.z, lookGoal.z, k * 1.2, dt);
    pointerSmooth.x = damp(pointerSmooth.x, pointer.x, 3, dt); pointerSmooth.y = damp(pointerSmooth.y, pointer.y, 3, dt);
    const fv = damp(fovNow ?? baseFov, fovGoal, 2.2, dt);
    if (Math.abs(fv - camera.fov) > 0.01) { camera.fov = fv; camera.updateProjectionMatrix(); }
    fovNow = fv;
    camera.position.copy(eye);
    camera.position.x += pointerSmooth.x * 0.12; camera.position.y += pointerSmooth.y * 0.06;
    camera.lookAt(look);
    // portas abrem quando alguem chega perto
    for (const room of rooms) {
      const doorPos = roomPoint(room.i, 0, 0, 0);
      const dh = Math.hypot(hero.position.x - doorPos.x, hero.position.z - doorPos.z);
      const dc = Math.hypot(camera.position.x - doorPos.x, camera.position.z - doorPos.z);
      const want = dh < 2.1 || dc < 1.6 ? 1 : 0;
      room.open = damp(room.open, want, want ? 5 : 2.5, dt);
      room.door.position.z = room.z0 + room.open * (DOOR_W - 0.08);
      if (room.pivot.children[0]) room.pivot.children[0].rotation.y += dt * 0.45;
      // so acende a luz das salas perto da camera
      const dist = Math.abs(camera.position.z - room.z0);
      room.light.intensity = damp(room.light.intensity, dist < 11 ? 13 : 0, 3, dt);
    }
    // sombra acompanha o personagem
    sun.position.set(hero.position.x + 2.5, 7.5, hero.position.z + 3.5);
    sun.target.position.copy(hero.position);
    time += dt;
    mixer?.update(dt);
    // aponta para o telao: 5,5 s apontando, 3,5 s descansando
    const inRoom = arrived && !walking && route >= 1 && route <= collection.length;
    const want = inRoom && (time - pointT0) % 9 < 5.5 ? 1 : 0;
    pointW = damp(pointW, want, want ? 3.2 : 2.6, dt);
    if (heroPoser && pointW > 0.01 && route >= 1 && route <= collection.length) {
      hero.updateMatrixWorld(true);
      point(heroPoser, rooms[route - 1].screenCenter, pointW * pointW * (3 - 2 * pointW));
    }
    // pessoas das salas perto da camera
    for (const room of rooms) {
      if (!room.people.length || Math.abs(camera.position.z - room.z0) > 9) continue;
      for (const ps of room.people) {
        const t = time - ps.waveAt;
        const env = t < 0 ? 0 : t < 0.4 ? t / 0.4 : t < 2.8 ? 1 : t < 3.3 ? 1 - (t - 2.8) / 0.5 : 0;
        const e = env * env * (3 - 2 * env);
        poseSeated(ps.p, time + ps.phase, 0.2 * (1 - e));
        if (e > 0) { wave(ps.p, time, e); ps.p.lookAt(camera.position, e); }
      }
    }
  }

  function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function resize() {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    viewport = { width, height };
    const cap = compact() ? 1.6 : 1.75;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap, Math.sqrt(2600000 / (width * height))));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    baseFov = width / height < 0.8 ? 62 : width / height < 1.2 ? 56 : 48;
    camera.fov = fovNow ?? baseFov;
    camera.updateProjectionMatrix();
    invalidate();
  }

  let raf = 0;
  function invalidate() { dirty = true; if (!raf && visible && !obscured) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    if (!visible || obscured) return;
    const dt = Math.min(0.05 * (window.__expoFast || 1), clock.getDelta());
    step(dt);
    const busy = !!walking || !arrived;
    // parado: 30 quadros por segundo bastam
    if (busy || dirty || now - lastFrame > 32) {
      renderer.render(scene, camera);
      lastFrame = now; dirty = false;
    }
    raf = requestAnimationFrame(frame);
  }

  /* --- clique nas placas, portas e telas --- */
  const ray = new T.Raycaster();
  let down;
  canvasEl.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvasEl.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
    const r = canvasEl.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects([...clickable, ...rooms.map((x) => x.pivot)], true)[0];
    let o = hit?.object;
    while (o && o.userData.room === undefined) o = o.parent;
    if (o) hooks.open?.(o.userData.room);
  });
  canvasEl.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = canvasEl.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    canvasEl.style.cursor = 'default';
  });
  canvasEl.addEventListener('pointerleave', () => pointer.set(0, 0));

  /* --- carregamento --- */
  const watcher = new ResizeObserver(resize);
  watcher.observe(host);
  resize();

  const fontReady = (document.fonts?.load ? Promise.all([document.fonts.load('700 40px Sora'), document.fonts.load('800 40px Sora')]) : Promise.resolve()).catch(() => {});
  const img = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });

  const ready = (async () => {
    const gl = new GLTFLoader();
    const [gltf, anim, posts, logoTex, equipeImg] = await Promise.all([
      loadGlb(gl, file('heroi.glb')).catch((e) => { console.warn('heroi', e); return null; }),
      loadGlb(gl, file('anda.glb')).catch((e) => { console.warn('anda', e); return null; }),
      img(file('posts.jpg')),
      loader.loadAsync(file('logo-3d.webp')).catch(() => null),
      img(file('equipe.jpg')),
      fontReady,
    ]);
    postsImg = posts;
    // telas
    const screenTex = new Map();
    for (const room of rooms) {
      for (const [mat, variant] of room.screens) {
        const kind = { telas2: 'telas', zap: 'zap', headset: 'vendas' }[room.item.asset.shape] ?? room.item.asset.shape;
        const v = variant === 0 ? 0 : 2;
        const key = kind + v;
        if (!screenTex.has(key)) screenTex.set(key, tex(drawScreen(kind, v, L, { posts: postsImg, equipe: equipeImg }), renderer));
        const t = screenTex.get(key);
        mat.map = t; mat.color.setHex(variant ? 0xcfcfcf : 0xe6e6e6); mat.needsUpdate = true;
      }
    }
    // placas: redesenha com a fonte carregada
    for (const room of rooms) {
      const st = tex(signCanvas(room.item.id.replace('W—', ''), placa(room.i)), renderer);
      room.signMat.map.dispose(); room.signMat.map = st; room.signMat.needsUpdate = true;
    }
    if (logoTex) {
      logoTex.colorSpace = T.SRGBColorSpace; logoTex.anisotropy = 8;
      const lw = 2.7, lh = lw * logoTex.image.height / logoTex.image.width;
      logo = new T.Mesh(new T.PlaneGeometry(lw, lh), new T.MeshStandardMaterial({ map: logoTex, transparent: true, roughness: 0.35, metalness: 0.2,
        emissive: 0xffffff, emissiveMap: logoTex, emissiveIntensity: 0.55 }));
      logo.position.set(0, 1.95, END_Z + 0.1); scene.add(logo);
      const small = new T.Mesh(new T.PlaneGeometry(0.9, 0.9 * lh / lw), new T.MeshBasicMaterial({ map: logoTex, transparent: true }));
      small.position.set(0, 0.62, 0.312); desk.add(small);
    }
    // objetos dos servicos
    await Promise.all(rooms.map(async (room) => {
      try {
        const model = await createModel(room.item, 0, null);
        model.updateMatrixWorld(true);
        const b = new T.Box3().setFromObject(model);
        const size = b.getSize(V(0, 0, 0));
        const sc = 0.56 / Math.max(size.x, size.y, size.z);
        model.scale.multiplyScalar(sc);
        const c = b.getCenter(V(0, 0, 0)).multiplyScalar(sc);
        const holder = new T.Group();
        model.position.set(-c.x, -b.min.y * sc + 0.02, -c.z);
        model.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
        holder.add(model);
        room.pivot.add(holder);
      } catch (error) { hooks.assetError?.(room.item, error); }
    }));
    // personagem (se nao carregar, o escritorio aparece mesmo assim)
    if (!gltf || !anim) { heroReady = true; renderer.render(scene, camera); invalidate(); loadPeople(gl); return; }
    const model = gltf.scene;
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.frustumCulled = false;
      if (o.material) { o.material.envMapIntensity = 0.8; }
    });
    model.updateMatrixWorld(true);
    heroPoser = new Poser(model, hero);
    try {
      const glasses = makeGlasses(measureHead(model, heroPoser), {});
      heroPoser.b.Head.attach(glasses);
    } catch (e) { console.warn('oculos', e); }
    for (const clip of anim.animations) actions[clip.name] = retarget(clip, model, anim.scene);
    model.updateMatrixWorld(true);
    const hb = new T.Box3().setFromObject(model);
    const sc = 1.78 / (hb.max.y - hb.min.y);
    model.scale.multiplyScalar(sc);
    hero.add(model);
    mixer = new T.AnimationMixer(model);
    for (const name in actions) actions[name] = mixer.clipAction(actions[name]);
    actions.idle?.play(); activeAction = actions.idle;
    const st = standFor(route);
    hero.position.copy(st.p); heading = headingGoal = st.face;
    const pose = poseFor(route); eye.copy(pose.eye); look.copy(pose.look);
    heroReady = true;
    // compila e mostra o primeiro quadro
    renderer.compile(scene, camera);
    step(0.016);
    renderer.render(scene, camera);
    invalidate();
    loadPeople(gl);
  })();

  // Equipe nas salas: carrega depois que o escritorio ja apareceu
  async function loadPeople(gl) {
    const files = [...new Set(EQUIPE.flat().map((e) => e.f))];
    const src = {};
    await Promise.all(files.map(async (f) => {
      src[f] = await loadGlb(gl, file(f)).catch((e) => { console.warn(f, e); return null; });
    }));
    rooms.forEach((room) => {
      (EQUIPE[room.i] ?? []).forEach((who, k) => {
        const seat = room.seats[k];
        if (!seat || !src[who.f]) return;
        const frame = new T.Group();
        const model = SkeletonUtils.clone(src[who.f].scene);
        model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material.envMapIntensity = 0.8; } });
        frame.add(model);
        model.updateMatrixWorld(true);
        const p = new Poser(model, frame);
        if (who.glasses) {
          try { p.b.Head.attach(makeGlasses(measureHead(model, p), who.glasses)); } catch (e) { console.warn('oculos', e); }
        }
        const hipsY = p.b.Hips.getWorldPosition(V(0, 0, 0)).y;
        frame.position.set(0, 0.56 - hipsY, 0.04);
        seat.ws.add(frame);
        frame.updateMatrixWorld(true);
        const ps = { p, frame, phase: k * 1.7 + room.i, waveAt: -100 };
        poseSeated(p, ps.phase);
        room.people.push(ps);
      });
    });
    invalidate();
  }

  window.__expoDbg = () => ({ pointW, arrived, route, people: rooms.map((r) => r.people.length) });
  return {
    ready,
    move,
    rotate() {},
    setVisible(on) { visible = on; if (on) { clock.getDelta(); invalidate(); } },
    setObscured(on) { obscured = on; if (!on) { clock.getDelta(); invalidate(); } },
    stage(el, item, h) { return makeInspection(el, item, h); },
  };
}

/* ---------------- janela "Saiba mais": objeto girando ---------------- */

function makeInspection(host, item, hooks) {
  const canvasEl = document.createElement('canvas');
  const context = canvasEl.getContext('webgl2', { antialias: true, alpha: false });
  if (!context) { hooks.error?.(new Error('no webgl')); return { zoom() {}, dispose() {} }; }
  const renderer = new T.WebGLRenderer({ canvas: canvasEl, context });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  host.append(canvasEl);
  const scene = new T.Scene();
  scene.background = new T.Color(0x15171b);
  scene.environment = environmentFor(renderer);
  scene.add(new T.HemisphereLight(0xffffff, 0x302620, 0.9));
  const key = new T.DirectionalLight(0xffffff, 1.6); key.position.set(2, 4, 3); scene.add(key);
  const rim = new T.PointLight(0xff2440, 6, 8, 2); rim.position.set(-2, 1.2, -1.5); scene.add(rim);
  const camera = new T.PerspectiveCamera(35, 1, 0.04, 50);
  const pivot = new T.Group(); scene.add(pivot);
  let model, raf = 0, disposed = false, yaw = 0.3, pitch = 0, zoom = 1, diameter = 1, drag;
  const draw = () => {
    raf = 0;
    if (disposed) return;
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    const d = diameter * Math.max(1.7, 1.34 * height / width) * zoom;
    camera.aspect = width / height; camera.position.set(d * 0.14, d * 0.26, d); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
    if (!drag) yaw += 0.004;
    pivot.rotation.set(pitch, yaw, 0);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(draw);
  };
  createModel(item, hooks.finish ?? 0, null).then((m) => {
    if (disposed) { disposeModel(m); return; }
    model = m;
    const b = new T.Box3().setFromObject(m);
    const size = b.getSize(V(0, 0, 0));
    diameter = Math.max(size.x, size.y, size.z, 0.25);
    m.position.sub(b.getCenter(V(0, 0, 0)));
    pivot.add(m);
    raf = requestAnimationFrame(draw);
  }).catch((e) => hooks.error?.(e));
  canvasEl.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvasEl.setPointerCapture(e.pointerId); });
  canvasEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return;
    yaw += (e.clientX - drag.x) * 0.012; pitch = T.MathUtils.clamp(pitch + (e.clientY - drag.y) * 0.009, -0.7, 0.7);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvasEl.addEventListener(n, () => { drag = undefined; });
  return {
    zoom(dz) { zoom = T.MathUtils.clamp(zoom + dz, 0.63, 1.36); },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      if (model) disposeModel(model);
      renderer.dispose(); renderer.forceContextLoss(); canvasEl.remove();
    },
  };
}
