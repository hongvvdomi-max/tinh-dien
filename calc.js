// Phần tính toán, không đụng tới giao diện để kiểm thử được bằng node.
import {DATA} from './data.js';

export const YEARS = 25;
const BATT_USABLE = 0.9, BATT_EFF = 0.9;
const SELL_CAP = 0.5;             // Nghị định 243/2026: bán tối đa 50% sản lượng phát
const WEATHER = [0.5, 1, 1.5];    // ngày âm u, trung bình, nắng to: mỗi loại 1/3 số ngày
const SUN = Array.from({length: 12}, (_, i) => Math.sin(Math.PI * (i + 0.5) / 12));
const SUN_SUM = SUN.reduce((a, b) => a + b);
const DAYS = 365 / 12;
// Điện dùng ngoài giờ nắng chia theo khung giờ: cao điểm 17h30-22h30 (trừ Chủ nhật), thấp điểm 0h-6h.
const NIGHT = {peak: 0.6 * 6 / 7, normal: 0.15 + 0.6 / 7, low: 0.25};

const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);

// T là biểu giá; bỏ trống thì lấy biểu giá mặc định trong data.js.
export function homeBill(kwh, vat, T = DATA.tariff) {
  let from = 0, t = 0;
  for (const [to, p] of T.home.tiers) {
    if (kwh <= from) break;
    t += (Math.min(kwh, to) - from) * p;
    from = to;
  }
  return t * (1 + vat / 100);
}

function touAverage(type, day, T) {
  const p = T[type], n = 1 - day / 100;
  return day / 100 * p.normal + n * (NIGHT.peak * p.peak + NIGHT.normal * p.normal + NIGHT.low * p.low);
}

export function monthlyBill(type, kwh, day, vat, T = DATA.tariff) {
  return type === 'home' ? homeBill(kwh, vat, T) : kwh * touAverage(type, day, T) * (1 + vat / 100);
}

export function kwhFromBill(type, money, day, vat, T = DATA.tariff) {
  if (type !== 'home') return money / (touAverage(type, day, T) * (1 + vat / 100));
  let left = money / (1 + vat / 100), from = 0;
  for (const [to, p] of T.home.tiers) {
    if (left <= (to - from) * p) return from + left / p;
    left -= (to - from) * p;
    from = to;
  }
}

// Vốn trọn gói theo định mức, đồng. Các khoảng nối thẳng để giá không nhảy bậc.
export function capex(o, kwp) {
  const line = (a, b, x) => a + b * x, low = x => line(o.n3a, o.n3b, x), big = x => line(o.nba, o.nbb, x), fac = x => line(o.npa, o.npb, x);
  const mix = (x, x0, y0, x1, y1) => y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  let m;
  if (o.type === 'home' && o.phase === 1 && kwp <= 12) m = line(o.n1a, o.n1b, kwp);
  else if (kwp <= 25) m = low(kwp);
  else if (kwp < 50) m = mix(kwp, 25, low(25), 50, big(50));
  else if (o.type !== 'prod' || kwp <= 200) m = big(kwp);
  else if (kwp < 250) m = mix(kwp, 200, big(200), 250, fac(250));
  else m = fac(kwp);
  if (!kwp) m = 0;
  return (m + Math.min(o.batt, 40) * o.battPrice + Math.max(0, o.batt - 40) * o.bessPrice) * o.adj / 100 * 1e6;
}

// Một tháng vận hành, sun là kWh/kWp của tháng đó.
function month(o, kwp, sun) {
  const load = o.kwh / DAYS, dayHour = load * o.day / 100 / 12, night = load * (1 - o.day / 100), gen = kwp * sun / DAYS;
  let direct = 0, fromBatt = 0, spare = 0;
  for (const w of WEATHER) {
    const g = gen * w, d = sum(SUN, s => Math.min(g * s / SUN_SUM, dayHour));
    const charge = Math.min(g - d, o.batt * BATT_USABLE, night / BATT_EFF);
    direct += d; fromBatt += charge * BATT_EFF; spare += g - d - charge;
  }
  const k = DAYS / WEATHER.length;
  direct *= k; fromBatt *= k; spare *= k;
  let saving;
  if (o.type === 'home') saving = homeBill(o.kwh, o.vat, o.tariff) - homeBill(Math.max(0, o.kwh - direct - fromBatt), o.vat, o.tariff);
  else {
    // Pin xả vào giờ cao điểm trước, rồi tới giờ bình thường, thấp điểm.
    const p = (o.tariff ?? DATA.tariff)[o.type], n = night * DAYS;
    let left = fromBatt;
    saving = direct * p.normal;
    for (const h of ['peak', 'normal', 'low']) {
      const use = Math.min(left, n * NIGHT[h]);
      saving += use * p[h]; left -= use;
    }
    saving *= 1 + o.vat / 100;
  }
  return {total: gen * DAYS, used: direct + fromBatt, fromBatt, spare, saving};
}

