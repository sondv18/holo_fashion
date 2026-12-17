// SPDX-License-Identifier: GPL-3.0-or-later
// Khởi tạo một máy chủ HOLO Fashion đang chạy (chưa setup) với dữ liệu mẫu (thương hiệu giả).
//   FS_URL=http://127.0.0.1:48420 node scripts/seed-demo.mjs
// Tài khoản chủ lấy từ biến môi trường FS_SEED_USER / FS_SEED_PASS / FS_SEED_PIN.
// Thiếu FS_SEED_PASS hoặc FS_SEED_PIN thì tự sinh ngẫu nhiên và ghi vào .devdata/seed-login.txt (không in ra màn hình).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = (process.env.FS_URL ?? 'http://127.0.0.1:48420').replace(/\/$/, '');
const user = process.env.FS_SEED_USER ?? 'chu';
let pass = process.env.FS_SEED_PASS;
let pin = process.env.FS_SEED_PIN;
const generated = !pass || !pin;
pass ??= crypto.randomBytes(12).toString('base64url');
pin ??= String(crypto.randomInt(100000, 999999));

const st = await fetch(`${url}/api/v1/setup/status`).then((r) => r.json());
if (st.setup) {
  console.log('Máy chủ đã được khởi tạo, bỏ qua.');
  process.exit(0);
}
const res = await fetch(`${url}/api/v1/setup`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    storeName: 'Thương hiệu Mẫu',
    storePhone: null,
    storeAddress: null,
    adminUsername: user,
    adminFullName: 'Chủ thương hiệu',
    adminPassword: pass,
    adminPin: pin,
    sampleData: true,
    setupToken: process.env.FS_SETUP_TOKEN,
  }),
});
if (!res.ok) {
  console.error('Khởi tạo lỗi:', res.status, await res.text());
  process.exit(1);
}
if (generated) {
  const dir = path.join(root, '.devdata');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'seed-login.txt'), `user=${user}\npassword=${pass}\npin=${pin}\n`, { mode: 0o600 });
  console.log(`Đã khởi tạo. Thông tin đăng nhập ghi ở .devdata/seed-login.txt (tài khoản ${user}).`);
} else {
  console.log(`Đã khởi tạo với tài khoản ${user} (mật khẩu, PIN lấy từ biến môi trường).`);
}
