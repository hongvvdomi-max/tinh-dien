import {DATA, PANEL} from './data.js';
import {plan, cashflow, kwhFromBill, monthlyBill, YEARS} from './calc.js';
import {design, breaker, DROP_DC, FACING, ROOFS} from './design.js';

const $ = s => document.querySelector(s), f = $('#f'), df = $('#d'), KEY = 'domi-dutoan', KEYC = 'domi-dutoan-caidat';
const MINDMAP = 'https://hongvvdomi-max.github.io/so-do-tu-duy/';
const nf = (x, d = 0) => x.toLocaleString('vi-VN', {maximumFractionDigits: d});
const dong = x => { // 1.234.000 → 1,23 triệu
  const a = Math.abs(x);
  return a >= 999.5e6 ? nf(x / 1e9, 2) + ' tỷ' : a >= 1e6 ? nf(x / 1e6, a < 10e6 ? 2 : a < 100e6 ? 1 : 0) + ' triệu' : nf(Math.round(x / 1000) * 1000) + ' đ';
};
const years = p => p === null ? `Trên ${YEARS} năm` : nf(p, 1) + ' năm';
const pct = (x, d = 0) => nf(x * 100, d) + '%';
const USE = {home: 'nhà ở', biz: 'kinh doanh', prod: 'sản xuất'};
const region = id => DATA.regions.find(r => r.id === id) || DATA.regions.find(r => r.id === 'tp-ho-chi-minh');

// S: những gì nhập ở màn hình chính. C: thông số người dùng đã sửa trong Cài đặt.
const initial = () => ({type: 'home', phase: 1, goal: 'cover', unit: 'vnd', amount: 3000000, region: 'tp-ho-chi-minh', day: DATA.dayShare.home, roof: 0, batt: 0, sell: 0, panels: null,
  L1: 0, W1: 0, d1: 'nam', L2: 0, W2: 0, d2: 'bac', rt: 'ton', edge: 0.5, block: 0, dc: 15, ac: 10, route: 'B2'});
const PICK = {type: Object.keys(DATA.dayShare), goal: ['cover', 'fast'], unit: ['vnd', 'kwh'], d1: Object.keys(FACING), d2: Object.keys(FACING), rt: Object.keys(ROOFS), route: ['B2', 'C']};
let S = initial(), C = {}, R = null, D = null, O = null, guest = false, tab = 1, allYears = false;

const T = DATA.tariff;
const AUTO = {...DATA.defaults, ...Object.fromEntries(DATA.regions.map(r => ['y_' + r.id, r.y])),
  ...Object.fromEntries(T.home.tiers.map(([, p], i) => ['home' + i, p])),
  ...Object.fromEntries(['biz', 'prod'].flatMap(t => Object.entries(T[t]).map(([k, p]) => [`${t}_${k}`, p])))};
const auto = k => k === 'vat' ? DATA.vat(new Date()) : AUTO[k];
const cfg = k => C[k] ?? auto(k);
const tariff = () => ({home: {tiers: T.home.tiers.map(([to], i) => [to, cfg('home' + i)])},
  ...Object.fromEntries(['biz', 'prod'].map(t => [t, Object.fromEntries(Object.keys(T[t]).map(k => [k, cfg(`${t}_${k}`)]))]))});
const positive = k => /^(y_|home|biz_|prod_|n.b$)/.test(k) || ['panelW', 'm2home', 'm2biz', 'margin', 'cover', 'adj'].includes(k);
const valid = (k, v) => (k === 'vat' || Object.hasOwn(AUTO, k)) && Number.isFinite(v) && v >= 0 && !(positive(k) && !v) && !(['vat', 'degrade', 'upkeep', 'growth', 'disc'].includes(k) && v > 100);

function load(o, c) {
  S = initial(); C = {};
  for (const k in S) {
    if (!(k in o)) continue;
    const v = o[k];
    if (PICK[k]) { if (PICK[k].includes(v)) S[k] = v; }
    else if (k === 'region') S.region = region(v).id;
    else if (v !== null && Number.isFinite(+v) && +v >= 0) S[k] = +v || (k === 'panels' ? null : 0);
  }
  S.day = Math.min(90, Math.max(10, S.day)); S.phase = S.phase === 3 ? 3 : 1;
  for (const k in c) if (valid(k, +c[k]) && +c[k] !== auto(k)) C[k] = +c[k];
}

// 1.901 (chấm hàng nghìn), 10,5 (phẩy thập phân); 10.5 cũng hiểu là mười phẩy năm.
const number = v => { v = v.trim(); return !v ? NaN : +(/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(v) ? v.replace(/\./g, '') : v).replace(',', '.'); };
const parse = (v, kind) => kind === 'int' ? +v.replace(/\D/g, '') : Math.max(0, number(v) || 0);
const show = (k, kind) => (['roof', 'batt', 'amount', 'block', 'L1', 'W1', 'L2', 'W2'].includes(k) && !S[k]) ? '' : nf(S[k], kind === 'int' ? 0 : 2);

function el(t, a, ...c) { const e = document.createElement(t); for (const k in a) e.setAttribute(k, a[k]); e.append(...c); return e; }
function sv(t, a, ...c) { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); e.append(...c); return e; }
const tile = ([a, b, c]) => el('div', {}, el('dt', {}, a), el('dd', {}, b, ...(c ? [el('small', {}, c)] : [])));
const line = ([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b));
const note = (id, t) => { $(id).textContent = t || ''; $(id).hidden = !t; };

