// Thiết kế sơ bộ theo mái thật: xếp tấm, chọn inverter, chia string, chọn dây và aptomat, bóc khối lượng.
// Chỉ để ra phương án ban đầu; kỹ sư điện phải tính lại trước khi thi công.
import {PANEL, INVERTERS} from './data.js';

const GAP = 0.02, AISLE = 0.6, T_MIN = 10, T_HOT = 70;
const RHO = 0.0225;               // Ω·mm²/m, đồng ở 90 °C
const STEP = 1.25, HOT_AIR = 0.91; // hệ số dòng; giảm tải XLPE ở 40 °C
export const DROP_AC = 0.02, DROP_DC = 0.01;
const SIZES = [2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];
// Khả năng mang dòng cáp đồng XLPE ở 30 °C, IEC 60364-5-52. B2: trong ống trên tường. C: cố định trực tiếp trên tường, giá đỡ.
const AMP = {
  B2: {1: [30, 40, 51, 69, 91, 119, 146, 175, 221, 265, 305, 334, 384, 459], 3: [26, 35, 44, 60, 80, 105, 128, 154, 194, 233, 268, 300, 340, 398]},
  C: {1: [33, 45, 58, 80, 107, 138, 171, 209, 269, 328, 382, 441, 506, 599], 3: [30, 40, 52, 71, 96, 119, 147, 179, 229, 278, 322, 371, 424, 500]},
};
const CB = [10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 225, 250, 320, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500];
export const breaker = i => CB.find(x => x >= i * STEP) ?? CB.at(-1);

// Xếp tấm trên một mặt mái chữ nhật: L ngang (theo xà gồ), W dốc (nóc xuống máng). edge: chừa mép.
function grid(L, W, edge, along, down, pitch, every) {
  const cols = Math.floor((L - 2 * edge + GAP) / (along + GAP) + 1e-9), rows = [];
  for (let y = edge; y + down <= W - edge + 1e-9;) {
    rows.push(y);
    y += pitch + (every && rows.length % every === 0 ? AISLE : 0);
  }
  return {cols: Math.max(0, cols), rows, along, down};
}
export function layout({L, W, edge, flat, big}) {
  const p = PANEL, tilt = flat ? Math.cos(10 * Math.PI / 180) : 1, space = flat ? 0.5 : GAP;
  const make = (along, down, every) => { const d = down * tilt, g = grid(L, W, edge, along, d, d + space, big && !flat ? every : 0); return {...g, n: g.cols * g.rows.length}; };
  const doc = {...make(p.b, p.a, 2), lay: 'dọc'}, ngang = {...make(p.a, p.b, 4), lay: 'ngang'};
  return ngang.n > doc.n ? ngang : doc;
}

const cold = PANEL.voc * (1 + PANEL.tv * (T_MIN - 25)), vCold = PANEL.vmp * (1 + PANEL.tp * (T_MIN - 25)), vHot = PANEL.vmp * (1 + PANEL.tp * (T_HOT - 25));
export function stringLimits(v) {
  return {max: Math.min(Math.floor(v.vmax / cold), Math.floor(v.hi / vCold)), min: Math.ceil(v.lo / vHot)};
}
// Chia n tấm thành các string; hai string trên cùng MPPT phải dài bằng nhau.
export function strings(v, n) {
  const {max, min} = stringLimits(v), byCurrent = Math.floor(Math.min(v.im / PANEL.imp, v.is / PANEL.isc)), per = Math.min(v.str / v.mppt, byCurrent);
  if (per < 1) return null;
  for (let k = Math.ceil(n / max); k <= v.mppt * Math.floor(per); k++) {
    const base = Math.floor(n / k), extra = n % k;
    if (base < min) return null;
    if (Math.ceil(extra / per) + Math.ceil((k - extra) / per) <= v.mppt) return [[extra, base + 1], [k - extra, base]].filter(x => x[0]).map(([count, len]) => ({count, len}));
  }
  return null;
}

