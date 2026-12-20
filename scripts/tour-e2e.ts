// SPDX-License-Identifier: GPL-3.0-or-later
// Kiểm thử module Hướng dẫn trên ứng dụng đang chạy (Playwright, dùng Edge/Chrome có sẵn trên máy, không tải trình duyệt).
//  1) Kiểm tra selector: mở từng màn của từng tour, BÁO LỖI nếu phần tử data-tour của bước không có trên màn hình.
//  2) Chạy thật từng tour qua giao diện (trang Hướng dẫn > Xem, bấm Tiếp tới hết) và chụp ảnh từng bước.
//  2b) Mở một bản ghi thật (mẫu, lô, drop, đơn) từ bước danh sách: hướng dẫn phải tự sang bước chỉ vào nội dung bản ghi.
//  3) Hành trình liền mạch: chạy trọn từ đầu (trang Hướng dẫn > Xem toàn bộ), kiểm tra thứ tự màn, nút "Tiếp: <màn> →",
//     "Trước" quay về màn trước; dừng giữa chừng rồi "Tiếp tục từ chỗ dừng"; bấm ❓ > "Từ màn này đến hết" ở màn giữa.
// Chạy trên máy tính (1366x800) và điện thoại (390x844). Không ghi gì vào dữ liệu ngoài việc mở ca nếu chưa mở.
//
// Cách chạy (Node 26 chạy thẳng file .ts):
//   POS_E2E_URL=http://127.0.0.1:47871 POS_E2E_USER=chu POS_E2E_PASS=... \
//   [POS_E2E_USER2=thungan POS_E2E_PASS2=...] [POS_E2E_SHOTS=thu-muc-anh] [POS_E2E_BROWSER=msedge|chrome|<đường dẫn exe>] \
//   node scripts/tour-e2e.ts
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page, type Route } from 'playwright-core';
import { FULL_JOURNEY, TOURS } from '../apps/web/src/onboarding/tours/index.ts';
import { journeySegments, stepsForDevice, visibleTours } from '../apps/web/src/onboarding/registry.ts';

const BASE = (process.env.POS_E2E_URL ?? 'http://127.0.0.1:48420').replace(/\/$/, '');
const SHOTS = process.env.POS_E2E_SHOTS ?? '';
const accounts = [
  { user: process.env.POS_E2E_USER, pass: process.env.POS_E2E_PASS },
  { user: process.env.POS_E2E_USER2, pass: process.env.POS_E2E_PASS2 },
  { user: process.env.POS_E2E_USER3, pass: process.env.POS_E2E_PASS3 },
].filter((a): a is { user: string; pass: string } => !!a.user && !!a.pass);
if (!accounts.length) {
  console.error('Cần POS_E2E_USER và POS_E2E_PASS (tài khoản thử).');
  process.exit(2);
}

