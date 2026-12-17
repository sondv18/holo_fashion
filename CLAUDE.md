# HOLO Fashion — ghi chú cho AI/agent

- Monorepo pnpm: `apps/server` (Fastify + node:sqlite), `apps/web` (React/Vite/Tailwind 4), `packages/shared`, `launcher` (C# 5, .NET 4.8, build bằng `launcher/build.ps1`), `installer` (NSIS).
- Node portable ở `.tools/node` (gitignore): trong bash `export PATH="$PWD/.tools/node:$PATH"`.
- Lệnh: `TZ=UTC pnpm test` (vitest: nghiệm thu T01–T24 kế thừa + `tests/fashion.test.ts` theo mã BR-xx), `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm package`.
- Nghiệp vụ thời trang: server `apps/server/src/application/fashion/` + `src/http/fashion-routes.ts` (`/api/v1/fashion/...`), hàm tính thuần + schema `packages/shared/src/fashion.ts`, màn hình `apps/web/src/pages/fashion/`. Mỗi màu-size là một sản phẩm POS (`products.kind='finished'`, sku = mã vạch); vật tư là sản phẩm `kind='material'`.
- i18n: khóa là câu tiếng Việt; câu mới thêm vào `packages/shared/src/i18n/en/fashion.ts` (`node --experimental-strip-types scripts/i18n.mjs missing`).
- Bất biến: tiền = số nguyên đồng; số lượng = milli; tồn chỉ đổi qua `postMovement`; ghi trong `tx()` + audit; migration chỉ thêm mới; API lỗi dạng `{code,message,details}`; 428 APPROVAL_REQUIRED ⇒ client hỏi PIN rồi gửi lại với `X-Approval-Token`.
- Mô tả nghiệp vụ `docs/01-mo-ta-san-pham.md`, quy tắc BR-xx `docs/02-dac-ta.md`, kế hoạch `docs/03-ke-hoach.md`. Quyết định kiến trúc: `docs/adr/`.
- Không đưa dữ liệu khách/thật hay dữ liệu thương hiệu thật (tên, SKU, giá, mã màu…) vào code, seed, test; dữ liệu thử ở `.devdata/` (gitignore). Không ghi mật khẩu vào code: seed lấy từ `FS_SEED_*`.
