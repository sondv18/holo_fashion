# HOLO Fashion — Đặc tả quy tắc nghiệp vụ (bản 0.1.0)

Mỗi quy tắc có mã **BR-xx**; test tương ứng trong `tests/fashion.test.ts` bắt đầu bằng đúng mã đó. Quy ước chung kế thừa HOLO POS: tiền là số nguyên đồng; số lượng lưu theo phần nghìn (milli); tồn kho chỉ thay đổi qua chứng từ kho (`postMovement`, giá vốn bình quân di động), mọi ghi chép nằm trong một giao dịch CSDL và có nhật ký; lỗi API dạng `{code, message, details}`. Tỷ lệ phần trăm lưu theo basis point (1% = 100).

## Mẫu, mã kho, tech pack

- **BR-01** Mẫu có mã (viết hoa), danh sách size và ít nhất một màu. Mỗi màu × size sinh một mã kho `MÃMẪU-MÃMÀU-SIZE` (viết hoa, bỏ khoảng trắng), mã vạch = mã kho, giá bán = giá bán lẻ của mẫu. Tạo mẫu sinh sẵn 6 bước ở trạng thái *Chưa làm*.
- **BR-02** Sửa mẫu: size hoặc màu bị bỏ thì mã kho tương ứng **ngừng bán** (không xóa, giữ lịch sử); thêm lại thì bán lại. Đổi giá bán lẻ của mẫu cập nhật giá các mã kho.
- **BR-03** Bảng POM: mỗi điểm đo có mã (không trùng trong mẫu), tên, dung sai ± (cm), cờ then chốt, cách đo, số đo từng size. Ghi lại bảng giữ nguyên điểm đo cùng mã (để không mất số đo QC cũ).
- **BR-04** Tech pack: phiên bản có tên và ghi chú; file đính kèm ≤ 10 MB, đuôi trong danh sách cho phép (pdf, ảnh, Office, ai/psd, zip…), gắn vào một phiên bản hoặc để chung; tải về đúng nội dung đã gửi. Ảnh và PDF mở trực tiếp, loại khác tải về; luôn kèm `X-Content-Type-Options: nosniff`.

## Định mức & giá vốn dự tính

- **BR-05** Giá vốn dự tính / cái của một màu =
  vật tư Σ(định mức × (1 + hao hụt) × đơn giá) + chi phí Σ(đơn giá × số lần) + R&D ÷ số lượng dự kiến + VAT đầu vào × (vật tư + chi phí) nếu *Tính VAT đầu vào vào giá vốn*.
  Dòng áp cho mọi màu cộng vào mọi màu; dòng gắn màu chỉ cộng vào màu đó. Đơn giá vật tư để trống thì dùng giá vốn bình quân hiện tại của vật tư. Số lượng dự kiến = 0 thì không cộng R&D.

## Lô gia công

- **BR-08** Tạo lô: số lô tự tăng `LSX…`; vật tư dự kiến = Σ theo mã kho (định mức của màu đó × (1 + hao hụt) × số lượng); chi phí dự kiến = đơn giá × tổng số lượng; R&D phân bổ vào lô = R&D × số lượng lô ÷ số lượng dự kiến của mẫu (dự kiến = 0 thì lấy hết), không vượt phần chưa phân bổ; VAT của lô = VAT trong Cài đặt nếu tính vào giá vốn, ngược lại 0. *Tính lại theo định mức* làm lại các số này khi lô chưa nhận.
- **BR-09** Nhận lô (chỉ khi Nháp / Đang gia công): xuất kho vật tư thực dùng (mặc định = dự kiến) theo giá vốn bình quân; tổng giá vốn lô = vật tư + chi phí + VAT × (vật tư + chi phí có VAT) + R&D phân bổ (cắt bớt nếu vượt phần R&D chưa phân bổ lúc nhận); chia tổng cho các mã kho theo trọng số (số đạt × giá vốn dự tính của màu) bằng phép chia không lệch đồng nào (phần dư cho dòng có phần lẻ lớn nhất); nhập kho số **đạt** của từng mã với đơn giá = phần chia ÷ số đạt. Hàng lỗi không nhập kho. Lô chuyển *Đã nhận hàng*, ghi giá vốn thực / cái; R&D đã phân bổ của mẫu tăng tương ứng. Số đo QC được lưu kèm số đo chuẩn của size và kết quả trong / ngoài dung sai (**BR-11**: |đo − chuẩn| ≤ dung sai).
- **BR-10** Thiếu vật tư so với tồn (và Cài đặt không cho phép âm kho) thì báo lỗi `MATERIAL_SHORTAGE` (409) kèm danh sách thiếu; không thay đổi gì. Tổng số đạt phải > 0.

## Drop & định giá

- **BR-15** Với mỗi mẫu trong drop (giá P, giá vốn C, số lượng dự kiến Q):
  - Số bán mục tiêu = Q × tỷ lệ bán hết (làm tròn).
  - Phân bổ chi phí / sản phẩm A = tổng chi phí drop ÷ tổng số bán mục tiêu.
  - Markup = P ÷ C; biên gộp = (P − C) ÷ P.
  - Giá pre-order = P − P × giảm giá pre-order.
  - Lãi ròng bán thẳng = P − C − A − hỗ trợ ship − P × (thuế khoán + dự phòng đổi trả); pre-order tính trên giá pre-order; qua sàn trừ thêm P × phí sàn.
  - Hòa vốn (cái) = ⌈(Q × C + số bán mục tiêu × A) ÷ (P × (1 − thuế − dự phòng) − hỗ trợ ship)⌉.
  - Dự báo cả drop: tiền chi ra = vốn sản xuất + chi phí; doanh thu gộp theo tỷ lệ bán hết; trừ giảm giá pre-order (trên số suất), thuế, dự phòng, ship; lãi ròng, biên ròng, ROI, điểm hòa vốn.
