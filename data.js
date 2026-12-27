// Số liệu đầu vào. Khi EVN đổi giá hoặc Domi đổi định mức, chỉ sửa tệp này rồi tăng số V trong sw.js.
// Giá điện: Quyết định 2892/QĐ-BCT, áp dụng từ 01/11/2026, đồng/kWh, chưa gồm thuế GTGT.
// Hệ số PVout 2026 của EVN (công văn 364/EVN-KDMBĐ ngày 20/01/2026), kWh/kWp từng tháng, tháng 1 đến 12.
const PVOUT = {
  'An Giang': [123, 113, 121, 123, 123, 108, 104, 111, 96, 106, 105, 112],
  'Bắc Ninh': [47, 35, 49, 63, 98, 100, 108, 102, 95, 89, 75, 55],
  'Cà Mau': [109, 104, 117, 120, 119, 99, 96, 100, 90, 97, 95, 101],
  'Cao Bằng': [57, 54, 62, 77, 108, 115, 115, 114, 110, 98, 86, 69],
  'Cần Thơ': [111, 108, 121, 121, 118, 103, 99, 106, 94, 97, 97, 102],
  'Đà Nẵng': [97, 86, 113, 131, 144, 139, 125, 139, 120, 95, 95, 86],
  'Đắk Lắk': [109, 114, 145, 148, 149, 142, 133, 139, 126, 113, 99, 92],
  'Điện Biên': [110, 112, 129, 133, 139, 112, 123, 118, 123, 117, 111, 104],
  'Đồng Nai': [140, 139, 150, 146, 141, 127, 122, 120, 113, 121, 122, 129],
  'Đồng Tháp': [118, 111, 126, 127, 124, 112, 110, 118, 99, 106, 104, 107],
  'Gia Lai': [120, 116, 138, 150, 143, 133, 119, 141, 119, 113, 106, 98],
  'Hà Nội': [44, 33, 47, 63, 100, 105, 110, 104, 96, 85, 73, 52],
  'Hà Tĩnh': [80, 62, 84, 118, 121, 133, 123, 120, 101, 77, 69, 64],
  'Hải Phòng': [47, 33, 47, 61, 97, 101, 106, 102, 92, 87, 74, 55],
  'Huế': [93, 83, 99, 116, 131, 135, 119, 135, 106, 89, 88, 84],
  'Hưng Yên': [45, 31, 45, 62, 99, 106, 109, 103, 93, 84, 72, 52],
  'Khánh Hòa': [111, 115, 146, 152, 155, 152, 145, 153, 135, 117, 100, 94],
  'Lai Châu': [105, 107, 128, 134, 139, 104, 119, 117, 118, 111, 108, 101],
  'Lạng Sơn': [58, 42, 55, 68, 99, 103, 118, 103, 103, 91, 79, 63],
  'Lào Cai': [89, 92, 104, 111, 120, 113, 114, 108, 101, 92, 91, 88],
  'Lâm Đồng': [139, 139, 161, 152, 142, 129, 118, 130, 115, 121, 117, 120],
  'Nghệ An': [104, 85, 100, 108, 116, 121, 112, 112, 114, 99, 99, 99],
  'Ninh Bình': [53, 34, 49, 67, 109, 116, 120, 104, 98, 83, 74, 57],
  'Phú Thọ': [46, 39, 54, 69, 103, 109, 109, 108, 100, 88, 76, 55],
  'Quảng Ngãi': [119, 121, 138, 145, 145, 136, 125, 129, 115, 108, 107, 108],
  'Quảng Ninh': [55, 43, 57, 69, 98, 102, 109, 105, 100, 95, 81, 63],
  'Quảng Trị': [87, 74, 92, 113, 125, 133, 114, 125, 103, 84, 84, 82],
  'Sơn La': [106, 103, 117, 121, 126, 120, 125, 120, 119, 114, 108, 102],
  'Tây Ninh': [113, 106, 123, 122, 130, 124, 115, 125, 105, 114, 110, 110],
  'Thái Nguyên': [51, 36, 51, 65, 101, 102, 119, 105, 104, 91, 78, 60],
  'Thanh Hóa': [64, 45, 61, 80, 123, 129, 132, 115, 107, 90, 82, 66],
  'TP. Hồ Chí Minh': [119, 110, 132, 126, 133, 120, 115, 123, 106, 116, 112, 114],
  'Tuyên Quang': [49, 37, 52, 68, 108, 109, 120, 112, 107, 93, 80, 63],
  'Vĩnh Long': [112, 111, 128, 124, 121, 109, 104, 112, 97, 100, 100, 103],
};
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

