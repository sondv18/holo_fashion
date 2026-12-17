// SPDX-License-Identifier: GPL-3.0-or-later
// Migration SQL viết tay, nhúng thẳng vào bundle. KHÔNG sửa migration đã phát hành; chỉ thêm migration mới.

export interface Migration {
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    name: '0001_init',
    sql: /* sql */ `
CREATE TABLE stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  tax_code TEXT,
  timezone TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE roles (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL);
CREATE TABLE permissions (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE);
CREATE TABLE role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id),
  permission_id TEXT NOT NULL REFERENCES permissions(id),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  pin_hash TEXT,
  role_id TEXT NOT NULL REFERENCES roles(id),
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_login_at INTEGER
);
CREATE INDEX idx_users_store ON users(store_id);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  UNIQUE (store_id, code)
);

CREATE TABLE units (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  allow_decimal INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  UNIQUE (store_id, code)
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  search_text TEXT NOT NULL,
  category_id TEXT REFERENCES categories(id),
  track_inventory INTEGER NOT NULL DEFAULT 1,
  tax_rate_bp INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (store_id, sku)
);
CREATE INDEX idx_products_store_name ON products(store_id, name);
CREATE INDEX idx_products_category ON products(category_id);

CREATE VIRTUAL TABLE products_fts USING fts5(search_text, product_id UNINDEXED, tokenize = 'trigram');

CREATE TABLE product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  variant_code TEXT NOT NULL,
  label TEXT,
  base_unit_id TEXT NOT NULL REFERENCES units(id),
  avg_cost_minor INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (product_id, variant_code)
);
CREATE INDEX idx_variants_product ON product_variants(product_id);

CREATE TABLE product_units (
  id TEXT PRIMARY KEY,
  variant_id TEXT NOT NULL REFERENCES product_variants(id),
  unit_id TEXT NOT NULL REFERENCES units(id),
  factor INTEGER NOT NULL CHECK (factor >= 1),
  is_base INTEGER NOT NULL DEFAULT 0,
  retail_price_minor INTEGER NOT NULL CHECK (retail_price_minor >= 0),
  wholesale_price_minor INTEGER CHECK (wholesale_price_minor >= 0),
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (variant_id, unit_id)
);
CREATE INDEX idx_product_units_variant ON product_units(variant_id);

CREATE TABLE product_barcodes (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  product_unit_id TEXT NOT NULL REFERENCES product_units(id),
  barcode TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 0,
  is_internal INTEGER NOT NULL DEFAULT 0,
  UNIQUE (store_id, barcode)
);
CREATE INDEX idx_barcodes_unit ON product_barcodes(product_unit_id);

CREATE TABLE warehouses (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  UNIQUE (store_id, code)
);

CREATE TABLE suppliers (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  search_text TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  note TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  UNIQUE (store_id, code)
);

CREATE TABLE customer_groups (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  price_level TEXT NOT NULL CHECK (price_level IN ('retail','wholesale')),
  UNIQUE (store_id, code)
);

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  search_text TEXT NOT NULL,
  phone TEXT,
  phone_normalized TEXT,
  group_id TEXT REFERENCES customer_groups(id),
  credit_limit_minor INTEGER,
  debt_balance_minor INTEGER NOT NULL DEFAULT 0,
  tax_code TEXT,
  address TEXT,
  note TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (store_id, code)
);
CREATE INDEX idx_customers_phone ON customers(store_id, phone_normalized);

CREATE TABLE shifts (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  cashier_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('open','closed')),
  opened_at INTEGER NOT NULL,
  opening_cash_minor INTEGER NOT NULL,
  closed_at INTEGER,
  expected_cash_minor INTEGER,
  counted_cash_minor INTEGER,
  diff_minor INTEGER,
  note TEXT
);
CREATE INDEX idx_shifts_status ON shifts(store_id, status);
CREATE UNIQUE INDEX uq_shifts_one_open ON shifts(store_id) WHERE status = 'open';

CREATE TABLE customer_ledger_entries (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('opening','sale_debt','debt_payment','void_reversal','adjust')),
  source_type TEXT,
  source_id TEXT,
  amount_minor INTEGER NOT NULL,
  shift_id TEXT REFERENCES shifts(id),
  note TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_ledger_customer ON customer_ledger_entries(customer_id, created_at);

CREATE TABLE debt_payments (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  doc_no TEXT NOT NULL,
  shift_id TEXT NOT NULL REFERENCES shifts(id),
  method TEXT NOT NULL CHECK (method IN ('cash','bank_transfer')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  note TEXT,
  paid_at INTEGER NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  idempotency_key TEXT NOT NULL UNIQUE
);
CREATE INDEX idx_debt_payments_shift ON debt_payments(shift_id);

CREATE TABLE stock_receipts (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  supplier_id TEXT REFERENCES suppliers(id),
  receipt_no TEXT,
  status TEXT NOT NULL CHECK (status IN ('draft','confirmed','cancelled')),
  received_at INTEGER NOT NULL,
  total_minor INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  confirmed_at INTEGER,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_receipts_status ON stock_receipts(store_id, status, created_at);

CREATE TABLE stock_receipt_items (
  id TEXT PRIMARY KEY,
  receipt_id TEXT NOT NULL REFERENCES stock_receipts(id),
  product_unit_id TEXT NOT NULL REFERENCES product_units(id),
  qty_milli INTEGER NOT NULL CHECK (qty_milli > 0),
  base_qty_milli INTEGER NOT NULL,
  unit_cost_minor INTEGER NOT NULL CHECK (unit_cost_minor >= 0),
  line_total_minor INTEGER NOT NULL
);
CREATE INDEX idx_receipt_items ON stock_receipt_items(receipt_id);

CREATE TABLE stock_counts (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  count_no TEXT,
  category_id TEXT REFERENCES categories(id),
  status TEXT NOT NULL CHECK (status IN ('draft','confirmed','cancelled')),
  note TEXT,
  started_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  created_by TEXT NOT NULL REFERENCES users(id)
);
CREATE TABLE stock_count_items (
  id TEXT PRIMARY KEY,
  count_id TEXT NOT NULL REFERENCES stock_counts(id),
  variant_id TEXT NOT NULL REFERENCES product_variants(id),
  counted_qty_milli INTEGER,
  system_qty_milli_at_confirm INTEGER,
  diff_qty_milli INTEGER,
  UNIQUE (count_id, variant_id)
);

CREATE TABLE stock_adjustments (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  adj_no TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL,
  confirmed_at INTEGER NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id)
);
CREATE TABLE stock_adjustment_items (
  id TEXT PRIMARY KEY,
  adjustment_id TEXT NOT NULL REFERENCES stock_adjustments(id),
  variant_id TEXT NOT NULL REFERENCES product_variants(id),
  qty_delta_milli INTEGER NOT NULL,
  unit_cost_minor INTEGER NOT NULL
);

CREATE TABLE stock_balances (
  store_id TEXT NOT NULL REFERENCES stores(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  variant_id TEXT NOT NULL REFERENCES product_variants(id),
  qty_on_hand_milli INTEGER NOT NULL DEFAULT 0,
  avg_cost_minor INTEGER NOT NULL DEFAULT 0,
  last_movement_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (warehouse_id, variant_id)
);

CREATE TABLE stock_movements (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  variant_id TEXT NOT NULL REFERENCES product_variants(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('receipt','sale','sale_void','count_adjust','adjust','production_in','production_use','order_out','order_return')),
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  qty_delta_milli INTEGER NOT NULL,
  unit_cost_minor INTEGER NOT NULL,
  balance_after_milli INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_movements_variant ON stock_movements(warehouse_id, variant_id, created_at);
CREATE INDEX idx_movements_source ON stock_movements(source_type, source_id);

CREATE TABLE draft_orders (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  cashier_id TEXT NOT NULL REFERENCES users(id),
  customer_id TEXT REFERENCES customers(id),
  label TEXT,
  status TEXT NOT NULL CHECK (status IN ('open','completed','cancelled')),
  note TEXT,
  order_discount_minor INTEGER NOT NULL DEFAULT 0,
  order_discount_approved_by TEXT REFERENCES users(id),
  client_ref TEXT UNIQUE,
  transfer_ref TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_drafts_status ON draft_orders(store_id, status, updated_at);

CREATE TABLE draft_order_items (
  id TEXT PRIMARY KEY,
  draft_order_id TEXT NOT NULL REFERENCES draft_orders(id),
  product_unit_id TEXT NOT NULL REFERENCES product_units(id),
  qty_milli INTEGER NOT NULL CHECK (qty_milli > 0),
  list_price_minor INTEGER NOT NULL,
  unit_price_minor INTEGER NOT NULL,
  price_source TEXT NOT NULL CHECK (price_source IN ('list','manual')),
  price_approved_by TEXT REFERENCES users(id),
  discount_minor INTEGER NOT NULL DEFAULT 0,
  discount_approved_by TEXT REFERENCES users(id),
  sort_order INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_draft_items ON draft_order_items(draft_order_id);

CREATE TABLE sales (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  draft_order_id TEXT NOT NULL UNIQUE REFERENCES draft_orders(id),
  invoice_no TEXT NOT NULL,
  business_date TEXT NOT NULL,
  shift_id TEXT NOT NULL REFERENCES shifts(id),
  cashier_id TEXT NOT NULL REFERENCES users(id),
  customer_id TEXT REFERENCES customers(id),
  customer_name_snapshot TEXT,
  gross_minor INTEGER NOT NULL,
  discount_minor INTEGER NOT NULL,
  total_minor INTEGER NOT NULL,
  paid_minor INTEGER NOT NULL,
  debt_minor INTEGER NOT NULL,
  change_minor INTEGER NOT NULL DEFAULT 0,
  cogs_minor INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('completed','voided')),
  note TEXT,
  sold_at INTEGER NOT NULL,
  voided_at INTEGER,
  voided_by TEXT REFERENCES users(id),
  void_reason TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  result_json TEXT NOT NULL,
  UNIQUE (store_id, invoice_no)
);
CREATE INDEX idx_sales_sold_at ON sales(store_id, sold_at);
CREATE INDEX idx_sales_shift ON sales(shift_id);
CREATE INDEX idx_sales_customer ON sales(customer_id, sold_at);

CREATE TABLE sale_items (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  variant_id TEXT NOT NULL REFERENCES product_variants(id),
  product_unit_id TEXT NOT NULL REFERENCES product_units(id),
  sku_snapshot TEXT NOT NULL,
  name_snapshot TEXT NOT NULL,
  unit_name_snapshot TEXT NOT NULL,
  factor_snapshot INTEGER NOT NULL,
  qty_milli INTEGER NOT NULL,
  base_qty_milli INTEGER NOT NULL,
  list_price_minor INTEGER NOT NULL,
  unit_price_minor INTEGER NOT NULL,
  gross_minor INTEGER NOT NULL,
  discount_minor INTEGER NOT NULL,
  allocated_order_discount_minor INTEGER NOT NULL,
  line_total_minor INTEGER NOT NULL,
  cost_price_minor INTEGER NOT NULL,
  cogs_minor INTEGER NOT NULL,
  sort_order INTEGER NOT NULL
);
CREATE INDEX idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX idx_sale_items_variant ON sale_items(variant_id);

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  shift_id TEXT NOT NULL REFERENCES shifts(id),
  method TEXT NOT NULL CHECK (method IN ('cash','bank_transfer','card')),
  amount_minor INTEGER NOT NULL,
  tendered_minor INTEGER,
  change_minor INTEGER NOT NULL DEFAULT 0,
  reference TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('payment','void_refund')),
  paid_at INTEGER NOT NULL
);
CREATE INDEX idx_payments_sale ON payments(sale_id);
CREATE INDEX idx_payments_shift ON payments(shift_id);

-- Dự phòng cho trả hàng (sau MVP), chưa có API
CREATE TABLE refunds (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  reason TEXT,
  total_minor INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE refund_items (
  id TEXT PRIMARY KEY,
  refund_id TEXT NOT NULL REFERENCES refunds(id),
  sale_item_id TEXT NOT NULL REFERENCES sale_items(id),
  qty_milli INTEGER NOT NULL,
  amount_minor INTEGER NOT NULL
);

-- Dự phòng hóa đơn điện tử (sau MVP)
CREATE TABLE einvoices (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  lookup_code TEXT,
  request_json TEXT,
  response_json TEXT,
  error TEXT,
  created_at INTEGER NOT NULL,
  issued_at INTEGER
);

CREATE TABLE invoice_sequences (
  store_id TEXT NOT NULL REFERENCES stores(id),
  doc_type TEXT NOT NULL,
  business_date TEXT NOT NULL,
  last_number INTEGER NOT NULL,
  PRIMARY KEY (store_id, doc_type, business_date)
);

CREATE TABLE settings (
  store_id TEXT NOT NULL REFERENCES stores(id),
  key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (store_id, key)
);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  actor_id TEXT,
  approver_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  metadata_json TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_audit_created ON audit_logs(store_id, created_at);

CREATE TABLE outbox_events (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  synced_at INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_outbox_pending ON outbox_events(synced_at, created_at);

CREATE TABLE idempotency_keys (
  key TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`,
  },
  {
    name: '0002_fashion',
    sql: /* sql */ `
-- Hàng hóa chia loại: goods (hàng thường), finished (thành phẩm của mẫu), material (vật tư / phụ liệu)
ALTER TABLE products ADD COLUMN kind TEXT NOT NULL DEFAULT 'goods' CHECK (kind IN ('goods','finished','material'));
ALTER TABLE products ADD COLUMN moq_milli INTEGER;
CREATE INDEX idx_products_kind ON products(store_id, kind);

CREATE TABLE fs_styles (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category_id TEXT REFERENCES categories(id),
  collection TEXT,
  sizes_json TEXT NOT NULL,
  retail_price_minor INTEGER NOT NULL DEFAULT 0,
  rnd_cost_minor INTEGER NOT NULL DEFAULT 0,
  rnd_amortized_minor INTEGER NOT NULL DEFAULT 0,
  planned_qty INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('dev','active','archived')),
  note TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (store_id, code)
);
CREATE TABLE fs_style_steps (
  style_id TEXT NOT NULL REFERENCES fs_styles(id),
  step INTEGER NOT NULL CHECK (step BETWEEN 1 AND 6),
  status TEXT NOT NULL CHECK (status IN ('todo','doing','done')),
  note TEXT,
  updated_by TEXT REFERENCES users(id),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (style_id, step)
);
CREATE TABLE fs_colorways (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL REFERENCES fs_styles(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (style_id, code)
);
CREATE TABLE fs_variants (
  product_id TEXT PRIMARY KEY REFERENCES products(id),
  style_id TEXT NOT NULL REFERENCES fs_styles(id),
  colorway_id TEXT NOT NULL REFERENCES fs_colorways(id),
  size TEXT NOT NULL,
  sort INTEGER NOT NULL,
  UNIQUE (colorway_id, size)
);
CREATE INDEX idx_fs_variants_style ON fs_variants(style_id);
CREATE TABLE fs_tech_versions (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL REFERENCES fs_styles(id),
  version TEXT NOT NULL,
  note TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);
CREATE TABLE fs_attachments (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  style_id TEXT NOT NULL REFERENCES fs_styles(id),
  version_id TEXT REFERENCES fs_tech_versions(id),
  file_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  content BLOB NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_fs_attachments_style ON fs_attachments(style_id);
CREATE TABLE fs_pom_points (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL REFERENCES fs_styles(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  tol_cm REAL NOT NULL,
  is_key INTEGER NOT NULL DEFAULT 0,
  method TEXT,
  sort INTEGER NOT NULL
);
CREATE INDEX idx_fs_pom_style ON fs_pom_points(style_id);
CREATE TABLE fs_pom_values (
  point_id TEXT NOT NULL REFERENCES fs_pom_points(id),
  size TEXT NOT NULL,
  value_cm REAL NOT NULL,
  PRIMARY KEY (point_id, size)
);
CREATE TABLE fs_bom_lines (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL REFERENCES fs_styles(id),
  colorway_id TEXT REFERENCES fs_colorways(id),
  line_type TEXT NOT NULL CHECK (line_type IN ('material','cost')),
  material_product_id TEXT REFERENCES products(id),
  name TEXT,
  qty_milli INTEGER NOT NULL DEFAULT 0,
  waste_bp INTEGER NOT NULL DEFAULT 0,
  unit_cost_minor INTEGER,
  note TEXT,
  sort INTEGER NOT NULL
);
CREATE INDEX idx_fs_bom_style ON fs_bom_lines(style_id);

CREATE TABLE fs_drops (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  launch_date TEXT,
  status TEXT NOT NULL CHECK (status IN ('planning','selling','closed')),
  preorder_slots INTEGER NOT NULL DEFAULT 0,
  preorder_discount_bp INTEGER NOT NULL DEFAULT 0,
  sell_through_bp INTEGER NOT NULL DEFAULT 8500,
  sales_tax_bp INTEGER NOT NULL DEFAULT 150,
  return_reserve_bp INTEGER NOT NULL DEFAULT 300,
  ship_support_minor INTEGER NOT NULL DEFAULT 0,
  platform_fee_bp INTEGER NOT NULL DEFAULT 1400,
  note TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (store_id, code)
);
CREATE TABLE fs_drop_styles (
  drop_id TEXT NOT NULL REFERENCES fs_drops(id),
  style_id TEXT NOT NULL REFERENCES fs_styles(id),
  retail_price_minor INTEGER NOT NULL,
  planned_qty INTEGER NOT NULL,
  PRIMARY KEY (drop_id, style_id)
);
CREATE TABLE fs_drop_costs (
  id TEXT PRIMARY KEY,
  drop_id TEXT NOT NULL REFERENCES fs_drops(id),
  grp TEXT NOT NULL CHECK (grp IN ('campaign','seeding','ads','ops','other')),
  name TEXT NOT NULL,
  budget_minor INTEGER NOT NULL,
  actual_minor INTEGER,
  spent_on TEXT,
  note TEXT,
  sort INTEGER NOT NULL
);

CREATE TABLE fs_batches (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  batch_no TEXT NOT NULL,
  style_id TEXT NOT NULL REFERENCES fs_styles(id),
  drop_id TEXT REFERENCES fs_drops(id),
  factory_id TEXT REFERENCES suppliers(id),
  status TEXT NOT NULL CHECK (status IN ('draft','in_progress','received','cancelled')),
  due_date TEXT,
  vat_bp INTEGER NOT NULL DEFAULT 0,
  rnd_alloc_minor INTEGER NOT NULL DEFAULT 0,
  material_cost_minor INTEGER,
  extra_cost_minor INTEGER,
  vat_minor INTEGER,
  total_cost_minor INTEGER,
  qty_passed INTEGER,
  qty_defect INTEGER,
  unit_cost_minor INTEGER,
  qc_note TEXT,
  qc_out_count INTEGER,
  note TEXT,
  received_at INTEGER,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (store_id, batch_no)
);
CREATE INDEX idx_fs_batches_status ON fs_batches(store_id, status);
CREATE TABLE fs_batch_lines (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES fs_batches(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  qty_planned INTEGER NOT NULL,
  qty_passed INTEGER,
  qty_defect INTEGER,
  cost_alloc_minor INTEGER,
  UNIQUE (batch_id, product_id)
);
CREATE TABLE fs_batch_stages (
  batch_id TEXT NOT NULL REFERENCES fs_batches(id),
  seq INTEGER NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('todo','doing','done')),
  note TEXT,
  done_at INTEGER,
  PRIMARY KEY (batch_id, seq)
);
CREATE TABLE fs_batch_costs (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES fs_batches(id),
  name TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  vat_applies INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL
);
CREATE TABLE fs_batch_materials (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES fs_batches(id),
  material_product_id TEXT NOT NULL REFERENCES products(id),
  planned_qty_milli INTEGER NOT NULL,
  actual_qty_milli INTEGER,
  unit_cost_minor INTEGER,
  value_minor INTEGER,
  UNIQUE (batch_id, material_product_id)
);
CREATE TABLE fs_qc_measures (
  batch_id TEXT NOT NULL REFERENCES fs_batches(id),
  point_id TEXT NOT NULL REFERENCES fs_pom_points(id),
  size TEXT NOT NULL,
  measured_cm REAL NOT NULL,
  spec_cm REAL,
  within INTEGER NOT NULL,
  PRIMARY KEY (batch_id, point_id, size)
);

CREATE TABLE fs_orders (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  order_no TEXT NOT NULL,
  drop_id TEXT REFERENCES fs_drops(id),
  order_type TEXT NOT NULL CHECK (order_type IN ('preorder','normal','gift','exchange')),
  channel TEXT NOT NULL,
  customer_id TEXT REFERENCES customers(id),
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  ship_address TEXT,
  ref_order_id TEXT REFERENCES fs_orders(id),
  preorder_no INTEGER,
  subtotal_minor INTEGER NOT NULL,
  discount_minor INTEGER NOT NULL DEFAULT 0,
  ship_fee_minor INTEGER NOT NULL DEFAULT 0,
  ship_cost_minor INTEGER NOT NULL DEFAULT 0,
  platform_fee_minor INTEGER NOT NULL DEFAULT 0,
  total_minor INTEGER NOT NULL,
  cogs_minor INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('unpaid','deposit','paid','cod')),
  paid_minor INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('new','confirmed','shipping','done','cancelled')),
  stock_posted INTEGER NOT NULL DEFAULT 0,
  carrier TEXT,
  tracking_no TEXT,
  note TEXT,
  ordered_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  shipped_at INTEGER,
  done_at INTEGER,
  cancelled_at INTEGER,
  cancel_reason TEXT,
  cod_collected_at INTEGER,
  idempotency_key TEXT UNIQUE,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (store_id, order_no)
);
CREATE INDEX idx_fs_orders_status ON fs_orders(store_id, status, ordered_at);
CREATE INDEX idx_fs_orders_ordered ON fs_orders(store_id, ordered_at);
CREATE INDEX idx_fs_orders_confirmed ON fs_orders(store_id, confirmed_at);
CREATE UNIQUE INDEX uq_fs_preorder_slot ON fs_orders(drop_id, preorder_no) WHERE preorder_no IS NOT NULL AND status <> 'cancelled';
CREATE TABLE fs_order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES fs_orders(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  direction TEXT NOT NULL CHECK (direction IN ('out','in')),
  qty INTEGER NOT NULL CHECK (qty > 0),
  list_price_minor INTEGER NOT NULL,
  discount_bp INTEGER NOT NULL DEFAULT 0,
  unit_price_minor INTEGER NOT NULL,
  line_total_minor INTEGER NOT NULL,
  cost_price_minor INTEGER,
  cogs_minor INTEGER,
  sku_snapshot TEXT NOT NULL,
  name_snapshot TEXT NOT NULL,
  sort INTEGER NOT NULL
);
CREATE INDEX idx_fs_order_items_order ON fs_order_items(order_id);
CREATE INDEX idx_fs_order_items_product ON fs_order_items(product_id);
`,
  },
];