const VIEWPORTS = [
  { name: 'desktop', desktop: true, opts: { viewport: { width: 1366, height: 800 } } },
  { name: 'mobile', desktop: false, opts: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
];

const errors: string[] = [];
const warn: string[] = [];
const sel = (n: string) => `[data-tour="${n}"]`;

async function launch(): Promise<Browser> {
  const b = process.env.POS_E2E_BROWSER ?? 'msedge';
  const args = ['--lang=vi-VN'];
  if (b === 'msedge' || b === 'chrome') return chromium.launch({ channel: b, headless: true, args });
  return chromium.launch({ executablePath: b, headless: true, args });
}

async function visible(page: Page, names: string[], timeout: number): Promise<boolean> {
  const end = Date.now() + timeout;
  do {
    for (const n of names) {
      const loc = page.locator(sel(n));
      const c = await loc.count();
      for (let i = 0; i < c; i++) if (await loc.nth(i).isVisible()) return true;
    }
    await page.waitForTimeout(150);
  } while (Date.now() < end);
  return false;
}

async function login(ctx: BrowserContext, user: string, pass: string) {
  const r = await ctx.request.post(`${BASE}/api/v1/auth/login`, { data: { username: user, password: pass } });
  if (!r.ok()) throw new Error(`Đăng nhập ${user} lỗi ${r.status()}`);
  const me = await (await ctx.request.get(`${BASE}/api/v1/auth/me`)).json();
  // Ca bán hàng: mở nếu chưa có (màn bán hàng chỉ hiện đầy đủ khi đã mở ca)
  const cur = await ctx.request.get(`${BASE}/api/v1/shifts/current`);
  const shift = cur.ok() ? await cur.text() : '';
  if ((!shift || shift === 'null') && me.permissions.includes('shifts.open_close')) {
    await ctx.request.post(`${BASE}/api/v1/shifts/open`, { data: { openingCashMinor: 0 }, headers: { 'x-csrf-token': me.csrfToken } });
  }
  return me as { user: { id: string; role: string; username: string }; store: { id: string }; permissions: string[] };
}

/** Đánh dấu đã xem tour Chào mừng + đang ở phiên bản hiện tại để không tự bật tour khi kiểm tra. */
async function quietOnboarding(ctx: BrowserContext, storeId: string, userId: string) {
  const key = `holo.onb.v1:fashion:${storeId}:${userId}`;
  await ctx.addInitScript(
    ([k]) => {
      if (sessionStorage.getItem('e2e-init')) return;
      sessionStorage.setItem('e2e-init', '1');
      const v = JSON.parse(localStorage.getItem(k!) ?? '{}');
      v.seen = { ...(v.seen ?? {}), welcome: { at: 1, v: 1 }, 'journey-full': { at: 1, v: 1 } };
      v.lastVersion = '999.0.0';
      localStorage.setItem(k!, JSON.stringify(v));
    },
    [key],
  );
}

async function checkSelectors(page: Page, label: string, viewer: { role: string; permissions: string[] }, desktop: boolean) {
  for (const tour of visibleTours(TOURS, viewer)) {
    let route = tour.routes?.[0] ?? '/';
    await page.goto(BASE + route);
    for (const [i, s] of stepsForDevice(tour, desktop).entries()) {
      if (s.route && s.route !== route) {
        route = s.route;
        await page.goto(BASE + route);
      }
      if (!s.target) continue;
      const names = Array.isArray(s.target) ? s.target : [s.target];
      const ok = await visible(page, names, s.optional ? 1500 : 6000);
      const msg = `[${label}] tour "${tour.id}" bước ${i + 1}: không thấy ${names.map(sel).join(' | ')} trên ${route}`;
      if (!ok && !s.optional) errors.push(msg);
      else if (!ok) warn.push(msg + ' (bước có điều kiện, bỏ qua)');
    }
  }
}

async function runTours(page: Page, label: string, viewer: { role: string; permissions: string[] }) {
  for (const tour of visibleTours(TOURS, viewer).filter((t) => !t.hidden)) {
    await page.goto(BASE + '/guide');
    const btn = page.locator(`[data-guide-tour="${tour.id}"] button`);
    await btn.waitFor({ state: 'visible', timeout: 8000 });
    await btn.click();
    let n = 0;
    for (; n < 20; n++) {
      const pop = page.locator('.driver-popover');
      try {
        await pop.waitFor({ state: 'visible', timeout: 8000 });
      } catch {
        if (n === 0) errors.push(`[${label}] tour "${tour.id}" không hiện popover`);
        break;
      }
      await page.waitForTimeout(450); // chờ hiệu ứng
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${label}-${tour.id}-${String(n + 1).padStart(2, '0')}.png`) });
      const next = page.locator('.driver-popover-next-btn');
      const step = await pop.getAttribute('data-tour-step');
      const isLast = /^(Xong|Done)$/.test(((await next.textContent()) ?? '').trim());
      await next.click();
      if (isLast) {
        n++;
        break;
      }
      // chờ sang bước khác (hoặc tour kết thúc)
      await page.waitForFunction((prev) => document.querySelector('.driver-popover')?.getAttribute('data-tour-step') !== prev, step, { timeout: 10000 }).catch(() => {});
    }
    await page.waitForTimeout(300);
    if (await page.locator('.driver-popover').isVisible()) errors.push(`[${label}] tour "${tour.id}" chưa đóng sau bước cuối`);
    if (await page.locator('.driver-overlay').isVisible().catch(() => false)) errors.push(`[${label}] tour "${tour.id}" còn lớp phủ sau khi xong`);
    console.log(`  ${label} ${tour.id}: ${n} bước`);
  }
  // Đã xem => trang Hướng dẫn hiện "Xem lại"
  await page.goto(BASE + '/guide');
  const seen = await page
    .locator('[data-guide-tour] button', { hasText: /Xem lại|Replay/ })
    .first()
    .waitFor({ state: 'visible', timeout: 8000 })
    .then(() => true, () => false);
  if (!seen) errors.push(`[${label}] trang Hướng dẫn không có tour nào ở trạng thái đã xem`);
}

/** Bước "Mở một …" (advanceWhen appear): bấm dòng đầu của danh sách, hướng dẫn phải sang bước chỉ vào bản ghi vừa mở. */
const RECORDS: [tour: string, list: string, record: string][] = [
  ['styles', 'styles-list', 'style-tabs'],
  ['batches', 'batches-list', 'batch-stages'],
  ['drops', 'drops-list', 'drop-pricing'],
  ['orders', 'orders-list', 'order-actions'],
];

async function openRecords(page: Page, label: string, viewer: { role: string; permissions: string[] }, desktop: boolean) {
  const vis = visibleTours(TOURS, viewer);
  for (const [id, list, record] of RECORDS) {
    const tour = vis.find((t) => t.id === id);
    if (!tour) continue;
    const steps = stepsForDevice(tour, desktop);
    const k = steps.findIndex((x) => x.target === list);
    const k2 = steps.findIndex((x) => x.target === record);
    await page.goto(BASE + '/guide');
    await page.locator(`[data-guide-tour="${id}"] button`).click();
    let p = await readPop(page);
    for (let n = 0; p && p.step !== `${id}:${k}` && n < 10; n++) {
      await clickAndWaitChange(page, '.driver-popover-next-btn', p.step);
      p = await readPop(page);
    }
    if (p?.step !== `${id}:${k}`) {
      errors.push(`[${label}] ${id}: không tới được bước danh sách (${p?.step})`);
      continue;
    }
    const row = page.locator(`${sel(list)} ${desktop ? 'tbody tr' : '.cursor-pointer'}`).first();
    if (!(await row.isVisible().catch(() => false))) {
      warn.push(`[${label}] ${id}: danh sách trống, bỏ qua bước mở bản ghi`);
      await page.locator('.driver-popover-close-btn').click();
      continue;
    }
    const totalBefore = /(?:Bước|Step) \d+\/(\d+)/.exec(p.progress)?.[1];
    // bấm vào bản ghi dưới lớp phủ (người dùng bấm được vào phần tử đang được chỉ)
    await row.click();
    await page.waitForFunction((prev) => document.querySelector('.driver-popover')?.getAttribute('data-tour-step') !== prev, p.step, { timeout: 10000 }).catch(() => {});
    const q = await readPop(page);
    const totalAfter = q ? /(?:Bước|Step) \d+\/(\d+)/.exec(q.progress)?.[1] : undefined;
    if (totalBefore !== totalAfter) errors.push(`[${label}] ${id}: tổng bước đổi khi mở bản ghi (${p.progress} → ${q?.progress})`);
    if (q?.step !== `${id}:${k2}`) errors.push(`[${label}] ${id}: mở bản ghi xong hướng dẫn ở "${q?.step}", mong "${id}:${k2}" (${record})`);
    else {
      console.log(`  ${label} ${id}: mở bản ghi → ${record}`);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${label}-mo-ban-ghi-${id}.png`) });
    }
    if (await page.locator('.driver-popover-close-btn').isVisible().catch(() => false)) await page.locator('.driver-popover-close-btn').click();
    await page.keyboard.press('Escape').catch(() => {});
  }
}