export function pickInverter(n, phase, hybrid) {
  const kwp = n * PANEL.w / 1000, need = kwp / (hybrid ? 1.45 : 1.3);
  let best = null;
  for (const v of INVERTERS) {
    if (v.ph !== phase || !!v.hy !== hybrid) continue;
    for (let q = Math.max(1, Math.ceil(need / v.kw - 1e-9)); q <= Math.ceil(need / v.kw) + 2; q++) {
      const small = Math.floor(n / q), more = n % q, split = [[more, small + 1], [q - more, small]].filter(x => x[0]).map(([units, panels]) => ({units, panels, strings: panels ? strings(v, panels) : null}));
      if (split.some(s => !s.strings)) continue;
      const score = Math.max(1, v.kw * q / need) + 0.15 * (q - 1);
      if (!best || score < best.score - 1e-9) best = {v, q, split, score, ac: v.kw * q, ratio: kwp / (v.kw * q)};
      break;
    }
  }
  return best;
}

const drop = (i, len, s, ph) => (ph === 3 ? Math.sqrt(3) : 2) * i * len * RHO / s / (ph === 3 ? 380 : 220);
export function acCable(i, len, ph, route) {
  const cb = breaker(i);
  for (let runs = 1; runs <= 8; runs++) {
    const k = SIZES.findIndex((s, j) => AMP[route][ph][j] * HOT_AIR * (runs > 1 ? 0.8 : 1) * runs >= cb && drop(i / runs, len, s, ph) <= DROP_AC);
    if (k >= 0) return {s: SIZES[k], runs, cb, iz: AMP[route][ph][k] * HOT_AIR * (runs > 1 ? 0.8 : 1) * runs, drop: drop(i / runs, len, SIZES[k], ph)};
  }
  return null;
}
export function dcCable(len, series) {
  const f = s => 2 * PANEL.imp * len * RHO / s / (PANEL.vmp * series), s = [4, 6, 10].find(x => f(x) <= DROP_DC) ?? 10;
  return {s, drop: f(s)};
}
export const earth = s => s <= 16 ? s : s <= 35 ? 16 : SIZES.find(x => x >= s / 2);

// Hướng dốc của mái, hệ số sản lượng so với mái hướng Nam dốc nhẹ. Ước tính cho miền Nam, mái dốc 10 đến 15 độ.
export const FACING = {nam: ['Nam', 1], dong: ['Đông', 0.97], tay: ['Tây', 0.97], bac: ['Bắc', 0.93]};
export const ROOFS = {ton: 'Mái tôn', ngoi: 'Mái ngói', btong: 'Mái bê tông', khung: 'Khung thép trên sân thượng'};
const FEET = {ton: 'Chân bát chữ L, vít có ron chống dột', ngoi: 'Móc ngói inox', btong: 'Chân đế bê tông, khung nghiêng 10°', khung: 'Kẹp xà gồ khung thép'};