// ---- Tab thiết kế: ô nhập từng mặt mái
document.querySelectorAll('.tri').forEach(box => {
  const i = +box.dataset.face + 1;
  const inp = (k, name) => el('div', {class: 'field'}, el('label', {for: k + i}, name), el('div', {class: 'inp'}, el('input', {id: k + i, name: k + i, inputmode: 'decimal', placeholder: i === 1 ? '' : '0'}), el('span', {}, 'm')));
  box.append(inp('L', 'Chiều ngang'), inp('W', 'Chiều dốc'), el('div', {class: 'field'}, el('label', {for: 'd' + i}, 'Hướng dốc'),
    el('div', {class: 'inp'}, el('select', {id: 'd' + i, name: 'd' + i}, ...Object.entries(FACING).map(([v, [n]]) => el('option', {value: v}, n))))));
});
$('#rt').append(...Object.entries(ROOFS).map(([v, n]) => el('option', {value: v}, n)));
$('#region').append(...DATA.regions.map(r => el('option', {value: r.id}, r.name)));

// Chưa nhập mái thì tạm lấy một mặt hình chữ nhật tỷ lệ 5:3 đủ cho hệ ở tab 1, hoặc theo diện tích đã khai.
const guessRoof = () => { const a = S.roof || R.area * 1.25, W = Math.max(3.5, Math.round(Math.sqrt(a * 0.6) * 2) / 2); return {L: Math.max(2, Math.round(a / W * 2) / 2), W}; };

function fill() {
  for (const k of ['type', 'goal']) f[k].value = S[k];
  f.phase.value = S.phase; f.region.value = S.region; f.day.value = S.day; f.sell.checked = !!S.sell;
  for (const e of f.querySelectorAll('[data-k]')) if (e !== document.activeElement) e.value = show(e.name, e.dataset.k);
  const g = R && !S.L1 && !S.W1 ? guessRoof() : null;
  for (const e of df.elements) {
    if (!e.name || e === document.activeElement) continue;
    e.value = e.tagName === 'SELECT' ? S[e.name] : show(e.name);
    if (g && e.name === 'L1') e.placeholder = nf(g.L, 1);
    if (g && e.name === 'W1') e.placeholder = nf(g.W, 1);
  }
}

const kwh = () => S.unit === 'kwh' ? S.amount : kwhFromBill(S.type, S.amount, S.day, cfg('vat'), tariff());
const bill = k => monthlyBill(S.type, k, S.day, cfg('vat'), tariff());
const phase = () => S.type === 'home' ? S.phase : 3;
const options = () => {
  const reg = region(S.region), y = cfg('y_' + reg.id);
  return {...Object.fromEntries(Object.keys(DATA.defaults).map(n => [n, cfg(n)])), type: S.type, phase: phase(), goal: S.goal, day: S.day, batt: S.batt, sell: !!S.sell,
    kwh: kwh(), vat: cfg('vat'), sun: reg.m.map(m => m * y / reg.y), tariff: tariff()};
};

function render() {
  const k = kwh(), vnd = S.unit === 'vnd', reg = region(S.region), y = cfg('y_' + reg.id);
  $('#amountL').textContent = vnd ? 'Tiền điện mỗi tháng, gồm thuế' : 'Điện dùng mỗi tháng';
  $('#amountU').textContent = vnd ? 'đồng' : 'kWh';
  $('#amountH').textContent = !S.amount ? '' : vnd ? `Khoảng ${nf(k)} kWh mỗi tháng` : `Khoảng ${dong(bill(k))} mỗi tháng, gồm thuế`;
  $('#swap').textContent = vnd ? 'Nhập theo kWh' : 'Nhập theo tiền';
  $('#regionH').textContent = `${nf(y / 365, 1)} giờ nắng quy đổi mỗi ngày, ${nf(y)} kWh/kWp mỗi năm${y === reg.y ? ' theo EVN' : ', số bạn đã sửa'}`;
  $('#dayV').textContent = S.day + '%';
  $('#day').style.setProperty('--p', (S.day - 10) / 80 * 100 + '%');
  $('#dayH').textContent = S.day < 35 ? 'Đi vắng ban ngày, dùng nhiều buổi tối' : S.day < 60 ? 'Ban ngày có người dùng điện' : 'Dùng nhiều ban ngày: máy lạnh, máy móc, cửa hàng';
  $('#phaseBox').hidden = S.type !== 'home';
  $('#goalH').textContent = S.goal === 'cover' ? `Điện làm ra bằng ${nf(cfg('cover'))}% điện dùng cả tháng` : `Dừng ở cỡ mà tấm cuối cùng vẫn hoàn vốn trong ${nf(cfg('margin'), 1)} năm`;
  $('#srcA').textContent = `Mỗi năm trừ ${nf(cfg('upkeep'), 2)}% vốn cho bảo trì và dự phòng thay thiết bị. Tấm pin giảm sản lượng ${nf(cfg('degrade'), 2)}% mỗi năm. Lãi suất chiết khấu ${nf(cfg('disc'), 1)}%.`;
  $('#srcOwn').hidden = !Object.keys(C).length;
  O = options(); R = S.amount ? plan(O, S.panels) : null;
  note('#msg', R ? '' : 'Nhập tiền điện mỗi tháng để xem kết quả.');
  $('#res').hidden = !R; $('#share').disabled = !R;
  for (const e of document.querySelectorAll('.empty')) e.hidden = !!R;
  for (const e of document.querySelectorAll('.has')) e.hidden = !R;
  D = null;
  if (!R) return;
  [tab1, tab2, tab3][tab - 1]();
}

