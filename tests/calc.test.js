import test from 'node:test';
import assert from 'node:assert/strict';
import {homeBill, kwhFromBill, monthlyBill, plan, recommend, year, capex, YEARS} from '../calc.js';
import {DATA, INVERTERS, PANEL} from '../data.js';
import {layout, strings, stringLimits, pickInverter, acCable, design, breaker} from '../design.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} khác ${b}`);
const hcm = DATA.regions.find(r => r.id === 'tp-ho-chi-minh');
const base = {...DATA.defaults, type: 'home', phase: 1, goal: 'cover', kwh: 600, day: 45, vat: 8, sun: hcm.m, batt: 0, sell: false};

test('dữ liệu: 34 tỉnh, TP.HCM 1.426 kWh/kWp', () => { assert.equal(DATA.regions.length, 34); assert.equal(hcm.y, 1426); });

test('hóa đơn 5 bậc, tính tay', () => {
  near(homeBill(100, 0), 190100);
  near(homeBill(300, 0), 190100 + 228900 + 289400);
  near(homeBill(800, 8), (190100 + 228900 + 578800 + 1036800 + 384400) * 1.08);
});

test('đổi tiền sang kWh rồi đổi lại ra đúng số tiền', () => {
  for (const t of ['home', 'biz', 'prod']) for (const m of [50e3, 1.5e6, 9e6, 5e8]) near(monthlyBill(t, kwhFromBill(t, m, 55, 8), 55, 8), m);
});

test('điện phát = tự dùng + hao pin + dư, tiết kiệm không quá hóa đơn', () => {
  for (const type of ['home', 'biz', 'prod']) for (const batt of [0, 5, 500]) {
    const o = {...base, type, batt}, r = year(o, 6);
    near(r.total, r.used + r.fromBatt / 0.9 - r.fromBatt + r.spare); near(r.total, 6 * 1426);
    assert.ok(year(o, 500).saving <= 12 * monthlyBill(type, o.kwh, o.day, o.vat) * (1 + 1e-9));
  }
});

test('bán điện dư tối đa 50%', () => {
  assert.equal(year(base, 20).income, 0);
  const r = year({...base, sell: true}, 20); near(r.sold, r.total * 0.5);
});

test('công suất tăng đều theo tiền điện, không đứt quãng ở 12 triệu', () => {
  for (const type of ['home', 'biz', 'prod']) {
    let was = 0;
    for (let b = 1; b <= 400; b += 0.5) {
      const n = recommend({...base, type, kwh: kwhFromBill(type, b * 1e6, 45, 8)});
      assert.ok(n >= was && (b === 1 || n - was <= 5), `${type} ${b} triệu: ${was} rồi ${n}`); was = n;
    }
  }
});

test('vốn tăng theo công suất, nối liền giữa các mức', () => {
  for (const [type, phase] of [['home', 3], ['biz', 3], ['prod', 3]]) {
    let was = 0;
    for (let k = 2; k < 1500; k += 0.5) { const c = capex({...base, type, phase}, k); assert.ok(c > was && c - was < 12e6 || k === 2, `${type} ${k}`); was = c; }
  }
  near(capex(base, 5), (27.5 + 7.7 * 5) * 1e6); near(capex({...base, batt: 50}, 5) - capex(base, 5), (40 * 4 + 10 * 4.8) * 1e6);
  near(capex({...base, adj: 110}, 5), capex(base, 5) * 1.1);
});

test('dòng tiền: hoàn vốn, IRR, NPV khớp nhau', () => {
  const p = plan(base), y = Math.floor(p.payback);
  assert.ok(p.rows[y].cum < 0 && p.rows[y + 1].cum >= 0); assert.equal(p.rows.length, YEARS + 1);
  near(p.rows.reduce((a, x) => a + x.net / (1 + p.irr) ** x.y, 0) / p.cost, 0, 1e-6);
  assert.ok((p.npv > 0) === (p.irr > base.disc / 100));
  assert.ok(p.paybackFull <= p.payback);
  assert.equal(plan({...base, adj: 2000}).payback, null);
});

