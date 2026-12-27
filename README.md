# Dự toán điện mặt trời Domi Solar

Ba tab dùng chung một bộ số:

1. **Dự toán**: nhập tiền điện hoặc kWh, ra công suất, số tấm, vốn, tiết kiệm, hoàn vốn. Diện tích mái chỉ để nhắc đủ hay thiếu.
2. **Hiệu quả dự án**: dòng tiền 25 năm, IRR, NPV, ba kịch bản.
3. **Thiết kế chi tiết**: nhập kích thước mái thật và khoảng cách dây, ra sơ đồ xếp tấm, inverter, string, dây, aptomat, bảng khối lượng, và link sang app Sơ đồ tư duy.

Mở app: https://hongvvdomi-max.github.io/tinh-dien/

## Nhúng vào website

```html
<iframe src="https://hongvvdomi-max.github.io/tinh-dien/?nhung" title="Dự toán điện mặt trời" style="width:100%;height:1400px;border:0" loading="lazy"></iframe>
```

## Sửa app

- **Đổi giá, định mức, thiết bị**: sửa `data.js`, rồi tăng số `V` trong `sw.js`.
- **Công thức dự toán, dòng tiền**: `calc.js`. **Thiết kế**: `design.js`. Sửa xong chạy `npm test`.
- Kho này công khai: không ghi giá vốn, giá đại lý hay thông tin khách vào mã.
