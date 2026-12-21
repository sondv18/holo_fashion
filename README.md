# HOLO Fashion

Phần mềm quản lý cho **thương hiệu thời trang nhỏ** (local brand bán online, có thể kèm cửa hàng): từ mẫu thiết kế, định mức vật tư, đặt xưởng gia công, đến drop, định giá và xử lý đơn online mỗi ngày. Dùng theo một trong hai cách:

- **Cài trên một máy Windows**: không cần Internet, dữ liệu nằm trên máy của bạn.
- **Cài lên máy chủ (VPS)**: chủ và nhân viên vào bằng trình duyệt từ bất cứ đâu, kể cả điện thoại.

Phần mềm tự do, giấy phép **GPL-3.0-or-later**, dùng miễn phí. Phiên bản hiện tại: **0.1.0** (bản đầu tiên).

## Tính năng chính

- **Hôm nay** (trang chủ): đơn đặt trong ngày, danh sách cần đóng gói (in phiếu đóng gói hàng loạt), đơn đang giao, COD chưa về, mã sắp hết, doanh thu và lãi gộp trong ngày, số suất pre-order còn lại.
- **Mẫu thiết kế**: mỗi mẫu có màu (colorway) × size, tự sinh mã kho `MÃMẪU-MÃMÀU-SIZE` (dùng làm mã vạch); tiến độ 6 bước (ý tưởng → tech pack → rập & mẫu thử → giá vốn & giá bán → marketing → mở bán); tech pack nhiều phiên bản kèm file đính kèm; bảng thông số POM có dung sai.
- **Định mức (BOM) & giá vốn dự tính**: vật tư theo mẫu hoặc theo màu, định mức / cái, % hao hụt, đơn giá; dòng chi phí (công may, in, wash…); R&D phân bổ theo sản lượng; VAT đầu vào tính vào giá vốn nếu cấu hình.
- **Vật tư & phụ liệu**: tồn thật, MOQ, giá vốn bình quân; nhập qua phiếu nhập kho; phần dư mang sang drop sau.
- **Lô gia công**: đặt xưởng theo mẫu × số lượng từng màu – size, công đoạn, chi phí; **nhận hàng + QC** (đạt / lỗi, đo điểm then chốt theo dung sai POM) → trừ vật tư, nhập thành phẩm, tính **giá vốn thực / cái**.
- **Drop & định giá**: ngân sách và thực chi theo nhóm, phân bổ chi phí lên mỗi sản phẩm bán ra, markup, biên lãi, lãi ròng theo kênh (bán thẳng / pre-order / qua sàn có phí sàn), điểm hòa vốn, dự báo P&L và số thực tế.
- **Đơn online**: nhiều dòng hàng, loại đơn (pre-order có số suất đánh số, thường, tặng seeding, đổi size), kênh bán, phí ship, thanh toán (chưa trả / cọc / đủ / COD), trạng thái Mới → Đã chốt → Đang giao → Thành công / Hủy-Hoàn. Chốt đơn mới trừ kho; hủy / hoàn thì cộng lại.
- **Nhập từ Excel** theo cấu trúc file vận hành (tồn kho theo mã, định mức, vật tư, giá, đơn hàng), có xem trước.
- Vẫn giữ đầy đủ phần **bán tại quầy** (POS) kế thừa từ HOLO POS: ca, thanh toán VietQR, công nợ, kiểm kê, tem mã vạch, báo cáo, sao lưu tự động, phân quyền Chủ / Quản lý / Nhân viên, giao diện tiếng Việt / English.

Mô tả nghiệp vụ: [docs/01-mo-ta-san-pham.md](docs/01-mo-ta-san-pham.md) · đặc tả quy tắc: [docs/02-dac-ta.md](docs/02-dac-ta.md) · kế hoạch: [docs/03-ke-hoach.md](docs/03-ke-hoach.md).

## Cài đặt (người dùng)