export const DATA = {
  priceDate: '01/11/2026',
  tariff: {
    // [đến kWh thứ, đơn giá]
    home: {tiers: [[100, 1901], [200, 2289], [400, 2894], [700, 3456], [Infinity, 3844]]},
    // Hạ áp (đến 1 kV)
    biz: {normal: 3089, low: 1880, peak: 5313},
    prod: {normal: 1966, low: 1274, peak: 3586},
  },
  // Thuế GTGT 8% đến hết 31/12/2026, sau đó về 10% nếu không được gia hạn.
  vat: d => (d < new Date(2027, 0, 1) ? 8 : 10),
  regions: Object.entries(PVOUT).map(([name, m]) => ({id: slug(name), name, m, y: m.reduce((a, b) => a + b)})),
  // Định mức vốn trọn gói = phần cố định + đơn giá × kWp, triệu đồng. Là giá tham khảo trên thị trường
  // tháng 12/2026, không phải báo giá hay giá vốn của Domi Solar. Sửa được trong Cài đặt.
  defaults: {
    n1a: 27.5, n1b: 7.7,      // nhà ở 1 pha, đến 12 kWp
    n3a: 34, n3b: 8.15,       // 3 pha, đến 25 kWp
    nba: 24, nbb: 9.25,       // từ 50 kWp (25 đến 50 kWp nối thẳng giữa hai mức)
    npa: 110, npb: 8.5,       // nhà xưởng, từ 250 kWp (200 đến 250 kWp nối thẳng)
    battPrice: 4, bessPrice: 4.8, // mỗi kWh: 40 kWh đầu, phần trên 40 kWh
    adj: 100,                 // % chỉnh chung toàn bộ đơn giá
    sellPrice: 845,           // đồng/kWh điện dư
    panelW: 630,              // Wp
    m2home: 6, m2biz: 7,      // m² mái cho 1 kWp, gồm lối đi
    cover: 100,               // % sản lượng so với điện dùng, khi chọn "Phủ hóa đơn"
    margin: 8,                // tấm cuối cùng phải hoàn vốn trong ngần này năm, khi chọn "Nhanh hoàn vốn"
    degrade: 0.4,             // % sản lượng giảm mỗi năm
    upkeep: 1,                // % vốn mỗi năm cho bảo trì, dự phòng thay thiết bị
    growth: 0,                // % giá điện tăng mỗi năm
    disc: 8,                  // % lãi suất chiết khấu
  },
  dayShare: {home: 45, biz: 70, prod: 75},
};

// Tấm pin dùng cho tab Thiết kế: JA Solar JAM66D45-630/LB (datasheet EN-20250707C).
export const PANEL = {name: 'JA Solar JAM66D45-630/LB', w: 630, a: 2.382, b: 1.134, kg: 33.1, voc: 48.9, vmp: 40.7, isc: 16.18, imp: 15.48, tv: -0.0025, tp: -0.0029};

