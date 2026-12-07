const assert = require('node:assert/strict');
const test = require('node:test');
const { restoreMissingDropdownSeeds } = require('./migrate');

function fakePool(counts) {
  const statements = [];
  const client = {
    async query(sql) {
      statements.push(String(sql));
      if (String(sql).includes('AS catalog_items')) return { rows: [counts], rowCount: 1 };
      if (String(sql).includes("group_code = 'manufacturer'")) return { rows: [{ count: 0 }], rowCount: 1 };
      if (String(sql).includes('AS required(group_code)')) return { rows: [], rowCount: 0 };
      if (String(sql).includes('AS required(code)')) return { rows: [], rowCount: 0 };
      if (String(sql).includes('AS missing_count') || String(sql).includes('AS count')) {
        return { rows: [{ count: 0 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
  return {
    statements,
    async connect() {
      return client;
    },
  };
}

test('restores canonical dropdown seeds from the existing migration sources when all option tables are empty', async () => {
  const pool = fakePool({
    catalog_items: 0,
    service_categories: 0,
    service_steps: 0,
    service_options: 0,
    service_form_fields: 0,
    service_field_options: 0,
  });
  const originalLog = console.log;
  console.log = () => {};
  try {
    await restoreMissingDropdownSeeds(pool);
  } finally {
    console.log = originalLog;
  }

  assert.ok(pool.statements.some((sql) => sql.includes('INSERT INTO service_categories')));
  assert.ok(pool.statements.some((sql) => sql.includes('INSERT INTO app_catalog_items')));
  assert.ok(pool.statements.some((sql) => sql.includes('INSERT INTO service_field_options')));
  assert.ok(pool.statements.includes('COMMIT'));
});

test('refuses to reseed a partially populated service catalog', async () => {
  const pool = fakePool({
    catalog_items: 0,
    service_categories: 0,
    service_steps: 1,
    service_options: 0,
    service_form_fields: 0,
    service_field_options: 0,
  });

  await assert.rejects(
    restoreMissingDropdownSeeds(pool),
    /partially populated; refusing an unsafe automatic reseed/,
  );
  assert.equal(pool.statements.some((sql) => sql.includes('INSERT INTO service_categories')), false);
  assert.ok(pool.statements.includes('ROLLBACK'));
});