test('nhanh hoàn vốn thì hệ nhỏ hơn và hoàn vốn sớm hơn', () => {
  for (const kwh of [600, 1500, 4000]) { const a = plan({...base, kwh, phase: 3}), b = plan({...base, kwh, phase: 3, goal: 'fast'}); assert.ok(b.panels <= a.panels && b.payback <= a.payback + 0.3, `${kwh}: ${a.panels} ${a.payback} / ${b.panels} ${b.payback}`); }
});

test('xếp tấm không tràn mái', () => {
  for (const flat of [false, true]) for (const [L, W] of [[10, 6], [3, 3], [50, 20], [1, 1]]) {
    const g = layout({L, W, edge: 0.5, flat, big: L > 20});
    assert.equal(g.n, g.cols * g.rows.length);
    if (g.n) assert.ok(g.cols * g.along + (g.cols - 1) * 0.02 <= L - 1 + 1e-6 && g.rows.at(-1) + g.down <= W - 0.5 + 1e-6);
  }
  assert.equal(layout({L: 10, W: 6, edge: 0.5}).n, 14);
});

test('string luôn trong giới hạn điện áp, dòng và số cổng; đủ số tấm', () => {
  for (const v of INVERTERS) for (let n = 1; n <= 400; n++) {
    const s = strings(v, n); if (!s) continue;
    const {max, min} = stringLimits(v), k = s.reduce((a, x) => a + x.count, 0);
    assert.equal(s.reduce((a, x) => a + x.count * x.len, 0), n);
    assert.ok(k <= v.str && s.every(x => x.len <= max && x.len >= min));
    assert.ok(max * PANEL.voc * 1.0375 <= v.vmax);
  }
});

test('chọn được inverter từ 3 tới 1.800 tấm, không quá tải DC', () => {
  for (const [ph, a, b] of [[1, 5, 40], [3, 14, 1800]]) for (const hy of [false, true]) for (let n = a; n <= b; n += n > 100 ? 37 : 1) {
    const i = pickInverter(n, ph, hy); assert.ok(i, `${n} tấm ${ph} pha ${hy}`);
    assert.equal(i.split.reduce((s, x) => s + x.units * x.panels, 0), n); assert.ok(i.ratio <= 1.5, `${n}: ${i.ratio}`);
  }
});

test('dây AC: chịu được aptomat, sụt áp trong 2%, dài hơn thì không nhỏ đi', () => {
  for (const v of INVERTERS) for (const route of ['B2', 'C']) { let s = 0; for (const len of [5, 20, 60, 120]) {
    const c = acCable(v.ia, len, v.ph, route); assert.ok(c && c.iz >= c.cb && c.cb >= v.ia * 1.25 && c.drop <= 0.02, v.name + len); assert.ok(c.s * c.runs >= s); s = c.s * c.runs; } }
  assert.equal(breaker(22.7), 32);
});

test('thiết kế trọn: mái nhỏ thì cắt số tấm', () => {
  const d = {faces: [{L: 10, W: 6, dir: 'nam'}, {L: 0, W: 0, dir: 'bac'}], roof: 'ton', edge: 0.5, block: 0, dc: 15, ac: 10, route: 'B2'};
  const a = design(d, {type: 'home', phase: 1, batt: 0, want: 8}), b = design(d, {type: 'home', phase: 1, batt: 0, want: 40});
  assert.equal(a.n, 8); assert.equal(a.inv.v.kw, 5); assert.equal(b.n, 14); assert.ok(b.short);
  assert.equal(design({...d, block: 1000}, {type: 'home', phase: 1, batt: 0, want: 8}).n, 0);
});

test('thuế GTGT đổi theo ngày', () => { assert.equal(DATA.vat(new Date(2026, 11, 31, 23)), 8); assert.equal(DATA.vat(new Date(2027, 0, 1)), 10); });
