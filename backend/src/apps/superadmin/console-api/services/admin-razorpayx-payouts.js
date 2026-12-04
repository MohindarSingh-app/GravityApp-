const crypto = require('node:crypto');
const { pool: servicePool } = require('../../../../config/energy_service/db');

const PAYOUT_STATUSES = new Set([
  'queued',
  'pending',
  'scheduled',
  'processing',
  'processed',
  'failed',
  'rejected',
  'cancelled',
  'reversed',
]);
const ACTIVE_STATUSES = new Set([
  'preparing',
  'submitting',
  'submission_unknown',
  'queued',
  'pending',
  'scheduled',
  'processing',
]);
const STATUS_RANK = {
  preparing: 0,
  submitting: 0,
  submission_unknown: 0,
  pending: 1,
  queued: 2,
  scheduled: 2,
  processing: 3,
  processed: 4,
  failed: 4,
  rejected: 4,
  cancelled: 4,
  reversed: 5,
};
const SUBMISSION_STALE_AFTER_MS = 60_000;

function payoutError(message, statusCode, code = 'PAYOUT_ERROR') {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.status = statusCode;
  error.code = code;
  error.isOperational = true;
  return error;
}

function getProviderConfig(env) {
  const keyId = String(env.RAZORPAYX_KEY_ID || '').trim();
  const keySecret = String(env.RAZORPAYX_KEY_SECRET || '').trim();
  const sourceAccount = String(env.RAZORPAYX_ACCOUNT_NUMBER || '').trim();
  const webhookSecret = String(env.RAZORPAYX_WEBHOOK_SECRET || '').trim();
  if (!keyId || !keySecret || !sourceAccount) {
    throw payoutError('RazorpayX payouts are not configured.', 503, 'PAYOUTS_UNAVAILABLE');
  }
  return { keyId, keySecret, sourceAccount, webhookSecret };
}

function getWebhookSecret(env) {
  const secret = String(env.RAZORPAYX_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    throw payoutError('RazorpayX webhook verification is not configured.', 503, 'WEBHOOK_UNAVAILABLE');
  }
  return secret;
}

