const { pool } = require('../../../../config/energy_service/db');

const MODULE_KEYS = new Set([
  'auth', 'dashboard', 'emergency', 'booking', 'tracking',
  'amc', 'marketplace', 'support', 'profile',
]);

async function getCustomerAppConfig() {
  const result = await pool.query(`
    SELECT module_key, enabled, maintenance_mode, config_json, updated_at
    FROM customer_app_config
    ORDER BY module_key
  `);
  return result.rows.map((row) => ({
    moduleKey: String(row.module_key),
    enabled: row.enabled !== false,
    maintenanceMode: row.maintenance_mode === true,
    config: row.config_json && typeof row.config_json === 'object' ? row.config_json : {},
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  }));
}

async function updateCustomerAppModule(moduleKey, enabled, reason) {
  if (!MODULE_KEYS.has(moduleKey)) {
    const error = new Error('Unknown customer app module.');
    error.statusCode = 400;
    throw error;
  }
  if (!String(reason || '').trim()) {
    const error = new Error('A confirmation note is required.');
    error.statusCode = 400;
    throw error;
  }
  const result = await pool.query(`
    UPDATE customer_app_config
    SET enabled = $2, updated_at = NOW()
    WHERE module_key = $1
    RETURNING module_key, enabled, maintenance_mode, config_json, updated_at
  `, [moduleKey, enabled]);
  if (!result.rowCount) {
    await pool.query(`
      INSERT INTO customer_app_config (module_key, enabled)
      VALUES ($1, $2)
    `, [moduleKey, enabled]);
  }
  const config = await getCustomerAppConfig();
  return {
    moduleKey,
    enabled,
    reason: String(reason).trim(),
    modules: config,
  };
}

module.exports = { getCustomerAppConfig, updateCustomerAppModule };