/** Tổng "Bước x/y" khi bấm ❓ > "Chỉ màn này"; slow = làm chậm mọi API dữ liệu 1,5 giây (máy yếu, mạng LAN). */
async function helpTotal(page: Page, route: string, slow: boolean): Promise<string | null> {
  const delay = async (r: Route) => {
    await new Promise((x) => setTimeout(x, 1500));
    await r.continue().catch(() => {});
  };
  const pattern = /\/api\/v1\/(?!auth\/)/;
  if (slow) await page.route(pattern, delay);
  try {
    await page.goto(BASE + route, { waitUntil: slow ? 'commit' : 'load' });
    const help = page.locator('[data-tour="onb-help"]:visible').first();
    await help.waitFor({ state: 'visible', timeout: 10000 });
    if (!slow) await page.waitForLoadState('networkidle').catch(() => {});
    await help.click();
    const only = page.locator('[data-onb-help="only-here"]');
    if (!(await only.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false))) return null;
    await only.click();
    const p = await readPop(page);
    const total = p ? (/(?:Bước|Step) \d+\/(\d+)/.exec(p.progress)?.[1] ?? null) : null;
    if (await page.locator('.driver-popover-close-btn').isVisible().catch(() => false)) await page.locator('.driver-popover-close-btn').click();
    return total;
  } finally {
    if (slow) await page.unroute(pattern, delay);
  }
}

