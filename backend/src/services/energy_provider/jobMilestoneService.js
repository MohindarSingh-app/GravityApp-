const { pool: defaultPool } = require('../../config/energy_service/db');
const { ApiError } = require('../../utils/energy_provider/apiError');

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value) {
  if (!DATE_PATTERN.test(String(value || ''))) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function parseJson(value, fallback = []) {
  if (Array.isArray(value) || (value && typeof value === 'object')) return value;
  if (typeof value !== 'string' || !value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    throw new Error('The saved schedule data could not be read');
  }
}

function assertPartner(partner) {
  const id = Number(partner && partner.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw ApiError.forbidden('A valid partner account is required');
  return id;
}

function assertCustomer(customer) {
  const companyId = customer && customer.company_id;
  if (!companyId) throw ApiError.conflict('Create a company before managing service schedules');
  return String(companyId);
}

function todayInIndia() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type) => parts.find((item) => item.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function normalizeScheduleInput(input) {
  if (!input || typeof input !== 'object' ||
      Object.keys(input).some((key) => !['days', 'milestones', 'reason'].includes(key)) ||
      (input.reason !== undefined && (typeof input.reason !== 'string' || input.reason.trim().length > 1000))) {
    throw ApiError.badRequest('Schedule details contain unsupported fields');
  }
  const days = Array.isArray(input && input.days) ? input.days : [];
  const milestones = Array.isArray(input && input.milestones) ? input.milestones : [];
  if (days.length < 1 || days.length > 30) {
    throw ApiError.badRequest('A schedule must contain between 1 and 30 work days');
  }
  if (milestones.length < 1 || milestones.length > 30) {
    throw ApiError.badRequest('Add at least one milestone and no more than 30');
  }
  let previousDate = '';
  const normalizedDays = days.map((day, index) => {
    if (!day || typeof day !== 'object' ||
        Object.keys(day).some((key) => !['date', 'hours', 'plan'].includes(key))) {
      throw ApiError.badRequest(`Work day ${index + 1} contains unsupported fields`);
    }
    const date = String(day && day.date || '');
    const hours = Number(day && day.hours);
    const plan = String(day && day.plan || '').trim();
    if (!isValidDate(date) || date <= previousDate || !Number.isFinite(hours) || hours <= 0 || hours > 24 ||
        !plan || plan.length > 1000) {
      throw ApiError.badRequest(`Work day ${index + 1} needs an increasing valid date, hours, and a concise plan`);
    }
    previousDate = date;
    return { dayNumber: index + 1, date, hours, plan };
  });
  const normalizedMilestones = milestones.map((milestone, index) => {
    if (!milestone || typeof milestone !== 'object' ||
        Object.keys(milestone).some((key) => !['title', 'amount', 'dueDate'].includes(key))) {
      throw ApiError.badRequest(`Milestone ${index + 1} contains unsupported fields`);
    }
    const title = String(milestone && milestone.title || '').trim();
    const amount = Number(milestone && milestone.amount);
    const dueDate = String(milestone && milestone.dueDate || '');
    if (!title || title.length > 120 || !Number.isFinite(amount) || amount <= 0 ||
        !Number.isSafeInteger(Math.round(amount * 100)) || !isValidDate(dueDate) ||
        dueDate < normalizedDays[0].date || dueDate > normalizedDays[normalizedDays.length - 1].date) {
      throw ApiError.badRequest(`Milestone ${index + 1} needs a title, positive amount, and due date within the schedule`);
    }
    return { sequence: index + 1, title, amount: Math.round(amount * 100) / 100, dueDate };
  });
  return {
    days: normalizedDays,
    milestones: normalizedMilestones,
    totalHours: normalizedDays.reduce((sum, day) => sum + day.hours, 0),
    totalAmount: normalizedMilestones.reduce((sum, milestone) => sum + milestone.amount, 0),
  };
}

async function begin(client) {
  await client.query('BEGIN');
}

async function rollback(client) {
  try {
    await client.query('ROLLBACK');
  } catch {
    // Keep the original workflow error.
  }
}

function createJobMilestoneService(pool = defaultPool) {
  async function requirePartnerJob(client, jobId, partnerId, lock = false) {
    if (!Number.isSafeInteger(Number(jobId)) || Number(jobId) <= 0) {
      throw ApiError.badRequest('A valid job ID is required');
    }
    const result = await client.query(
      `SELECT * FROM energy_provider.jobs
        WHERE id = $1 AND assigned_partner_id = $2${lock ? ' FOR UPDATE' : ''}`,
      [jobId, partnerId],
    );
    const job = result.rows[0];
    if (!job) throw ApiError.notFound('Assigned job not found');
    return job;
  }

  async function requireCustomerJob(client, requestId, companyId, lock = false) {
    const result = await client.query(
      `SELECT request.id AS request_id, request.company_id,
              job.id AS job_id, job.reference_id, job.status AS job_status,
              job.assigned_partner_id, job.schedule_status, job.work_paused_at
         FROM service_requests request
         JOIN energy_provider.jobs job ON job.reference_id = request.request_number
        WHERE request.id = $1 AND request.company_id = $2${lock ? ' FOR UPDATE OF request, job' : ''}`,
      [requestId, companyId],
    );
    const job = result.rows[0];
    if (!job) throw ApiError.notFound('Service request was not found');
    return job;
  }

  async function getTimeline(jobId, client = pool) {
    const [proposalResult, daysResult, milestonesResult, eventResult] = await Promise.all([
      client.query(
        `SELECT id, revision, partner_id, start_date, estimated_hours, day_plan,
                milestones, status, decision_note, decided_at, created_at
           FROM energy_provider.job_schedule_proposals
          WHERE job_id = $1 ORDER BY revision DESC`,
        [jobId],
      ),
      client.query(
        `SELECT id, proposal_id, day_number, work_date, expected_hours, plan,
                status, started_at, completed_at
           FROM energy_provider.job_schedule_days
          WHERE job_id = $1 ORDER BY proposal_id DESC, day_number`,
        [jobId],
      ),
      client.query(
        `SELECT id, proposal_id, sequence, title, amount, due_date, status,
                completed_at, verified_at, verified_by
           FROM energy_provider.job_milestones
          WHERE job_id = $1 ORDER BY proposal_id DESC, sequence`,
        [jobId],
      ),
      client.query(
        `SELECT id, day_id, actor_type, actor_id, event_type, note, created_at
           FROM energy_provider.job_schedule_events
          WHERE job_id = $1 ORDER BY id DESC LIMIT 200`,
        [jobId],
      ),
    ]);
    return {
      proposals: proposalResult.rows.map((row) => ({
        ...row,
        dayPlan: parseJson(row.day_plan),
        milestones: parseJson(row.milestones),
      })),
      days: daysResult.rows,
      milestones: milestonesResult.rows,
      events: eventResult.rows,
    };
  }

  async function proposeSchedule(partner, jobId, input) {
    const partnerId = assertPartner(partner);
    const schedule = normalizeScheduleInput(input);
    const client = await pool.connect();
    try {
      await begin(client);
      const job = await requirePartnerJob(client, jobId, partnerId, true);
      if (!['accepted', 'in_progress'].includes(job.status)) {
        throw ApiError.conflict('A schedule can only be proposed for an accepted job');
      }
      const started = await client.query(
        `SELECT id FROM energy_provider.job_schedule_days
          WHERE job_id = $1 AND status IN ('in_progress', 'completed') LIMIT 1`,
        [jobId],
      );
      if (started.rows.length) {
        throw ApiError.conflict('A schedule cannot be replaced after work starts; contact Superadmin for a reasoned reschedule');
      }
      const revisionResult = await client.query(
        `SELECT COALESCE(MAX(revision), 0) + 1 AS revision
           FROM energy_provider.job_schedule_proposals WHERE job_id = $1`,
        [jobId],
      );
      const revision = Number(revisionResult.rows[0].revision);
      const inserted = await client.query(
        `INSERT INTO energy_provider.job_schedule_proposals
          (job_id, revision, partner_id, created_by_type, start_date, estimated_hours, day_plan, milestones, status, created_at)
         VALUES ($1, $2, $3, 'partner', $4, $5, $6::jsonb, $7::jsonb, 'pending_customer', NOW())
         RETURNING id, revision, status, created_at`,
        [
          jobId,
          revision,
          partnerId,
          schedule.days[0].date,
          schedule.totalHours,
          JSON.stringify(schedule.days),
          JSON.stringify(schedule.milestones),
        ],
      );
      await client.query(
        `INSERT INTO energy_provider.job_schedule_events
          (job_id, actor_type, actor_id, event_type, note, created_at)
         VALUES ($1, 'partner', $2, 'schedule_proposed', $3, NOW())`,
        [jobId, String(partnerId), String(input.reason || '').trim().slice(0, 1000)],
      );
      await client.query('COMMIT');
      return { ...inserted.rows[0], ...schedule };
    } catch (error) {
      await rollback(client);
      if (error.code === '23505') {
        throw ApiError.conflict('This schedule overlaps an existing partner booking');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function respondToProposal(customer, requestId, proposalId, decision, reason = '') {
    const companyId = assertCustomer(customer);
    if (!['approved', 'rejected'].includes(decision)) throw ApiError.badRequest('Choose approve or reject');
    const client = await pool.connect();
    try {
      await begin(client);
      const job = await requireCustomerJob(client, requestId, companyId, true);
      const proposalResult = await client.query(
        `SELECT * FROM energy_provider.job_schedule_proposals
          WHERE id = $1 AND job_id = $2 FOR UPDATE`,
        [proposalId, job.job_id],
      );
      const proposal = proposalResult.rows[0];
      if (!proposal || proposal.status !== 'pending_customer') {
        throw ApiError.conflict('This schedule proposal is no longer awaiting your decision');
      }
      if (decision === 'rejected' && String(reason || '').trim().length < 3) {
        throw ApiError.badRequest('Provide a short reason when requesting a schedule change');
      }
      if (decision === 'approved') {
        const started = await client.query(
          `SELECT id FROM energy_provider.job_schedule_days
            WHERE job_id = $1 AND status IN ('in_progress', 'completed') LIMIT 1`,
          [job.job_id],
        );
        const adminReschedule = proposal.created_by_type === 'superadmin';
        if (started.rows.length && !adminReschedule) {
          throw ApiError.conflict('A revised schedule after work starts must be handled by Superadmin with a recorded reason');
        }
        await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [proposal.partner_id]);
        const days = parseJson(proposal.day_plan);
        const dates = days.map((day) => day.date);
        if (adminReschedule && dates.some((date) => date < todayInIndia())) {
          throw ApiError.conflict('Superadmin reschedules must use today or a future work date');
        }
        const overlap = await client.query(
          `SELECT work_date FROM energy_provider.job_schedule_days
            WHERE partner_id = $1 AND job_id <> $2
              AND status IN ('planned', 'in_progress')
              AND work_date = ANY($3::text[])
            LIMIT 1`,
          [proposal.partner_id, job.job_id, dates],
        );
        if (overlap.rows.length) {
          throw ApiError.conflict(`Partner already has a booking on ${overlap.rows[0].work_date}`);
        }
        await client.query(
          `UPDATE energy_provider.job_schedule_days SET status = 'superseded'
            WHERE job_id = $1 AND status IN ('planned', 'blocked')`,
          [job.job_id],
        );
        if (!started.rows.length) {
          await client.query(
            `UPDATE energy_provider.job_milestones SET status = 'superseded'
              WHERE job_id = $1 AND status = 'awaiting_work'`,
            [job.job_id],
          );
        }
        for (const day of days) {
          await client.query(
            `INSERT INTO energy_provider.job_schedule_days
              (job_id, proposal_id, partner_id, day_number, work_date, expected_hours, plan, status, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'planned', NOW())`,
            [job.job_id, proposal.id, proposal.partner_id, day.dayNumber, day.date, day.hours, day.plan],
          );
        }
        const milestones = parseJson(proposal.milestones);
        for (const milestone of milestones) {
          await client.query(
            `INSERT INTO energy_provider.job_milestones
              (job_id, proposal_id, sequence, title, amount, due_date, status, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, 'awaiting_work', NOW())`,
            [job.job_id, proposal.id, milestone.sequence, milestone.title, milestone.amount, milestone.dueDate],
          );
        }
        await client.query(
          `UPDATE energy_provider.job_schedule_proposals
              SET status = 'superseded', decided_at = NOW()
            WHERE job_id = $1 AND id <> $2 AND status = 'approved'`,
          [job.job_id, proposal.id],
        );
        await client.query(
          `UPDATE energy_provider.jobs
              SET schedule_revision = $2, schedule_status = 'approved',
                  estimated_duration_hours = $3, scheduled_at = $4::date::text,
                  total_bill = $5, work_paused_at = NULL, pause_reason = NULL,
                  updated_at = NOW()
            WHERE id = $1`,
          [job.job_id, proposal.revision, proposal.estimated_hours, proposal.start_date,
            milestones.reduce((sum, milestone) => sum + Number(milestone.amount), 0)],
        );
      }
      await client.query(
        `UPDATE energy_provider.job_schedule_proposals
            SET status = $2, decision_note = $3, decided_at = NOW()
          WHERE id = $1`,
        [proposal.id, decision, String(reason || '').trim().slice(0, 1000) || null],
      );
      await client.query(
        `INSERT INTO energy_provider.job_schedule_events
          (job_id, actor_type, actor_id, event_type, note, created_at)
         VALUES ($1, 'customer', $2, $3, $4, NOW())`,
        [job.job_id, companyId, `schedule_${decision}`, String(reason || '').trim().slice(0, 1000)],
      );
      await client.query('COMMIT');
      return { proposalId: String(proposal.id), status: decision };
    } catch (error) {
      await rollback(client);
      if (error.code === '23505') {
        throw ApiError.conflict('The partner schedule was claimed by another approved booking. Ask for a new proposal.');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function partnerTimeline(partner, jobId) {
    const partnerId = assertPartner(partner);
    const job = await requirePartnerJob(pool, jobId, partnerId);
    return getTimeline(job.id);
  }

  async function customerTimeline(customer, requestId) {
    const companyId = assertCustomer(customer);
    const job = await requireCustomerJob(pool, requestId, companyId);
    return getTimeline(job.job_id);
  }

  async function recordDailyProgress(partner, jobId, dayId, input) {
    const partnerId = assertPartner(partner);
    if (!Number.isSafeInteger(Number(dayId)) || Number(dayId) <= 0) {
      throw ApiError.badRequest('A valid schedule day is required');
    }
    const status = String(input && input.status || '');
    const note = String(input && input.note || '').trim();
    if (!['in_progress', 'completed', 'blocked'].includes(status) || !note || note.length > 2000) {
      throw ApiError.badRequest('Provide a valid work status and a progress note of up to 2,000 characters');
    }
    const client = await pool.connect();
    try {
      await begin(client);
      const job = await requirePartnerJob(client, jobId, partnerId, true);
      const dayResult = await client.query(
        `SELECT * FROM energy_provider.job_schedule_days
          WHERE id = $1 AND job_id = $2 AND partner_id = $3 FOR UPDATE`,
        [dayId, jobId, partnerId],
      );
      const day = dayResult.rows[0];
      if (!day || !['planned', 'in_progress', 'blocked'].includes(day.status)) {
        throw ApiError.conflict('This work day is not active');
      }
      if (status === 'in_progress') {
        const unpaid = await client.query(
          `SELECT title FROM energy_provider.job_milestones
            WHERE job_id = $1 AND due_date <= $2
              AND status NOT IN ('paid', 'verified', 'payout_pending', 'paid_out')
            ORDER BY sequence LIMIT 1`,
          [jobId, day.work_date],
        );
        if (unpaid.rows.length) {
          throw ApiError.conflict(`Work is paused until milestone payment is received: ${unpaid.rows[0].title}`);
        }
      }
      await client.query(
        `UPDATE energy_provider.job_schedule_days
            SET status = $2,
                started_at = CASE WHEN $2 = 'in_progress' THEN COALESCE(started_at, NOW()) ELSE started_at END,
                completed_at = CASE WHEN $2 = 'completed' THEN NOW() ELSE completed_at END
          WHERE id = $1`,
        [day.id, status],
      );
      await client.query(
        `INSERT INTO energy_provider.job_schedule_events
          (job_id, day_id, actor_type, actor_id, event_type, note, created_at)
         VALUES ($1, $2, 'partner', $3, $4, $5, NOW())`,
        [jobId, day.id, String(partnerId), `day_${status}`, note],
      );
      if (status === 'blocked') {
        await client.query(
          `UPDATE energy_provider.jobs SET work_paused_at = NOW(), pause_reason = $2, updated_at = NOW()
            WHERE id = $1`,
          [jobId, note],
        );
      } else if (status === 'in_progress') {
        await client.query(
          `UPDATE energy_provider.jobs SET work_paused_at = NULL, pause_reason = NULL, updated_at = NOW()
            WHERE id = $1`,
          [jobId],
        );
      }
      await client.query('COMMIT');
      return { dayId: String(day.id), status, updatedAt: new Date().toISOString() };
    } catch (error) {
      await rollback(client);
      throw error;
    } finally {
      client.release();
    }
  }

  async function markMilestoneDue(partner, jobId, milestoneId, note) {
    const partnerId = assertPartner(partner);
    if (!Number.isSafeInteger(Number(milestoneId)) || Number(milestoneId) <= 0) {
      throw ApiError.badRequest('A valid milestone ID is required');
    }
    const text = String(note || '').trim();
    if (text.length < 3 || text.length > 1000) throw ApiError.badRequest('Explain what work this milestone covers');
    const client = await pool.connect();
    try {
      await begin(client);
      await requirePartnerJob(client, jobId, partnerId, true);
      const result = await client.query(
        `UPDATE energy_provider.job_milestones
            SET status = 'payment_due', completed_at = COALESCE(completed_at, NOW())
          WHERE id = $1 AND job_id = $2 AND status = 'awaiting_work'
          RETURNING id, title, amount, due_date, status`,
        [milestoneId, jobId],
      );
      if (!result.rows[0]) throw ApiError.conflict('Milestone is not available for a payment request');
      await client.query(
        `INSERT INTO energy_provider.job_schedule_events
          (job_id, actor_type, actor_id, event_type, note, created_at)
         VALUES ($1, 'partner', $2, 'milestone_payment_requested', $3, NOW())`,
        [jobId, String(partnerId), text],
      );
      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) {
      await rollback(client);
      throw error;
    } finally {
      client.release();
    }
  }

  async function proposeAdminReschedule(reference, input, actor) {
    const reason = String(input && input.reason || '').trim();
    if (reason.length < 3 || reason.length > 1000) {
      throw ApiError.badRequest('A reason between 3 and 1,000 characters is required for Superadmin rescheduling');
    }
    const schedule = normalizeScheduleInput({
      days: input.days,
      milestones: input.milestones,
      reason,
    });
    const client = await pool.connect();
    try {
      await begin(client);
      const jobResult = await client.query(
        `SELECT * FROM energy_provider.jobs
          WHERE id::text = $1 OR reference_id = $1
          ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        [String(reference)],
      );
      const job = jobResult.rows[0];
      if (!job || !job.assigned_partner_id) throw ApiError.notFound('Assigned service job not found');
      if (!['accepted', 'in_progress'].includes(job.status)) {
        throw ApiError.conflict('Only active assigned jobs can be rescheduled');
      }
      const revisionResult = await client.query(
        `SELECT COALESCE(MAX(revision), 0) + 1 AS revision
           FROM energy_provider.job_schedule_proposals WHERE job_id = $1`,
        [job.id],
      );
      const revision = Number(revisionResult.rows[0].revision);
      const inserted = await client.query(
        `INSERT INTO energy_provider.job_schedule_proposals
          (job_id, revision, partner_id, created_by_type, start_date, estimated_hours,
           day_plan, milestones, status, created_at)
         VALUES ($1, $2, $3, 'superadmin', $4, $5, $6::jsonb, $7::jsonb, 'pending_customer', NOW())
         RETURNING id, revision, status, created_at`,
        [
          job.id,
          revision,
          job.assigned_partner_id,
          schedule.days[0].date,
          schedule.totalHours,
          JSON.stringify(schedule.days),
          JSON.stringify(schedule.milestones),
        ],
      );
      await client.query(
        `INSERT INTO energy_provider.job_schedule_events
          (job_id, actor_type, actor_id, event_type, note, created_at)
         VALUES ($1, 'superadmin', $2, 'schedule_reschedule_proposed', $3, NOW())`,
        [job.id, String(actor && actor.id || ''), reason],
      );
      await client.query('COMMIT');
      return { ...inserted.rows[0], ...schedule, reason };
    } catch (error) {
      await rollback(client);
      throw error;
    } finally {
      client.release();
    }
  }

  return {
    proposeSchedule,
    respondToProposal,
    partnerTimeline,
    customerTimeline,
    recordDailyProgress,
    markMilestoneDue,
    proposeAdminReschedule,
    getTimeline,
  };
}

const service = createJobMilestoneService();
module.exports = Object.assign(service, {
  createJobMilestoneService,
  normalizeScheduleInput,
  isValidDate,
});