function tab1() {
  const own = R.panels !== R.suggested;
  $('#heroL').textContent = own ? 'Hệ bạn chọn' : 'Công suất đề xuất';
  $('#kwp').textContent = nf(R.kwp, 2) + ' kWp';
  $('#panels').textContent = nf(R.panels) + ' tấm';
  $('#minus').disabled = R.panels <= 1;
  $('#back').hidden = !own;
  $('#back').textContent = `Về mức đề xuất: ${nf(R.suggested)} tấm`;
  const gain = R.saving + R.income;
  $('#tiles').replaceChildren(...[
    ['Vốn trọn gói tham khảo', dong(R.cost), S.batt ? `gồm pin ${nf(S.batt, 1)} kWh` : 'không có pin lưu trữ'],
    ['Tiết kiệm mỗi năm', dong(gain), `khoảng ${dong(gain / 12)} mỗi tháng`],
    ['Hoàn vốn', years(R.payback), 'theo mức dùng ban ngày đã chọn'],
    ['Sản lượng mỗi năm', nf(R.total) + ' kWh', `tự dùng được ${pct(R.used / R.total)}`],
    ['Hóa đơn còn lại', dong(R.billAfter), `hiện nay ${dong(R.bill)}`],
    ['Diện tích mái cần', nf(R.area) + ' m²', `tấm ${nf(cfg('panelW'))} Wp, gồm lối đi`]].map(tile));
  note('#roofN', !S.roof ? '' : S.roof < R.area ? `Mái ${nf(S.roof)} m² chưa đủ, hệ này cần khoảng ${nf(R.area)} m². Kết quả vẫn tính theo tiền điện; xem số tấm lắp được thật ở tab Thiết kế chi tiết.` : `Mái ${nf(S.roof)} m² đủ chỗ cho hệ này.`);
  $('#roofN').classList.toggle('ok', S.roof >= R.area);
  note('#phaseN', S.type === 'home' && S.phase === 1 && R.kwp > 12 ? 'Hệ trên 12 kWp nên dùng điện 3 pha. Giá đang tính theo hệ 3 pha.' : '');
  $('#fullN').textContent = `Nếu dùng hết điện mặt trời làm ra, hệ này hoàn vốn trong ${years(R.paybackFull)}. Nhiều bảng giá ngoài thị trường đang ghi theo cách này.`;
  const now = R.months.map(() => R.bill), after = R.months.map(m => Math.max(0, R.bill - m.saving));
  bars('#bills', [['Hiện nay', '#7fb2e0', now], ['Sau khi lắp', '#ffbc51', after]], i => 'T' + (i + 1), i => 'Tháng ' + (i + 1), 170);
}

function tab2() {
  const gain = R.saving + R.income;
  $('#fT').textContent = R.payback === null ? `Hệ ${nf(R.kwp, 2)} kWp chưa hoàn vốn trong ${YEARS} năm` : `Bỏ ra ${dong(R.cost)}, thu lại đủ sau ${years(R.payback)}`;
  $('#fS').textContent = `Hệ ${nf(R.kwp, 2)} kWp, ${nf(R.panels)} tấm${S.batt ? `, pin ${nf(S.batt, 1)} kWh` : ''} cho ${USE[S.type]} tại ${region(S.region).name}, tiền điện ${dong(R.bill)} mỗi tháng.`;
  $('#fTiles').replaceChildren(...[
    ['Lời sau 25 năm', dong(R.profit), 'đã trừ vốn và bảo trì'],
    ['Tỷ suất sinh lời, IRR', R.irr === null ? 'Không có' : pct(R.irr, 1), 'trung bình mỗi năm'],
    ['Giá trị hiện tại ròng, NPV', dong(R.npv), `lãi suất chiết khấu ${nf(cfg('disc'), 1)}%`],
    ['Giá điện tự làm ra', nf(R.lcoe) + ' đ/kWh', `đang mua khoảng ${nf(R.bill / O.kwh)} đ/kWh`],
    ['Tiết kiệm năm đầu', dong(gain), R.income ? `gồm bán dư ${dong(R.income)}` : 'không tính bán điện dư'],
    ['Bảo trì, dự phòng', dong(R.rows[1].upkeep), 'mỗi năm'],
    ['Tự dùng tại chỗ', pct(R.used / R.total), `${nf(R.used)} kWh mỗi năm`],
    ['Điện dư', nf(R.spare) + ' kWh', S.sell ? `bán được ${nf(R.sold)} kWh mỗi năm` : 'mỗi năm, chưa ra tiền']].map(tile));
  const cum = R.rows.map(r => r.cum);
  bars('#cash', [['', v => v < 0 ? '#c2452d' : '#102541', cum]], i => i % 5 ? '' : i ? (innerWidth < 560 ? '' : 'Năm ') + i : '0', i => i ? 'Năm ' + i : 'Lúc lắp', 260, [['Chưa hoàn vốn', '#c2452d'], ['Đã có lời', '#102541']]);
  bars('#gen', [['Làm ra', '#ffbc51', R.months.map(m => m.total)], ['Tự dùng', '#102541', R.months.map(m => m.used)]], i => 'T' + (i + 1), i => 'Tháng ' + (i + 1), 220, null, 'kWh');
  const g = cfg('growth'), cases = [['Thận trọng', {cost: 1.1, gain: 0.9}], ['Cơ sở', {}], ['Thuận lợi', {growth: Math.max(g, 4)}]].map(([n, k]) => [n, cashflow(O, R, R.cost, k)]);
  $('#scen').replaceChildren(head(['', ...cases.map(c => c[0])]), el('tbody', {}, ...[['Hoàn vốn', c => years(c.payback)], ['IRR', c => c.irr === null ? 'Không có' : pct(c.irr, 1)], ['NPV', c => dong(c.npv)], ['Lời 25 năm', c => dong(c.profit)]]
    .map(([n, v]) => row([n, ...cases.map(c => v(c[1]))]))));
  const pay = R.payback === null ? -1 : Math.ceil(R.payback), list = R.rows.filter(r => allYears || r.y <= Math.max(10, pay));
  $('#flow').replaceChildren(head(['Năm', 'Sản lượng', 'Tiết kiệm', ...(S.sell ? ['Bán dư'] : []), 'Bảo trì', 'Thu ròng', 'Cộng dồn']), el('tbody', {}, ...list.map(r => {
    const e = row([r.y ? `${r.y}` : 'Lúc lắp', r.y ? nf(r.gen) + ' kWh' : '', r.y ? dong(r.saving) : '', ...(S.sell ? [r.y ? dong(r.income) : ''] : []), r.y ? dong(-r.upkeep) : '', dong(r.net), dong(r.cum)]);
    if (r.cum < 0) e.lastChild.className = 'neg';
    if (r.y === pay) e.className = 'pay';
    return e;
  })));
  $('#more').textContent = allYears ? 'Thu gọn' : `Xem đủ ${YEARS} năm`;
}
const head = c => el('thead', {}, el('tr', {}, ...c.map(x => el('th', {scope: 'col'}, x))));
const row = c => el('tr', {}, ...c.map(x => el('td', {}, x)));