export function year(o, kwp) {
  const months = o.sun.map(s => month(o, kwp, s)), t = k => sum(months, m => m[k]);
  const total = t('total'), spare = t('spare'), sold = o.sell ? Math.min(spare, total * SELL_CAP) : 0;
  return {months, total, used: t('used'), fromBatt: t('fromBatt'), spare, sold, saving: t('saving'), income: sold * o.sellPrice};
}

// Công suất đề xuất, tính bằng số tấm. Diện tích mái không giới hạn kết quả, chỉ dùng để nhắc.
export function recommend(o) {
  const kw = o.panelW / 1000, need = o.kwh * 12 / sum(o.sun) / kw;
  if (o.goal !== 'fast') return Math.max(1, Math.round(need * o.cover / 100));
  // Nhanh hoàn vốn: số tấm lớn nhất mà phần thêm vào vẫn hoàn vốn trong o.margin năm.
  const top = Math.ceil(need * 2), step = Math.max(1, Math.ceil(top / 200));
  let best = 0, v0 = 0, c0 = 0;
  for (let n = step; n <= top; n += step) {
    const r = year(o, n * kw), v = r.saving + r.income, c = capex({...o, batt: 0}, n * kw), fixed = n === step ? capex({...o, batt: 0}, 1e-9) : 0;
    const dc = c - c0 - fixed;
    if ((v - v0 - o.upkeep / 100 * dc) * o.margin >= dc) best = n;
    v0 = v; c0 = c;
  }
  return Math.max(1, best);
}

// Dòng tiền YEARS năm. k: hệ số chỉnh {cost, gain, growth} cho các kịch bản.
export function cashflow(o, r, cost, k = {}) {
  cost *= k.cost ?? 1;
  const growth = k.growth ?? o.growth, rows = [{y: 0, gen: 0, saving: 0, income: 0, upkeep: 0, net: -cost, cum: -cost}];
  let payback = null, npv = -cost;
  for (let y = 1; y <= YEARS; y++) {
    const d = (1 - o.degrade / 100) ** (y - 1) * (k.gain ?? 1);
    const saving = r.saving * d * (1 + growth / 100) ** (y - 1), income = r.income * d, upkeep = o.upkeep / 100 * cost;
    const net = saving + income - upkeep, before = rows[y - 1].cum, cum = before + net;
    if (payback === null && before < 0 && cum >= 0) payback = y - 1 - before / net;
    npv += net / (1 + o.disc / 100) ** y;
    rows.push({y, gen: r.total * d, saving, income, upkeep, net, cum});
  }
  const at = i => sum(rows, x => x.net / (1 + i) ** x.y);
  let irr = null, lo = -0.5, hi = 5;
  if (at(lo) > 0 && at(hi) < 0) { for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (at(m) > 0) lo = m; else hi = m; } irr = lo; }
  // Giá điện mặt trời tự làm: vốn và bảo trì chia cho sản lượng, đều quy về hiện tại.
  const pv = f => sum(rows, x => f(x) / (1 + o.disc / 100) ** x.y);
  return {rows, payback, npv, irr, profit: rows[YEARS].cum, lcoe: (cost + pv(x => x.upkeep)) / pv(x => x.gen)};
}

// o: {type, phase, goal, kwh, day, vat, sun[12], batt, sell, tariff, ...DATA.defaults}
export function plan(o, panels) {
  const suggested = recommend(o), n = panels ?? suggested, kwp = n * o.panelW / 1000, r = year(o, kwp), cost = capex(o, kwp);
  const bill = monthlyBill(o.type, o.kwh, o.day, o.vat, o.tariff);
  // Mức tốt nhất có thể: dùng hết điện mặt trời làm ra, như cách nhiều bảng giá trên thị trường đang ghi.
  const fullUse = Math.min(o.kwh, r.total / 12), full = 12 * (bill - monthlyBill(o.type, o.kwh - fullUse, o.day, o.vat, o.tariff));
  return {suggested, panels: n, kwp, cost, bill, ...r, ...cashflow(o, r, cost), billAfter: Math.max(0, bill - r.saving / 12),
    paybackFull: cost / Math.max(1, full - o.upkeep / 100 * cost), area: kwp * (o.type === 'home' ? o.m2home : o.m2biz)};
}