async function slowLoading(page: Page, label: string, viewer: { role: string; permissions: string[] }, desktop: boolean) {
  for (const t of journeySegments(FULL_JOURNEY, TOURS, viewer).filter((x) => stepsForDevice(x, desktop).length)) {
    const route = t.routes?.[0] ?? '/';
    if (route === '/pos') continue; // màn bán hàng có nút ❓ riêng trong thanh tab, bước mở ca tùy trạng thái ca
    const normal = await helpTotal(page, route, false);
    const slow = await helpTotal(page, route, true);
    if (!normal) warn.push(`[${label}] ${t.id}: ❓ không mở được "Chỉ màn này" trên ${route}`);
    else if (normal !== slow) errors.push(`[${label}] ${t.id}: bấm ❓ khi màn đang tải, tổng bước ${slow} ≠ ${normal}`);
    else console.log(`  ${label} ${t.id}: ❓ lúc đang tải giữ tổng ${normal} bước`);
  }
}

/** Mở các màn chi tiết như người dùng (kể cả nhân viên không xem giá vốn): lỗi trang bị bắt qua pageerror. */
async function openDetails(page: Page, label: string, desktop: boolean) {
  for (const [list, detail] of [
    ['/styles', 'style-tabs'],
    ['/batches', 'batch-stages'],
    ['/drops', 'drop-pricing'],
    ['/materials', ''],
  ] as const) {
    await page.goto(BASE + list);
    const tag = list.slice(1) + '-list';
    if (!(await visible(page, [tag], 6000))) continue; // không có quyền vào màn
    const row = page.locator(`${sel(tag)} ${desktop ? 'tbody tr' : '.cursor-pointer'}`).first();
    if (!detail || !(await row.isVisible().catch(() => false))) continue;
    await row.click();
    if (!(await visible(page, [detail], 8000))) errors.push(`[${label}] mở bản ghi ở ${list} không thấy ${sel(detail)}`);
  }
}

type Pop = { step: string; tour: string; screen: string; next: string; progress: string; prev: boolean };

async function readPop(page: Page, timeout = 10000): Promise<Pop | null> {
  const pop = page.locator('.driver-popover');
  try {
    await pop.waitFor({ state: 'visible', timeout });
  } catch {
    return null;
  }
  await page.waitForTimeout(450);
  return pop.evaluate((el) => {
    const step = el.getAttribute('data-tour-step') ?? '';
    const prev = el.querySelector<HTMLElement>('.driver-popover-prev-btn');
    return {
      step,
      tour: step.split(':')[0]!,
      screen: el.getAttribute('data-tour-screen') ?? '',
      next: (el.querySelector('.driver-popover-next-btn')?.textContent ?? '').trim(),
      progress: (el.querySelector('.driver-popover-progress-text')?.textContent ?? '').trim(),
      prev: !!prev && prev.style.display !== 'none' && prev.offsetParent !== null,
    };
  });
}

