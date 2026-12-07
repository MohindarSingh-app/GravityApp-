export interface OpenJobSummary {
  id: string | number;
  status?: string;
}

export interface ServiceOfferSummary {
  jobType?: string;
  offerState?: 'offered' | 'waiting';
  offerExpiresAt?: string | null;
}

export function firstNewOpenJob<T extends OpenJobSummary>(
  jobs: T[],
  previousOpenIds: Set<string>,
): T | null {
  return jobs.find((job) => job.status === 'open' && !previousOpenIds.has(String(job.id))) || null;
}

export function serviceOfferSecondsRemaining(offerExpiresAt: string | null | undefined, now = Date.now()): number | null {
  if (!offerExpiresAt) return null;
  const expiresAt = Date.parse(offerExpiresAt);
  if (!Number.isFinite(expiresAt)) return null;
  return Math.max(0, Math.ceil((expiresAt - now) / 1000));
}

export function canAcceptJob(job: ServiceOfferSummary, now = Date.now()): boolean {
  if (job.jobType !== 'service') return true;
  if (job.offerState !== 'offered') return false;
  const secondsRemaining = serviceOfferSecondsRemaining(job.offerExpiresAt, now);
  return secondsRemaining === null || secondsRemaining > 0;
}