function tab3() {
  const g = guessRoof(), own = S.L1 && S.W1, target = Math.max(1, Math.round(R.kwp * 1000 / PANEL.w));
  const faces = [{L: S.L1 || (own ? 0 : g.L), W: S.W1 || (own ? 0 : g.W), dir: S.d1}, {L: S.L2, W: S.W2, dir: S.d2}];
  const ph = S.type === 'home' && S.phase === 1 && R.kwp <= 12 ? 1 : 3;
  D = design({faces, roof: S.rt, edge: S.edge, block: S.block, dc: S.dc, ac: S.ac, route: S.route}, {type: S.type, phase: ph, batt: S.batt, want: target});
  D.phase = ph; D.target = target;
  $('#carry').textContent = `Lấy từ tab Dự toán: ${nf(R.kwp, 2)} kWp, ${ph} pha${S.batt ? `, pin ${nf(S.batt, 1)} kWh` : ''}, ${USE[S.type]} tại ${region(S.region).name}.${own ? '' : ' Kích thước mái đang tạm tính, hãy nhập số đo thật.'}`;
  $('#dL').textContent = 'Lắp được thật';
  $('#dK').textContent = nf(D.kwp, 2) + ' kWp';
  $('#dN').textContent = `${nf(D.n)} tấm. Mái xếp được tối đa ${nf(D.fit)} tấm.`;
  $('#roofs').replaceChildren(...D.faces.map(roof));
  const ok = !!D.inv, r = D.n ? plan({...O, phase: ph, panelW: PANEL.w, sun: O.sun.map(s => s * (D.face ?? 1))}, D.n) : null;
  D.r = r;
  $('#dTiles').replaceChildren(...(r ? [
    ['Sản lượng mỗi năm', nf(r.total) + ' kWh', `hệ số hướng mái ${pct(D.face, 1)}`],
    ['Vốn trọn gói tham khảo', dong(r.cost)], ['Hoàn vốn', years(r.payback), `tiết kiệm ${dong((r.saving + r.income) / 12)} mỗi tháng`],
    ['Diện tích mái nhập', nf(D.roofArea, 1) + ' m²', `tấm pin chiếm ${nf(D.n * PANEL.a * PANEL.b, 1)} m²`],
    ['Tải trọng tấm pin', nf(D.n * PANEL.kg) + ' kg', 'chưa kể khung giá đỡ'],
    ...(ok ? [['Inverter', `${D.inv.q > 1 ? D.inv.q + ' × ' : ''}${D.inv.v.kw} kW`, D.inv.v.name]] : [])].map(tile) : []));
  note('#dW', !D.n ? 'Kích thước này chưa xếp được tấm nào. Kiểm lại chiều ngang, chiều dốc và khoảng chừa mép.' : !ok ? (D.n < 3 ? 'Hệ quá nhỏ để đấu một string. Cần từ 3 tấm với điện 1 pha, 6 tấm với điện 3 pha.' : 'Chưa có inverter phù hợp trong danh mục cho số tấm này. Cần kỹ thuật chọn riêng.')
    : D.short ? `Mái không đủ chỗ cho ${nf(target)} tấm như tab Dự toán, thiếu ${nf(target - D.n)} tấm.` : '');
  $('#apply').hidden = !D.n || Math.abs(D.kwp - R.kwp) < 0.01;
  $('#apply').textContent = `Dùng ${nf(D.kwp, 2)} kWp cho tab Dự toán và Hiệu quả`;
  $('#spec').hidden = !ok;
  if (!ok) return;
  const {v} = D.inv, a = D.ac;
  $('#wire').replaceChildren(wiring());
  const ser = D.series.map(s => `${s.count} string × ${s.len} tấm`).join(', ');
  D.checks = [['Tỷ lệ DC/AC', `${nf(D.kwp, 2)} / ${nf(D.inv.ac)} kW = ${nf(D.inv.ratio, 2)}`], ['Chia string', ser], ['Số tấm một string cho phép', `${D.limits.min} đến ${D.limits.max} tấm`],
    ['Áp hở mạch lúc lạnh 10 °C', `${nf(D.cold)} V, giới hạn ${nf(v.vmax)} V`], ['Áp làm việc lúc tấm nóng 70 °C', `${nf(D.hot)} V, MPPT ${nf(v.lo)} đến ${nf(v.hi)} V`],
    ['Cáp DC', `${D.dc.s} mm², sụt áp ${pct(D.dc.drop, 2)}`],
    ...(a ? [[`Dây AC mỗi inverter, dòng tối đa ${nf(v.ia, 1)} A`, `${a.runs > 1 ? a.runs + ' sợi ' : ''}${a.s} mm², sụt áp ${pct(a.drop, 2)}`], ['Dây chịu được, sau giảm tải nhiệt', `${nf(a.iz)} A, aptomat ${a.cb} A`]] : [['Dây AC', 'Quá dài hoặc quá lớn, cần tính riêng']]),
    ...(D.inv.q > 1 ? [['Aptomat tổng', `${D.main} A cho ${nf(D.total)} A`]] : [])];
  $('#chk').replaceChildren(...D.checks.map(line));
  note('#dW', [$('#dW').textContent, D.dc.drop > DROP_DC && 'Đường DC quá dài, sụt áp trên 1%. Nên đưa inverter lại gần mái.', v.est && `Dòng AC tối đa của ${v.name} đang tạm tính, cần đối chiếu datasheet trước khi chốt dây.`].filter(Boolean).join(' '));
  $('#boq').replaceChildren(head(['Hạng mục', 'Đơn vị', 'Khối lượng']), el('tbody', {}, ...D.boq.flatMap(([g, L]) => [el('tr', {}, el('th', {colspan: 3, scope: 'colgroup'}, g)), ...L.map(([n, u, q]) => row([n, u, nf(q)]))])));
  mindLink();
}