async function clickAndWaitChange(page: Page, btn: string, prev: string) {
  await page.locator(btn).click();
  await page.waitForFunction((p) => document.querySelector('.driver-popover')?.getAttribute('data-tour-step') !== p, prev, { timeout: 15000 }).catch(() => {});
}

const isDone = (t: string) => /^(Xong|Done)$/.test(t);
const isNextScreen = (t: string) => /^(Tiếp|Next): .+ →$/.test(t);

/** Bấm Tiếp tới hết hành trình, kiểm tra thứ tự màn + nút chuyển màn; trả về danh sách màn đã đi qua. */
async function driveJourney(page: Page, label: string, tag: string, expected: string[], total = expected.length): Promise<string[]> {
  const visited: string[] = [];
  let shot = 0;
  for (let n = 0; n < 80; n++) {
    const p = await readPop(page);
    if (!p) {
      errors.push(`[${label}] ${tag}: popover biến mất giữa chừng (sau ${visited.join(' → ')})`);
      return visited;
    }
    if (visited.at(-1) !== p.tour) {
      visited.push(p.tour);
      // số màn đánh theo cả hành trình (chạy từ màn giữa vẫn là "Màn 4/6")
      const want = `${total - expected.length + visited.length}/${total}`;
      if (p.screen !== want) errors.push(`[${label}] ${tag}: data-tour-screen="${p.screen}", mong "${want}"`);
      if (!/(Màn|Screen) \d+\/\d+ · (Bước|Step) 1\//.test(p.progress)) errors.push(`[${label}] ${tag}: bước đầu màn ${p.tour} có bộ đếm "${p.progress}"`);
      if (SHOTS && shot < 40) await page.screenshot({ path: path.join(SHOTS, `${label}-${tag}-${String(++shot).padStart(2, '0')}-${p.tour}-dau.png`) });
    }
    const m = /(?:Bước|Step) (\d+)\/(\d+)/.exec(p.progress);
    if (m && Number(m[1]) > Number(m[2])) errors.push(`[${label}] ${tag}: bộ đếm sai "${p.progress}"`);
    if (isDone(p.next)) {
      await page.locator('.driver-popover-next-btn').click();
      break;
    }
    if (isNextScreen(p.next) && SHOTS && shot < 40) await page.screenshot({ path: path.join(SHOTS, `${label}-${tag}-${String(++shot).padStart(2, '0')}-${p.tour}-chuyen-man.png`) });
    await clickAndWaitChange(page, '.driver-popover-next-btn', p.step);
  }
  await page.waitForTimeout(400);
  if (await page.locator('.driver-popover').isVisible()) errors.push(`[${label}] ${tag}: hành trình chưa đóng sau bước cuối`);
  if (visited.join(',') !== expected.join(',')) errors.push(`[${label}] ${tag}: thứ tự màn ${visited.join(' → ')} ≠ ${expected.join(' → ')}`);
  console.log(`  ${label} ${tag}: ${visited.join(' → ')}`);
  return visited;
}

async function runJourney(page: Page, label: string, viewer: { role: string; permissions: string[] }, desktop: boolean) {
  const segs = journeySegments(FULL_JOURNEY, TOURS, viewer).filter((t) => stepsForDevice(t, desktop).length);
  const ids = segs.map((t) => t.id);

  // 1) Từ đầu
  await page.goto(BASE + '/guide');
  await page.locator('[data-onb-journey="begin"]').click();
  await driveJourney(page, label, 'hanh-trinh', ids);

  // 2) "Trước" ở bước đầu màn 2 quay về bước cuối màn 1; dừng ở màn 2 rồi tiếp tục từ chỗ dừng
  if (ids.length >= 2) {
    await page.goto(BASE + '/guide');
    await page.locator('[data-onb-journey="begin"]').click();
    let p = await readPop(page);
    for (let n = 0; p && p.tour === ids[0] && n < 30; n++) {
      await clickAndWaitChange(page, '.driver-popover-next-btn', p.step);
      p = await readPop(page);
    }
    if (!p || p.tour !== ids[1]) errors.push(`[${label}] không sang được màn 2 (${ids[1]})`);
    else {
      if (!p.prev) errors.push(`[${label}] bước đầu màn 2 không có nút Trước`);
      else {
        await clickAndWaitChange(page, '.driver-popover-prev-btn', p.step);
        const back = await readPop(page);
        if (back?.tour !== ids[0] || !isNextScreen(back.next)) errors.push(`[${label}] "Trước" ở màn 2 không về bước cuối màn 1 (được ${back?.step}, nút "${back?.next}")`);
        else await clickAndWaitChange(page, '.driver-popover-next-btn', back.step);
        p = await readPop(page);
      }
      const at = p?.step;
      await page.locator('.holo-tour-skip').click();
      await page.waitForTimeout(400);
      if (await page.locator('.driver-popover').isVisible()) errors.push(`[${label}] "Bỏ qua" không dừng hành trình`);
      await page.goto(BASE + '/guide');
      const resume = page.locator('[data-onb-journey="resume"]');
      if (!(await resume.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false))) errors.push(`[${label}] không có nút "Tiếp tục từ chỗ dừng"`);
      else {
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${label}-tiep-tuc-trang-huong-dan.png`) });
        await resume.click();
        const r = await readPop(page);
        if (r?.step !== at) errors.push(`[${label}] tiếp tục từ chỗ dừng mở "${r?.step}", mong "${at}"`);
        else console.log(`  ${label} tiếp tục từ chỗ dừng: ${at}`);
        await page.locator('.driver-popover-close-btn').click();
      }
    }
  }

  // 3) ❓ ở màn giữa > "Từ màn này đến hết"
  const mid = segs[Math.min(ids.length - 1, Math.max(1, Math.floor(ids.length / 2)))]!;
  await page.goto(BASE + (mid.routes?.[0] ?? '/'));
  const help = page.locator('[data-tour="onb-help"]:visible').first();
  await help.waitFor({ state: 'visible', timeout: 8000 }).catch(() => errors.push(`[${label}] không thấy nút ❓ trên ${mid.routes?.[0]}`));
  await help.click();
  const fromHere = page.locator('[data-onb-help="from-here"]');
  if (!(await fromHere.waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false))) errors.push(`[${label}] nút ❓ không mở menu "Từ màn này đến hết"`);
  else {
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${label}-nut-hoi-menu.png`) });
    await fromHere.click();
    await driveJourney(page, label, `tu-man-${mid.id}`, ids.slice(ids.indexOf(mid.id)), ids.length);
  }
}

const browser = await launch();
try {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  for (const acc of accounts) {
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ ...vp.opts, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
      const me = await login(ctx, acc.user, acc.pass);
      await quietOnboarding(ctx, me.store.id, me.user.id);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`[${acc.user}-${vp.name}] lỗi trang: ${e.message}`));
      const label = `${me.user.role}-${vp.name}`;
      console.log(`Kiểm tra ${label}`);
      await checkSelectors(page, label, me, vp.desktop);
      await runTours(page, label, me);
      await openRecords(page, label, me, vp.desktop);
      await openDetails(page, label, vp.desktop);
      await slowLoading(page, label, me, vp.desktop);
      await runJourney(page, label, me, vp.desktop);
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
for (const w of warn) console.log('  lưu ý:', w);
if (errors.length) {
  console.error(`\n${errors.length} lỗi:\n` + errors.map((e) => '  ✗ ' + e).join('\n'));
  process.exit(1);
}
console.log('\nTất cả selector data-tour có trên màn hình; mọi tour và hành trình chạy hết.');
