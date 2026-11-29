const CATEGORIES = new Set([
  'quality',
  'delay',
  'payment',
  'damage',
  'safety',
  'communication',
  'other',
]);
const VERDICTS = new Set([
  'PARTNER_RELEASE',
  'CUSTOMER_REFUND',
  'FREE_REWORK',
  'SPLIT',
]);
const SOURCES = new Set([
  'admin',
  'customer_app',
  'partner_app',
  'jobs',
  'live_monitor',
  'repair',
]);
const STATES = new Set(['open', 'investigating', 'escalated']);

function workflowError(message, statusCode) {
  const error = new Error(message);
  error.status = statusCode;
  error.statusCode = statusCode;
  error.isOperational = true;
  error.code = 'DISPUTE_WORKFLOW_ERROR';
  return error;
}

function validateCaseInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw workflowError('Provide dispute details.', 400);
  }
  const jobId = String(input.jobId || '').trim();
  const category = String(input.category || '').trim();
  const description = String(input.description || '').trim();
  const amount = input.amount === undefined ? 0 : Number(input.amount);
  const sourceModule = String(input.sourceModule || 'admin').trim();
  const invoiceRef = input.invoiceRef === undefined ? null : String(input.invoiceRef).trim();
  if (!jobId || jobId.length > 120 || !CATEGORIES.has(category) ||
      description.length < 3 || description.length > 2000 ||
      !Number.isFinite(amount) || amount < 0 || amount > 100_000_000 ||
      !SOURCES.has(sourceModule) || (invoiceRef && invoiceRef.length > 120)) {
    throw workflowError('Provide a valid job, category, description, amount, and source.', 400);
  }
  return { jobId, category, description, amount, sourceModule, invoiceRef };
}

function validateResolutionInput(input) {
  if (!input || !VERDICTS.has(input.verdict) ||
      typeof input.note !== 'string' || input.note.trim().length < 3 ||
      input.note.length > 1000) {
    throw workflowError('Choose a valid verdict and provide a decision note.', 400);
  }
  return { verdict: input.verdict, note: input.note.trim() };
}

function eventActor(actor) {
  return {
    id: actor?.id === undefined ? null : String(actor.id),
    label: String(actor?.name || actor?.email || actor?.mobile || 'System').slice(0, 180),
  };
}

