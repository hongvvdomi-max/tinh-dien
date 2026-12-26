# Tính điện mặt trời

Nhập tiền điện hằng tháng, app gợi ý công suất, số tấm pin, tiền tiết kiệm và thời gian hoàn vốn. Có pin lưu trữ, bán điện dư, chia sẻ kết quả bằng link, chạy khi không có mạng.

Mở app: https://hongvvdomi-max.github.io/tinh-dien/

- **Cài lên iPhone**: mở link bằng Safari, bấm **Chia sẻ**, chọn **Thêm vào MH chính**.
- **Cài đặt** (nút ở góc trên): đơn giá, giá điện từng bậc, tấm pin, sản lượng, thuế, giả định. Lưu riêng trên từng máy, đi kèm trong link chia sẻ.

## Sửa app

- **Đổi số mặc định cho mọi người**: sửa `data.js`, rồi tăng số `V` trong `sw.js`.
- **Công thức**: `calc.js`. Sửa xong chạy `npm test`.
- Kho này công khai: không ghi giá vốn hay thông tin khách vào mã.
