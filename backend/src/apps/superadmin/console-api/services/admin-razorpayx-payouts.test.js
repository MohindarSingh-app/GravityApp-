const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const test = require('node:test');
const {
  createAdminRazorpayXPayouts,
  shouldApplyStatus,
  shouldApplyWebhookStatus,
  verifyWebhookSignature,
} = require('./admin-razorpayx-payouts');

function createFakePool(overrides = {}) {
  const state = {
    earning: { id: 8, partner_id: 12, job_id: 22, net_amount: '125.50', status: 'pending' },
    jobType: 'repair',
    customerPaymentCaptured: true,
    customerPaymentProviderStatus: 'paid',
    partner: {
      status: 'approved',
      role: 'service_partner',
      full_name: 'Partner Name',
      email: 'partner@example.com',
      mobile: '9876543210',
      bank_account_holder: 'Partner Name',
      bank_account_number: '123456789012',
      bank_ifsc: 'ABCD0123456',
    },
    application: {
      id: 5,
      status: 'approved',
      penny_drop_verified: true,
      reverification_required: false,
    },
    dispute: null,
    transfers: [],
    events: new Set(),
    earningsStatus: 'pending',
    ...overrides,
  };
  let nextId = 1;

  async function query(sql, params = []) {
    const statement = sql.replace(/\s+/g, ' ').trim();
    if (statement.startsWith('UPDATE energy_provider.payout_transfers') &&
        statement.includes('SET contact_id =')) {
      const transfer = state.transfers.find((row) => row.id === params[0]);
      Object.assign(transfer, {
        contact_id: params[1],
        fund_account_id: params[2],
        request_fingerprint: params[3],
        bank_fingerprint: params[4],
        status: 'submitting',
      });
      return { rows: [{ ...transfer }], rowCount: 1 };
    }
    if (statement.startsWith('UPDATE energy_provider.payout_transfers') &&
        statement.includes('SET status = $2')) {
      const transfer = state.transfers.find((row) => row.id === params[0]);
      if (transfer && (!statement.includes("status = 'submitting'") || transfer.status === 'submitting')) {
        transfer.status = params[1];
      }
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  const client = {
    async query(sql, params = []) {
      const statement = sql.replace(/\s+/g, ' ').trim();
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(statement)) return { rows: [], rowCount: 0 };
      if (statement.startsWith('SELECT job_id FROM energy_provider.earnings')) {
        return { rows: [{ job_id: state.earning.job_id }], rowCount: 1 };
      }
      if (statement.startsWith('SELECT id FROM energy_provider.jobs')) {
        return { rows: [{ id: state.earning.job_id }], rowCount: 1 };
      }
      if (statement.startsWith('SELECT transfer.earning_id, earning.job_id')) {
        const transfer = state.transfers.find((row) => row.id === params[0]);
        return {
          rows: transfer ? [{ earning_id: transfer.earning_id, job_id: state.earning.job_id }] : [],
          rowCount: transfer ? 1 : 0,
        };
      }
      if (statement.startsWith('SELECT earning.id AS earning_id')) {
        return {
          rows: [{
            earning_id: state.earning.id,
            partner_id: state.earning.partner_id,
            job_id: state.earning.job_id,
            job_type: state.jobType,
            net_amount: state.earning.net_amount,
            earning_status: state.earningsStatus,
            partner_status: state.partner.status,
            partner_role: state.partner.role,
            ...state.partner,
            application_id: state.application.id,
            application_status: state.application.status,
            penny_drop_verified: state.application.penny_drop_verified,
            reverification_required: state.application.reverification_required,
          }],
          rowCount: 1,
        };
      }
      if (statement.startsWith('SELECT id FROM energy_provider.earnings WHERE')) {
        return { rows: [{ id: state.earning.id }], rowCount: 1 };
      }
      if (statement.startsWith('SELECT id FROM energy_provider.users')) {
        return { rows: [{ id: state.earning.partner_id }], rowCount: 1 };
      }
      if (statement.startsWith('SELECT id, status, penny_drop_verified')) {
        return { rows: [state.application], rowCount: 1 };
      }
      if (statement.startsWith('SELECT reference FROM energy_provider.dispute_cases')) {
        return { rows: state.dispute ? [{ reference: state.dispute }] : [], rowCount: state.dispute ? 1 : 0 };
      }
      if (statement.startsWith('SELECT 1 FROM service_job_payments')) {
        const eligibleCapture = state.customerPaymentCaptured
          && (!statement.includes('provider_status') || state.customerPaymentProviderStatus !== 'demo_paid');
        return {
          rows: eligibleCapture ? [{ value: 1 }] : [],
          rowCount: eligibleCapture ? 1 : 0,
        };
      }
      if (statement.startsWith('SELECT * FROM energy_provider.payout_transfers') &&
          statement.includes('WHERE earning_id =')) {
        const latest = [...state.transfers].sort((a, b) => b.attempt_number - a.attempt_number)[0];
        return { rows: latest ? [{ ...latest }] : [], rowCount: latest ? 1 : 0 };
      }
      if (statement.startsWith('UPDATE energy_provider.payout_transfers') &&
          statement.includes('SET contact_id =')) {
        const transfer = state.transfers.find((row) => row.id === params[0]);
        Object.assign(transfer, {
          contact_id: params[1],
          fund_account_id: params[2],
          request_fingerprint: params[3],
          bank_fingerprint: params[4],
          status: 'submitting',
        });
        return { rows: [{ ...transfer }], rowCount: 1 };
      }
      if (statement.startsWith('INSERT INTO energy_provider.payout_transfers')) {
        const transfer = {
          id: nextId++,
          earning_id: params[0],
          partner_id: params[1],
          attempt_number: params[2],
          amount_paise: params[3],
          currency: 'INR',
          mode: 'IMPS',
          idempotency_key: params[4],
          reference_id: params[5],
          requested_by: params[6],
          status: 'preparing',
          created_at: new Date('2026-01-01T00:00:00.000Z'),
          updated_at: new Date('2026-01-01T00:00:00.000Z'),
        };
        state.transfers.push(transfer);
        return { rows: [{ ...transfer }], rowCount: 1 };
      }
      if (statement.startsWith('UPDATE energy_provider.payout_transfers') &&
          statement.includes("CASE WHEN status = 'submission_unknown'")) {
        const transfer = state.transfers.find((row) => row.id === params[0]);
        if (transfer.status === 'submission_unknown') transfer.status = 'submitting';
        transfer.updated_at = new Date('2026-01-01T00:00:00.000Z');
        return { rows: [], rowCount: 1 };
      }
      if (statement.startsWith('SELECT * FROM energy_provider.payout_transfers WHERE id =')) {
        const transfer = state.transfers.find((row) => row.id === params[0]);
        return { rows: transfer ? [{ ...transfer }] : [], rowCount: transfer ? 1 : 0 };
      }
      if (statement.startsWith('SELECT id FROM energy_provider.payout_transfers') &&
          statement.includes('WHERE provider_payout_id =')) {
        const transfer = state.transfers.find((row) => row.provider_payout_id === params[0]);
        return { rows: transfer ? [{ id: transfer.id }] : [], rowCount: transfer ? 1 : 0 };
      }
      if (statement.startsWith('UPDATE energy_provider.payout_transfers') &&
          statement.includes('SET provider_payout_id =')) {
        const transfer = state.transfers.find((row) => row.id === params[0]);
        Object.assign(transfer, {
          provider_payout_id: params[1],
          status: params[2],
          utr: params[3] || transfer.utr,
        });
        return { rows: [], rowCount: 1 };
      }
      if (statement.startsWith('SELECT * FROM energy_provider.payout_transfers') &&
          statement.includes('WHERE provider_payout_id =')) {
        const transfer = state.transfers.find((row) => row.provider_payout_id === params[0]);
        return { rows: transfer ? [{ ...transfer }] : [], rowCount: transfer ? 1 : 0 };
      }
      if (statement.startsWith('INSERT INTO energy_provider.payout_webhook_events')) {
        const duplicate = state.events.has(params[0]);
        state.events.add(params[0]);
        return { rows: [], rowCount: duplicate ? 0 : 1 };
      }
      if (statement.startsWith('UPDATE energy_provider.payout_transfers') &&
          statement.includes('SET status = $2, utr =')) {
        const transfer = state.transfers.find((row) => row.id === params[0]);
        Object.assign(transfer, {
          status: params[1],
          utr: params[2] || transfer.utr,
          provider_status_at: params[4] || transfer.provider_status_at,
        });
        return { rows: [], rowCount: 1 };
      }
      if (statement.startsWith('UPDATE energy_provider.earnings') && statement.includes("status = 'paid'")) {
        state.earningsStatus = 'paid';
        return { rows: [], rowCount: 1 };
      }
      if (statement.startsWith('UPDATE energy_provider.earnings') && statement.includes("status = 'pending'")) {
        state.earningsStatus = 'pending';
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected SQL in payout test: ${statement}`);
    },
    release() {},
  };
  return {
    state,
    async query(sql, params) {
      return query(sql, params);
    },
    async connect() {
      return client;
    },
  };
}

const env = {
  RAZORPAYX_KEY_ID: 'test-key-id',
  RAZORPAYX_KEY_SECRET: 'test-key-secret',
  RAZORPAYX_ACCOUNT_NUMBER: 'source-account',
  RAZORPAYX_WEBHOOK_SECRET: 'test-webhook-secret',
};

test('payout eligibility blocks unverified partners and unresolved disputes', async () => {
  for (const overrides of [
    { application: { id: 5, status: 'approved', penny_drop_verified: false, reverification_required: false } },
    { dispute: 'DSP-2026-00001' },
  ]) {
    const pool = createFakePool(overrides);
    let providerCalls = 0;
    const payouts = createAdminRazorpayXPayouts(pool, {
      env,
      fetchImpl: async () => {
        providerCalls += 1;
        throw new Error('Provider must not be called for ineligible payouts.');
      },
    });

    await assert.rejects(payouts.initiate('8', { id: 'admin-id' }), { statusCode: 409 });
    assert.equal(providerCalls, 0);
    assert.equal(pool.state.transfers.length, 0);
  }
});

test('service partner payouts are held until the linked customer payment is captured', async () => {
  const pool = createFakePool({ jobType: 'service', customerPaymentCaptured: false });
  const payouts = createAdminRazorpayXPayouts(pool, {
    env,
    fetchImpl: async () => {
      throw new Error('Provider must not be called before the customer payment is captured.');
    },
  });

  await assert.rejects(
    payouts.initiate('8', { id: 'admin-id' }),
    { statusCode: 409, code: 'CUSTOMER_PAYMENT_REQUIRED' },
  );
  assert.equal(pool.state.transfers.length, 0);
});

test('simulated demo payments cannot authorize a real partner payout', async () => {
  const pool = createFakePool({
    jobType: 'service',
    customerPaymentCaptured: true,
    customerPaymentProviderStatus: 'demo_paid',
  });
  const payouts = createAdminRazorpayXPayouts(pool, {
    env,
    fetchImpl: async () => {
      throw new Error('Provider must not be called for a simulated payment.');
    },
  });

  await assert.rejects(
    payouts.initiate('8', { id: 'admin-id' }),
    { statusCode: 409, code: 'CUSTOMER_PAYMENT_REQUIRED' },
  );
  assert.equal(pool.state.transfers.length, 0);
});

test('uncertain payout retries reuse the same idempotency key and exact request body', async () => {
  const pool = createFakePool();
  const payoutRequests = [];
  let contactCount = 0;
  const payouts = createAdminRazorpayXPayouts(pool, {
    env,
    now: () => new Date('2026-01-01T00:00:00.000Z'),
    fetchImpl: async (url, options) => {
      if (url.endsWith('/contacts')) {
        contactCount += 1;
        return { ok: true, json: async () => ({ id: 'cont_test' }) };
      }
      if (url.endsWith('/fund_accounts')) {
        return { ok: true, json: async () => ({ id: 'fa_test' }) };
      }
      payoutRequests.push({
        headers: options.headers,
        body: JSON.parse(options.body),
      });
      if (payoutRequests.length === 1) throw new Error('Connection reset after provider request.');
      return { ok: true, json: async () => ({ id: 'pout_test', status: 'queued' }) };
    },
  });

  await assert.rejects(payouts.initiate('8', { id: 'admin-id' }), { code: 'PAYOUT_OUTCOME_UNKNOWN' });
  assert.equal(pool.state.transfers[0].status, 'submission_unknown');
  const retryResult = await payouts.initiate('8', { id: 'admin-id' });

  assert.equal(retryResult.status, 'queued');
  assert.equal(payoutRequests.length, 2);
  assert.equal(payoutRequests[0].headers['X-Payout-Idempotency'], payoutRequests[1].headers['X-Payout-Idempotency']);
  assert.deepEqual(payoutRequests[0].body, payoutRequests[1].body);
  assert.equal(payoutRequests[0].body.mode, 'IMPS');
  assert.equal(payoutRequests[0].body.queue_if_low_balance, false);
  assert.equal(payoutRequests[0].body.amount, 12550);
  assert.equal('account_number' in payoutRequests[0].body, true);
  assert.equal(JSON.stringify(retryResult).includes('123456789012'), false);
  assert.equal(contactCount, 1);
});

test('uncertain payout cannot be retried after the verified bank details change', async () => {
  const pool = createFakePool();
  let payoutRequests = 0;
  const payouts = createAdminRazorpayXPayouts(pool, {
    env,
    fetchImpl: async (url) => {
      if (url.endsWith('/contacts')) return { ok: true, json: async () => ({ id: 'cont_test' }) };
      if (url.endsWith('/fund_accounts')) return { ok: true, json: async () => ({ id: 'fa_test' }) };
      payoutRequests += 1;
      throw new Error('Connection reset after provider request.');
    },
  });

  await assert.rejects(payouts.initiate('8', { id: 'admin-id' }), { code: 'PAYOUT_OUTCOME_UNKNOWN' });
  pool.state.partner.bank_account_number = '987654321098';
  await assert.rejects(
    payouts.initiate('8', { id: 'admin-id' }),
    { statusCode: 409, code: 'PAYOUT_RECONCILIATION_REQUIRED' },
  );
  assert.equal(payoutRequests, 1);
});

test('signed webhook deduplication marks earnings paid only on processed and ignores stale states', async () => {
  const pool = createFakePool();
  const payouts = createAdminRazorpayXPayouts(pool, {
    env,
    fetchImpl: async (url) => {
      const id = url.endsWith('/contacts') ? 'cont_test'
        : url.endsWith('/fund_accounts') ? 'fa_test' : 'pout_webhook_test';
      return { ok: true, json: async () => ({ id, status: 'queued' }) };
    },
  });
  await payouts.initiate('8', { id: 'admin-id' });

  const makeEvent = (status) => Buffer.from(JSON.stringify({
    event: `payout.${status}`,
    created_at: 1767225600,
    payload: { payout: { entity: { id: 'pout_webhook_test', status, utr: 'UTR-1' } } },
  }));
  const rawBody = makeEvent('processed');
  const signature = crypto.createHmac('sha256', env.RAZORPAYX_WEBHOOK_SECRET).update(rawBody).digest('hex');

  assert.deepEqual(
    await payouts.processWebhook({ rawBody, signature, eventId: 'evt_processed_1' }),
    { received: true, duplicate: false },
  );
  assert.equal(pool.state.earningsStatus, 'paid');
  assert.equal(pool.state.transfers[0].status, 'processed');
  assert.deepEqual(
    await payouts.processWebhook({ rawBody, signature, eventId: 'evt_processed_1' }),
    { received: true, duplicate: true },
  );

  const staleBody = makeEvent('queued');
  const staleSignature = crypto.createHmac('sha256', env.RAZORPAYX_WEBHOOK_SECRET).update(staleBody).digest('hex');
  await payouts.processWebhook({ rawBody: staleBody, signature: staleSignature, eventId: 'evt_queued_1' });
  assert.equal(pool.state.transfers[0].status, 'processed');
  assert.equal(pool.state.earningsStatus, 'paid');

  await assert.rejects(
    payouts.processWebhook({ rawBody, signature: '0'.repeat(64), eventId: 'evt_invalid' }),
    { statusCode: 401 },
  );
});

test('payout status transitions reject regressions but allow reversal', () => {
  assert.equal(shouldApplyStatus('processed', 'queued'), false);
  assert.equal(shouldApplyStatus('processed', 'reversed'), true);
  assert.equal(shouldApplyStatus('reversed', 'failed'), false);
  const reversed = {
    status: 'reversed',
    provider_status_at: new Date('2026-01-02T00:00:00.000Z'),
  };
  assert.equal(shouldApplyWebhookStatus(reversed, 'failed', new Date('2026-01-01T00:00:00.000Z')), false);
  assert.equal(shouldApplyWebhookStatus(reversed, 'failed', new Date('2026-01-03T00:00:00.000Z')), true);
  assert.equal(verifyWebhookSignature(Buffer.from('body'), 'bad', 'secret'), false);
});
