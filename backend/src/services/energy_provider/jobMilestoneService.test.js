const assert = require('node:assert/strict');
const test = require('node:test');
const {
  createJobMilestoneService,
  normalizeScheduleInput,
} = require('./jobMilestoneService');

test('schedule proposals require valid ordered work days and milestone dates', () => {
  const schedule = normalizeScheduleInput({
    days: [
      { date: '2026-12-03', hours: 6, plan: 'Install equipment' },
      { date: '2026-12-04', hours: 4, plan: 'Commission system' },
    ],
    milestones: [
      { title: 'Installation', amount: 1000, dueDate: '2026-12-03' },
      { title: 'Commissioning', amount: 500, dueDate: '2026-12-04' },
    ],
  });
  assert.equal(schedule.totalHours, 10);
  assert.equal(schedule.totalAmount, 1500);
  assert.throws(
    () => normalizeScheduleInput({
      days: [{ date: '2026-02-30', hours: 6, plan: 'Invalid day' }],
      milestones: [{ title: 'Work', amount: 100, dueDate: '2026-02-30' }],
    }),
    (error) => error.status === 400,
  );
});

test('scheduled work cannot start while a due milestone remains unpaid', async () => {
  const statements = [];
  let released = false;
  const client = {
    async query(sql) {
      const statement = sql.replace(/\s+/g, ' ').trim();
      statements.push(statement);
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(statement)) return { rows: [] };
      if (statement.startsWith('SELECT * FROM energy_provider.jobs')) {
        return { rows: [{ id: 22, assigned_partner_id: 4 }] };
      }
      if (statement.startsWith('SELECT * FROM energy_provider.job_schedule_days')) {
        return { rows: [{ id: 29, status: 'planned', work_date: '2026-12-03' }] };
      }
      if (statement.startsWith('SELECT title FROM energy_provider.job_milestones')) {
        return { rows: [{ title: 'Installation milestone' }] };
      }
      throw new Error(`Unexpected SQL in schedule test: ${statement}`);
    },
    release() { released = true; },
  };
  const service = createJobMilestoneService({ connect: async () => client });

  await assert.rejects(
    service.recordDailyProgress(
      { id: 4 },
      22,
      29,
      { status: 'in_progress', note: 'Starting installation' },
    ),
    /Work is paused until milestone payment is received/,
  );
  assert.equal(statements.includes('ROLLBACK'), true);
  assert.equal(statements.includes('COMMIT'), false);
  assert.equal(statements.some((statement) => statement.startsWith('UPDATE energy_provider.job_schedule_days')), false);
  assert.equal(released, true);
});