// ---- Hình vẽ
function roof(fc, i) {
  const {L, W, cols, rows, along, down, use, lay} = fc, p = 0.5, svg = sv('svg', {viewBox: `${-p} ${-p} ${L + 2 * p} ${W + 2 * p}`, role: 'img', 'aria-label': `Mặt mái ${i + 1}: ${use} tấm`});
  svg.append(sv('rect', {x: 0, y: 0, width: L, height: W, fill: '#e2e9ee', stroke: '#fff', 'stroke-width': Math.max(L, W) / 300}),
    sv('rect', {x: S.edge, y: S.edge, width: Math.max(0, L - 2 * S.edge), height: Math.max(0, W - 2 * S.edge), fill: 'none', stroke: '#875204', 'stroke-width': Math.max(L, W) / 500, 'stroke-dasharray': `${Math.max(L, W) / 80}`}));
  const x0 = (L - (cols * (along + 0.02) - 0.02)) / 2; let on = '', off = '', k = 0;
  for (const y of rows) for (let c = 0; c < cols; c++) { const d = `M${(x0 + c * (along + 0.02)).toFixed(3)} ${y.toFixed(3)}h${along}v${down.toFixed(3)}h${-along}z`; if (k++ < use) on += d; else off += d; }
  svg.append(sv('path', {d: off, fill: 'none', stroke: '#7d8d9e', 'stroke-width': 0.03}), sv('path', {d: on, fill: '#1c3f73', stroke: '#fff', 'stroke-width': 0.03}));
  return el('figure', {}, svg, el('figcaption', {}, `Mặt mái ${i + 1}, ${nf(L, 1)} × ${nf(W, 1)} m, dốc về hướng ${FACING[fc.dir][0]}: lắp ${nf(use)}/${nf(fc.n)} tấm, xếp ${lay}, ${nf(rows.length)} hàng × ${nf(cols)} cột`));
}

function wiring() {
  const {v, q} = D.inv, W = 860, svg = sv('svg', {viewBox: `0 0 ${W} 190`, role: 'img', 'aria-label': 'Sơ đồ đấu nối từ tấm pin tới lưới điện'});
  const items = [['Tấm pin', `${nf(D.n)} × ${PANEL.w} Wp`, `${D.count} string`], [v.hy ? 'Inverter hybrid' : 'Inverter', `${q > 1 ? q + ' × ' : ''}${v.kw} kW`, `${v.mppt} MPPT mỗi máy`], ['Tủ điện AC', `Aptomat ${q > 1 ? D.main : breaker(v.ia)} A`, 'CT, chống sét'], ['Lưới và tải', D.phase === 3 ? '3 pha 380 V' : '1 pha 220 V', 'công tơ 2 chiều']];
  const links = [[`DC ${D.dc.s} mm²`, nf(S.dc, 1) + ' m'], D.ac ? [`AC ${D.ac.runs > 1 ? D.ac.runs + '×' : ''}${D.ac.s} mm²`, nf(S.ac, 1) + ' m'] : ['AC', 'tính riêng'], ['', '']];
  const w = 146, gap = (W - 4 * w - 4) / 3, t = (x, y, s, o = {}) => sv('text', {x, y, 'text-anchor': 'middle', 'font-size': 14, fill: '#142741', ...o}, s);
  items.forEach(([a, b, c], i) => {
    const x = 2 + i * (w + gap);
    svg.append(sv('rect', {x, y: 20, width: w, height: 88, rx: 6, fill: i === 1 ? '#ffbc51' : i ? '#edf2f6' : '#102541', stroke: '#102541'}));
    const fill = i ? '#142741' : '#fff';
    svg.append(t(x + w / 2, 46, a, {fill}), t(x + w / 2, 70, b, {fill, 'font-weight': 700, 'font-size': 16}), t(x + w / 2, 94, c, {fill, 'font-size': 13}));
    if (i < 3) svg.append(sv('path', {d: `M${x + w} 64h${gap - 7}`, stroke: '#102541', 'stroke-width': 2}), sv('path', {d: `M${x + w + gap - 9} 58l9 6-9 6z`, fill: '#102541'}), t(x + w + gap / 2, 50, links[i][0], {'font-weight': 600, 'font-size': 12}), t(x + w + gap / 2, 84, links[i][1], {'font-size': 12}));
  });
  if (S.batt) { const x = 2 + w + gap; svg.append(sv('path', {d: `M${x + w / 2} 108v26`, stroke: '#102541', 'stroke-width': 2}), sv('rect', {x, y: 134, width: w, height: 44, rx: 6, fill: '#edf2f6', stroke: '#102541'}), t(x + w / 2, 161, `Pin ${nf(S.batt, 1)} kWh`, {'font-weight': 700})); }
  else svg.setAttribute('viewBox', `0 0 ${W} 120`);
  return svg;
}

