# HOLO Fashion — Mô tả sản phẩm (bản 0.1.0)

## 1. Dành cho ai

Thương hiệu thời trang nhỏ (local brand) tự thiết kế, thuê xưởng gia công, bán chủ yếu online (Instagram, Facebook, Zalo, Shopee, TikTok Shop, website) theo từng **drop** (đợt mở bán), có thể kèm một quầy bán trực tiếp. Quy mô vài chục đến vài trăm mã kho, vài người làm.

Việc hằng ngày của họ hiện thường nằm rải rác trong một file Excel lớn (tồn kho theo mã, định mức nguyên phụ liệu, vật tư dư, bảng giá, danh sách đơn) và các tech pack PDF gửi xưởng. HOLO Fashion gom các việc đó vào một chỗ, tính sẵn giá vốn và lãi, và giữ tồn kho đúng theo từng thao tác.

## 2. Khái niệm

| Khái niệm | Ý nghĩa trong phần mềm |
|---|---|
| **Mẫu (style)** | Một thiết kế, có mã mẫu (VD `TEE01`), tên, bộ sưu tập, danh sách size, giá bán lẻ, chi phí R&D, số lượng dự kiến. |
| **Màu (colorway)** | Một phối màu của mẫu, có mã màu (VD `BLK`) và tên. |
| **Mã kho (SKU)** | Một màu × một size của mẫu, mã tự sinh `MÃMẪU-MÃMÀU-SIZE`. Mỗi mã kho là một mặt hàng tồn kho riêng, mã vạch = mã kho, bán được cả ở quầy. |
| **6 bước** | Ý tưởng → Tech pack & 2D/3D → Rập & mẫu thử → Giá vốn & giá bán → Marketing → Mở bán & đơn hàng. Mỗi bước: Chưa làm / Đang làm / Xong + ghi chú. |
| **Tech pack** | Các phiên bản (V1.0, V1.1…) kèm file đính kèm (PDF, ảnh, Excel, AI…, tối đa 10 MB/file, lưu trong dữ liệu nên đi kèm bản sao lưu). |
| **POM** | Bảng thông số thành phẩm: điểm đo, số đo từng size (cm), dung sai ±, đánh dấu điểm then chốt. |
| **Định mức (BOM)** | Dòng vật tư (vật tư, định mức / cái, % hao hụt, đơn giá) và dòng chi phí (công may, in, wash…). Mỗi dòng áp cho mọi màu hoặc riêng một màu. |
| **Vật tư** | Vải, bo, nhãn, thẻ treo, bao bì… Có đơn vị tính, MOQ (số lượng mua tối thiểu), tồn thật, giá vốn bình quân. |
| **Lô gia công** | Một lần đặt xưởng: mẫu × số lượng từng mã kho, xưởng, hạn giao, công đoạn, vật tư và chi phí dự kiến. |
| **Drop** | Một đợt mở bán: các mẫu và giá bán, số suất pre-order, tham số định giá, chi phí (ngân sách / thực chi). |
| **Đơn online** | Đơn của khách qua kênh online (hoặc trực tiếp): nhiều dòng hàng, loại đơn, kênh, phí ship, thanh toán, trạng thái. |

## 3. Luồng nghiệp vụ chính

1. **Chuẩn bị**: khai báo vật tư; mua vật tư theo MOQ bằng phiếu **Nhập kho** thường (giá vốn bình quân tự tính).
2. **Thiết kế**: tạo mẫu (màu × size → mã kho), theo dõi 6 bước, đính kèm tech pack, nhập bảng POM, nhập định mức. Tab *Định mức & giá vốn* cho giá vốn dự tính / cái theo từng màu và biên lãi gộp ở giá bán hiện tại.
3. **Lập drop**: thêm mẫu, đặt giá bán và số lượng dự kiến, số suất pre-order và % giảm giá pre-order, tỷ lệ bán hết dự kiến, thuế khoán, dự phòng đổi trả, hỗ trợ ship, phí sàn; nhập chi phí campaign / seeding / quảng cáo / vận hành. Phần mềm tính phân bổ chi phí / sản phẩm, lãi ròng theo kênh, điểm hòa vốn và dự báo kết quả cả drop.
4. **Gia công**: tạo lô từ mẫu (nhập số lượng theo bảng màu × size). Vật tư và chi phí của lô được tính sẵn từ định mức × số lượng (đã gồm hao hụt), R&D của mẫu được chia vào lô theo tỷ lệ số lượng lô ÷ số lượng dự kiến (khớp giá vốn dự tính). Theo dõi công đoạn (cắt may, in, wash, đóng gói… — cấu hình được).
5. **Nhận hàng & QC**: nhập số đạt / lỗi từng mã, lượng vật tư thực dùng, số đo điểm then chốt. Khi xác nhận: trừ vật tư khỏi kho, cộng thành phẩm **đạt** vào kho với **giá vốn thực / cái** = (vật tư + chi phí + VAT đầu vào nếu tính vào giá vốn + R&D phân bổ) ÷ số đạt, chia theo giá vốn dự tính từng màu. Hàng lỗi không nhập kho. Số đo ngoài dung sai được đếm và hiển thị.
6. **Bán**: nhận đơn online (gõ mã kho hoặc tên mẫu để thêm hàng). Đơn **Mới** chưa giữ hàng; **Chốt đơn** mới trừ kho (theo giá vốn bình quân lúc chốt). Đóng gói theo danh sách *Cần đóng gói* ở màn Hôm nay, in phiếu đóng gói (khổ A6, mỗi đơn một trang). Giao đi (đơn vị vận chuyển, mã vận đơn) → Thành công. COD đánh dấu *Đã nhận tiền* khi tiền về.
7. **Theo dõi**: màn **Hôm nay** mỗi sáng; trang drop cho số thực tế (đã sản xuất, đã bán, doanh thu, lãi gộp, tỷ lệ bán hết) so với dự báo.