function toPublicTransfer(row) {
  return {
    transferId: String(row.id),
    earningId: String(row.earning_id),
    status: String(row.status),
    amount: Number(row.amount_paise) / 100,
    currency: String(row.currency || 'INR'),
    mode: String(row.mode || 'IMPS'),
    attempt: Number(row.attempt_number),
    providerPayoutId: row.provider_payout_id ? String(row.provider_payout_id) : null,
    utr: row.utr ? String(row.utr) : null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}

function amountToPaise(value) {
  const amount = Number(value);
  const paise = Math.round(amount * 100);
  if (!Number.isFinite(amount) || !Number.isSafeInteger(paise) || paise <= 0) {
    throw payoutError('This earning does not have a valid positive payout amount.', 409);
  }
  return paise;
}

function verifyWebhookSignature(rawBody, signature, secret) {
  if (!Buffer.isBuffer(rawBody) || !signature || !secret ||
      !/^[a-f0-9]{64}$/i.test(String(signature))) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
  const provided = Buffer.from(String(signature), 'hex');
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

function isStaleSubmission(row, now) {
  const updatedAt = new Date(row.updated_at).getTime();
  return !Number.isFinite(updatedAt) || now.getTime() - updatedAt >= SUBMISSION_STALE_AFTER_MS;
}

function shouldApplyStatus(currentStatus, nextStatus) {
  if (!PAYOUT_STATUSES.has(nextStatus)) return false;
  if (currentStatus === nextStatus) return false;
  if (currentStatus === 'processed') return nextStatus === 'reversed';
  if (currentStatus === 'reversed') return false;
  return (STATUS_RANK[nextStatus] ?? -1) > (STATUS_RANK[currentStatus] ?? -1);
}

function shouldApplyWebhookStatus(transfer, nextStatus, providerCreatedAt) {
  const previousEventAt = transfer.provider_status_at
    ? new Date(transfer.provider_status_at).getTime()
    : NaN;
  const nextEventAt = providerCreatedAt ? providerCreatedAt.getTime() : NaN;
  if (Number.isFinite(previousEventAt) && Number.isFinite(nextEventAt) &&
      nextEventAt <= previousEventAt) return false;
  if (transfer.status === 'reversed' && nextStatus === 'failed') {
    return !Number.isFinite(previousEventAt) ||
      (Number.isFinite(nextEventAt) && nextEventAt > previousEventAt);
  }
  return shouldApplyStatus(transfer.status, nextStatus);
}

function makePayoutBody(row, sourceAccount) {
  return {
    account_number: sourceAccount,
    fund_account_id: row.fund_account_id,
    amount: Number(row.amount_paise),
    currency: 'INR',
    mode: 'IMPS',
    purpose: 'payout',
    queue_if_low_balance: false,
    reference_id: row.reference_id,
    narration: 'Partner earnings payout',
  };
}

function fingerprintBody(body, keySecret) {
  return crypto.createHmac('sha256', keySecret)
    .update(JSON.stringify(body))
    .digest('hex');
}

function fingerprintBank(bank, keySecret) {
  return crypto.createHmac('sha256', keySecret)
    .update(JSON.stringify({
      accountNumber: bank.accountNumber,
      ifsc: bank.ifsc,
      accountHolder: bank.accountHolder,
    }))
    .digest('hex');
}

function providerErrorCode(body) {
  const code = body && body.error && typeof body.error.code === 'string'
    ? body.error.code
    : '';
  return /^[A-Za-z0-9_-]{1,80}$/.test(code) ? code : 'PROVIDER_ERROR';
}

function createAdminRazorpayXPayouts(pool = servicePool, options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const now = options.now || (() => new Date());

  async function providerPost(path, body, config, idempotencyKey) {
    let response;
    try {
      response = await fetchImpl(`https://api.razorpay.com/v1${path}`, {
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64')}`,
          'Content-Type': 'application/json',
          ...(idempotencyKey ? { 'X-Payout-Idempotency': idempotencyKey } : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      const payoutRequest = path === '/payouts';
      throw payoutError(
        payoutRequest
          ? 'RazorpayX could not be reached. The payout outcome may be unknown; retrying will reuse the same idempotency key.'
          : 'RazorpayX could not be reached while preparing the partner account.',
        502,
        payoutRequest ? 'PAYOUT_OUTCOME_UNKNOWN' : 'PAYOUT_PROVIDER_UNAVAILABLE',
      );
    }

    let data;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok) {
      const code = providerErrorCode(data);
      const ambiguous = response.status >= 500 || response.status === 408 || response.status === 429;
      const error = payoutError(
        ambiguous
          ? 'RazorpayX returned an uncertain result. Retry to safely check the same payout.'
          : 'RazorpayX rejected the request. Review payout configuration and partner eligibility.',
        502,
        ambiguous ? 'PAYOUT_OUTCOME_UNKNOWN' : 'PAYOUT_PROVIDER_REJECTED',
      );
      error.providerStatus = response.status;
      error.providerCode = code;
      throw error;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw payoutError('RazorpayX returned an unreadable response. Retry to safely check the same payout.', 502, 'PAYOUT_OUTCOME_UNKNOWN');
    }
    return data;
  }

  async function loadContext(queryable, earningId) {
    const result = await queryable.query(
      `SELECT earning.id AS earning_id, earning.partner_id, earning.job_id,
              earning.milestone_id, earning.source, earning.net_amount,
              earning.status AS earning_status, job.job_type,
              partner.status AS partner_status, partner.role AS partner_role,
              partner.full_name, partner.email, partner.mobile,
              partner.bank_account_holder, partner.bank_account_number,
              partner.bank_ifsc,
              application.id AS application_id, application.status AS application_status,
              application.penny_drop_verified, application.reverification_required
         FROM energy_provider.earnings earning
         JOIN energy_provider.users partner ON partner.id = earning.partner_id
         LEFT JOIN energy_provider.jobs job ON job.id = earning.job_id
         JOIN LATERAL (
           SELECT id, status, penny_drop_verified, reverification_required
             FROM energy_provider.partner_applications
            WHERE user_id = partner.id
            ORDER BY id DESC
            LIMIT 1
         ) application ON TRUE
        WHERE earning.id = $1`,
      [earningId],
    );
    return result.rows[0] || null;
  }

  function validateEligibility(context) {
    if (!context) throw payoutError('Earning or partner application was not found.', 404);
    if (context.earning_status !== 'pending') {
      throw payoutError('Only pending earnings can be paid.', 409);
    }
    if (!['approved', 'active'].includes(String(context.partner_status).toLowerCase()) ||
        context.application_status !== 'approved') {
      throw payoutError('The partner must have an approved account and application before payout.', 409);
    }
    if (context.penny_drop_verified !== true || context.reverification_required === true) {
      throw payoutError('The partner bank account must be verified and not under re-verification.', 409);
    }
    const accountNumber = String(context.bank_account_number || '').replace(/\s+/g, '');
    const ifsc = String(context.bank_ifsc || '').trim().toUpperCase();
    const accountHolder = String(context.bank_account_holder || '').trim();
    if (!/^\d{6,34}$/.test(accountNumber) ||
        !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc) ||
        !accountHolder || accountHolder.length > 120) {
      throw payoutError('The verified partner bank details are incomplete or invalid.', 409);
    }
    return {
      accountNumber,
      ifsc,
      accountHolder,
      email: String(context.email || '').trim(),
      mobile: String(context.mobile || '').replace(/\D/g, ''),
    };
  }

  async function assertNoPayoutHold(queryable, context) {
    if (context.job_id === null || context.job_id === undefined) return;
    const result = await queryable.query(
      `SELECT reference
         FROM energy_provider.dispute_cases
        WHERE job_id = $1::text
          AND is_demo = FALSE
          AND escrow_status <> 'RELEASED'
        LIMIT 1`,
      [String(context.job_id)],
    );
    if (result.rows.length) {
      throw payoutError('An unresolved dispute or non-release settlement instruction holds this payout.', 409, 'PAYOUT_ON_HOLD');
    }
  }

  async function assertCustomerPaymentCaptured(queryable, context) {
    if (context.source === 'service_milestone') {
      if (context.milestone_id === null || context.milestone_id === undefined) {
        throw payoutError('Partner payout is held because the milestone earning has no linked milestone.', 409, 'CUSTOMER_PAYMENT_REQUIRED');
      }
      const verified = await queryable.query(
        `SELECT 1 FROM public.service_milestone_payments
          WHERE earning_id = $1 AND milestone_id = $2
            AND status = 'paid' AND admin_verified_at IS NOT NULL
          LIMIT 1`,
        [context.earning_id, context.milestone_id],
      );
      if (!verified.rows.length) {
        throw payoutError('Partner payout is held until the exact milestone payment is captured and verified by Superadmin.', 409, 'MILESTONE_VERIFICATION_REQUIRED');
      }
      return;
    }
    if (context.job_type !== 'service') return;
    if (context.job_id === null || context.job_id === undefined) {
      throw payoutError('Partner payout is held because the completed service has no linked customer payment.', 409, 'CUSTOMER_PAYMENT_REQUIRED');
    }
    const result = await queryable.query(
      `SELECT 1
         FROM service_job_payments
        WHERE job_id = $1 AND status = 'paid'
          AND COALESCE(provider_status, '') <> 'demo_paid'
        LIMIT 1`,
      [context.job_id],
    );
    if (!result.rows.length) {
      throw payoutError('Partner payout is held until customer payment is confirmed.', 409, 'CUSTOMER_PAYMENT_REQUIRED');
    }
  }

  async function lockTransferById(client, transferId) {
    const identity = await client.query(
      `SELECT transfer.earning_id, earning.job_id
         FROM energy_provider.payout_transfers transfer
         JOIN energy_provider.earnings earning ON earning.id = transfer.earning_id
        WHERE transfer.id = $1`,
      [transferId],
    );
    if (!identity.rows[0]) return null;
    if (identity.rows[0].job_id !== null && identity.rows[0].job_id !== undefined) {
      await client.query(
        'SELECT id FROM energy_provider.jobs WHERE id = $1 FOR UPDATE',
        [identity.rows[0].job_id],
      );
    }
    await client.query(
      'SELECT id FROM energy_provider.earnings WHERE id = $1 FOR UPDATE',
      [identity.rows[0].earning_id],
    );
    const result = await client.query(
      'SELECT * FROM energy_provider.payout_transfers WHERE id = $1 FOR UPDATE',
      [transferId],
    );
    return result.rows[0] || null;
  }

  async function reserveTransfer(earningId, actorId, config) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const initial = await client.query(
        'SELECT job_id FROM energy_provider.earnings WHERE id = $1',
        [earningId],
      );
      if (!initial.rows[0]) throw payoutError('Earning not found.', 404);
      if (initial.rows[0].job_id !== null && initial.rows[0].job_id !== undefined) {
        await client.query(
          'SELECT id FROM energy_provider.jobs WHERE id = $1 FOR UPDATE',
          [initial.rows[0].job_id],
        );
      }

      let context = await loadContext(client, earningId);
      if (!context) throw payoutError('Earning or partner application was not found.', 404);
      await client.query(
        'SELECT id FROM energy_provider.earnings WHERE id = $1 FOR UPDATE',
        [earningId],
      );
      const application = await client.query(
        `SELECT id, status, penny_drop_verified, reverification_required
           FROM energy_provider.partner_applications
          WHERE user_id = $1
          ORDER BY id DESC
          LIMIT 1
          FOR UPDATE`,
        [context.partner_id],
      );
      await client.query(
        'SELECT id FROM energy_provider.users WHERE id = $1 FOR UPDATE',
        [context.partner_id],
      );
      context = await loadContext(client, earningId);
      if (!context) throw payoutError('Earning or partner application was not found.', 404);
      if (application.rows[0]) {
        context.application_id = application.rows[0].id;
        context.application_status = application.rows[0].status;
        context.penny_drop_verified = application.rows[0].penny_drop_verified;
        context.reverification_required = application.rows[0].reverification_required;
      }
      const bank = validateEligibility(context);
      await assertNoPayoutHold(client, context);
      await assertCustomerPaymentCaptured(client, context);

      const latestResult = await client.query(
        `SELECT * FROM energy_provider.payout_transfers
          WHERE earning_id = $1
          ORDER BY attempt_number DESC
          LIMIT 1
          FOR UPDATE`,
        [earningId],
      );
      const latest = latestResult.rows[0];
      if (latest && ACTIVE_STATUSES.has(latest.status)) {
        const nowValue = now();
        if (['queued', 'pending', 'scheduled', 'processing'].includes(latest.status) ||
            (latest.status === 'submitting' && !isStaleSubmission(latest, nowValue)) ||
            (latest.status === 'preparing' && !isStaleSubmission(latest, nowValue))) {
          throw payoutError('A payout for this earning is already in progress.', 409, 'PAYOUT_IN_PROGRESS');
        }
        if (latest.status !== 'preparing') {
          const body = makePayoutBody(latest, config.sourceAccount);
          if (!latest.request_fingerprint ||
              fingerprintBody(body, config.keySecret) !== String(latest.request_fingerprint).trim()) {
            throw payoutError('Payout configuration changed since the original request; manual reconciliation is required.', 409, 'PAYOUT_RECONCILIATION_REQUIRED');
          }
          if (!latest.bank_fingerprint ||
              fingerprintBank(bank, config.keySecret) !== String(latest.bank_fingerprint).trim()) {
            throw payoutError('The verified bank details changed after the original request; manual reconciliation is required.', 409, 'PAYOUT_RECONCILIATION_REQUIRED');
          }
        }
        await client.query(
          `UPDATE energy_provider.payout_transfers
              SET status = CASE WHEN status = 'submission_unknown' THEN 'submitting' ELSE status END,
                  updated_at = NOW()
            WHERE id = $1`,
          [latest.id],
        );
        if (latest.status === 'submission_unknown') latest.status = 'submitting';
        latest.updated_at = nowValue;
        await client.query('COMMIT');
        return { transfer: latest, context, bank, resumed: true };
      }

      const amountPaise = amountToPaise(context.net_amount);
      const attemptNumber = Number(latest?.attempt_number || 0) + 1;
      const referenceId = `GH${earningId}A${attemptNumber}`;
      const idempotencyKey = crypto.randomUUID();
      const inserted = await client.query(
        `INSERT INTO energy_provider.payout_transfers
          (earning_id, partner_id, attempt_number, amount_paise, currency, mode,
           idempotency_key, reference_id, requested_by, status)
         VALUES ($1, $2, $3, $4, 'INR', 'IMPS', $5, $6, $7, 'preparing')
         RETURNING *`,
        [earningId, context.partner_id, attemptNumber, amountPaise, idempotencyKey, referenceId, String(actorId)],
      );
      await client.query('COMMIT');
      return { transfer: inserted.rows[0], context, bank, resumed: false };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Keep the original operation error.
      }
      if (error?.code === '23505') {
        throw payoutError('A payout for this earning is already in progress.', 409, 'PAYOUT_IN_PROGRESS');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function saveBankAccountForTransfer(transfer, context, bank, config) {
    const contactBody = {
      name: bank.accountHolder,
      type: 'vendor',
      ...(bank.email ? { email: bank.email } : {}),
      ...(bank.mobile ? { contact: bank.mobile } : {}),
    };
    const contact = await providerPost('/contacts', contactBody, config);
    if (typeof contact.id !== 'string' || !contact.id) {
      throw payoutError('RazorpayX did not return a valid contact identifier.', 502, 'PAYOUT_PROVIDER_INVALID_RESPONSE');
    }
    const fundAccount = await providerPost('/fund_accounts', {
      contact_id: contact.id,
      account_type: 'bank_account',
      bank_account: {
        name: bank.accountHolder,
        ifsc: bank.ifsc,
        account_number: bank.accountNumber,
      },
    }, config);
    if (typeof fundAccount.id !== 'string' || !fundAccount.id) {
      throw payoutError('RazorpayX did not return a valid fund account identifier.', 502, 'PAYOUT_PROVIDER_INVALID_RESPONSE');
    }
    const payoutBody = makePayoutBody({
      ...transfer,
      fund_account_id: fundAccount.id,
    }, config.sourceAccount);
    const fingerprint = fingerprintBody(payoutBody, config.keySecret);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const initial = await client.query(
        'SELECT job_id FROM energy_provider.earnings WHERE id = $1',
        [transfer.earning_id],
      );
      if (!initial.rows[0]) throw payoutError('Earning not found.', 404);
      if (initial.rows[0].job_id !== null && initial.rows[0].job_id !== undefined) {
        await client.query(
          'SELECT id FROM energy_provider.jobs WHERE id = $1 FOR UPDATE',
          [initial.rows[0].job_id],
        );
      }
      let current = await loadContext(client, transfer.earning_id);
      if (!current) throw payoutError('Earning or partner application was not found.', 404);
      await client.query(
        'SELECT id FROM energy_provider.earnings WHERE id = $1 FOR UPDATE',
        [transfer.earning_id],
      );
      const application = await client.query(
        `SELECT id, status, penny_drop_verified, reverification_required
           FROM energy_provider.partner_applications
          WHERE user_id = $1
          ORDER BY id DESC
          LIMIT 1
          FOR UPDATE`,
        [current.partner_id],
      );
      await client.query(
        'SELECT id FROM energy_provider.users WHERE id = $1 FOR UPDATE',
        [current.partner_id],
      );
      current = await loadContext(client, transfer.earning_id);
      if (!current) throw payoutError('Earning or partner application was not found.', 404);
      if (application.rows[0]) {
        current.application_status = application.rows[0].status;
        current.penny_drop_verified = application.rows[0].penny_drop_verified;
        current.reverification_required = application.rows[0].reverification_required;
      }
      const currentBank = validateEligibility(current);
      if (String(current.partner_id) !== String(transfer.partner_id) ||
          amountToPaise(current.net_amount) !== Number(transfer.amount_paise) ||
          currentBank.accountNumber !== bank.accountNumber ||
          currentBank.ifsc !== bank.ifsc ||
          currentBank.accountHolder !== bank.accountHolder) {
        throw payoutError('Partner approval or bank details changed during payout preparation.', 409, 'PAYOUT_ELIGIBILITY_CHANGED');
      }
      await assertNoPayoutHold(client, current);
      await assertCustomerPaymentCaptured(client, current);
      const currentBankFingerprint = fingerprintBank(currentBank, config.keySecret);
      const result = await client.query(
        `UPDATE energy_provider.payout_transfers
            SET contact_id = $2, fund_account_id = $3, request_fingerprint = $4,
                bank_fingerprint = $5,
                status = 'submitting', status_updated_at = NOW(), updated_at = NOW()
          WHERE id = $1 AND status = 'preparing'
          RETURNING *`,
        [transfer.id, contact.id, fundAccount.id, fingerprint, currentBankFingerprint],
      );
      if (!result.rows[0]) {
        throw payoutError('The payout reservation changed before it could be submitted.', 409, 'PAYOUT_IN_PROGRESS');
      }
      await client.query('COMMIT');
      return { transfer: result.rows[0], payoutBody };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Keep the original operation error.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function resumeSubmission(transfer, config) {
    if (!transfer.fund_account_id || !transfer.request_fingerprint) {
      throw payoutError('This payout needs manual reconciliation before it can be retried.', 409, 'PAYOUT_RECONCILIATION_REQUIRED');
    }
    const payoutBody = makePayoutBody(transfer, config.sourceAccount);
    const fingerprint = fingerprintBody(payoutBody, config.keySecret);
    if (fingerprint !== String(transfer.request_fingerprint).trim()) {
      throw payoutError('Payout configuration changed since the original request; manual reconciliation is required.', 409, 'PAYOUT_RECONCILIATION_REQUIRED');
    }
    return { transfer, payoutBody };
  }

  async function updateTransfer(transferId, update) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const current = await lockTransferById(client, transferId);
      if (!current) throw payoutError('Payout record not found.', 404);

      const incomingStatus = update.status;
      const applyStatus = incomingStatus === 'submission_unknown'
        ? current.status === 'submitting'
        : shouldApplyStatus(current.status, incomingStatus);
      const nextStatus = applyStatus ? incomingStatus : current.status;
      const providerPayoutId = update.providerPayoutId || current.provider_payout_id || null;
      await client.query(
        `UPDATE energy_provider.payout_transfers
            SET provider_payout_id = $2,
                status = $3,
                utr = COALESCE($4, utr),
                status_updated_at = CASE WHEN $5 THEN NOW() ELSE status_updated_at END,
                updated_at = NOW()
          WHERE id = $1`,
        [transferId, providerPayoutId, nextStatus, update.utr || null, applyStatus],
      );

      if (applyStatus && nextStatus === 'processed') {
        await client.query(
          `UPDATE energy_provider.earnings
              SET status = 'paid', payout_date = COALESCE(payout_date, NOW()),
                  bank_reference = COALESCE(NULLIF($2, ''), NULLIF($3, ''), bank_reference)
            WHERE id = $1`,
          [current.earning_id, update.utr || '', providerPayoutId || ''],
        );
      } else if (applyStatus && nextStatus === 'reversed') {
        await client.query(
          `UPDATE energy_provider.earnings
              SET status = 'pending', payout_date = NULL, bank_reference = NULL
            WHERE id = $1 AND status = 'paid'`,
          [current.earning_id],
        );
      }
      await client.query('COMMIT');
      return toPublicTransfer({ ...current, status: nextStatus, provider_payout_id: providerPayoutId, utr: update.utr || current.utr });
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Keep the original operation error.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function markSubmissionFailure(transferId, error) {
    const status = error?.code === 'PAYOUT_OUTCOME_UNKNOWN' ? 'submission_unknown' : 'failed';
    await pool.query(
      `UPDATE energy_provider.payout_transfers
          SET status = $2, status_updated_at = NOW(), updated_at = NOW()
        WHERE id = $1 AND status = 'submitting'`,
      [transferId, status],
    );
    if (error?.providerStatus) {
      console.error('RazorpayX rejected payout request', {
        httpStatus: error.providerStatus,
        providerCode: error.providerCode || 'PROVIDER_ERROR',
      });
    }
    throw error;
  }

  async function submitTransfer(transfer, payoutBody, config) {
    let providerPayout;
    try {
      providerPayout = await providerPost('/payouts', payoutBody, config, transfer.idempotency_key);
    } catch (error) {
      return markSubmissionFailure(transfer.id, error);
    }
    const providerPayoutId = typeof providerPayout.id === 'string' ? providerPayout.id : '';
    const status = PAYOUT_STATUSES.has(providerPayout.status) ? providerPayout.status : 'submission_unknown';
    if (!providerPayoutId) {
      const error = payoutError('RazorpayX returned no payout identifier. Retry to safely check the same payout.', 502, 'PAYOUT_OUTCOME_UNKNOWN');
      await markSubmissionFailure(transfer.id, error);
    }
    const updated = await updateTransfer(transfer.id, {
      providerPayoutId,
      status,
      utr: typeof providerPayout.utr === 'string' ? providerPayout.utr : null,
    });
    return updated;
  }

  async function initiate(earningId, actor) {
    if (!/^[1-9]\d{0,9}$/.test(String(earningId)) || Number(earningId) > 2_147_483_647) {
      throw payoutError('A valid earning ID is required.', 400);
    }
    const config = getProviderConfig(env);
    const reservation = await reserveTransfer(String(earningId), actor.id, config);
    let transfer = reservation.transfer;
    let payoutBody;
    if (transfer.status === 'preparing') {
      try {
        const saved = await saveBankAccountForTransfer(transfer, reservation.context, reservation.bank, config);
        transfer = saved.transfer;
        payoutBody = saved.payoutBody;
      } catch (error) {
        await pool.query(
          `UPDATE energy_provider.payout_transfers
              SET status = 'failed', status_updated_at = NOW(), updated_at = NOW()
            WHERE id = $1 AND status = 'preparing'`,
          [transfer.id],
        );
        throw error;
      }
    } else {
      ({ transfer, payoutBody } = await resumeSubmission(transfer, config));
    }
    return submitTransfer(transfer, payoutBody, config);
  }

  async function processWebhook({ rawBody, signature, eventId }) {
    if (!verifyWebhookSignature(rawBody, signature, getWebhookSecret(env))) {
      throw payoutError('Invalid RazorpayX webhook signature.', 401, 'INVALID_WEBHOOK_SIGNATURE');
    }
    if (typeof eventId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(eventId)) {
      throw payoutError('A valid RazorpayX event ID is required.', 400, 'INVALID_WEBHOOK_EVENT');
    }

    let event;
    try {
      event = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw payoutError('The RazorpayX webhook body is invalid JSON.', 400, 'INVALID_WEBHOOK_BODY');
    }
    const payout = event?.payload?.payout?.entity;
    if (!payout || typeof payout.id !== 'string' || !PAYOUT_STATUSES.has(payout.status)) {
      return { received: true, ignored: true };
    }
    const providerCreatedAt = Number.isFinite(Number(event.created_at))
      ? new Date(Number(event.created_at) * 1000)
      : null;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const identity = await client.query(
        `SELECT id FROM energy_provider.payout_transfers
          WHERE provider_payout_id = $1`,
        [payout.id],
      );
      if (!identity.rows[0]) {
        await client.query('COMMIT');
        return { received: true, ignored: true };
      }
      const transfer = await lockTransferById(client, identity.rows[0].id);
      if (!transfer || transfer.provider_payout_id !== payout.id) {
        await client.query('COMMIT');
        return { received: true, ignored: true };
      }
      const inserted = await client.query(
        `INSERT INTO energy_provider.payout_webhook_events
          (event_id, provider_payout_id, event_name, provider_created_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (event_id) DO NOTHING`,
        [
          eventId,
          payout.id,
          String(event.event || 'unknown').slice(0, 100),
          providerCreatedAt ? providerCreatedAt.toISOString() : null,
        ],
      );
      if (inserted.rowCount === 0) {
        await client.query('COMMIT');
        return { received: true, duplicate: true };
      }

      const applyStatus = shouldApplyWebhookStatus(transfer, payout.status, providerCreatedAt);
      const status = applyStatus ? payout.status : transfer.status;
      await client.query(
        `UPDATE energy_provider.payout_transfers
            SET status = $2, utr = COALESCE($3, utr),
                status_updated_at = CASE WHEN $4 THEN NOW() ELSE status_updated_at END,
                provider_status_at = CASE WHEN $4 THEN $5 ELSE provider_status_at END,
                updated_at = NOW()
          WHERE id = $1`,
        [
          transfer.id,
          status,
          typeof payout.utr === 'string' ? payout.utr : null,
          applyStatus,
          providerCreatedAt ? providerCreatedAt.toISOString() : transfer.provider_status_at || null,
        ],
      );
      if (applyStatus && status === 'processed') {
        await client.query(
          `UPDATE energy_provider.earnings
              SET status = 'paid', payout_date = COALESCE(payout_date, NOW()),
                  bank_reference = COALESCE(NULLIF($2, ''), NULLIF($3, ''), bank_reference)
            WHERE id = $1`,
          [transfer.earning_id, typeof payout.utr === 'string' ? payout.utr : '', payout.id],
        );
      } else if (applyStatus && status === 'reversed') {
        await client.query(
          `UPDATE energy_provider.earnings
              SET status = 'pending', payout_date = NULL, bank_reference = NULL
            WHERE id = $1 AND status = 'paid'`,
          [transfer.earning_id],
        );
      }
      await client.query('COMMIT');
      return { received: true, duplicate: false };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Keep the original operation error.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  return { initiate, processWebhook };
}

module.exports = {
  createAdminRazorpayXPayouts,
  verifyWebhookSignature,
  shouldApplyStatus,
  shouldApplyWebhookStatus,
};
