const assert = require('node:assert/strict');
const test = require('node:test');
const {
  createAdminPartnerVerification,
  validateReviewInput,
} = require('./admin-partner-verification');

const actor = { id: 'admin-1', email: 'admin@example.invalid' };

test('verification dashboard maps database applications and computes real review analytics', async () => {
  let queryValues;
  const service = createAdminPartnerVerification({
    query: async (sql, values) => {
      queryValues = values;
      assert.match(sql, /energy_provider\.partner_applications/);
      assert.match(sql, /document\.ocr_extracted_json->>'status'/);
      return { rows: [{
        id: 21,
        user_id: 35,
        partner_role: 'service_partner',
        status: 'under_review',
        submitted_at: '2026-04-01T10:00:00.000Z',
        updated_at: '2026-04-01T10:00:00.000Z',
        service_areas: 'Jaipur, Ajmer',
        skill_tier: null,
        trust_score: null,
        face_match_pct: 91,
        assigned_city: 'Jaipur',
        penny_drop_verified: false,
        reverification_required: false,
        full_name: 'Demo Technician',
        business_name: 'Demo Electrical Works',
        documents: [{
          id: 5,
          type: 'aadhar',
          status: 'pending',
          fileName: 'demo-id.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1200,
          documentNumberMasked: 'DEMO-****-01',
          documentNumberUnmasked: null,
          ocrStatus: null,
          expiryDate: null,
          createdAt: '2026-04-01T10:00:00.000Z',
          hasContent: false,
        }],
      }] };
    },
  });

  const result = await service.getDashboard({ role: 'viewer' });
  assert.deepEqual(queryValues, ['viewer']);
  assert.equal(result.items[0].name, 'Demo Electrical Works');
  assert.equal(result.items[0].documents[0].documentNumberMasked, 'DEMO-****-01');
  assert.equal(result.items[0].documents[0].canPreview, false);
  assert.equal(result.metrics.pendingKyc, 1);
  assert.equal(result.charts.funnel[0].value, 1);
  assert.equal(result.charts.funnel[1].value, 1);
});

test('approval verifies attached documents and synchronizes the partner account in one transaction', async () => {
  const calls = [];
  const client = {
    async query(sql, values) {
      calls.push({ sql, values });
      if (sql.includes('SELECT id, user_id, status, reverification_required')) {
        return { rows: [{ id: 12, user_id: 30, status: 'under_review', reverification_required: false }] };
      }
      if (sql.includes('SELECT id, status, expiry_date')) {
        return { rows: [{ id: 7, status: 'pending', expiry_date: null }] };
      }
      return { rows: [] };
    },
    release() {},
  };
  const service = createAdminPartnerVerification({ connect: async () => client });

  const result = await service.reviewApplication('12', {
    decision: 'approved',
    skillTier: 'L2_PANEL_WIREMAN',
    city: 'Jaipur',
    trustScore: 87,
    faceMatchPct: 94.5,
    pennyDropVerified: false,
  }, actor);

  assert.deepEqual(result, { id: '12', status: 'approved', reverificationRequired: false });
  assert.ok(calls.some(({ sql }) => sql.includes("SET status = 'verified'")));
  const applicationUpdate = calls.find(({ sql }) => sql.includes('UPDATE energy_provider.partner_applications'));
  assert.equal(applicationUpdate.values[2], actor.id);
  assert.equal(applicationUpdate.values[5], 'L2_PANEL_WIREMAN');
  const userUpdate = calls.find(({ sql }) => sql.includes('UPDATE energy_provider.users'));
  assert.deepEqual(userUpdate.values, [30, 'approved']);
  assert.equal(calls.at(-1).sql, 'COMMIT');
});

test('re-upload requests only change selected documents that belong to the application', async () => {
  const calls = [];
  const client = {
    async query(sql, values) {
      calls.push({ sql, values });
      if (sql.includes('SELECT id, user_id, status, reverification_required')) {
        return { rows: [{ id: 12, user_id: 30, status: 'under_review', reverification_required: false }] };
      }
      if (sql.includes('SELECT id, status, expiry_date')) return { rows: [{ id: 7, expiry_date: null }] };
      return { rows: [] };
    },
    release() {},
  };
  const service = createAdminPartnerVerification({ connect: async () => client });

  await service.reviewApplication('12', {
    decision: 'needs_information',
    reason: 'Image is blurry',
    documentIds: ['7'],
  }, actor);
  const documentUpdate = calls.find(({ sql }) => sql.includes('UPDATE energy_provider.partner_documents'));
  assert.deepEqual(documentUpdate.values, [12, [7], 'Image is blurry']);
  const applicationUpdate = calls.find(({ sql }) => sql.includes('UPDATE energy_provider.partner_applications'));
  assert.equal(applicationUpdate.values[1], 'needs_information');
  assert.equal(calls.at(-1).sql, 'COMMIT');

  calls.length = 0;
  await assert.rejects(
    service.reviewApplication('12', {
      decision: 'needs_information',
      reason: 'Image is blurry',
      documentIds: ['99'],
    }, actor),
    { statusCode: 400 },
  );
  assert.equal(calls.at(-1).sql, 'ROLLBACK');

  calls.length = 0;
  await service.reviewApplication('12', {
    decision: 'reverification_required',
    reason: 'Renew the electrical license',
    documentIds: ['7'],
  }, actor);
  const reverificationUpdate = calls.find(({ sql }) => sql.includes('UPDATE energy_provider.partner_applications'));
  assert.equal(reverificationUpdate.values[1], 'needs_information');
  assert.equal(reverificationUpdate.values[10], true);
  const accountUpdate = calls.find(({ sql }) => sql.includes('UPDATE energy_provider.users'));
  assert.deepEqual(accountUpdate.values, [30, 'needs_information']);
  assert.equal(calls.at(-1).sql, 'COMMIT');
});

test('verification input rejects unsafe scores, unsupported tiers and missing re-upload selection', () => {
  assert.throws(() => validateReviewInput({ decision: 'approved', faceMatchPct: 101 }), { statusCode: 400 });
  assert.throws(() => validateReviewInput({ decision: 'approved', skillTier: 'L4' }), { statusCode: 400 });
  assert.throws(() => validateReviewInput({
    decision: 'needs_information',
    reason: 'Please provide a clearer document',
  }), { statusCode: 400 });
  assert.throws(() => validateReviewInput({
    decision: 'reverification_required',
    reason: 'Renew the license',
  }), { statusCode: 400 });
});

test('document previews accept only bounded inline PDF and image data', async () => {
  const service = createAdminPartnerVerification({
    query: async () => ({
      rows: [{
        file_ref: 'data:application/pdf;base64,JVBERi0=',
        mime_type: 'application/pdf',
        file_name: 'id-card.pdf',
      }],
    }),
  });
  const file = await service.getDocumentContent('5');
  assert.equal(file.mimeType, 'application/pdf');
  assert.equal(file.fileName, 'id-card.pdf');
  assert.equal(file.content.toString('latin1'), '%PDF-');
});
