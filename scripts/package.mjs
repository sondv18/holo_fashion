// SPDX-License-Identifier: GPL-3.0-or-later
// Đóng gói bản phát hành Windows:
//   release/FashionHoloAI/                 thư mục ứng dụng (exe launcher + runtime Node + server + web)
//   release/FashionHoloAI-<ver>-portable.zip   bản chạy ngay (dữ liệu nằm cạnh exe)
//   release/FashionHoloAI-<ver>-Setup.exe      bộ cài NSIS (nếu máy có makensis)
// Yêu cầu: đã chạy `pnpm build` (web + server). Launcher tự build bằng csc.
//
// Ký số (SignPath trong CI) cần 2 vòng, nên có biến HOLO_STAGE:
//   HOLO_STAGE=app   ghép thư mục ứng dụng + tạo Uninstall.exe riêng, chép các exe cần ký vào release/to-sign/ rồi dừng
//   HOLO_STAGE=dist  lấy exe (đã ký) trong release/to-sign/ đặt lại vào chỗ, rồi đóng zip + bộ cài
//   không đặt        làm cả hai liền một mạch (dùng trên máy cá nhân, exe không ký)
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const ver = pkg.version;
const rel = path.join(root, 'release');
const app = path.join(rel, 'FashionHoloAI');
const cp = (a, b) => fs.cpSync(a, b, { recursive: true });
const stage = process.env.HOLO_STAGE ?? 'all';
const toSign = path.join(rel, 'to-sign');
const must = (p, hint) => {
  if (!fs.existsSync(p)) {
    console.error(`Thiếu ${p}. ${hint}`);
    process.exit(1);
  }
};

const nodeExe = process.env.FS_NODE_EXE ?? (fs.existsSync(path.join(root, '.tools/node/node.exe')) ? path.join(root, '.tools/node/node.exe') : process.execPath);
must(path.join(root, 'apps/server/dist/main.cjs'), 'Chạy `pnpm build` trước.');
must(path.join(root, 'apps/web/dist/index.html'), 'Chạy `pnpm build` trước.');

const candidates = [process.env.MAKENSIS, 'C:/Program Files (x86)/NSIS/makensis.exe', 'C:/Program Files/NSIS/makensis.exe'].filter(Boolean);
const makensis = candidates.find((c) => fs.existsSync(c)) ?? (() => {
  try {
    execSync('makensis -VERSION', { stdio: 'ignore' });
    return 'makensis';
  } catch {
    return null;
  }
})();
const nsi = path.join(root, 'installer/FashionHoloAI.nsi');

if (stage !== 'dist') {
console.log('> Build launcher');
execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'launcher/build.ps1')], { stdio: 'inherit' });

console.log('> Kiểm tra giấy phép bên thứ ba');
execSync(`node "${path.join(root, 'scripts/check-licenses.mjs')}" --out "${path.join(root, 'apps/server/dist/THIRD_PARTY_LICENSES.txt')}"`, { stdio: 'inherit', cwd: root });

console.log('> Ghép thư mục ứng dụng');
// Chỉ xóa sản phẩm đóng gói cũ; giữ các thứ khác trong release/ (vd. release/video)
fs.mkdirSync(rel, { recursive: true });
fs.rmSync(app, { recursive: true, force: true });
fs.rmSync(path.join(rel, 'portable'), { recursive: true, force: true });
for (const f of fs.readdirSync(rel)) if (/^FashionHoloAI-.*-(portable\.zip|Setup\.exe)$/.test(f)) fs.rmSync(path.join(rel, f), { force: true });
fs.mkdirSync(path.join(app, 'runtime'), { recursive: true });
fs.mkdirSync(path.join(app, 'server'), { recursive: true });
fs.copyFileSync(path.join(root, 'launcher/bin/FashionHoloAI.exe'), path.join(app, 'FashionHoloAI.exe'));
fs.copyFileSync(nodeExe, path.join(app, 'runtime/node.exe'));
const nodeLicense = path.join(path.dirname(nodeExe), 'LICENSE');
if (fs.existsSync(nodeLicense)) fs.copyFileSync(nodeLicense, path.join(app, 'runtime/LICENSE'));
fs.copyFileSync(path.join(root, 'apps/server/dist/main.cjs'), path.join(app, 'server/main.cjs'));
fs.copyFileSync(path.join(root, 'apps/server/dist/main.cjs.LEGAL.txt'), path.join(app, 'server/main.cjs.LEGAL.txt'));
cp(path.join(root, 'apps/web/dist'), path.join(app, 'web'));
// Trang giấy phép của bộ cài: miễn trừ trách nhiệm + điều khoản bổ sung GPL-3 §7 + toàn văn GPL-3 (BOM để NSIS hiện đúng tiếng Việt)
const legal = ['MIEN-TRU-TRACH-NHIEM.md', 'DIEU-KHOAN-BO-SUNG.md'].map((f) => fs.readFileSync(path.join(root, f), 'utf8'));
fs.writeFileSync(path.join(app, 'LICENSE.txt'), '\ufeff' + [...legal, fs.readFileSync(path.join(root, 'LICENSE'), 'utf8')].join('\n\n' + '='.repeat(72) + '\n\n'));
for (const f of ['MIEN-TRU-TRACH-NHIEM.md', 'DIEU-KHOAN-BO-SUNG.md', 'SECURITY.md']) fs.copyFileSync(path.join(root, f), path.join(app, f));
fs.copyFileSync(path.join(root, 'apps/server/dist/THIRD_PARTY_LICENSES.txt'), path.join(app, 'THIRD_PARTY_LICENSES.txt'));
fs.copyFileSync(path.join(root, 'docs/user-guide/HUONG-DAN-NHANH.txt'), path.join(app, 'HUONG-DAN-NHANH.txt'));
fs.writeFileSync(path.join(app, 'VERSION.txt'), `HOLO Fashion ${ver}\nMã nguồn: xem README và LICENSE (GPL-3.0-or-later)\n`);