// Biểu đồ cột. series: [tên, màu hoặc hàm màu, số liệu]; short: nhãn trục; long: tên đầy đủ khi chạm.
function bars(sel, series, short, long, H, key, unit) {
  const box = $(sel), W = Math.max(280, box.clientWidth || 340), all = series.flatMap(s => s[2]), n = series[0][2].length, l = 48, t = 12, b = 24;
  const lo = Math.min(0, ...all), hi = Math.max(1, ...all), raw = (hi - lo) / 4, p = 10 ** Math.floor(Math.log10(raw));
  const st = [1, 2, 5, 10].map(m => m * p).find(s => s >= raw), y0 = Math.floor(lo / st) * st, y1 = Math.ceil(hi / st) * st;
  const Y = v => t + (y1 - v) / (y1 - y0) * (H - t - b), band = (W - l) / n, m = series.length, w = Math.min(22, (band - 3) / m - 1);
  const [div, name] = unit ? [1, unit] : Math.max(-y0, y1) >= 2e9 ? [1e9, 'tỷ đồng'] : [1e6, 'triệu đồng'], fmt = v => unit ? nf(v) + ' ' + unit : dong(v), dark = !!box.closest('.panel');
  const svg = sv('svg', {viewBox: `0 0 ${W} ${H}`, role: 'group'});
  for (let v = y0; v <= y1 + st / 2; v += st) { const z = Math.abs(v) < st / 2; svg.append(sv('line', {x1: l, x2: W, y1: Y(v), y2: Y(v), stroke: dark ? (z ? '#7d8d9e' : '#2c4364') : z ? '#7d8d9e' : '#e2e9ee'}), sv('text', {x: l - 8, y: Y(v) + 4, 'text-anchor': 'end'}, z ? '0' : nf(v / div, 2))); }
  const tip = el('div', {class: 'tip'}); tip.hidden = true;
  for (let i = 0; i < n; i++) {
    const cx = l + band * (i + 0.5), g = sv('g', {tabindex: 0, role: 'img', 'aria-label': `${long(i)}: ${series.map(s => (s[0] ? s[0] + ' ' : '') + fmt(s[2][i])).join(', ')}`});
    series.forEach(([, col, d], j) => { const y = Y(d[i]), z = Y(0), x = cx - (m * (w + 1) - 1) / 2 + j * (w + 1); g.append(sv('rect', {class: 'b', x, y: Math.min(y, z), width: w, height: Math.max(1, Math.abs(y - z)), rx: 1.5, fill: typeof col === 'function' ? col(d[i]) : col})); });
    g.append(sv('rect', {class: 'hit', x: cx - band / 2, y: t, width: band, height: H - t - b}));
    const on = () => { tip.replaceChildren(...(m > 1 ? [el('b', {}, long(i)), ...series.flatMap((s, j) => [...(j ? [el('br', {})] : []), `${s[0]}: ${fmt(s[2][i])}`])] : [el('b', {}, fmt(series[0][2][i])), long(i)])); tip.hidden = false; tip.style.left = Math.min(W - 80, Math.max(80, cx)) / W * 100 + '%'; }, out = () => { tip.hidden = true; };
    g.addEventListener('pointerenter', on); g.addEventListener('focus', on); g.addEventListener('pointerleave', out); g.addEventListener('blur', out);
    svg.append(g);
    if (short(i)) svg.append(sv('text', {x: i === n - 1 ? W : cx, y: H - 6, 'text-anchor': i === n - 1 ? 'end' : 'middle'}, short(i)));
  }
  box.replaceChildren(el('div', {class: 'key'}, ...(key || series).map(([a, c]) => el('span', {}, el('i', {style: 'background:' + c}), a)), el('small', {}, 'Đơn vị: ' + name)), el('div', {style: 'position:relative'}, svg, tip));
}

