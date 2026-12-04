export interface OpenJobSummary {
  id: string | number;
  status?: string;
}

export function firstNewOpenJob<T extends OpenJobSummary>(
  jobs: T[],
  previousOpenIds: Set<string>,
): T | null {
  return jobs.find((job) => job.status === 'open' && !previousOpenIds.has(String(job.id))) || null;
}
