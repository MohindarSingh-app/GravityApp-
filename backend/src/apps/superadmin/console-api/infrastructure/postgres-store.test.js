const assert = require('node:assert/strict');
const test = require('node:test');
const { PostgresStore } = require('./postgres-store.ts');
const { hashPassword } = require('../services/passwords.ts');

test('bootstrap account is visible after an existing database state is loaded', async () => {
  const users = [{
    id: '00000000-0000-4000-8000-000000000001',
    user_code: '001-AA_',
    name: 'Existing Admin',
    email: 'existing@example.com',
    phone: null,
    role: 'superadmin',
    disabled: false,
    password_salt: 'existing-salt',
    password_hash: 'existing-hash',
    avatar_file: null,
    avatar_content_type: null,
    profile_completed_at: null,
    permissions_assigned_by_id: null,
    permissions_assigned_by_name: null,
    permissions_assigned_by_email: null,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
  }];
  const database = {
    async query(sql, values = []) {
      const statement = sql.replace(/\s+/g, ' ').trim();
      if (statement.includes('to_regclass')) return { rows: [{ exists: false }] };
      if (statement.startsWith('SELECT id, user_code, name, email, phone, role, disabled')) {
        return { rows: users.map((user) => ({ ...user })) };
      }
      if (statement.startsWith('SELECT role, page, can_view, can_create, can_edit, can_delete')) {
        return { rows: [] };
      }
      if (statement.startsWith('SELECT user_id, page, can_view, can_create, can_edit, can_delete')) {
        return { rows: [] };
      }
      if (statement.startsWith('SELECT id, actor_id, actor_email, action, target_type, target_id')) {
        return { rows: [] };
      }
      if (statement.startsWith('SELECT company_name, phone, email, gstin')) {
        return { rows: [] };
      }
      if (statement.startsWith('SELECT id FROM superadmin.users WHERE LOWER(email)')) {
        const user = users.find((item) => item.email.toLowerCase() === String(values[0]).toLowerCase());
        return { rows: user ? [{ id: user.id }] : [] };
      }
      if (statement.startsWith('INSERT INTO superadmin.users')) {
        users.push({
          id: values[0],
          user_code: null,
          name: values[1],
          email: values[2],
          phone: null,
          role: 'superadmin',
          disabled: false,
          password_salt: values[3],
          password_hash: values[4],
          avatar_file: null,
          avatar_content_type: null,
          profile_completed_at: null,
          permissions_assigned_by_id: null,
          permissions_assigned_by_name: null,
          permissions_assigned_by_email: null,
          created_at: new Date(),
          updated_at: new Date(),
        });
        return { rows: [] };
      }
      if (statement.startsWith('UPDATE superadmin.users SET name = $2')) {
        const user = users.find((item) => item.email.toLowerCase() === String(values[0]).toLowerCase());
        if (user) {
          user.name = values[1];
          user.password_salt = values[2];
          user.password_hash = values[3];
          user.updated_at = new Date();
        }
        return { rows: [] };
      }
      return { rows: [] };
    },
    async connect() {
      throw new Error('A database transaction was not expected in this test.');
    },
  };

  const credentials = hashPassword('Test-password-for-bootstrap-123');
  const store = new PostgresStore(undefined, database);
  await store.initialize({
    email: 'bootstrap@example.com',
    name: 'Bootstrap Admin',
    passwordSalt: credentials.salt,
    passwordHash: credentials.hash,
  });

  const user = await store.getUserByEmail('bootstrap@example.com');
  assert.equal(user?.name, 'Bootstrap Admin');
  assert.equal(user?.passwordHash, credentials.hash);
});
