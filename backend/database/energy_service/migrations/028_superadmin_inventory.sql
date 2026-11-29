CREATE SCHEMA IF NOT EXISTS superadmin;

CREATE TABLE IF NOT EXISTS superadmin.suppliers_vendors (
  supplier_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_name VARCHAR(180) NOT NULL,
  gstin VARCHAR(20),
  city VARCHAR(120),
  contact_phone VARCHAR(32),
  contact_email VARCHAR(254),
  lead_time_days INTEGER NOT NULL DEFAULT 0 CHECK (lead_time_days >= 0),
  credit_days INTEGER NOT NULL DEFAULT 0 CHECK (credit_days >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS superadmin.warehouse_locations (
  loc_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loc_type VARCHAR(30) NOT NULL CHECK (loc_type IN ('MAIN_PLANT', 'REPAIR_BENCH', 'VAN')),
  custodian_user_id TEXT,
  site_name VARCHAR(180) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS superadmin.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku_code VARCHAR(80) NOT NULL UNIQUE,
  barcode_qr VARCHAR(240),
  item_name VARCHAR(180) NOT NULL,
  oem_make VARCHAR(120),
  category VARCHAR(120) NOT NULL,
  abc_class CHAR(1) NOT NULL DEFAULT 'C' CHECK (abc_class IN ('A', 'B', 'C')),
  hsn_code VARCHAR(16),
  gst_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (gst_pct BETWEEN 0 AND 100),
  qty_available INTEGER NOT NULL DEFAULT 0 CHECK (qty_available >= 0),
  qty_reserved INTEGER NOT NULL DEFAULT 0 CHECK (qty_reserved >= 0 AND qty_reserved <= qty_available),
  min_reorder_lvl INTEGER NOT NULL DEFAULT 0 CHECK (min_reorder_lvl >= 0),
  purchase_cost NUMERIC(14, 2) CHECK (purchase_cost IS NULL OR purchase_cost >= 0),
  selling_price NUMERIC(14, 2) CHECK (selling_price IS NULL OR selling_price >= 0),
  is_serial_tracked BOOLEAN NOT NULL DEFAULT FALSE,
  rack_bin_loc VARCHAR(120),
  serial_numbers TEXT[] NOT NULL DEFAULT '{}',
  reserved_serial_numbers TEXT[] NOT NULL DEFAULT '{}',
  warranty_until DATE,
  supplier_id UUID REFERENCES superadmin.suppliers_vendors (supplier_id) ON DELETE SET NULL,
  location_id UUID REFERENCES superadmin.warehouse_locations (loc_id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS superadmin.stock_movements (
  txn_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  txn_type VARCHAR(30) NOT NULL CHECK (txn_type IN (
    'GRN_IN', 'JOB_OUT', 'PRJ_HOLD', 'HOLD_RELEASE', 'PRJ_OUT',
    'REPAIR_OUT', 'VAN_OUT', 'RETURN', 'ADJUSTMENT_IN',
    'ADJUSTMENT_OUT', 'VAN_TRANSFER', 'PO_ORDERED'
  )),
  sku_id UUID NOT NULL REFERENCES superadmin.inventory_items (id) ON DELETE RESTRICT,
  serial_nos TEXT[] NOT NULL DEFAULT '{}',
  qty_delta INTEGER NOT NULL DEFAULT 0,
  qty_reserved_delta INTEGER NOT NULL DEFAULT 0,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  reserved_after INTEGER NOT NULL CHECK (reserved_after >= 0 AND reserved_after <= balance_after),
  ref_module_id VARCHAR(120),
  module_type VARCHAR(30),
  partner_id VARCHAR(120),
  is_amc_free BOOLEAN NOT NULL DEFAULT FALSE,
  actor_user_id TEXT,
  actor_email VARCHAR(254),
  reason VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS inventory_items_active_name_idx
  ON superadmin.inventory_items (is_active, item_name);
CREATE INDEX IF NOT EXISTS inventory_items_category_idx
  ON superadmin.inventory_items (category, oem_make);
CREATE INDEX IF NOT EXISTS stock_movements_item_created_idx
  ON superadmin.stock_movements (sku_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_movements_type_created_idx
  ON superadmin.stock_movements (txn_type, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_movements_module_idx
  ON superadmin.stock_movements (module_type, ref_module_id);

GRANT ALL ON ALL TABLES IN SCHEMA superadmin TO postgres;
GRANT ALL ON ALL SEQUENCES IN SCHEMA superadmin TO postgres;