// Exe cần ký: launcher + trình gỡ cài đặt. Trình gỡ được tạo trước bằng một bộ cài phụ (/DINNER) chỉ ghi Uninstall.exe
// rồi thoát, để ký được trước khi đưa vào bộ cài thật (runtime/node.exe đã có sẵn chữ ký của Node.js).
fs.rmSync(toSign, { recursive: true, force: true });
fs.mkdirSync(toSign, { recursive: true });
fs.copyFileSync(path.join(app, 'FashionHoloAI.exe'), path.join(toSign, 'FashionHoloAI.exe'));
if (makensis) {
  console.log('> Tạo Uninstall.exe');
  const stub = path.join(rel, 'uninst-stub.exe');
  execFileSync(makensis, ['/DINNER', `/DVERSION=${ver}`, `/DSRCDIR=${app}`, `/DOUTFILE=${stub}`, `/DUNINSTOUT=${path.join(toSign, 'Uninstall.exe')}`, nsi], { stdio: 'inherit' });
  execFileSync(stub, [], { stdio: 'inherit' });
  fs.rmSync(stub, { force: true });
  must(path.join(toSign, 'Uninstall.exe'), 'Bộ cài phụ không tạo được Uninstall.exe.');
}
if (stage === 'app') {
  console.log(`Xong vòng 1: exe cần ký ở ${toSign}`);
  process.exit(0);
}
}

must(path.join(toSign, 'FashionHoloAI.exe'), 'Chạy với HOLO_STAGE=app trước.');
// Đặt launcher (đã ký nếu CI vừa ký) vào thư mục ứng dụng
fs.copyFileSync(path.join(toSign, 'FashionHoloAI.exe'), path.join(app, 'FashionHoloAI.exe'));

console.log('> Bản portable');
const portableDir = path.join(rel, 'portable', 'FashionHoloAI');
cp(app, portableDir);
fs.writeFileSync(path.join(portableDir, 'portable.txt'), 'Có file này: dữ liệu được lưu trong thư mục data cạnh FashionHoloAI.exe.\n');
const zip = path.join(rel, `FashionHoloAI-${ver}-portable.zip`);
execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${portableDir}' -DestinationPath '${zip}' -Force`], { stdio: 'inherit' });
fs.rmSync(path.join(rel, 'portable'), { recursive: true, force: true });

console.log('> Bộ cài NSIS');
if (makensis) {
  must(path.join(toSign, 'Uninstall.exe'), 'Chạy với HOLO_STAGE=app trước.');
  execFileSync(makensis, [`/DVERSION=${ver}`, `/DSRCDIR=${app}`, `/DUNINSTEXE=${path.join(toSign, 'Uninstall.exe')}`, `/DOUTFILE=${path.join(rel, `FashionHoloAI-${ver}-Setup.exe`)}`, path.join(root, 'installer/FashionHoloAI.nsi')], { stdio: 'inherit' });
} else {
  console.warn('! Không tìm thấy makensis (NSIS). Bỏ qua bộ cài .exe; bản portable vẫn dùng được. CI trên GitHub sẽ build bộ cài.');
}
console.log(`Xong: ${rel}`);
