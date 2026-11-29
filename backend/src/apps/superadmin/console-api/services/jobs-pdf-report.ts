import Kit from 'pdfkit';
import type { CompanyProfile } from '../domain/models.js';

interface JobRecord {
  reference?: string;
  job_reference?: string;
  jobId?: string;
  id?: string;
  title?: string;
  description?: string;
  category?: string;
  status?: string;
  priority?: string;
  customer?: string;
  customerName?: string;
  clientName?: string;
  site?: string;
  siteName?: string;
  partner?: string;
  partnerName?: string;
  benchPartnerName?: string;
  amount?: number | null;
  cost?: number | null;
  value?: number | null;
  createdAt?: string;
  scheduledAt?: string;
  completedAt?: string;
  updatedAt?: string;
}

export interface JobsPdfReportInput {
  company: CompanyProfile;
  jobs: JobRecord[];
  generatedAt: Date;
}

const RUPEE = '\u20B9'; // Indian Rupee sign

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function money(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  return `${RUPEE}${Number(value).toLocaleString('en-IN')}`;
}

function dateLabel(value: string | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
}

function field(...candidates: Array<unknown>): string {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    if (typeof candidate === 'number') return String(candidate);
  }
  return '-';
}

function extractJobs(payload: unknown): JobRecord[] {
  if (Array.isArray(payload)) return payload as JobRecord[];
  if (payload && typeof payload === 'object') {
    const container = payload as Record<string, unknown>;
    for (const key of ['jobs', 'items', 'records', 'data', 'rows']) {
      if (Array.isArray(container[key])) return container[key] as JobRecord[];
    }
  }
  return [];
}

export function buildJobsPdfReportHtml({ company, jobs, generatedAt }: JobsPdfReportInput): string {
  const rows = extractJobs(jobs);
  const totals = rows.reduce<{ count: number; completed: number; value: number }>(
    (accumulator, job) => {
      const amount = Number(job.amount ?? job.cost ?? job.value ?? 0);
      if (!Number.isNaN(amount)) accumulator.value += amount;
      if (String(job.status ?? '').toLowerCase().includes('complet')) accumulator.completed += 1;
      accumulator.count += 1;
      return accumulator;
    },
    { count: 0, completed: 0, value: 0 },
  );

  const addressLines = [
    company.companyName,
    company.phone,
    company.email,
    company.gstin ? `GSTIN: ${company.gstin}` : '',
  ].filter(Boolean);

  const logoBlock = `
    <div class="logo-box" aria-hidden="true">${escapeHtml((company.companyName || 'EH').slice(0, 2).toUpperCase())}</div>
  `;

  const bodyRows = rows.map((job, index) => `
    <tr>
      <td class="num">${index + 1}</td>
      <td class="mono">${escapeHtml(field(job.reference, job.job_reference, job.jobId, job.id))}</td>
      <td>${escapeHtml(field(job.title, job.description, job.category))}</td>
      <td>${escapeHtml(field(job.customer, job.customerName, job.clientName))}</td>
      <td>${escapeHtml(field(job.site, job.siteName))}</td>
      <td>${escapeHtml(field(job.partner, job.partnerName, job.benchPartnerName))}</td>
      <td>${escapeHtml(field(job.status, job.priority))}</td>
      <td class="num">${money(Number(job.amount ?? job.cost ?? job.value ?? null) || null)}</td>
      <td>${dateLabel(job.createdAt ?? job.scheduledAt)}</td>
      <td>${dateLabel(job.completedAt ?? job.updatedAt)}</td>
    </tr>
  `).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Jobs Report - ${escapeHtml(company.companyName || 'Energy Hub')}</title>
<style>
  @page { size: A4 landscape; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #16233a; margin: 0; font-size: 11px; }
  .report-header {
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding: 14px 16px; border-radius: 10px;
    background: linear-gradient(120deg, #10254d, #1d4ed8 130%);
    color: #fff;
  }
  .brand { display: flex; align-items: center; gap: 12px; }
  .logo-box {
    width: 46px; height: 46px; flex: 0 0 auto;
    display: grid; place-items: center;
    border-radius: 10px; background: #fff; color: #1d4ed8;
    font-weight: 800; font-size: 18px; letter-spacing: .02em;
  }
  .brand h1 { margin: 0; font-size: 17px; letter-spacing: -.01em; }
  .brand p { margin: 2px 0 0; font-size: 10px; opacity: .82; }
  .company-block { text-align: right; font-size: 10px; line-height: 1.55; }
  .company-block strong { display: block; font-size: 12px; margin-bottom: 2px; }
  .report-meta {
    display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    margin: 14px 2px 10px; padding: 10px 12px;
    border: 1px solid #dbe3ef; border-radius: 8px; background: #f6f8fc;
    font-size: 10.5px;
  }
  .report-meta div { line-height: 1.6; }
  .summary { display: flex; gap: 10px; margin: 0 2px 12px; }
  .summary .card {
    flex: 1; padding: 10px 12px; border: 1px solid #dbe3ef; border-radius: 8px; background: #fff;
  }
  .summary .card span { display: block; color: #5b6b85; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; }
  .summary .card strong { display: block; margin-top: 3px; font-size: 16px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 6px 7px; border-bottom: 1px solid #e4e9f2; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
  thead th {
    background: #10254d; color: #fff; font-size: 9px; text-transform: uppercase; letter-spacing: .05em;
    border-bottom: 0;
  }
  tbody tr:nth-child(even) { background: #f8fafd; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  td.mono { font-family: Consolas, monospace; font-size: 10px; }
  .report-footer { margin-top: 16px; padding-top: 8px; border-top: 1px solid #dbe3ef; color: #5b6b85; font-size: 9px; display: flex; justify-content: space-between; gap: 12px; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .no-print { display: none; }
  }
</style>
</head>
<body>
  <header class="report-header">
    <div class="brand">
      ${logoBlock}
      <div>
        <h1>Jobs Report</h1>
        <p>Operational performance &middot; generated ${escapeHtml(generatedAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }))} IST</p>
      </div>
    </div>
    <div class="company-block">
      <strong>${escapeHtml(company.companyName || 'Energy Hub')}</strong>
      ${addressLines.map((line) => `<div>${escapeHtml(line)}</div>`).join('')}
    </div>
  </header>

  <div class="report-meta">
    <div>
      <strong>Report period</strong><br />
      All recorded jobs in the operations database.
    </div>
    <div style="text-align:right">
      <strong>Generated by</strong><br />
      Superadmin Console
    </div>
  </div>

  <div class="summary">
    <div class="card"><span>Total jobs</span><strong>${totals.count}</strong></div>
    <div class="card"><span>Completed</span><strong>${totals.completed}</strong></div>
    <div class="card"><span>Recorded value</span><strong>${money(totals.value)}</strong></div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="num">#</th>
        <th>Reference</th>
        <th>Job</th>
        <th>Customer</th>
        <th>Site</th>
        <th>Partner</th>
        <th>Status</th>
        <th class="num">Value</th>
        <th>Created</th>
        <th>Completed</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows || `<tr><td colspan="10" style="text-align:center;padding:24px;color:#5b6b85">No job records available.</td></tr>`}
    </tbody>
  </table>

  <footer class="report-footer">
    <span>${escapeHtml(company.companyName || 'Energy Hub')}${company.gstin ? ` &middot; GSTIN ${escapeHtml(company.gstin)}` : ''}</span>
    <span>Confidential &middot; internal use only</span>
  </footer>
</body>
</html>`;
}