- **BR-16** Chi phí drop có ngân sách và thực chi; số dùng để tính = thực chi nếu đã nhập, ngược lại ngân sách. Giá vốn mẫu dùng trong định giá = giá vốn bình quân thực của tồn kho mẫu nếu có, rồi đến giá vốn thực của lô gần nhất, cuối cùng là giá vốn dự tính. Số thực tế của drop: số lượng và giá vốn các lô đã nhận gắn với drop; đơn đã chốt, chưa hủy gắn với drop (số đơn, sản phẩm bán, hàng tặng, doanh thu hàng không gồm đơn tặng, giá vốn, phí sàn, tiền đã thu); tỷ lệ bán hết = bán ÷ sản xuất. Không giảm được số suất pre-order xuống dưới số suất đã dùng.

## Đơn online

- **BR-20** Đơn **Mới** không đổi kho. Khi chuyển sang Đã chốt / Đang giao / Thành công lần đầu: xuất kho các dòng *Gửi cho khách* theo giá vốn bình quân, ghi giá vốn từng dòng và của đơn (`order_out`); nhập lại các dòng *Khách trả lại*.
- **BR-21** Hủy / hoàn: đơn Mới hủy tự do; đơn đã chốt trở đi cần quyền `orders.cancel` và lý do; hàng đã xuất được nhập lại kho đúng giá vốn đã xuất (`order_return`), dòng *Khách trả lại* bị đảo lại. Đơn đã hủy không chuyển trạng thái được nữa. Chuyển trạng thái theo bảng: Mới → Đã chốt / Hủy; Đã chốt → Đang giao / Thành công / Hủy; Đang giao → Thành công / Hủy; Thành công → Hủy (hoàn).
- **BR-22** Không đủ tồn (và không cho phép âm kho) thì chốt đơn báo `OUT_OF_STOCK` (409), đơn giữ trạng thái Mới.
- **BR-23** Pre-order phải chọn drop có số suất > 0. Giá mỗi dòng = giá bán − giá bán × giảm giá pre-order của drop. Đơn nhận số suất nhỏ nhất chưa bị đơn chưa hủy nào giữ (ràng buộc duy nhất trong CSDL); hết suất báo `PREORDER_FULL` (409). Hủy đơn trả lại suất.
- **BR-24** Đơn tặng: giá 0, vẫn trừ kho khi chốt; giá vốn hàng tặng tính vào chi phí (Hôm nay: trừ vào lãi gộp; không cộng vào doanh thu).
- **BR-25** Đơn đổi size: dòng *Gửi cho khách* xuất kho, dòng *Khách trả lại* nhập lại kho; giá mặc định 0 (tiền chênh nhập tay).
- **BR-26** Kênh Shopee / TikTok Shop: phí sàn = (tiền hàng − giảm giá) × phí sàn (của drop nếu có, ngược lại của Cài đặt). Tổng thu khách = tiền hàng − giảm giá + phí ship khách trả. Trạng thái *Đã cọc* cần 0 < tiền cọc < tổng; *Đã thanh toán đủ* thì đã thu = tổng. COD chuyển *Đã thanh toán đủ* ghi thời điểm nhận tiền.
- **BR-27** Chỉ sửa được nội dung đơn ở trạng thái Mới. Tạo đơn kèm `Idempotency-Key`: gửi lại cùng khóa trả về đúng đơn đã tạo, không tạo đơn thứ hai. Khách được tìm theo số điện thoại, chưa có thì tạo mới.

## Hôm nay, in phiếu, phân quyền

- **BR-30** Hôm nay (theo múi giờ cửa hàng): đơn đặt trong ngày; cần đóng gói = mọi đơn Đã chốt; đang giao = mọi đơn Đang giao; COD chưa về = đơn COD ở Đang giao / Thành công, kèm tổng còn phải thu; mã sắp hết = thành phẩm đang bán có tồn ≤ ngưỡng; doanh thu hàng / giá vốn / giá vốn hàng tặng / phí sàn / lãi gộp của các đơn **chốt trong ngày** chưa hủy; số đơn hủy trong ngày; số suất còn lại của drop đang mở.
- **BR-31** Phiếu đóng gói in được nhiều đơn một lần (mỗi đơn một trang A6): số đơn, suất pre-order, người nhận, SĐT, địa chỉ, kênh, vận đơn, các dòng mã kho – màu – size – số lượng, hàng nhận lại, ghi chú, số tiền thu hộ.
- **BR-32** Vai trò Nhân viên: xem mẫu / tồn / lô / drop và xử lý đơn online, nhưng không hủy / hoàn được đơn đã chốt (403), không sửa mẫu / định mức / vật tư / lô / drop và không thấy giá vốn, lãi trên giao diện.

## Nhập từ Excel

- **BR-40** Nhập file vận hành (xem `docs/01-mo-ta-san-pham.md` mục 7): *Xem trước* chạy toàn bộ trong một giao dịch rồi hoàn tác — không ghi gì; *Ghi* tạo vật tư, mẫu, mã kho, định mức, tồn đầu kỳ (phiếu nhập kho, chỉ cho mã chưa có phát sinh) và đơn nhiều dòng (gom theo số đơn, khóa chống trùng `import:<số đơn>`). Dòng lỗi được liệt kê (sheet, dòng, lý do) và bỏ qua.
- **BR-41** File mẫu tải từ phần mềm (dữ liệu giả) đọc lại được bằng chính chức năng nhập.
