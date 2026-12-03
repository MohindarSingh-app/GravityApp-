const assert = require('node:assert/strict');
const test = require('node:test');
const {
  createAdminDisputesWorkflow,
  validateCaseInput,
  validateResolutionInput,
} = require('./admin-disputes-workflow');

function createPool(handler) {
  const calls = [];
  const client = {
    async query(sql, values = []) {
      calls.push({ sql, values });
      return handler(sql, values);
    },
    release() {},
  };
  return {
    calls,
    connect: async () => client,
    async query(sql, values = []) {
      calls.push({ sql, values });
      return handler(sql, values);
    },
  };
}

const actor = { id: 'admin-7', email: 'admin@example.invalid', name: 'Dispute Admin' };

test('dispute inputs reject unsupported categories, malformed amounts, and empty verdict notes', () => {
  assert.throws(() => validateCaseInput({
    jobId: '4',
    category: 'unauthorized',
    description: 'Job issue',
  }), { statusCode: 400 });
  assert.throws(() => validateCaseInput({
    jobId: '4',
    category: 'quality',
    amount: -1,
    description: 'Job issue',
  }), { statusCode: 400 });
  assert.throws(() => validateResolutionInput({ verdict: 'CUSTOMER_REFUND', note: ' ' }), {
    statusCode: 400,
  });
});

test('case creation links an existing job and writes the opening audit event atomically', async () => {
  const pool = createPool((sql) => {
    if (sql.includes('SELECT * FROM energy_provider.jobs')) {
      return { rows: [{
        id: 21,
        reference_id: 'JOB-21',
        assigned_partner_id: 35,
        customer_name: 'Demo Customer',
        customer_company: 'Demo Company',
      }] };
    }
    if (sql.includes('INSERT INTO energy_provider.dispute_cases')) return { rows: [{ id: 42 }] };
    return { rows: [] };
  });
  const workflow = createAdminDisputesWorkflow(pool);

  const result = await workflow.createCase({
    jobId: '21',
    category: 'quality',
    description: 'The repair did not resolve the fault.',
    amount: 1250,
    sourceModule: 'jobs',
  }, actor);

  assert.deepEqual(result, { id: `DSP-${new Date().getUTCFullYear()}-00042`, status: 'open', job: 'JOB-21' });
  assert.ok(pool.calls.some(({ sql, values }) =>
    sql.includes('INSERT INTO energy_provider.dispute_case_events') &&
    values[1] === actor.id && values[2] === actor.name));
  assert.ok(pool.calls.some(({ sql, values }) =>
    sql.includes('INSERT INTO energy_provider.dispute_cases') && values[8] === 'Demo Company'));
  assert.equal(pool.calls.at(-1).sql, 'COMMIT');
});

test('a confirmed partner-fault verdict reduces trust and suspends the partner on the third recent case', async () => {
  const pool = createPool((sql) => {
    if (sql.includes('SELECT id, reference, status, partner_id, is_demo')) {
      return { rows: [{ id: 8, reference: 'DSP-2026-00008', status: 'investigating', partner_id: '35', is_demo: false }] };
    }
    if (sql.includes('SELECT id, trust_score')) return { rows: [{ id: 13, trust_score: 80 }] };
    if (sql.includes('SELECT COUNT(DISTINCT job_id)::int AS count')) return { rows: [{ count: 3 }] };
    if (sql.includes('RETURNING suspension_until')) {
      return { rows: [{ suspension_until: '2026-06-01T00:00:00.000Z' }] };
    }
    return { rows: [] };
  });
  const workflow = createAdminDisputesWorkflow(pool);

  const result = await workflow.resolveCase('DSP-2026-00008', {
    verdict: 'CUSTOMER_REFUND',
    note: 'Confirmed defective repair; refund instruction recorded.',
  }, actor);

  assert.equal(result.escrowStatus, 'REFUND_INSTRUCTION');
  assert.equal(result.instructionOnly, true);
  assert.equal(result.trustScore, 70);
  assert.equal(result.suspensionUntil, '2026-06-01T00:00:00.000Z');
  assert.ok(pool.calls.some(({ sql, values }) =>
    sql.includes("SET trust_score = $2, status = 'suspended'") &&
    values[1] === 70));
  assert.equal(pool.calls.at(-1).sql, 'COMMIT');
});

test('dashboard excludes demo cases from escrow exposure and masks customer names for non-superadmin roles', async () => {
  const pool = createPool((sql) => {
    if (sql.includes('SELECT c.*')) {
      return { rows: [{
        id: 1,
        reference: 'DSP-2026-00001',
        job_id: '21',
        status: 'open',
        category: 'quality',
        source_module: 'customer_app',
        raised_by: 'customer',
        description: 'Demo issue',
        created_at: '2026-04-01T10:00:00.000Z',
        sla_due_at: '2026-04-02T10:00:00.000Z',
        disputed_amount: 2500,
        escrow_status: 'FROZEN',
        payout_status: 'pending',
        is_demo: true,
        customer_label: 'Demo Customer 1',
        partner_label: 'Demo Partner 1',
        photo_count: 2,
        gps_event_count: 1,
        stage_event_count: 3,
        timeline: [],
        submitted_evidence: [],
      }, {
        id: 2,
        reference: 'DSP-2026-00002',
        job_id: '22',
        status: 'resolved',
        category: 'delay',
        source_module: 'partner_app',
        raised_by: 'partner',
        description: 'Real resolved dispute with a pending settlement instruction.',
        created_at: '2026-04-03T10:00:00.000Z',
        sla_due_at: '2026-04-04T10:00:00.000Z',
        disputed_amount: 1200,
        escrow_status: 'REFUND_INSTRUCTION',
        payout_status: 'pending',
        is_demo: false,
        customer_label: 'Private Customer',
        partner_label: 'Active Partner',
        actual_company_label: 'Persisted Company',
        photo_count: 0,
        gps_event_count: 0,
        stage_event_count: 0,
        timeline: [],
        submitted_evidence: [],
        job_photos: [],
        job_activity: [],
      }] };
    }
    if (sql.includes('COUNT(DISTINCT j.id)')) return { rows: [{ total: 5, disputed: 1 }] };
    return { rows: [] };
  });
  const workflow = createAdminDisputesWorkflow(pool);

  const result = await workflow.getDashboard({ role: 'admin' });

  assert.equal(result.items[0].customer, 'Demo Customer 1');
  assert.equal(result.metrics.demoCases, 1);
  assert.equal(result.metrics.escrowHeld, 1200);
  assert.equal(result.items[1].customer, 'Customer (masked)');
  assert.equal(result.items[1].company, 'Persisted Company');
  assert.equal(result.items[0].photoCount, 2);
  assert.equal(result.sourceStatus, 'connected');
});
