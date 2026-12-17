# HOLO Fashion — Kế hoạch

## Bản 0.1.0 (hiện tại)

Khung kế thừa HOLO POS 2.0.2 (bán tại quầy, kho, công nợ, báo cáo, sao lưu, chế độ máy chủ, launcher Windows, tiếng Việt / English), cộng phần nghiệp vụ thời trang:

| Hạng mục | Trạng thái |
|---|---|
| Mẫu → màu → size, mã kho tự sinh, 6 bước, tech pack + file, POM | Xong |
| Định mức (vật tư, hao hụt, đơn giá, chi phí), R&D phân bổ, giá vốn dự tính | Xong |
| Vật tư: MOQ, tồn thật, giá vốn bình quân, nhập qua phiếu nhập kho | Xong |
| Lô gia công: số lượng theo màu – size, công đoạn, chi phí, nhận hàng + QC, giá vốn thực | Xong |
| Drop: ngân sách / thực chi, phân bổ, định giá theo kênh, hòa vốn, dự báo P&L, số thực tế | Xong |
| Đơn online: nhiều dòng, 4 loại đơn, kênh, ship, thanh toán, trạng thái, suất pre-order | Xong |
| Màn Hôm nay + in phiếu đóng gói | Xong |
| Nhập từ Excel theo cấu trúc file vận hành + file mẫu | Xong |
| Dữ liệu mẫu (thương hiệu giả) trong wizard + `scripts/seed-demo.mjs` | Xong |
| Test BR-xx (`tests/fashion.test.ts`), chạy với `TZ=UTC` | Xong |

## Hướng tiếp theo (đề xuất, chưa cam kết)

1. **Báo cáo theo drop / mẫu / kênh**: doanh thu, lãi gộp, tỷ lệ bán hết theo size – màu, xuất Excel.
2. **Đặt vật tư theo nhu cầu**: từ lô dự kiến tính vật tư thiếu, làm tròn lên MOQ, tạo phiếu nhập nháp.
3. **Nhập lô nhiều đợt** (xưởng giao từng phần) và trả hàng lỗi cho xưởng.
4. **Đơn online**: lọc theo khoảng ngày đầy đủ, xuất Excel, in nhãn vận chuyển, mẫu tin nhắn xác nhận đơn.
5. **Ảnh sản phẩm** cho mẫu / màu, hiện trên phiếu đóng gói.
6. Kết nối đơn vị vận chuyển và sàn TMĐT (chỉ khi có API chính thức, người dùng tự cấu hình khóa).

## Quy trình phát hành

Theo quy trình chung của các dự án HOLO: mỗi bản có `docs/release-notes/v<phiên bản>.md`, số phiên bản giống nhau ở cả 4 `package.json`, CI (`.github/workflows/ci.yml`) chạy typecheck, lint, test (UTC) và build; đẩy tag `v*` thì CI đóng gói bộ cài Windows.
