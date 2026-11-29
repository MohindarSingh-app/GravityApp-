const ITEM_FIELDS = {
  skuCode: ['sku_code', 'string', 80],
  barcodeQr: ['barcode_qr', 'string', 240],
  itemName: ['item_name', 'string', 180],
  oemMake: ['oem_make', 'string', 120],
  category: ['category', 'string', 120],
  abcClass: ['abc_class', 'class'],
  hsnCode: ['hsn_code', 'string', 16],
  gstPct: ['gst_pct', 'percentage'],
  minReorderLevel: ['min_reorder_lvl', 'integer'],
  purchaseCost: ['purchase_cost', 'money'],
  sellingPrice: ['selling_price', 'money'],
  rackBinLoc: ['rack_bin_loc', 'string', 120],
  serialNumbers: ['serial_numbers', 'serials'],
  warrantyUntil: ['warranty_until', 'date'],
  supplierId: ['supplier_id', 'uuid'],
  locationId: ['location_id', 'uuid'],
};

const MOVEMENT_TYPES = new Set([
  'GRN_IN', 'JOB_OUT', 'PRJ_HOLD', 'HOLD_RELEASE', 'PRJ_OUT',
  'REPAIR_OUT', 'VAN_OUT', 'RETURN', 'ADJUSTMENT_IN',
  'ADJUSTMENT_OUT', 'VAN_TRANSFER', 'PO_ORDERED',
]);
const OUTBOUND_TYPES = new Set(['JOB_OUT', 'REPAIR_OUT', 'VAN_OUT', 'VAN_TRANSFER']);
const INBOUND_TYPES = new Set(['GRN_IN', 'RETURN', 'ADJUSTMENT_IN']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function workflowError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function number(value) {
  const result = Number(value);
  return Number.isFinite(result) ? result : 0;
}

function requiredText(value, label, maxLength) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > maxLength) {
    throw workflowError(`${label} is required and must be at most ${maxLength} characters.`);
  }
  return value.trim();
}

function optionalText(value, label, maxLength) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > maxLength) {
    throw workflowError(`${label} must be at most ${maxLength} characters.`);
  }
  return value.trim() || null;
}

function validateField(value, kind, label) {
  if (kind === 'string') return optionalText(value, label, ITEM_FIELDS[label]?.[2] ?? 180);
  if (kind === 'class') {
    if (!['A', 'B', 'C'].includes(value)) throw workflowError('ABC class must be A, B, or C.');
    return value;
  }
  if (kind === 'integer') {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 2_000_000_000) {
      throw workflowError(`${label} must be a non-negative whole number.`);
    }
    return parsed;
  }
  if (kind === 'money' || kind === 'percentage') {
    if (kind === 'money' && (value === null || value === '')) return null;
    const parsed = Number(value);
    const maximum = kind === 'percentage' ? 100 : 1_000_000_000_000;
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > maximum) {
      throw workflowError(`${label} must be between 0 and ${maximum}.`);
    }
    return parsed;
  }
  if (kind === 'serials') {
    if (!Array.isArray(value) || value.length > 500 ||
        value.some((entry) => typeof entry !== 'string' || entry.trim().length > 120)) {
      throw workflowError('Serial numbers must be a list of at most 500 entries.');
    }
    return [...new Set(value.map((entry) => entry.trim()).filter(Boolean))];
  }
  if (kind === 'date') {
    if (value === null || value === '') return null;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw workflowError('Warranty date must be a valid YYYY-MM-DD date.');
    }
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      throw workflowError('Warranty date must be a valid YYYY-MM-DD date.');
    }
    return value;
  }
  if (kind === 'uuid') {
    if (value === null || value === '') return null;
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
      throw workflowError(`${label} must be a valid identifier.`);
    }
    return value;
  }
  throw workflowError(`Unsupported inventory field: ${label}.`);
}

function validateItem(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw workflowError('Provide valid inventory item details.');
  }
  const allowedFields = new Set(Object.keys(ITEM_FIELDS));
  if (!partial) allowedFields.add('quantityAvailable');
  if (Object.keys(input).some((key) => !allowedFields.has(key))) {
    throw workflowError('Inventory item includes unsupported fields.');
  }
  const fields = {};
  for (const [key, [column, kind, maxLength]] of Object.entries(ITEM_FIELDS)) {
    if (!(key in input)) {
      if (!partial && ['skuCode', 'itemName', 'category'].includes(key)) {
        fields[key] = requiredText(undefined, key, maxLength);
      }
      continue;
    }
    if (['skuCode', 'itemName', 'category'].includes(key)) {
      fields[key] = requiredText(input[key], key, maxLength);
    } else {
      fields[key] = validateField(input[key], kind, key);
    }
    fields[`_${key}Column`] = column;
  }
  if ('quantityAvailable' in input) {
    const quantity = Number(input.quantityAvailable);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 2_000_000_000) {
      throw workflowError('Opening stock must be a non-negative whole number.');
    }
    fields.quantityAvailable = quantity;
  } else if (!partial) {
    fields.quantityAvailable = 0;
  }
  return fields;
}