// ---- Xuất sang app Sơ đồ tư duy: dữ liệu nằm trọn trong link, không gửi đi đâu.
const b64u = u => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
function mapNodes() {
  let id = 0; const N = (t, ...c) => c.length ? [(id++).toString(36), t, 0, c] : [(id++).toString(36), t];
  const r = D.r, gain = r.saving + r.income;
  const map = N(`Điện mặt trời ${nf(D.kwp, 2)} kWp`,
    N('Đầu vào', N(`Loại hình: ${USE[S.type]}, ${D.phase} pha`), N(`Tiền điện: ${dong(R.bill)} mỗi tháng`), N(`Điện dùng: ${nf(O.kwh)} kWh mỗi tháng`), N(`Nơi lắp: ${region(S.region).name}`), N(`Dùng ban ngày: ${S.day}%`)),
    N('Dự toán', N(`${nf(D.n)} tấm ${PANEL.w} Wp`), N(`Vốn tham khảo: ${dong(r.cost)}`), N(`Sản lượng: ${nf(r.total)} kWh mỗi năm`), N(`Tiết kiệm: ${dong(gain)} mỗi năm`)),
    N('Hiệu quả', N(`Hoàn vốn: ${years(r.payback)}`), N(`IRR: ${r.irr === null ? 'không có' : pct(r.irr, 1)}`), N(`NPV: ${dong(r.npv)}`), N(`Lời sau 25 năm: ${dong(r.profit)}`)),
    N('Thiết kế theo mái', ...D.faces.map((x, i) => N(`Mặt mái ${i + 1}: ${nf(x.L, 1)} × ${nf(x.W, 1)} m, ${nf(x.use)} tấm`)), ...D.checks.map(([a, b]) => N(`${a}: ${b}`))),
    N('Khối lượng', ...D.boq.map(([g, L]) => N(g, ...L.map(([n, u, q]) => N(`${n}: ${nf(q)} ${u}`))))));
  map[3].forEach((n, i) => { n[2] = {side: i < 3 ? 'L' : 'R'}; });
  return map;
}
let linkN = 0;
async function mindLink() {
  const my = ++linkN, enc = new TextEncoder().encode(JSON.stringify({r: mapNodes(), l: 'balanced'}));
  let s = 'x' + b64u(enc);
  if (window.CompressionStream) s = 'y' + b64u(new Uint8Array(await new Response(new Blob([enc]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()));
  if (my === linkN) $('#mind').href = MINDMAP + '#v=' + s;
}

// ---- Sự kiện. Đang xem link người khác gửi thì không ghi đè số của mình.
const save = () => { if (!guest) try { localStorage.setItem(KEY, JSON.stringify({...S, tab})); localStorage.setItem(KEYC, JSON.stringify(C)); } catch {} };
const update = () => { render(); fill(); save(); };
function go(n, scroll) {
  tab = n;
  for (const i of [1, 2, 3]) { $('#p' + i).hidden = i !== n; $('#t' + i).setAttribute('aria-selected', i === n); $('#t' + i).tabIndex = i === n ? 0 : -1; }
  update();
  if (scroll) { scrollTo({top: Math.min(scrollY, $('nav').offsetTop)}); $('#t' + n).scrollIntoView({block: 'nearest', inline: 'nearest'}); }
}
for (const i of [1, 2, 3]) $('#t' + i).onclick = () => go(i, true);
$('nav').addEventListener('keydown', e => { const d = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (d) { const n = (tab - 1 + d + 3) % 3 + 1; go(n); $('#t' + n).focus(); } });
document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => go(+b.dataset.go, true); });
for (const x of [f, df]) { x.addEventListener('submit', e => e.preventDefault()); x.addEventListener('focusout', () => setTimeout(fill)); }

f.addEventListener('input', e => {
  const t = e.target, k = t.name;
  if (!k) return;
  if (k === 'type') { S.type = t.value; S.day = DATA.dayShare[S.type]; }
  else if (['region', 'goal'].includes(k)) S[k] = t.value;
  else if (k === 'day' || k === 'phase') S[k] = +t.value;
  else if (k === 'sell') S.sell = +t.checked;
  else {
    S[k] = parse(t.value, t.dataset.k);
    if (t.dataset.k === 'int') { // chấm hàng nghìn ngay khi gõ, giữ đúng vị trí con trỏ
      const after = t.value.slice(t.selectionStart).replace(/\D/g, '').length;
      t.value = show(k, 'int');
      let p = t.value.length;
      for (let n = after; n > 0 && p > 0; p--) if (/\d/.test(t.value[p - 1])) n--;
      while (/\D/.test(t.value[p - 1] || '0')) p--;
      t.setSelectionRange(p, p);
    }
  }
  if (k !== 'roof') S.panels = null;
  update();
});
df.addEventListener('input', e => { const {name: k, value, tagName} = e.target; if (k) { S[k] = tagName === 'SELECT' ? value : parse(value); update(); } });
let undo = null; // đổi qua đổi lại thì trả đúng số đã nhập
$('#swap').onclick = () => {
  const k = kwh(), was = S.amount, sig = () => [S.type, S.day, JSON.stringify(C)].join();
  S.amount = undo && undo.to === was && undo.sig === sig() ? undo.from : S.unit === 'vnd' ? Math.round(k) : Math.round(bill(k) / 1000) * 1000;
  undo = {from: was, to: S.amount, sig: sig()};
  S.unit = S.unit === 'vnd' ? 'kwh' : 'vnd';
  update();
};
$('#minus').onclick = () => { S.panels = Math.max(1, R.panels - 1); update(); };
$('#plus').onclick = () => { S.panels = R.panels + 1; update(); };
$('#back').onclick = () => { S.panels = null; update(); $('#plus').focus(); };
$('#more').onclick = () => { allYears = !allYears; tab2(); };
$('#apply').onclick = () => { S.panels = Math.max(1, Math.round(D.kwp * 1000 / cfg('panelW'))); go(1, true); toast(`Đã đưa ${nf(S.panels)} tấm vào dự toán`); };