function createAdminDisputesWorkflow(pool) {
  async function createCase(input, actor, raisedBy = 'admin', customerId = null, expectedPartnerId = null) {
    const data = validateCaseInput(input);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const jobResult = await client.query(
        `SELECT * FROM energy_provider.jobs WHERE id::text = $1 FOR UPDATE`,
        [data.jobId],
      );
      const job = jobResult.rows[0];
      if (!job) throw workflowError('The selected job was not found.', 404);
      if (raisedBy === 'customer') {
        const phone = String(actor?.mobile || actor?.phone || '').replace(/\D/g, '').slice(-10);
        const jobPhone = String(job.customer_phone || '').replace(/\D/g, '').slice(-10);
        if (!phone || !jobPhone || phone !== jobPhone) {
          throw workflowError('You can only dispute a job associated with your account.', 403);
        }
      }
      if (raisedBy === 'partner' &&
          String(job.assigned_partner_id || '') !== String(expectedPartnerId || actor?.id || '')) {
        throw workflowError('You can only dispute a job assigned to your partner account.', 403);
      }

      const partnerId = job.assigned_partner_id ? String(job.assigned_partner_id) : null;
      const customerLabel = String(job.customer_name || 'Customer').slice(0, 180);
      const partnerLabel = String(job.partner_name || '').slice(0, 180) || null;
      const companyLabel = String(job.customer_company || '').slice(0, 180) || null;
      const actorInfo = eventActor(actor);
      const earnings = await client.query(
        `SELECT status FROM energy_provider.earnings
         WHERE job_id::text = $1 ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        [data.jobId],
      );
      const payoutWasPaid = earnings.rows[0]?.status === 'paid';
      const inserted = await client.query(
        `INSERT INTO energy_provider.dispute_cases
          (job_id, partner_id, customer_id, created_by_id, source_module, raised_by,
           category, description, company_label, customer_label, partner_label,
           invoice_ref, disputed_amount, payout_was_paid)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING id`,
        [
          data.jobId,
          partnerId,
          customerId === null ? null : String(customerId),
          actorInfo.id,
          data.sourceModule,
          raisedBy,
          data.category,
          data.description,
          companyLabel,
          customerLabel,
          partnerLabel,
          data.invoiceRef,
          data.amount,
          payoutWasPaid,
        ],
      );
      const id = String(inserted.rows[0].id);
      const reference = `DSP-${new Date().getUTCFullYear()}-${id.padStart(5, '0')}`;
      await client.query(
        `UPDATE energy_provider.dispute_cases SET reference = $2 WHERE id = $1`,
        [id, reference],
      );
      await client.query(
        `INSERT INTO energy_provider.dispute_case_events
          (case_id, event_type, actor_id, actor_label, details)
         VALUES ($1, 'case_raised', $2, $3, $4::jsonb)`,
        [id, actorInfo.id, actorInfo.label, JSON.stringify({
          status: 'open',
          sourceModule: data.sourceModule,
          jobReference: job.reference_id || String(job.id),
          payoutWasPaid,
        })],
      );
      await client.query('COMMIT');
      return { id: reference, status: 'open', job: String(job.reference_id || job.id) };
    } catch (error) {
      await client.query('ROLLBACK');
      if (error?.code === '23505') {
        throw workflowError('This job already has an unresolved dispute case.', 409);
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function updateStatus(reference, status, actor) {
    if (!STATES.has(status)) throw workflowError('Choose a valid case status.', 400);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `SELECT id, reference, status FROM energy_provider.dispute_cases
         WHERE reference = $1 FOR UPDATE`,
        [reference],
      );
      const row = result.rows[0];
      if (!row) throw workflowError('Dispute case not found.', 404);
      if (row.status === 'resolved') throw workflowError('A resolved dispute cannot be reopened.', 409);
      if (row.status === status) {
        await client.query('COMMIT');
        return { id: row.reference, status: row.status };
      }
      const actorInfo = eventActor(actor);
      await client.query(
        `UPDATE energy_provider.dispute_cases
         SET status = $2, updated_at = NOW()
         WHERE id = $1`,
        [row.id, status],
      );
      await client.query(
        `INSERT INTO energy_provider.dispute_case_events
          (case_id, event_type, actor_id, actor_label, details)
         VALUES ($1, 'status_changed', $2, $3, $4::jsonb)`,
        [row.id, actorInfo.id, actorInfo.label, JSON.stringify({ from: row.status, to: status })],
      );
      await client.query('COMMIT');
      return { id: row.reference, status };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async function resolveCase(reference, input, actor) {
    const { verdict, note } = validateResolutionInput(input);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `SELECT id, reference, status, partner_id, is_demo
         FROM energy_provider.dispute_cases WHERE reference = $1 FOR UPDATE`,
        [reference],
      );
      const row = result.rows[0];
      if (!row) throw workflowError('Dispute case not found.', 404);
      if (row.status === 'resolved') throw workflowError('This dispute has already been resolved.', 409);

      const partnerFault = verdict !== 'PARTNER_RELEASE';
      const escrowStatus = verdict === 'PARTNER_RELEASE' ? 'RELEASED'
        : verdict === 'CUSTOMER_REFUND' ? 'REFUND_INSTRUCTION'
          : verdict === 'SPLIT' ? 'SPLIT_INSTRUCTION' : 'REWORK_REQUIRED';
      const actorInfo = eventActor(actor);
      await client.query(
        `UPDATE energy_provider.dispute_cases
         SET status = 'resolved', escrow_status = $2, resolution_verdict = $3,
             resolution_note = $4, partner_fault = $5, resolved_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [row.id, escrowStatus, verdict, note, partnerFault],
      );

      let trustScore = null;
      let suspensionUntil = null;
      if (partnerFault && row.partner_id && !row.is_demo) {
        const applications = await client.query(
          `SELECT id, trust_score FROM energy_provider.partner_applications
           WHERE user_id::text = $1 ORDER BY id DESC LIMIT 1 FOR UPDATE`,
          [String(row.partner_id)],
        );
        const application = applications.rows[0];
        if (application) {
          const faultCount = await client.query(
            `SELECT COUNT(DISTINCT job_id)::int AS count
             FROM energy_provider.dispute_cases
             WHERE partner_id = $1 AND is_demo = FALSE AND partner_fault = TRUE
                 AND resolved_at >= NOW() - INTERVAL '30 days'`,
            [String(row.partner_id)],
          );
          const confirmedCases = Number(faultCount.rows[0]?.count || 0);
          trustScore = Math.max(0, Number(application.trust_score ?? 100) - 10);
          if (confirmedCases >= 3) {
            const suspension = await client.query(
              `UPDATE energy_provider.partner_applications
               SET trust_score = $2, status = 'suspended',
                   suspension_previous_status = COALESCE(suspension_previous_status,
                     CASE WHEN status = 'suspended' THEN NULL ELSE status END),
                   suspension_until = GREATEST(COALESCE(suspension_until, NOW()), NOW() + INTERVAL '30 days')
               WHERE id = $1
               RETURNING suspension_until`,
              [application.id, trustScore],
            );
            suspensionUntil = suspension.rows[0]?.suspension_until || null;
          } else {
            await client.query(
              `UPDATE energy_provider.partner_applications SET trust_score = $2 WHERE id = $1`,
              [application.id, trustScore],
            );
          }
        }
      }

      await client.query(
        `INSERT INTO energy_provider.dispute_case_events
          (case_id, event_type, actor_id, actor_label, details)
         VALUES ($1, 'verdict_recorded', $2, $3, $4::jsonb)`,
        [row.id, actorInfo.id, actorInfo.label, JSON.stringify({
          verdict,
          note,
          escrowStatus,
          partnerFault,
          trustScore,
          suspensionUntil,
          instructionOnly: true,
        })],
      );
      await client.query('COMMIT');
      return {
        id: row.reference,
        status: 'resolved',
        verdict,
        escrowStatus,
        instructionOnly: true,
        trustScore,
        suspensionUntil,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async function getDashboard({ role = 'viewer' } = {}) {
    const rows = await pool.query(
      `SELECT c.*, j.reference_id AS job_reference, j.title AS job_title,
              j.status AS job_status, j.stage AS job_stage,
              j.customer_name AS actual_customer_label,
              j.customer_company AS actual_company_label,
              u.full_name AS actual_partner_label, u.business_name AS actual_partner_business,
              (SELECT COUNT(*)::int FROM energy_provider.job_photos p
               WHERE p.job_id::text = c.job_id) AS photo_count,
              (SELECT COUNT(*)::int FROM energy_provider.job_live_locations l
               WHERE l.job_id::text = c.job_id) AS gps_event_count,
              (SELECT COUNT(*)::int FROM energy_provider.job_stage_history h
               WHERE h.job_id::text = c.job_id) AS stage_event_count,
              (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'type', p.photo_type, 'fileName', p.file_name, 'at', p.created_at)
                ORDER BY p.created_at), '[]'::jsonb)
               FROM energy_provider.job_photos p WHERE p.job_id::text = c.job_id) AS job_photos,
              (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'fromStage', h.from_stage, 'toStage', h.to_stage, 'at', h.created_at)
                ORDER BY h.created_at), '[]'::jsonb)
               FROM energy_provider.job_stage_history h WHERE h.job_id::text = c.job_id) AS job_activity,
              (SELECT e.status FROM energy_provider.earnings e
               WHERE e.job_id::text = c.job_id ORDER BY e.id DESC LIMIT 1) AS payout_status,
              (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'type', ev.event_type, 'actor', ev.actor_label, 'details', ev.details,
                'at', ev.created_at) ORDER BY ev.created_at), '[]'::jsonb)
               FROM energy_provider.dispute_case_events ev WHERE ev.case_id = c.id) AS timeline,
              (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'type', ev.evidence_type, 'sourceId', ev.source_id, 'note', ev.note,
                'fileName', ev.file_name, 'at', ev.created_at) ORDER BY ev.created_at), '[]'::jsonb)
               FROM energy_provider.dispute_case_evidence ev WHERE ev.case_id = c.id) AS submitted_evidence
       FROM energy_provider.dispute_cases c
       LEFT JOIN energy_provider.jobs j ON j.id::text = c.job_id
       LEFT JOIN energy_provider.users u ON u.id::text = c.partner_id
       ORDER BY CASE c.status WHEN 'open' THEN 0 WHEN 'escalated' THEN 1
          WHEN 'investigating' THEN 2 ELSE 3 END, c.created_at DESC`,
    );
    const items = rows.rows.map((row) => {
      const demo = row.is_demo === true;
      return {
        id: String(row.reference || row.id),
        job: demo ? String(row.job_reference || `Demo Job ${row.id}`) : String(row.job_reference || row.job_id || '—'),
        partner: demo ? String(row.partner_label || `Demo Partner ${row.id}`) :
          String(row.partner_label || row.actual_partner_business || row.actual_partner_label || 'Unassigned'),
        customer: demo ? String(row.customer_label || `Demo Customer ${row.id}`) :
          role === 'superadmin'
            ? String(row.customer_label || row.actual_customer_label || 'Customer')
            : 'Customer (masked)',
        company: String(row.company_label || row.actual_company_label || '—'),
        reason: String(row.category),
        category: String(row.category),
        status: String(row.status),
        source: String(row.source_module),
        raisedBy: String(row.raised_by),
        description: role === 'viewer' ? 'Dispute details are restricted to operational roles.' : String(row.description),
        openedAt: new Date(row.created_at).toISOString(),
        slaDueAt: new Date(row.sla_due_at).toISOString(),
        amount: Number(row.disputed_amount || 0),
        invoiceRef: row.invoice_ref ? String(row.invoice_ref) : null,
        escrowStatus: row.payout_was_paid === true || row.payout_status === 'paid'
          ? 'PAID_BEFORE_CASE' : String(row.escrow_status),
        payoutStatus: row.payout_status ? String(row.payout_status) : null,
        photoCount: Number(row.photo_count || 0),
        gpsEventCount: Number(row.gps_event_count || 0),
        stageEventCount: Number(row.stage_event_count || 0),
        timeline: Array.isArray(row.timeline) ? row.timeline : [],
        evidence: role === 'viewer' ? [] : Array.isArray(row.submitted_evidence) ? row.submitted_evidence : [],
        jobPhotos: role === 'viewer' ? [] : Array.isArray(row.job_photos) ? row.job_photos : [],
        jobActivity: Array.isArray(row.job_activity) ? row.job_activity : [],
        resolutionVerdict: row.resolution_verdict ? String(row.resolution_verdict) : null,
        resolutionNote: row.resolution_note ? String(row.resolution_note) : null,
        demo,
      };
    });
    const realCases = items.filter((item) => !item.demo);
    const unresolved = items.filter((item) => item.status !== 'resolved');
    const resolved = realCases.filter((item) => item.status === 'resolved');
    const resolvedDurations = resolved.map((item) => {
      const opened = Date.parse(item.openedAt);
      const closed = Date.parse(items.find((candidate) => candidate.id === item.id)?.timeline
        .find((entry) => entry.type === 'verdict_recorded')?.at || '');
      return Number.isFinite(opened) && Number.isFinite(closed) ? (closed - opened) / 3_600_000 : null;
    }).filter((value) => value !== null);
    const completedJobs = await pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(DISTINCT j.id) FILTER (WHERE c.id IS NOT NULL)::int AS disputed
       FROM energy_provider.jobs j
       LEFT JOIN energy_provider.dispute_cases c
         ON c.job_id = j.id::text AND c.is_demo = FALSE
       WHERE j.status = 'completed'`,
    );
    const completed = Number(completedJobs.rows[0]?.total || 0);
    const disputedJobs = Number(completedJobs.rows[0]?.disputed || 0);
    const countBy = (key) => {
      const counts = new Map();
      for (const item of items) {
        const label = item[key] || 'Other';
        counts.set(label, (counts.get(label) || 0) + 1);
      }
      return [...counts].map(([label, value]) => ({ label, value }));
    };
    const weekly = Array.from({ length: 6 }, (_, index) => {
      const start = new Date();
      start.setDate(start.getDate() - (5 - index) * 7);
      const end = new Date(start);
      end.setDate(end.getDate() + 7);
      const label = start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      return {
        label,
        raised: items.filter((item) => Date.parse(item.openedAt) >= start.getTime() &&
          Date.parse(item.openedAt) < end.getTime()).length,
        closed: realCases.filter((item) => item.status === 'resolved' &&
          (item.timeline || []).some((event) => {
            const at = Date.parse(event.at);
            return at >= start.getTime() && at < end.getTime() && event.type === 'verdict_recorded';
          })).length,
      };
    });
    const aging = [
      { label: 'Under 12h', min: 0, max: 12 },
      { label: '12–24h', min: 12, max: 24 },
      { label: '24–48h', min: 24, max: 48 },
      { label: 'Over 48h', min: 48, max: Infinity },
    ].map(({ label, min, max }) => ({
      label,
      value: unresolved.filter((item) => {
        const age = Math.max(0, (Date.now() - Date.parse(item.openedAt)) / 3_600_000);
        return age >= min && age < max;
      }).length,
    }));
    const outcomes = [
      { key: 'PARTNER_RELEASE', label: 'Partner upheld' },
      { key: 'CUSTOMER_REFUND', label: 'Customer refund instruction' },
      { key: 'FREE_REWORK', label: 'Free rework' },
      { key: 'SPLIT', label: '50/50 split' },
    ].map(({ key, label }) => ({
      label,
      value: items.filter((item) => item.resolutionVerdict === key).length,
    }));
    const partnerFrequency = new Map();
    for (const item of items) {
      const current = partnerFrequency.get(item.partner) || { label: item.partner, value: 0 };
      if (item.status === 'resolved' && item.resolutionVerdict !== 'PARTNER_RELEASE') current.value += 1;
      partnerFrequency.set(item.partner, current);
    }
    return {
      sourceStatus: 'connected',
      items,
      metrics: {
        openCases: unresolved.length,
        escalatedCases: items.filter((item) => item.status === 'escalated').length,
        escrowHeld: realCases.filter((item) =>
          item.escrowStatus !== 'RELEASED' && item.escrowStatus !== 'PAID_BEFORE_CASE' &&
          item.payoutStatus !== 'paid').reduce((total, item) => total + item.amount, 0),
        averageResolutionHours: resolvedDurations.length
          ? Number((resolvedDurations.reduce((total, value) => total + value, 0) / resolvedDurations.length).toFixed(1))
          : null,
        disputeFreeJobRate: completed
          ? Number((((completed - disputedJobs) / completed) * 100).toFixed(1))
          : null,
        demoCases: items.filter((item) => item.demo).length,
      },
      charts: {
        rootCauses: countBy('category'),
        origins: countBy('source'),
        outcomes,
        slaAging: aging,
        weekly,
        partnerFrequency: [...partnerFrequency.values()].sort((a, b) => b.value - a.value).slice(0, 8),
      },
    };
  }

  async function listOwnCases(party, userId) {
    if (!['customer', 'partner'].includes(party) || userId === undefined || userId === null) {
      throw workflowError('A valid account is required to list dispute cases.', 400);
    }
    const column = party === 'customer' ? 'customer_id' : 'partner_id';
    const result = await pool.query(
      `SELECT reference, job_id, category, description, disputed_amount,
              status, escrow_status, resolution_verdict, resolution_note, created_at
              , payout_was_paid
       FROM energy_provider.dispute_cases
       WHERE ${column} = $1 AND is_demo = FALSE
       ORDER BY created_at DESC`,
      [String(userId)],
    );
    return result.rows.map((row) => ({
      id: String(row.reference),
      jobId: String(row.job_id || ''),
      category: String(row.category),
      description: String(row.description),
      amount: Number(row.disputed_amount || 0),
      status: String(row.status),
      escrowStatus: row.payout_was_paid === true ? 'PAID_BEFORE_CASE' : String(row.escrow_status),
      verdict: row.resolution_verdict ? String(row.resolution_verdict) : null,
      resolutionNote: row.resolution_note ? String(row.resolution_note) : null,
      openedAt: new Date(row.created_at).toISOString(),
    }));
  }

  return { createCase, updateStatus, resolveCase, getDashboard, listOwnCases };
}

module.exports = {
  CATEGORIES,
  VERDICTS,
  createAdminDisputesWorkflow,
  validateCaseInput,
  validateResolutionInput,
};