## 4. Loại đơn

| Loại | Giá | Kho | Ghi chú |
|---|---|---|---|
| Pre-order | Giá bán trừ % giảm giá pre-order của drop | Trừ khi chốt | Bắt buộc chọn drop; nhận **số suất** nhỏ nhất còn trống (#01, #02…); hết suất thì chặn; hủy thì trả suất. |
| Thường | Giá bán (sửa được từng dòng) | Trừ khi chốt | Kênh Shopee / TikTok tính phí sàn. |
| Tặng (seeding) | 0 | Trừ khi chốt | Giá vốn hàng tặng tính là chi phí, trừ vào lãi gộp. |
| Đổi size | 0 (hoặc tiền chênh nhập tay) | Dòng *Gửi cho khách* xuất kho, dòng *Khách trả lại* nhập lại kho | |

## 5. Trạng thái đơn

`Mới → Đã chốt → Đang giao → Thành công`, và `Hủy / Hoàn` từ bất kỳ trạng thái nào trừ chính nó. Chốt có thể bỏ qua bước Đang giao (giao tay). Hủy đơn Mới thì không ảnh hưởng kho; hủy / hoàn đơn đã chốt trở đi cần quyền *Hủy / hoàn đơn online* và lý do, hàng được cộng lại kho đúng giá vốn đã xuất. Chỉ đơn Mới sửa được nội dung.

Thanh toán: Chưa thanh toán / Đã cọc (số tiền cọc < tổng) / Đã thanh toán đủ / COD (thu hộ, đánh dấu đã nhận khi tiền về).

## 6. Màn Hôm nay

- Số đơn đặt hôm nay; số đơn và số sản phẩm đã chốt hôm nay.
- **Doanh thu hàng** hôm nay (đơn chốt hôm nay, không tính đơn tặng, không tính phí ship).
- **Lãi gộp** = doanh thu hàng − giá vốn hàng bán − giá vốn hàng tặng (chỉ người có quyền xem báo cáo thấy).
- **Cần đóng gói**: các đơn Đã chốt (mọi ngày), chọn để in phiếu hàng loạt.
- **Đang giao**, **COD chưa về** (đơn COD đang giao hoặc đã thành công nhưng chưa nhận tiền, kèm tổng tiền).
- **Mã sắp hết**: thành phẩm có tồn ≤ ngưỡng trong Cài đặt.
- Số suất pre-order còn lại của các drop đang mở.

## 7. Nhập từ Excel

Đọc file Excel vận hành có các bảng (nhận diện theo dòng tiêu đề, không cần đúng tên sheet):

- **Tồn kho**: tên sản phẩm, SKU, màu, size, số lượng (tồn đầu kỳ), giá bán.
- **Định mức nguyên phụ liệu**: sản phẩm, vật tư / chi phí, định mức, đơn giá, hao hụt.
- **Vật tư**: tên vật tư, đơn vị, số lượng tồn, đơn giá.
- **Bảng giá**: sản phẩm, giá bán.
- **Đơn hàng**: số đơn, ngày, khách, SĐT, địa chỉ, SKU, số lượng, đơn giá, loại đơn, kênh, thanh toán, trạng thái.

Mẫu được gom theo tên sản phẩm; tồn đầu kỳ chỉ ghi cho mã chưa có phát sinh; đơn trùng số đơn được bỏ qua (nhập lại an toàn). Luôn **Xem trước** (chạy thử rồi hoàn tác) trước khi **Ghi vào dữ liệu**. Có file mẫu tải về với dữ liệu giả.

## 8. Phân quyền

| Quyền | Chủ | Quản lý | Nhân viên |
|---|---|---|---|
| Xem mẫu, tồn, lô, drop | ✓ | ✓ | ✓ |
| Nhận và xử lý đơn online | ✓ | ✓ | ✓ |
| Hủy / hoàn đơn đã chốt | ✓ | ✓ | — |
| Sửa mẫu, định mức, vật tư | ✓ | ✓ | — |
| Quản lý lô gia công, drop | ✓ | ✓ | — |
| Xem giá vốn, lãi | ✓ | ✓ | — |
| Cài đặt (VAT, phí sàn, ngưỡng sắp hết, size mặc định, công đoạn) | ✓ | — | — |

## 9. Ngoài phạm vi 0.1.0

Đồng bộ đơn tự động từ Shopee / TikTok / website, kết nối đơn vị vận chuyển, hóa đơn điện tử, kế toán, quản lý nhiều kho / nhiều cửa hàng, kế hoạch sản xuất nhiều lô song song theo nhu cầu vật tư.