// ---- Cài đặt: [khóa, nhãn, đơn vị]
const tierName = i => { const L = T.home.tiers, a = i ? L[i - 1][0] + 1 : 0; return `Bậc ${i + 1}: ` + (L[i][0] === Infinity ? `từ ${a} kWh` : `${a} đến ${L[i][0]} kWh`); };
const tou = t => [['normal', 'Giờ bình thường'], ['peak', 'Giờ cao điểm'], ['low', 'Giờ thấp điểm']].map(([k, n]) => [`${t}_${k}`, n, 'đ/kWh']);
const groups = () => [
  ['Định mức vốn trọn gói', [['adj', 'Chỉnh chung toàn bộ giá', '%'], ['sellPrice', 'Giá bán điện dư', 'đ/kWh'],
    ['n1a', '1 pha: phần cố định', 'triệu'], ['n1b', '1 pha: mỗi kWp', 'triệu'], ['n3a', '3 pha đến 25 kWp: cố định', 'triệu'], ['n3b', '3 pha đến 25 kWp: mỗi kWp', 'triệu'],
    ['nba', 'Từ 50 kWp: cố định', 'triệu'], ['nbb', 'Từ 50 kWp: mỗi kWp', 'triệu'], ['npa', 'Nhà xưởng từ 250 kWp: cố định', 'triệu'], ['npb', 'Nhà xưởng: mỗi kWp', 'triệu'],
    ['battPrice', 'Pin, 40 kWh đầu: mỗi kWh', 'triệu'], ['bessPrice', 'Pin, trên 40 kWh: mỗi kWh', 'triệu']]],
  ['Tấm pin và mái', [['panelW', 'Công suất một tấm', 'Wp'], ['y_' + S.region, 'Sản lượng ở ' + region(S.region).name, 'kWh/kWp'], ['m2home', 'Nhà ở: mái cho 1 kWp', 'm²'], ['m2biz', 'Kinh doanh, xưởng: mái cho 1 kWp', 'm²']]],
  ['Cách chọn công suất', [['cover', 'Phủ hóa đơn: điện làm ra', '% điện dùng'], ['margin', 'Nhanh hoàn vốn: tấm cuối trong', 'năm']]],
  ['Giả định tài chính', [['disc', 'Lãi suất chiết khấu', '%'], ['growth', 'Giá điện tăng mỗi năm', '%'], ['upkeep', 'Bảo trì mỗi năm, theo vốn', '%'], ['degrade', 'Giảm sản lượng mỗi năm', '%'], ['vat', 'Thuế GTGT tiền điện', '%']]],
  ['Giá điện nhà ở, chưa thuế', T.home.tiers.map((_, i) => ['home' + i, tierName(i), 'đ/kWh'])],
  ['Giá điện kinh doanh, chưa thuế', tou('biz')], ['Giá điện sản xuất, chưa thuế', tou('prod')],
];
const field = ([k, name, unit]) => el('div', {class: 'field' + (k in C ? ' own' : '')}, el('label', {for: 'c-' + k}, name),
  el('div', {class: 'inp'}, el('input', {id: 'c-' + k, 'data-c': k, inputmode: 'decimal', placeholder: nf(auto(k), 2), value: nf(cfg(k), 2)}), el('span', {}, unit)));
const drawSet = () => $('#groups').replaceChildren(...groups().flatMap(([h, L]) => [el('h3', {}, h), el('div', {class: 'pair'}, ...L.map(field))]));
$('#g').addEventListener('input', e => {
  const k = e.target.dataset.c, v = number(e.target.value);
  if (valid(k, v) && v !== auto(k)) C[k] = v; else delete C[k];
  S.panels = null;
  e.target.closest('.field').classList.toggle('own', k in C);
  update();
});
$('#g').addEventListener('change', e => { e.target.value = nf(cfg(e.target.dataset.c), 2); });
$('#open').onclick = () => { drawSet(); $('#set').showModal(); $('#set').scrollTop = 0; };
$('#set').onclick = e => { if (e.target === $('#set')) $('#set').close(); };
$('#reset').onclick = () => { C = {}; S.panels = null; drawSet(); update(); };
$('#mine').onclick = () => { history.replaceState(null, '', location.pathname + location.search); start(); };

let toastT;
const toast = m => { $('#toast').textContent = m; $('#toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('#toast').hidden = true; }, 2500); };
const copy = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch { toast('Trình duyệt chặn sao chép. Hãy chụp màn hình.'); } };
$('#copyBoq').onclick = () => copy(['Hạng mục\tĐơn vị\tKhối lượng', ...D.boq.flatMap(([g, L]) => [g, ...L.map(r => r.join('\t'))])].join('\n'), 'Đã chép, dán được vào Excel');
$('#share').onclick = async () => {
  const base = initial(), url = location.origin + location.pathname + '#' + new URLSearchParams({...Object.fromEntries(Object.entries(S).filter(([k, v]) => v !== base[k] && v !== null)), type: S.type, amount: S.amount, ...C});
  const text = `Domi Solar, dự toán điện mặt trời ${nf(R.kwp, 2)} kWp (${nf(R.panels)} tấm)\nVốn khoảng ${dong(R.cost)}\nTiết kiệm khoảng ${dong((R.saving + R.income) / 12)} mỗi tháng\nHoàn vốn: ${years(R.payback).toLowerCase()}\nSố ước tính, chưa phải báo giá. Hotline 0917 636 338`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { return await navigator.share({title: 'Dự toán điện mặt trời Domi Solar', text, url}); } catch (x) { if (x.name === 'AbortError') return; } }
  copy(text + '\n' + url, 'Đã chép kết quả và link');
};

function start() {
  const read = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
  guest = location.hash.includes('=');
  $('#guest').hidden = !guest;
  const o = guest ? Object.fromEntries(new URLSearchParams(location.hash.slice(1))) : read(KEY);
  load(o, guest ? o : read(KEYC));
  go([1, 2, 3].includes(o.tab) && !guest ? o.tab : 1);
}
if (new URLSearchParams(location.search).has('nhung')) document.documentElement.classList.add('nhung'); // nhúng vào web: ?nhung
start();
addEventListener('hashchange', () => { if (location.hash.includes('=')) start(); });
let lastW = innerWidth;
addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; render(); } });

if ('serviceWorker' in navigator && isSecureContext && location.hostname.endsWith('github.io')) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).catch(() => {});
  // Số đang nhập đã lưu sẵn nên tải lại không mất gì; chờ lúc không gõ.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) return;
    if (!document.activeElement?.matches('input,select') && !$('#set').open) location.reload();
    else document.addEventListener('visibilitychange', () => location.reload(), {once: true});
  });
}
