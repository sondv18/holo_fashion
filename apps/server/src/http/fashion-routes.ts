// SPDX-License-Identifier: GPL-3.0-or-later
// API nghiệp vụ thời trang: /api/v1/fashion/...
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  AttachmentInput,
  BatchCreateInput,
  BatchPatchInput,
  BatchReceiveInput,
  BatchStageInput,
  BomInput,
  DropInput,
  FashionSettingsInput,
  MaterialInput,
  OrderInput,
  OrderPaymentInput,
  OrderStatusInput,
  PomInput,
  StyleInput,
  StyleStepInput,
  TechVersionInput,
  zonedDateToEpoch,
  type Permission,
} from '@fashion/shared';
import type { Actor, AppContext } from '../core/context.ts';
import { requirePerm } from '../core/context.ts';
import { badRequest } from '../core/errors.ts';
import * as styles from '../application/fashion/styles.ts';
import * as production from '../application/fashion/production.ts';
import * as drops from '../application/fashion/drops.ts';
import * as orders from '../application/fashion/orders.ts';
import * as importer from '../application/fashion/importer.ts';
import { redactCosts } from '../application/fashion/redact.ts';

function nextDay(d: string): string {
  const s = d.replace(/-/g, '');
  const t = new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)) + 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

export async function registerFashionRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  const A = (req: FastifyRequest): Actor => req.actor!;
  const need = (req: FastifyRequest, p: Permission) => requirePerm(A(req), p);
  const q = (req: FastifyRequest) => req.query as Record<string, string | undefined>;
  const p = (req: FastifyRequest) => req.params as Record<string, string>;
  const base = '/api/v1/fashion';
  const day = (v: string | undefined) => {
    if (!v) return undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw badRequest('Ngày không hợp lệ');
    return v;
  };
  // Nhân viên không có reports.view: bỏ giá vốn / lãi / chi phí khỏi mọi dữ liệu đọc của /fashion (giao diện cũng ẩn).
  app.addHook('preSerialization', async (req, _reply, payload) => {
    if (req.method !== 'GET' || !req.url.startsWith(base + '/') || !req.actor || req.actor.permissions.has('reports.view')) return payload;
    return redactCosts(payload);
  });

  // ---------- Cài đặt
  app.get(`${base}/settings`, async () => styles.fashionSettings(ctx));
  app.put(`${base}/settings`, async (req) => {
    need(req, 'settings.manage');
    styles.saveFashionSettings(ctx, A(req), FashionSettingsInput.parse(req.body));
    return styles.fashionSettings(ctx);
  });

  // ---------- Hôm nay
  app.get(`${base}/today`, async (req) => {
    need(req, 'fashion.read');
    return orders.todayReport(ctx);
  });

  // ---------- Mẫu
  app.get(`${base}/styles`, async (req) => {
    need(req, 'fashion.read');
    return styles.listStyles(ctx, { q: q(req).q, status: q(req).status });
  });
  app.post(`${base}/styles`, async (req) => {
    need(req, 'fashion.write');
    return { id: styles.saveStyle(ctx, A(req), null, StyleInput.parse(req.body)) };
  });
  app.get(`${base}/styles/:id`, async (req) => {
    need(req, 'fashion.read');
    return styles.getStyle(ctx, p(req).id!);
  });
  app.put(`${base}/styles/:id`, async (req) => {
    need(req, 'fashion.write');
    return { id: styles.saveStyle(ctx, A(req), p(req).id!, StyleInput.parse(req.body)) };
  });
  app.put(`${base}/styles/:id/steps/:step`, async (req) => {
    need(req, 'fashion.write');
    styles.setStyleStep(ctx, A(req), p(req).id!, Number(p(req).step), StyleStepInput.parse(req.body));
    return { ok: true };
  });
  app.post(`${base}/styles/:id/versions`, async (req) => {
    need(req, 'fashion.write');
    return { id: styles.addTechVersion(ctx, A(req), p(req).id!, TechVersionInput.parse(req.body)) };
  });
  app.post(`${base}/styles/:id/files`, { bodyLimit: styles.MAX_ATTACHMENT_BYTES + 1024 }, async (req) => {
    need(req, 'fashion.write');
    if (!Buffer.isBuffer(req.body)) throw badRequest('Gửi nội dung file dạng application/octet-stream');
    const meta = AttachmentInput.parse({ versionId: q(req).versionId || null, fileName: q(req).fileName ?? '', mime: q(req).mime || 'application/octet-stream' });
    return { id: styles.addAttachment(ctx, A(req), p(req).id!, meta, req.body) };
  });
  app.get(`${base}/files/:id`, async (req, reply) => {
    need(req, 'fashion.read');
    const f = styles.getAttachment(ctx, p(req).id!);
    const inline = /^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(f.mime);
    return reply
      .header('Content-Type', inline ? f.mime : 'application/octet-stream')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.fileName)}`)
      .send(f.content);
  });
  app.delete(`${base}/files/:id`, async (req) => {
    need(req, 'fashion.write');
    styles.deleteAttachment(ctx, A(req), p(req).id!);
    return { ok: true };
  });
  app.put(`${base}/styles/:id/pom`, async (req) => {
    need(req, 'fashion.write');
    styles.savePom(ctx, A(req), p(req).id!, PomInput.parse(req.body));
    return styles.getPom(ctx, p(req).id!);
  });
  app.put(`${base}/styles/:id/bom`, async (req) => {
    need(req, 'fashion.write');
    styles.saveBom(ctx, A(req), p(req).id!, BomInput.parse(req.body));
    return { bom: styles.getBom(ctx, p(req).id!), estimate: styles.estimateStyle(ctx, p(req).id!) };
  });

  // ---------- Vật tư
  app.get(`${base}/materials`, async (req) => {
    need(req, 'fashion.read');
    return styles.listMaterials(ctx, { q: q(req).q, includeInactive: q(req).all === '1' });
  });
  app.post(`${base}/materials`, async (req) => {
    need(req, 'fashion.write');
    return { id: styles.saveMaterial(ctx, A(req), null, MaterialInput.parse(req.body)) };
  });
  app.put(`${base}/materials/:id`, async (req) => {
    need(req, 'fashion.write');
    return { id: styles.saveMaterial(ctx, A(req), p(req).id!, MaterialInput.parse(req.body)) };
  });

  // ---------- Lô sản xuất
  app.get(`${base}/batches`, async (req) => {
    need(req, 'fashion.read');
    return production.listBatches(ctx, { status: q(req).status, styleId: q(req).styleId, dropId: q(req).dropId });
  });
  app.post(`${base}/batches`, async (req) => {
    need(req, 'production.manage');
    return { id: production.createBatch(ctx, A(req), BatchCreateInput.parse(req.body)) };
  });
  app.get(`${base}/batches/:id`, async (req) => {
    need(req, 'fashion.read');
    return production.getBatch(ctx, p(req).id!);
  });
  app.patch(`${base}/batches/:id`, async (req) => {
    need(req, 'production.manage');
    production.patchBatch(ctx, A(req), p(req).id!, BatchPatchInput.parse(req.body));
    return production.getBatch(ctx, p(req).id!);
  });
  app.post(`${base}/batches/:id/replan`, async (req) => {
    need(req, 'production.manage');
    production.replanBatch(ctx, A(req), p(req).id!);
    return production.getBatch(ctx, p(req).id!);
  });
  app.put(`${base}/batches/:id/stages/:seq`, async (req) => {
    need(req, 'production.manage');
    production.setBatchStage(ctx, A(req), p(req).id!, Number(p(req).seq), BatchStageInput.parse(req.body));
    return { ok: true };
  });
  app.post(`${base}/batches/:id/start`, async (req) => {
    need(req, 'production.manage');
    production.setBatchStatus(ctx, A(req), p(req).id!, 'in_progress');
    return { ok: true };
  });
  app.post(`${base}/batches/:id/cancel`, async (req) => {
    need(req, 'production.manage');
    production.setBatchStatus(ctx, A(req), p(req).id!, 'cancelled');
    return { ok: true };
  });
  app.post(`${base}/batches/:id/receive`, async (req) => {
    need(req, 'production.manage');
    need(req, 'inventory.receive');
    return production.receiveBatch(ctx, A(req), p(req).id!, BatchReceiveInput.parse(req.body));
  });

  // ---------- Drop
  app.get(`${base}/drops`, async (req) => {
    need(req, 'fashion.read');
    return drops.listDrops(ctx);
  });
  app.post(`${base}/drops`, async (req) => {
    need(req, 'drops.manage');
    return { id: drops.saveDrop(ctx, A(req), null, DropInput.parse(req.body)) };
  });
  app.get(`${base}/drops/:id`, async (req) => {
    need(req, 'fashion.read');
    return drops.getDrop(ctx, p(req).id!);
  });
  app.put(`${base}/drops/:id`, async (req) => {
    need(req, 'drops.manage');
    return { id: drops.saveDrop(ctx, A(req), p(req).id!, DropInput.parse(req.body)) };
  });

  // ---------- Đơn hàng
  app.get(`${base}/sellable`, async (req) => {
    need(req, 'orders.manage');
    return orders.searchSellable(ctx, q(req).q ?? '');
  });
  app.get(`${base}/orders`, async (req) => {
    need(req, 'orders.manage');
    const tz = ctx.tz();
    const from = day(q(req).from);
    const to = day(q(req).to);
    return orders.listOrders(ctx, {
      q: q(req).q,
      status: q(req).status,
      channel: q(req).channel,
      orderType: q(req).type,
      paymentStatus: q(req).payment,
      dropId: q(req).dropId,
      from: from ? zonedDateToEpoch(from, tz) : undefined,
      to: to ? zonedDateToEpoch(nextDay(to), tz) : undefined,
      limit: q(req).limit ? Number(q(req).limit) : 50,
      offset: q(req).offset ? Number(q(req).offset) : 0,
    });
  });
  app.post(`${base}/orders`, async (req) => {
    need(req, 'orders.manage');
    const key = req.headers['idempotency-key'];
    return orders.createOrder(ctx, A(req), OrderInput.parse(req.body), typeof key === 'string' && key ? key.slice(0, 80) : null);
  });
  app.get(`${base}/orders/:id`, async (req) => {
    need(req, 'orders.manage');
    return orders.getOrder(ctx, p(req).id!);
  });
  app.put(`${base}/orders/:id`, async (req) => {
    need(req, 'orders.manage');
    orders.updateOrder(ctx, A(req), p(req).id!, OrderInput.parse(req.body));
    return orders.getOrder(ctx, p(req).id!);
  });
  app.post(`${base}/orders/:id/status`, async (req) => {
    need(req, 'orders.manage');
    orders.changeStatus(ctx, A(req), p(req).id!, OrderStatusInput.parse(req.body));
    return orders.getOrder(ctx, p(req).id!);
  });
  app.post(`${base}/orders/:id/payment`, async (req) => {
    need(req, 'orders.manage');
    orders.setPayment(ctx, A(req), p(req).id!, OrderPaymentInput.parse(req.body));
    return orders.getOrder(ctx, p(req).id!);
  });
  app.get(`${base}/packing`, async (req) => {
    need(req, 'orders.manage');
    const ids = (q(req).ids ?? '').split(',').filter(Boolean).slice(0, 200);
    return orders.packingSlips(ctx, ids);
  });

  // ---------- Nhập Excel
  app.get(`${base}/import/template`, async (req, reply) => {
    need(req, 'fashion.write');
    const buf = await importer.importTemplate();
    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent('mau-nhap-holo-fashion.xlsx')}`)
      .send(buf);
  });
  for (const mode of ['preview', 'commit'] as const) {
    app.post(`${base}/import/${mode}`, { bodyLimit: 20 * 1024 * 1024 }, async (req) => {
      need(req, 'fashion.write');
      need(req, 'orders.manage');
      need(req, 'inventory.receive');
      if (!Buffer.isBuffer(req.body)) throw badRequest('Gửi nội dung file dạng application/octet-stream');
      return importer.importFashion(ctx, A(req), req.body, { commit: mode === 'commit', dropId: q(req).dropId || null });
    });
  }

}