Tải tại [trang Releases](https://github.com/sondv18/holo_fashion/releases): `FashionHoloAI-<phiên bản>-Setup.exe` (cài cho người dùng hiện tại, không cần quyền Administrator) hoặc bản `portable.zip` (giải nén và chạy `FashionHoloAI.exe`). Yêu cầu Windows 10/11 64-bit có Microsoft Edge. Xem [hướng dẫn nhanh](docs/user-guide/HUONG-DAN-NHANH.txt).

## Cài lên máy chủ (VPS)

Một lệnh trên VPS Ubuntu/Debian (Docker + HTTPS tự động):

```bash
curl -fsSL https://raw.githubusercontent.com/sondv18/holo_fashion/main/deploy/install.sh -o install.sh
sudo bash install.sh
```

Chi tiết: [Cài HOLO Fashion lên máy chủ](docs/user-guide/cai-dat-may-chu-vps.md). Image: `ghcr.io/sondv18/holo_fashion`.

## Phát triển

Mã nguồn: https://github.com/sondv18/holo_fashion


Yêu cầu: Node.js ≥ 26 (dùng `node:sqlite`), pnpm 10, Windows để build launcher.

```powershell
pnpm install
pnpm test            # kiểm thử (vitest): nghiệm thu T01–T24 kế thừa + quy tắc thời trang BR-xx (chạy với TZ=UTC như CI)
pnpm typecheck
pnpm build           # build web (Vite) + bundle server (esbuild)
pnpm package         # đóng gói release/ (launcher C#, runtime Node, portable zip, Setup.exe nếu có NSIS)
```

Chạy thử khi phát triển: `pnpm --filter @fashion/server dev` (cổng 48420, dữ liệu theo `FS_DATA_DIR`) và `pnpm --filter @fashion/web dev` (Vite proxy `/api`).

Dữ liệu thử: với máy chủ đang chạy và chưa khởi tạo, `node scripts/seed-demo.mjs` tạo thương hiệu mẫu (mã `DEMO…`). Tài khoản chủ lấy từ `FS_SEED_USER` / `FS_SEED_PASS` / `FS_SEED_PIN`; thiếu thì sinh ngẫu nhiên và ghi vào `.devdata/seed-login.txt` (không in ra, không commit).

Cấu trúc:

| Thư mục | Nội dung |
|---|---|
| `apps/server` | Fastify + node:sqlite, nghiệp vụ trong `src/application` (thời trang ở `src/application/fashion`), HTTP trong `src/http` (`fashion-routes.ts`) |
| `apps/web` | React + Vite + Tailwind; màn thời trang ở `src/pages/fashion`, bán tại quầy ở `src/pages/pos` |
| `packages/shared` | Tiền tệ số nguyên, VietQR, mã vạch, phân quyền, schema zod và hàm tính giá vốn / định giá (`fashion.ts`) |
| `launcher` | Launcher C# .NET Framework 4.8 (khay hệ thống, chạy server ẩn, mở Edge `--app`) |
| `installer` | Script NSIS |
| `docs` | Mô tả nghiệp vụ, đặc tả, kế hoạch, kiến trúc, ADR, hướng dẫn |

## Giấy phép

Copyright © HOLO Fashion contributors. Phát hành theo [GNU GPL v3 hoặc mới hơn](LICENSE). Phần mềm cung cấp "nguyên trạng", không bảo hành. Các thành phần bên thứ ba giữ giấy phép riêng (xem `THIRD_PARTY_LICENSES.txt` trong bản phát hành).

## Miễn trừ trách nhiệm, điều khoản bổ sung, bảo mật

HOLO Fashion được cung cấp **nguyên trạng, không có bảo hành**. Tác giả chỉ chịu trách nhiệm về bản phát hành chính thức tại kho mã này; **bản do người khác sửa đổi, đóng gói lại hoặc tải từ nguồn khác thuộc trách nhiệm của người sửa đổi, phân phối**, kể cả lỗi bảo mật do họ gây ra.

- [MIEN-TRU-TRACH-NHIEM.md](MIEN-TRU-TRACH-NHIEM.md): miễn trừ trách nhiệm (tiếng Việt, có tóm tắt tiếng Anh).
- [DIEU-KHOAN-BO-SUNG.md](DIEU-KHOAN-BO-SUNG.md): điều khoản bổ sung theo Điều 7 GPL-3 (bản sửa đổi phải ghi rõ, không dùng tên và thương hiệu HOLO, bồi hoàn).
- [SECURITY.md](SECURITY.md): cơ chế bảo mật và cách báo lỗ hổng (báo riêng, không mở issue công khai).
- [CODE-SIGNING.md](CODE-SIGNING.md): chính sách ký mã (Free code signing provided by SignPath.io, certificate by SignPath Foundation).

The additional terms under GPLv3 section 7 in `DIEU-KHOAN-BO-SUNG.md` apply to this program and all modified versions.
