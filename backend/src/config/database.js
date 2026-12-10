const { Client } = require('pg');
const { getDatabaseConfig } = require('./shared');

<<<<<<< HEAD
function quoteDatabaseName(name) {
=======
const TARGET_DB = (process.env.DB_NAME || 'energy_hub').trim() || 'energy_hub';
const TARGET_DB_IDENTIFIER = quoteIdent(TARGET_DB);
const SERVICE_SOURCE = 'ZypliserviceApp';
const PROVIDER_SOURCE = 'Energy_hub_0.66E';

function baseConfig(database) {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database,
  };
}

function databaseUrl() {
  const user = encodeURIComponent(process.env.DB_USER || 'postgres');
  const password = encodeURIComponent(process.env.DB_PASSWORD || '');
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = process.env.DB_PORT || 5432;
  return `postgresql://${user}:${password}@${host}:${port}/${TARGET_DB}`;
}

async function ensureUnifiedDatabase() {
  const admin = new Client(baseConfig('postgres'));
  await admin.connect();
  const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [TARGET_DB]);
  if (!existing.rowCount) {
    const source = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [SERVICE_SOURCE]);
    if (source.rowCount) {
      await admin.query(
        'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()',
        [SERVICE_SOURCE]
      );
      await admin.query(`CREATE DATABASE ${TARGET_DB} TEMPLATE "${SERVICE_SOURCE}"`);
      console.log(`Created ${TARGET_DB} from ${SERVICE_SOURCE}`);
    } else {
      await admin.query(`CREATE DATABASE ${TARGET_DB_IDENTIFIER}`);
      console.log(`Created empty database ${TARGET_DB}`);
    }
  }
  await admin.end();

  process.env.DATABASE_URL = databaseUrl();
  const app = new Client(baseConfig(TARGET_DB));
  await app.connect();
  await app.query('CREATE SCHEMA IF NOT EXISTS energy_provider');
  await app.query(`
    CREATE TABLE IF NOT EXISTS website_contacts (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      subject TEXT,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await app.query(`
    CREATE TABLE IF NOT EXISTS superadmins (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'superadmin',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await app.end();
}

function quoteIdent(name) {
>>>>>>> 89b9dfa6d6ef85e15e018a77a195206c8abc5cac
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new Error('DB_NAME contains unsupported characters.');
  }
  return `"${name}"`;
}

async function ensureUnifiedDatabase() {
  const database = getDatabaseConfig();
  const admin = new Client({ ...database, database: 'postgres' });
  await admin.connect();
  try {
    const existing = await admin.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [database.database],
    );
    if (!existing.rowCount) {
      await admin.query(`CREATE DATABASE ${quoteDatabaseName(database.database)}`);
      console.log(`Created database ${database.database}`);
    }
  } finally {
    await admin.end();
  }

  const app = new Client(database);
  await app.connect();
  try {
    await app.query('CREATE SCHEMA IF NOT EXISTS energy_provider');
  } finally {
    await app.end();
  }
}

module.exports = { ensureUnifiedDatabase };