function mapItem(row, includeCosts) {
  return {
    id: String(row.id),
    skuCode: row.sku_code,
    sku: row.sku_code,
    barcodeQr: row.barcode_qr,
    itemName: row.item_name,
    name: row.item_name,
    oemMake: row.oem_make,
    category: row.category,
    abcClass: row.abc_class,
    hsnCode: row.hsn_code,
    gstPct: number(row.gst_pct),
    quantityAvailable: number(row.qty_available),
    quantityReserved: number(row.qty_reserved),
    stock: number(row.qty_available),
    availableToIssue: number(row.qty_available) - number(row.qty_reserved),
    minReorderLevel: number(row.min_reorder_lvl),
    low: number(row.min_reorder_lvl),
    purchaseCost: includeCosts ? row.purchase_cost === null ? null : number(row.purchase_cost) : null,
    sellingPrice: includeCosts ? row.selling_price === null ? null : number(row.selling_price) : null,
    isSerialTracked: row.is_serial_tracked === true,
    rackBinLoc: row.rack_bin_loc,
    serialNumbers: Array.isArray(row.serial_numbers) ? row.serial_numbers : [],
    reservedSerialNumbers: Array.isArray(row.reserved_serial_numbers) ? row.reserved_serial_numbers : [],
    warrantyUntil: row.warranty_until,
    supplierId: row.supplier_id,
    supplier: row.vendor_name || null,
    locationId: row.location_id,
    locationName: row.site_name || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMovement(row) {
  return {
    id: String(row.txn_id),
    transactionType: row.txn_type,
    skuId: String(row.sku_id),
    skuCode: row.sku_code,
    itemName: row.item_name,
    serialNumbers: Array.isArray(row.serial_nos) ? row.serial_nos : [],
    quantityDelta: number(row.qty_delta),
    reservedDelta: number(row.qty_reserved_delta),
    balanceAfter: number(row.balance_after),
    reservedAfter: number(row.reserved_after),
    referenceId: row.ref_module_id,
    moduleType: row.module_type,
    partnerId: row.partner_id,
    isAmcFree: row.is_amc_free === true,
    actorEmail: row.actor_email,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

function mapSupplier(row) {
  return {
    id: String(row.supplier_id),
    name: row.vendor_name,
    gstin: row.gstin,
    city: row.city,
    contactPhone: row.contact_phone,
    contactEmail: row.contact_email,
    leadTimeDays: number(row.lead_time_days),
    creditDays: number(row.credit_days),
  };
}

function mapLocation(row) {
  return {
    id: String(row.loc_id),
    type: row.loc_type,
    custodianUserId: row.custodian_user_id,
    siteName: row.site_name,
  };
}

async function inTransaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      error.rollbackError = rollbackError;
    }
    throw error;
  } finally {
    client.release();
  }
}

async function getItem(client, id, includeCosts = true) {
  const result = await client.query(
    `SELECT item.*, vendor.vendor_name, location.site_name
       FROM superadmin.inventory_items item
       LEFT JOIN superadmin.suppliers_vendors vendor ON vendor.supplier_id = item.supplier_id
       LEFT JOIN superadmin.warehouse_locations location ON location.loc_id = item.location_id
      WHERE item.id = $1`,
    [id],
  );
  return result.rows[0] ? mapItem(result.rows[0], includeCosts) : null;
}

async function insertItem(client, fields, actor) {
  const columns = [];
  const values = [];
  for (const [key, [column]] of Object.entries(ITEM_FIELDS)) {
    if (!(key in fields)) continue;
    columns.push(column);
    values.push(fields[key]);
  }
  const placeholders = values.map((_, index) => `$${index + 1}`);
  const inserted = await client.query(
    `INSERT INTO superadmin.inventory_items
       (${columns.join(', ')}, qty_available, qty_reserved, is_serial_tracked)
     VALUES (${placeholders.join(', ')}, 0, 0, $${values.length + 1})
     RETURNING id`,
    [...values, Boolean(fields.serialNumbers?.length)],
  );
  const id = inserted.rows[0].id;
  if (fields.serialNumbers?.length && fields.serialNumbers.length !== fields.quantityAvailable) {
    throw workflowError('Provide a serial number for every unit of a serial-tracked opening balance.');
  }
  if (fields.quantityAvailable > 0) {
    await insertMovement(client, {
      skuId: id,
      txnType: 'GRN_IN',
      serialNumbers: fields.serialNumbers || [],
      quantityDelta: fields.quantityAvailable,
      reservedDelta: 0,
      balanceAfter: fields.quantityAvailable,
      reservedAfter: 0,
      actorUserId: actor?.id ?? null,
      actorEmail: actor?.email ?? null,
      reason: 'Opening stock',
    });
    await client.query(
      `UPDATE superadmin.inventory_items
          SET qty_available = $2, updated_at = NOW()
        WHERE id = $1`,
      [id, fields.quantityAvailable],
    );
  }
  return getItem(client, id);
}

function createAdminInventoryWorkflow(pool) {
  async function getInventory({ includeCosts = true } = {}) {
    const [items, suppliers, locations, movements] = await Promise.all([
      pool.query(
        `SELECT item.*, vendor.vendor_name, location.site_name
           FROM superadmin.inventory_items item
           LEFT JOIN superadmin.suppliers_vendors vendor ON vendor.supplier_id = item.supplier_id
           LEFT JOIN superadmin.warehouse_locations location ON location.loc_id = item.location_id
          WHERE item.is_active = TRUE
          ORDER BY item.item_name, item.sku_code`,
      ),
      pool.query(
        `SELECT supplier_id, vendor_name, gstin, city, contact_phone, contact_email,
                lead_time_days, credit_days
           FROM superadmin.suppliers_vendors
          WHERE is_active = TRUE
          ORDER BY vendor_name`,
      ),
      pool.query(
        `SELECT loc_id, loc_type, custodian_user_id, site_name
           FROM superadmin.warehouse_locations
          ORDER BY site_name`,
      ),
      pool.query(
        `SELECT movement.*, item.sku_code, item.item_name
           FROM superadmin.stock_movements movement
           JOIN superadmin.inventory_items item ON item.id = movement.sku_id
          ORDER BY movement.created_at DESC, movement.txn_id DESC
          LIMIT 500`,
      ),
    ]);
    return {
      items: items.rows.map((row) => mapItem(row, includeCosts)),
      suppliers: suppliers.rows.map(mapSupplier),
      locations: locations.rows.map(mapLocation),
      movements: movements.rows.map(mapMovement),
      canViewCosts: includeCosts,
      sourceStatus: 'connected',
    };
  }

  async function createItem(input, actor) {
    const fields = validateItem(input);
    return inTransaction(pool, (client) => insertItem(client, fields, actor));
  }

  async function importItems(inputs, actor) {
    if (!Array.isArray(inputs) || inputs.length === 0 || inputs.length > 500) {
      throw workflowError('Import between 1 and 500 inventory rows at a time.');
    }
    const records = inputs.map((input) => validateItem(input));
    return inTransaction(pool, async (client) => {
      const imported = [];
      for (const fields of records) imported.push(await insertItem(client, fields, actor));
      return imported;
    });
  }

  async function updateItem(id, input) {
    if (!UUID_PATTERN.test(id)) throw workflowError('Provide a valid inventory item identifier.');
    const fields = validateItem(input, { partial: true });
    const updates = Object.entries(ITEM_FIELDS)
      .filter(([key]) => key in fields)
      .map(([key, [column]]) => ({ column, value: fields[key] }));
    if (updates.length === 0) throw workflowError('Provide at least one inventory field to update.');
    return inTransaction(pool, async (client) => {
      const result = await client.query(
        `SELECT id, qty_available, qty_reserved, serial_numbers, reserved_serial_numbers, is_serial_tracked
           FROM superadmin.inventory_items
          WHERE id = $1 AND is_active = TRUE
          FOR UPDATE`,
        [id],
      );
      const current = result.rows[0];
      if (!current) throw workflowError('Inventory item not found.', 404);
      if (fields.serialNumbers) {
        const serialNumbers = fields.serialNumbers;
        if ((current.is_serial_tracked || serialNumbers.length) &&
            serialNumbers.length !== number(current.qty_available)) {
          throw workflowError('Serial-tracked items must have one serial number for every unit on hand.');
        }
        const reservedSerials = current.reserved_serial_numbers || [];
        if (reservedSerials.some((serial) => !serialNumbers.includes(serial))) {
          throw workflowError('Reserved serial numbers cannot be removed from an inventory item.');
        }
      }
      const serialTrackingChanged = fields.serialNumbers?.length && !current.is_serial_tracked;
      if (serialTrackingChanged) updates.push({ column: 'is_serial_tracked', value: true });
      const assignments = updates.map(({ column }, index) => `${column} = $${index + 2}`);
      await client.query(
        `UPDATE superadmin.inventory_items
            SET ${assignments.join(', ')}, updated_at = NOW()
          WHERE id = $1`,
        [id, ...updates.map(({ value }) => value)],
      );
      return getItem(client, id);
    });
  }

  async function deleteItem(id) {
    if (!UUID_PATTERN.test(id)) throw workflowError('Provide a valid inventory item identifier.');
    return inTransaction(pool, async (client) => {
      const result = await client.query(
        `SELECT id, qty_available, qty_reserved
           FROM superadmin.inventory_items
          WHERE id = $1 AND is_active = TRUE
          FOR UPDATE`,
        [id],
      );
      const item = result.rows[0];
      if (!item) throw workflowError('Inventory item not found.', 404);
      if (number(item.qty_available) > 0 || number(item.qty_reserved) > 0) {
        throw workflowError('Stock and reservations must be cleared before archiving this item.', 409);
      }
      await client.query(
        `UPDATE superadmin.inventory_items SET is_active = FALSE, updated_at = NOW() WHERE id = $1`,
        [id],
      );
      return { id };
    });
  }

  async function createSupplier(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some((key) => !['name', 'gstin', 'city', 'contactPhone', 'contactEmail', 'leadTimeDays', 'creditDays'].includes(key))) {
      throw workflowError('Provide valid supplier details.');
    }
    const name = requiredText(input.name, 'Supplier name', 180);
    const gstin = optionalText(input.gstin, 'GSTIN', 20);
    const city = optionalText(input.city, 'City', 120);
    const contactPhone = optionalText(input.contactPhone, 'Contact phone', 32);
    const contactEmail = optionalText(input.contactEmail, 'Contact email', 254);
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      throw workflowError('Contact email must be valid.');
    }
    const leadTimeDays = input.leadTimeDays === undefined ? 0 : validateField(input.leadTimeDays, 'integer', 'Lead time');
    const creditDays = input.creditDays === undefined ? 0 : validateField(input.creditDays, 'integer', 'Credit days');
    const result = await pool.query(
      `INSERT INTO superadmin.suppliers_vendors
         (vendor_name, gstin, city, contact_phone, contact_email, lead_time_days, credit_days)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING supplier_id, vendor_name, gstin, city, contact_phone, contact_email, lead_time_days, credit_days`,
      [name, gstin, city, contactPhone, contactEmail, leadTimeDays, creditDays],
    );
    return mapSupplier(result.rows[0]);
  }

  async function createLocation(input) {
    const allowed = new Set(['MAIN_PLANT', 'REPAIR_BENCH', 'VAN']);
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some((key) => !['type', 'siteName', 'custodianUserId'].includes(key)) ||
        !allowed.has(input.type)) {
      throw workflowError('Provide a valid warehouse location type and name.');
    }
    const siteName = requiredText(input.siteName, 'Location name', 180);
    const custodianUserId = optionalText(input.custodianUserId, 'Custodian', 120);
    const result = await pool.query(
      `INSERT INTO superadmin.warehouse_locations (loc_type, site_name, custodian_user_id)
       VALUES ($1, $2, $3)
       RETURNING loc_id, loc_type, custodian_user_id, site_name`,
      [input.type, siteName, custodianUserId],
    );
    return mapLocation(result.rows[0]);
  }

  async function recordMovement(input, actor) {
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some((key) => ![
          'skuId', 'transactionType', 'quantity', 'referenceId', 'moduleType',
          'partnerId', 'isAmcFree', 'reason', 'serialNumbers',
        ].includes(key)) ||
        !UUID_PATTERN.test(String(input.skuId || '')) ||
        !MOVEMENT_TYPES.has(input.transactionType)) {
      throw workflowError('Provide valid stock movement details.');
    }
    const txnType = input.transactionType;
    const quantity = Number(input.quantity);
    if (!Number.isInteger(quantity) || quantity < (txnType === 'PO_ORDERED' ? 0 : 1) || quantity > 2_000_000_000) {
      throw workflowError('Movement quantity must be a positive whole number (zero only for a PO status update).');
    }
    const reason = requiredText(input.reason, 'Movement reason', 500);
    const referenceId = optionalText(input.referenceId, 'Reference ID', 120);
    const moduleType = optionalText(input.moduleType, 'Module type', 30);
    const partnerId = optionalText(input.partnerId, 'Partner ID', 120);
    const serialNumbers = input.serialNumbers === undefined
      ? []
      : validateField(input.serialNumbers, 'serials', 'Serial numbers');
    if (input.isAmcFree !== undefined && typeof input.isAmcFree !== 'boolean') {
      throw workflowError('AMC free status must be a boolean.');
    }
    if (['PRJ_HOLD', 'HOLD_RELEASE', 'PRJ_OUT'].includes(txnType) && !referenceId) {
      throw workflowError('Project reservations and issues require a project reference ID.');
    }

    return inTransaction(pool, async (client) => {
      const selected = await client.query(
        `SELECT id, qty_available, qty_reserved, serial_numbers, reserved_serial_numbers, is_serial_tracked
           FROM superadmin.inventory_items
          WHERE id = $1 AND is_active = TRUE
          FOR UPDATE`,
        [input.skuId],
      );
      const item = selected.rows[0];
      if (!item) throw workflowError('Inventory item not found.', 404);
      const onHand = number(item.qty_available);
      const reserved = number(item.qty_reserved);
      const currentSerials = Array.isArray(item.serial_numbers) ? item.serial_numbers : [];
      const currentReservedSerials = Array.isArray(item.reserved_serial_numbers)
        ? item.reserved_serial_numbers
        : [];
      const serialTracked = item.is_serial_tracked === true || currentSerials.length > 0;
      let quantityDelta = 0;
      let reservedDelta = 0;
      if (INBOUND_TYPES.has(txnType)) quantityDelta = quantity;
      else if (OUTBOUND_TYPES.has(txnType)) quantityDelta = -quantity;
      else if (txnType === 'PRJ_HOLD') reservedDelta = quantity;
      else if (txnType === 'HOLD_RELEASE') reservedDelta = -quantity;
      else if (txnType === 'ADJUSTMENT_OUT') quantityDelta = -quantity;
      else if (txnType === 'PRJ_OUT') {
        quantityDelta = -quantity;
        reservedDelta = -quantity;
      }
      else if (txnType === 'PO_ORDERED' && quantity !== 0) {
        throw workflowError('A PO status update must have zero stock quantity.');
      }

      const nextOnHand = onHand + quantityDelta;
      const nextReserved = reserved + reservedDelta;
      if (nextOnHand < 0 || nextReserved < 0 || nextReserved > nextOnHand) {
        throw workflowError('Movement would create negative stock or invalid reservations.', 409);
      }
      if (quantityDelta < 0 && txnType !== 'PRJ_OUT' &&
          onHand - reserved < Math.abs(quantityDelta)) {
        throw workflowError('There is not enough unreserved stock for this movement.', 409);
      }
      if (txnType === 'PRJ_OUT' && (onHand < quantity || reserved < quantity)) {
        throw workflowError('There is not enough reserved stock for this project issue.', 409);
      }
      let projectReserved = 0;
      let projectSerials = new Set();
      if (['PRJ_HOLD', 'HOLD_RELEASE', 'PRJ_OUT'].includes(txnType)) {
        const projectMoves = await client.query(
          `SELECT txn_type, serial_nos, qty_reserved_delta
             FROM superadmin.stock_movements
            WHERE sku_id = $1 AND ref_module_id = $2
              AND txn_type IN ('PRJ_HOLD', 'HOLD_RELEASE', 'PRJ_OUT')
            ORDER BY created_at, txn_id`,
          [input.skuId, referenceId],
        );
        for (const movement of projectMoves.rows) {
          projectReserved += number(movement.qty_reserved_delta);
          const movementSerials = Array.isArray(movement.serial_nos) ? movement.serial_nos : [];
          if (movement.txn_type === 'PRJ_HOLD') {
            for (const serial of movementSerials) projectSerials.add(serial);
          } else {
            for (const serial of movementSerials) projectSerials.delete(serial);
          }
        }
        if (txnType === 'PRJ_OUT' && projectReserved < quantity) {
          throw workflowError('The project does not have enough reserved stock to issue.', 409);
        }
        if (txnType === 'HOLD_RELEASE' && projectReserved < quantity) {
          throw workflowError('The project does not have enough reserved stock to release.', 409);
        }
      }
      const serialCount = Math.max(Math.abs(quantityDelta), Math.abs(reservedDelta));
      const isSerialTracked = serialTracked || serialNumbers.length > 0;
      if (isSerialTracked && txnType !== 'PO_ORDERED' && serialNumbers.length !== serialCount) {
        throw workflowError('Serial-tracked movements require a serial number for every moved unit.');
      }
      let nextSerials = [...currentSerials];
      let nextReservedSerials = [...currentReservedSerials];
      if (isSerialTracked && serialNumbers.length) {
        if (txnType === 'PRJ_HOLD') {
          if (serialNumbers.some((serial) => !currentSerials.includes(serial) || currentReservedSerials.includes(serial))) {
            throw workflowError('Only unreserved serial numbers currently in stock can be reserved.', 409);
          }
          nextReservedSerials = [...currentReservedSerials, ...serialNumbers];
        } else if (txnType === 'HOLD_RELEASE') {
          if (serialNumbers.some((serial) => !projectSerials.has(serial) || !currentReservedSerials.includes(serial))) {
            throw workflowError('Only serial numbers reserved for this project can be released.', 409);
          }
          nextReservedSerials = currentReservedSerials.filter((serial) => !serialNumbers.includes(serial));
        } else if (txnType === 'PRJ_OUT') {
          if (serialNumbers.some((serial) => !projectSerials.has(serial) || !currentReservedSerials.includes(serial))) {
            throw workflowError('Only serial numbers reserved for this project can be issued.', 409);
          }
          nextSerials = currentSerials.filter((serial) => !serialNumbers.includes(serial));
          nextReservedSerials = currentReservedSerials.filter((serial) => !serialNumbers.includes(serial));
        } else if (quantityDelta < 0) {
          if (serialNumbers.some((serial) =>
            !currentSerials.includes(serial) || currentReservedSerials.includes(serial),
          )) {
            throw workflowError('Outbound serials must be available and unreserved.', 409);
          }
          nextSerials = currentSerials.filter((serial) => !serialNumbers.includes(serial));
        } else if (quantityDelta > 0) {
          if (serialNumbers.some((serial) => currentSerials.includes(serial))) {
            throw workflowError('A received serial number is already recorded in stock.', 409);
          }
          nextSerials = [...currentSerials, ...serialNumbers];
        }
      }
      await client.query(
        `UPDATE superadmin.inventory_items
            SET qty_available = $2, qty_reserved = $3,
                serial_numbers = $4, reserved_serial_numbers = $5,
                is_serial_tracked = $6, updated_at = NOW()
          WHERE id = $1`,
        [input.skuId, nextOnHand, nextReserved, nextSerials, nextReservedSerials, isSerialTracked],
      );
      const movement = await insertMovement(client, {
        skuId: input.skuId,
        txnType,
        serialNumbers,
        quantityDelta,
        reservedDelta,
        balanceAfter: nextOnHand,
        reservedAfter: nextReserved,
        referenceId,
        moduleType,
        partnerId,
        isAmcFree: input.isAmcFree === true,
        actorUserId: actor?.id ?? null,
        actorEmail: actor?.email ?? null,
        reason,
      });
      return { movement, item: await getItem(client, input.skuId) };
    });
  }

  return {
    getInventory,
    createItem,
    importItems,
    updateItem,
    deleteItem,
    createSupplier,
    createLocation,
    recordMovement,
  };
}

async function insertMovement(client, movement) {
  const result = await client.query(
    `INSERT INTO superadmin.stock_movements
       (txn_type, sku_id, serial_nos, qty_delta, qty_reserved_delta,
        balance_after, reserved_after, ref_module_id, module_type, partner_id,
        is_amc_free, actor_user_id, actor_email, reason)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING txn_id, txn_type, sku_id, serial_nos, qty_delta, qty_reserved_delta,
               balance_after, reserved_after, ref_module_id, module_type, partner_id,
               is_amc_free, actor_email, reason, created_at`,
    [
      movement.txnType,
      movement.skuId,
      movement.serialNumbers || [],
      movement.quantityDelta,
      movement.reservedDelta,
      movement.balanceAfter,
      movement.reservedAfter,
      movement.referenceId || null,
      movement.moduleType || null,
      movement.partnerId || null,
      movement.isAmcFree === true,
      movement.actorUserId || null,
      movement.actorEmail || null,
      movement.reason,
    ],
  );
  return mapMovement(result.rows[0]);
}

module.exports = { createAdminInventoryWorkflow };
