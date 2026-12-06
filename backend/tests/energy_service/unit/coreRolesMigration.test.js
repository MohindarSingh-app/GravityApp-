const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { DatabaseSync } = require('node:sqlite');

const migrationPath = path.join(
  __dirname,
  '../../../database/energy_service/migrations/048_restore_active_core_roles.sql',
);

test('core service roles are present and active after the migration', () => {
  const database = new DatabaseSync(':memory:');
  try {
    database.exec(`
      CREATE TABLE roles (
        name TEXT PRIMARY KEY,
        description TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('active', 'inactive'))
      )
    `);
    database.prepare('INSERT INTO roles (name, description, status) VALUES (?, ?, ?)').run(
      'DIRECTOR_OWNER',
      'Legacy description',
      'inactive',
    );

    database.exec(fs.readFileSync(migrationPath, 'utf8'));

    const roles = database
      .prepare('SELECT name, status FROM roles ORDER BY name')
      .all()
      .map(({ name, status }) => ({ name, status }));
    assert.deepEqual(roles, [
      { name: 'DIRECTOR_OWNER', status: 'active' },
      { name: 'MAINTENANCE_HEAD', status: 'active' },
      { name: 'PURCHASE_MGR', status: 'active' },
      { name: 'SITE_ENGINEER', status: 'active' },
    ]);
  } finally {
    database.close();
  }
});