// Inverter Solis. vmax: áp DC tối đa; lo/hi: dải MPPT; mppt, str: số MPPT và số string; im/is: dòng làm việc và
// ngắn mạch mỗi MPPT; ia: dòng lớn nhất trên dây về lưới (hybrid tính cả dòng cấp cho tải dự phòng).
// est: hãng chưa công bố ia ở tài liệu đã đọc, tạm tính 1,5 lần dòng định mức.
const g1 = {ph: 1, vmax: 550, lo: 90, hi: 500, im: 16, is: 22}, g3 = {ph: 3, vmax: 1100, lo: 200, hi: 1000};
const h1 = {ph: 1, hy: true, vmax: 500, lo: 90, hi: 435}, h3 = {ph: 3, hy: true, vmax: 1000, lo: 200, hi: 850};
export const INVERTERS = [
  {...g1, kw: 3, name: 'Solis S6-GR1P3K-S', mppt: 2, str: 2, ia: 13.6},
  {...g1, kw: 5, name: 'Solis S6-GR1P5K-S', mppt: 2, str: 2, ia: 22.7},
  {...g1, kw: 6, name: 'Solis S6-GR1P6K-S', mppt: 2, str: 2, ia: 27.3},
  {...g1, kw: 8, name: 'Solis S6-GR1P8K03-NV-ND', mppt: 3, str: 3, im: 20, is: 25, ia: 36.4},
  {...g1, kw: 10, name: 'Solis S6-GR1P10K03-NV-ND', mppt: 3, str: 3, im: 20, is: 25, ia: 45.5},
  {...g3, kw: 5, name: 'Solis S5-GR3P5K', mppt: 2, str: 2, im: 16, is: 20, ia: 8.4},
  {...g3, kw: 10, name: 'Solis S5-GR3P10K', mppt: 2, str: 2, im: 16, is: 20, ia: 16.7},
  {...g3, kw: 15, name: 'Solis S5-GR3P15K', mppt: 2, str: 4, im: 32, is: 40, ia: 25.1},
  {...g3, kw: 20, name: 'Solis S5-GR3P20K', mppt: 2, str: 4, im: 32, is: 40, ia: 33.4},
  {...g3, kw: 25, name: 'Solis S5-GC25K', mppt: 3, str: 6, im: 32, is: 40, ia: 41.8},
  {...g3, kw: 30, name: 'Solis S5-GC30K', mppt: 3, str: 6, im: 32, is: 40, ia: 50.2},
  {...g3, kw: 40, name: 'Solis S5-GC40K', mppt: 4, str: 8, im: 32, is: 40, ia: 66.9},
  {...g3, kw: 50, name: 'Solis S5-GC50K', mppt: 5, str: 10, im: 32, is: 40, ia: 83.6},
  {...g3, kw: 60, name: 'Solis S5-GC60K', mppt: 6, str: 12, im: 32, is: 40, ia: 100.3},
  {...g3, kw: 80, name: 'Solis S6-GC80K', mppt: 8, str: 16, im: 36, is: 50, ia: 133.7},
  {...g3, kw: 100, name: 'Solis S6-GC100K', mppt: 10, str: 20, im: 36, is: 50, ia: 167.1},
  {...g3, kw: 125, name: 'Solis S6-GC125K', mppt: 10, str: 20, im: 36, is: 50, ia: 189.9},
  {...g3, kw: 150, name: 'Solis S6-GC3P150K07-NV-ND', mppt: 7, str: 21, im: 54, is: 75, ia: 250.6},
  {...h1, kw: 5, name: 'Solis S6-EH1P5K-L-PLUS', mppt: 2, str: 2, im: 16, is: 20, ia: 32},
  {...h1, kw: 6, name: 'Solis S6-EH1P6K-L-PLUS', mppt: 2, str: 2, im: 16, is: 20, ia: 40},
  {...h1, kw: 8, name: 'Solis S6-EH1P8K-L-PLUS', mppt: 2, str: 4, im: 32, is: 40, ia: 50},
  {...h1, kw: 10, name: 'Solis S6-EH1P10K-L-PLUS', mppt: 2, str: 4, im: 42, is: 48, ia: 65},
  {...h3, kw: 10, name: 'Solis S6-EH3P10K02-NV-YD-L', mppt: 2, str: 3, im: 20, is: 30, ia: 22.8},
  {...h3, kw: 12, name: 'Solis S6-EH3P12K02-NV-YD-L', mppt: 2, str: 4, im: 40, is: 50, ia: 27.3},
  {...h3, kw: 15, name: 'Solis S6-EH3P15K02-NV-YD-L', mppt: 2, str: 4, im: 40, is: 50, ia: 34.2},
  {...h3, kw: 18, name: 'Solis S6-EH3P18K02-NV-YD-L', mppt: 2, str: 4, im: 42, is: 50, ia: 41},
  {...h3, kw: 30, name: 'Solis S6-EH3P30K-H', mppt: 3, str: 6, im: 40, is: 60, ia: 68.4, est: true},
  {...h3, kw: 50, name: 'Solis S6-EH3P50K-H', mppt: 4, str: 8, im: 40, is: 60, ia: 114, est: true},
  {...h3, kw: 80, hi: 950, name: 'Solis S6-EH3P80K10-NV-YD-H', mppt: 10, str: 20, im: 42, is: 60, ia: 182, est: true},
  {...h3, kw: 125, hi: 950, name: 'Solis S6-EH3P125K10-NV-YD-H', mppt: 10, str: 20, im: 42, is: 60, ia: 285, est: true},
];
