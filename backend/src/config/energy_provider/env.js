const shared = require('../shared');
const { parseDemoOtpAllowlist } = require('../../utils/demo-otp');
const NODE_ENV = process.env.NODE_ENV || 'development';
const testDatabaseUrl = NODE_ENV === 'test' ? process.env.DATABASE_URL || '' : '';
const database = testDatabaseUrl ? null : shared.getDatabaseConfig();
const PORT = Number(process.env.PORT);
const HOST = (process.env.HOST || '').trim();

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}
if (!HOST) {
  throw new Error('Missing required environment variable: HOST');
}

/**
 * Central runtime configuration.
 *
 * Every credential / connection detail is read from the environment so nothing
 * sensitive is hard-coded.  See `.env.example` for the full list of supported
 * variables.
 */
module.exports = {
  PORT,
  HOST,
  NODE_ENV,
  DEMO_MODE_ENABLED: process.env.DEMO_MODE_ENABLED === 'true',
  DEMO_OTP_ALLOWLIST: parseDemoOtpAllowlist(process.env.DEMO_OTP_ALLOWLIST),
  JWT_SECRET: process.env.JWT_SECRET || '',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  REFRESH_TOKEN_EXPIRES_IN: process.env.REFRESH_TOKEN_EXPIRES_IN || '30d',
  OTP_TTL_MS: parseInt(process.env.OTP_TTL_MS, 10) || 10 * 60 * 1000,
  OTP_MAX_ATTEMPTS: parseInt(process.env.OTP_MAX_ATTEMPTS, 10) || 5,
  OTP_RESEND_COOLDOWN_MS:
    parseInt(process.env.OTP_RESEND_COOLDOWN_MS, 10) || 30 * 1000,
  SMS_PROVIDER_URL: process.env.SMS_PROVIDER_URL || '',
  SMS_PROVIDER_TOKEN: process.env.SMS_PROVIDER_TOKEN || '',
  SMS_SENDER_ID: process.env.SMS_SENDER_ID || '',
<<<<<<< HEAD
  CORS_ORIGIN: process.env.CORS_ORIGIN || '',
=======
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  DATA_DIR: path.join(__dirname, '..', '..', '..', 'data', 'energy_provider'),
>>>>>>> 89b9dfa6d6ef85e15e018a77a195206c8abc5cac

  // ------------------------------------------------------------------
  // Database
  // ------------------------------------------------------------------
<<<<<<< HEAD
  // DATABASE_URL is retained only for isolated SQLite smoke tests.
  DATABASE_URL: testDatabaseUrl,
  DB_HOST: database ? database.host : '',
  DB_PORT: database ? database.port : 0,
  DB_USER: database ? database.user : '',
  DB_PASSWORD: database ? database.password : '',
  DB_NAME: database ? database.database : '',
  DB_SSL: database ? !!database.ssl : false,
  DB_SSL_OPTIONS: database ? database.ssl : undefined,
  //DB_SSL_OPTIONS: (database && database.ssl) || (process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined),
=======
  // DATABASE_URL is the single source of truth.  Supported schemes:
  //   postgres://user:pass@host:port/database
  //   mysql://user:pass@host:port/database
  //   sqlite://./data/energy_hub.db      (relative to the backend folder)
  // When DATABASE_URL is not set the discrete DB_* variables below are used
  // to build a PostgreSQL URL, so both styles of configuration work.
  DATABASE_URL: process.env.DATABASE_URL || process.env.HUB_DATABASE_URL || '',
  DB_HOST: process.env.DB_HOST || process.env.HUB_DB_HOST || '127.0.0.1',
  DB_PORT: parseInt(process.env.DB_PORT || process.env.HUB_DB_PORT, 10) || 5432,
  DB_USER: process.env.DB_USER || process.env.HUB_DB_USER || 'postgres',
  DB_PASSWORD: process.env.DB_PASSWORD || process.env.HUB_DB_PASSWORD || '',
  DB_NAME: process.env.DB_NAME || process.env.HUB_DB_NAME || 'energy_hub',
  DB_SSL: (process.env.DB_SSL || process.env.HUB_DB_SSL) === 'true',

>>>>>>> 89b9dfa6d6ef85e15e018a77a195206c8abc5cac
};