// d: {faces:[{L,W,dir}], roof, edge, block (m² vật cản), dc, ac, route}; phase, batt, want: số tấm muốn lắp; type
export function design(d, {type, phase, batt, want}) {
  const faces = d.faces.filter(f => f.L > 0 && f.W > 0).map(f => ({...f, ...layout({L: f.L, W: f.W, edge: d.edge, flat: d.roof === 'btong', big: type !== 'home'})}));
  const fit = Math.max(0, faces.reduce((a, f) => a + f.n, 0) - Math.ceil(d.block / (PANEL.a * PANEL.b)));
  const n = Math.min(want, fit), roofArea = faces.reduce((a, f) => a + f.L * f.W, 0), out = {faces, fit, n, roofArea, kwp: n * PANEL.w / 1000, short: want > fit};
  // Ưu tiên mặt mái có hướng tốt trước.
  let left = n, weight = 0;
  for (const f of [...faces].sort((a, b) => FACING[b.dir][1] - FACING[a.dir][1])) { f.use = Math.min(left, f.n); left -= f.use; weight += f.use * FACING[f.dir][1]; }
  if (!n) return out;
  out.face = weight / n;
  const inv = pickInverter(n, phase, batt > 0);
  if (!inv) return out;
  const {v, q, split} = inv, byLen = new Map();
  for (const s of split) for (const x of s.strings) byLen.set(x.len, (byLen.get(x.len) ?? 0) + x.count * s.units);
  const series = [...byLen].map(([len, count]) => ({len, count}));
  const count = series.reduce((a, s) => a + s.count, 0), shortest = Math.min(...series.map(s => s.len)), longest = Math.max(...series.map(s => s.len));
  const dc = dcCable(d.dc, shortest), ac = acCable(v.ia, d.ac, phase, d.route), total = v.ia * q, main = breaker(total);
  const rows = faces.flatMap(f => { const r = []; for (let u = f.use; u > 0; u -= f.cols) r.push([Math.min(u, f.cols), f.along]); return r; });
  const rail = rows.reduce((a, [c, w]) => a + 2 * c * (w + GAP), 0), feet = rows.reduce((a, [c, w]) => a + 2 * (Math.ceil(c * (w + GAP) / 1.2) + 1), 0);
  const mid = rows.reduce((a, [c]) => a + 2 * (c - 1), 0), end = rows.length * 4, m = x => Math.ceil(x * 1.1), pole = phase === 3 ? '3P' : '2P';
  const core = phase === 3 ? '4x' : '2x', ct = [100, 300, 600, 1000, 2000].find(x => x >= total * STEP) ?? 2000;
  const boq = [
    ['Thiết bị chính', [
      [`Tấm pin ${PANEL.name}, ${PANEL.w} Wp`, 'tấm', n],
      [`Inverter ${v.hy ? 'hybrid' : 'hòa lưới'} ${v.name}, ${v.kw} kW`, 'máy', q],
      ...(batt ? [[`Pin lưu trữ LFP, tổng ${batt.toLocaleString('vi-VN')} kWh, ${v.kw <= 18 ? 'áp thấp 48 V' : 'áp cao'}`, 'hệ', 1]] : [])]],
    ['Khung giá đỡ', [
      ['Thanh ray nhôm', 'm', Math.ceil(rail * 1.05)], [FEET[d.roof], 'bộ', feet], ['Kẹp giữa', 'cái', Math.ceil(mid * 1.05)], ['Kẹp biên', 'cái', end]]],
    ['Dây và đầu nối', [
      [`Cáp DC ${dc.s} mm²`, 'm', m(count * 2 * d.dc)], ['Đầu nối MC4', 'cặp', count * 2],
      ...(ac ? [[`Cáp AC Cu/XLPE/PVC ${ac.runs > 1 ? ac.runs + ' sợi ' : ''}${core}${ac.s} mm²`, 'm', m(d.ac * q * ac.runs)], [`Dây tiếp địa ${earth(ac.s)} mm²`, 'm', m(d.ac * q + d.dc)]] : [])]],
    ['Tủ điện, bảo vệ, đo đếm', [
      [`Aptomat AC ${pole} ${breaker(v.ia)} A, mỗi inverter`, 'cái', q], ...(q > 1 ? [[`Aptomat tổng ${pole} ${main} A`, 'cái', 1]] : []),
      ['Chống sét lan truyền DC', 'bộ', q], ['Chống sét lan truyền AC', 'bộ', 1], ['Cọc và hộp kiểm tra tiếp địa', 'bộ', 1],
      [phase === 3 ? `Smart meter 3 pha và 3 CT ${ct} A` : 'CT hoặc smart meter 1 pha', 'bộ', 1], ['Data logger WiFi, LAN', 'bộ', Math.ceil(q / 10)]]],
  ];
  return {...out, inv, series, count, shortest, longest, dc, ac, total, main, boq, cold: cold * longest, hot: vHot * shortest, limits: stringLimits(v), kg: n * PANEL.kg};
}
