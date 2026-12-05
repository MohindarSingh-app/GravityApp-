const { pool: defaultPool } = require('../../../../config/energy_service/db');

function workflowError(message, statusCode, code = 'SERVICE_MILESTONE_ERROR') {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  error.isOperational = true;
  return error;
}

function validateBasisPoints(value, field) {
  if (!Number.isInteger(value) || value < 0 || value > 10000) {
    throw workflowError(`${field} must be an explicitly configured whole percentage from 0 to 100.`, 400);
  }
}

function mapPolicy(row) {
  const configured = !!row &&
    row.platform_fee_bps !== null &&
    row.partner_tax_bps !== null &&
    row.customer_tax_bps !== null;
  return {
    configured,
    platformFeeBps: row && row.platform_fee_bps !== null ? Number(row.platform_fee_bps) : null,
    partnerTaxBps: row && row.partner_tax_bps !== null ? Number(row.partner_tax_bps) : null,
    customerTaxBps: row && row.customer_tax_bps !== null ? Number(row.customer_tax_bps) : null,
    updatedBy: row && row.updated_by ? String(row.updated_by) : null,
    updatedAt: row && row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}

function createAdminServiceMilestones(pool = defaultPool) {
  async function getFinancialPolicy() {
    const result = await pool.query(
      `SELECT platform_fee_bps, partner_tax_bps, customer_tax_bps, updated_by, updated_at
         FROM public.service_financial_policy WHERE id = 1`,
    );
    return mapPolicy(result.rows[0]);
  }

  async function updateFinancialPolicy(input, actor) {
    const allowedKeys = ['platformFeeBps', 'partnerTaxBps', 'customerTaxBps'];
    if (!input || Object.keys(input).some((key) => !allowedKeys.includes(key)) ||
        allowedKeys.some((key) => !Object.prototype.hasOwnProperty.call(input, key))) {
      throw workflowError('Configure platform fee, partner tax, and customer tax explicitly.', 400);
    }
    validateBasisPoints(input.platformFeeBps, 'Platform fee');
    validateBasisPoints(input.partnerTaxBps, 'Partner tax');
    validateBasisPoints(input.customerTaxBps, 'Customer tax');
    if (input.platformFeeBps + input.partnerTaxBps > 10000) {
      throw workflowError('Platform fee and partner tax cannot exceed 100% combined.', 400);
    }
    const updated = await pool.query(
      `UPDATE public.service_financial_policy
          SET platform_fee_bps = $1, partner_tax_bps = $2, customer_tax_bps = $3,
              updated_by = $4, updated_at = NOW()
        WHERE id = 1
        RETURNING platform_fee_bps, partner_tax_bps, customer_tax_bps, updated_by, updated_at`,
      [input.platformFeeBps, input.partnerTaxBps, input.customerTaxBps, String(actor && actor.id || '')],
    );
    if (!updated.rows[0]) throw workflowError('Financial policy storage is unavailable.', 503);
    return mapPolicy(updated.rows[0]);
  }

  async function listPaymentVerificationQueue() {
    const result = await pool.query(
      `SELECT payment.id AS payment_id, payment.request_id, payment.job_id,
              payment.milestone_id, payment.amount_paise, payment.currency,
              payment.razorpay_payment_id, payment.paid_at,
              milestone.title AS milestone_title, milestone.amount AS milestone_amount,
              milestone.sequence, job.reference_id, job.customer_name, job.customer_company,
              partner.id AS partner_id, partner.full_name AS partner_name,
              partner.business_name AS partner_business_name
         FROM public.service_milestone_payments payment
         JOIN energy_provider.job_milestones milestone ON milestone.id = payment.milestone_id
         JOIN energy_provider.jobs job ON job.id = payment.job_id
         JOIN energy_provider.users partner ON partner.id = job.assigned_partner_id
        WHERE payment.status = 'paid'
          AND payment.admin_verified_at IS NULL
          AND payment.earning_id IS NULL
        ORDER BY payment.paid_at ASC, payment.id`,
    );
    return result.rows.map((row) => ({
      paymentId: String(row.payment_id),
      requestId: String(row.request_id),
      jobId: String(row.job_id),
      reference: String(row.reference_id || row.job_id),
      milestoneId: String(row.milestone_id),
      milestone: String(row.milestone_title),
      sequence: Number(row.sequence),
      customer: String(row.customer_company || row.customer_name || 'Customer'),
      partner: String(row.partner_business_name || row.partner_name || `Partner ${row.partner_id}`),
      milestoneAmount: Number(row.milestone_amount),
      capturedAmount: Number(row.amount_paise) / 100,
      currency: String(row.currency || 'INR'),
      paymentReference: row.razorpay_payment_id ? String(row.razorpay_payment_id) : null,
      paidAt: row.paid_at ? new Date(row.paid_at).toISOString() : null,
    }));
  }

  async function verifyMilestonePayment(milestoneId, actor) {
    if (!/^[1-9]\d{0,9}$/.test(String(milestoneId))) {
      throw workflowError('A valid milestone ID is required.', 400);
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const milestoneResult = await client.query(
        `SELECT milestone.id, milestone.job_id, milestone.amount, milestone.status,
                job.assigned_partner_id
           FROM energy_provider.job_milestones milestone
           JOIN energy_provider.jobs job ON job.id = milestone.job_id
          WHERE milestone.id = $1 FOR UPDATE OF milestone, job`,
        [milestoneId],
      );
      const milestone = milestoneResult.rows[0];
      if (!milestone) throw workflowError('Milestone not found.', 404);
      const paymentResult = await client.query(
        `SELECT * FROM public.service_milestone_payments
          WHERE milestone_id = $1 AND status = 'paid'
          ORDER BY attempt_number DESC LIMIT 1 FOR UPDATE`,
        [milestoneId],
      );
      const payment = paymentResult.rows[0];
      if (!payment || !payment.razorpay_payment_link_id || !payment.paid_at) {
        throw workflowError('A verified Razorpay capture is required before admin verification.', 409, 'MILESTONE_PAYMENT_NOT_CAPTURED');
      }
      if (payment.admin_verified_at && payment.earning_id) {
        const existing = await client.query(
          `SELECT id, net_amount FROM energy_provider.earnings WHERE id = $1`,
          [payment.earning_id],
        );
        await client.query('COMMIT');
        return {
          milestoneId: String(milestoneId),
          earningId: String(payment.earning_id),
          amount: Number(existing.rows[0] && existing.rows[0].net_amount || 0),
          alreadyVerified: true,
        };
      }
      const basePaise = Math.round(Number(milestone.amount) * 100);
      const customerTaxPaise = Math.round(basePaise * Number(payment.policy_customer_tax_bps) / 10000);
      const expectedCapture = basePaise + customerTaxPaise;
      if (!Number.isSafeInteger(basePaise) || basePaise <= 0 ||
          Number(payment.amount_paise) !== expectedCapture) {
        throw workflowError('Captured amount does not match the saved milestone and financial-policy snapshot.', 409, 'MILESTONE_PAYMENT_AMOUNT_MISMATCH');
      }
      const commissionPaise = Math.round(basePaise * Number(payment.policy_platform_fee_bps) / 10000);
      const partnerTaxPaise = Math.round(basePaise * Number(payment.policy_partner_tax_bps) / 10000);
      const netPaise = basePaise - commissionPaise - partnerTaxPaise;
      if (netPaise <= 0) {
        throw workflowError('The configured rates leave no positive partner payout for this milestone.', 409, 'MILESTONE_PAYOUT_AMOUNT_INVALID');
      }
      if (!['paid', 'verified'].includes(String(milestone.status))) {
        throw workflowError('The milestone is not in a payable state.', 409, 'MILESTONE_NOT_PAYABLE');
      }
      const earningResult = await client.query(
        `INSERT INTO energy_provider.earnings
          (partner_id, job_id, milestone_id, source, gross_amount, commission,
           deductions, net_amount, status, created_at)
         VALUES ($1, $2, $3, 'service_milestone', $4, $5, $6, $7, 'pending', NOW())
         ON CONFLICT (milestone_id) WHERE milestone_id IS NOT NULL
         DO UPDATE SET milestone_id = EXCLUDED.milestone_id
         RETURNING id, net_amount`,
        [
          milestone.assigned_partner_id,
          milestone.job_id,
          milestoneId,
          basePaise / 100,
          commissionPaise / 100,
          partnerTaxPaise / 100,
          netPaise / 100,
        ],
      );
      const earning = earningResult.rows[0];
      await client.query(
        `UPDATE public.service_milestone_payments
            SET admin_verified_at = COALESCE(admin_verified_at, NOW()),
                admin_verified_by = COALESCE(admin_verified_by, $2),
                earning_id = COALESCE(earning_id, $3), updated_at = NOW()
          WHERE id = $1`,
        [payment.id, String(actor && actor.id || ''), earning.id],
      );
      await client.query(
        `UPDATE energy_provider.job_milestones
            SET status = 'verified', verified_at = COALESCE(verified_at, NOW()),
                verified_by = COALESCE(verified_by, $2)
          WHERE id = $1`,
        [milestoneId, String(actor && actor.id || '')],
      );
      await client.query(
        `INSERT INTO energy_provider.job_schedule_events
          (job_id, actor_type, actor_id, event_type, note, created_at)
         VALUES ($1, 'superadmin', $2, 'milestone_payment_verified', $3, NOW())`,
        [milestone.job_id, String(actor && actor.id || ''), `Payment verified for milestone ${milestoneId}`],
      );
      await client.query('COMMIT');
      return {
        milestoneId: String(milestoneId),
        earningId: String(earning.id),
        amount: Number(earning.net_amount),
        alreadyVerified: false,
      };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Keep the original error.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  return {
    getFinancialPolicy,
    updateFinancialPolicy,
    listPaymentVerificationQueue,
    verifyMilestonePayment,
  };
}

module.exports = { createAdminServiceMilestones };
