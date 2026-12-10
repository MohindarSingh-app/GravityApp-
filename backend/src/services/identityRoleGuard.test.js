const assert = require('node:assert/strict');
const test = require('node:test');
const { db: partnerDb } = require('../db/energy_provider');
const { pool: customerPool } = require('../config/energy_service/db');
const guard = require('./identityRoleGuard');

test('customer and partner mobile identities are isolated', async () => {
  const originalPartnerGet = partnerDb.get;
  const originalCustomerQuery = customerPool.query;
  const originalPartnerDriver = partnerDb.driver;
  try {
    partnerDb.get = async () => ({ id: 101 });
    await assert.rejects(
      guard.assertMobileNotPartner('9876543210'),
      (error) => error.code === 'PARTNER_ROLE_ACCOUNT',
    );

    partnerDb.get = async () => null;
    await guard.assertMobileNotPartner('9876543210');

    partnerDb.driver = 'postgres';
    customerPool.query = async () => ({ rows: [{ id: 'customer-1' }] });
    await assert.rejects(
      guard.assertMobileNotCustomer('9876543210'),
      (error) => error.code === 'CUSTOMER_ROLE_ACCOUNT',
    );
  } finally {
    partnerDb.get = originalPartnerGet;
    customerPool.query = originalCustomerQuery;
    partnerDb.driver = originalPartnerDriver;
  }
});
