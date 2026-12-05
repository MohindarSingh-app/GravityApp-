import { describe, expect, it } from '@jest/globals';
import { firstNewOpenJob } from '../jobFeed';

describe('firstNewOpenJob', () => {
  it('finds an open request that arrived since the previous feed refresh', () => {
    const jobs = [
      { id: 1, status: 'open' },
      { id: 2, status: 'open' },
    ];

    expect(firstNewOpenJob(jobs, new Set(['1']))).toEqual(jobs[1]);
  });

  it('ignores existing and non-open jobs', () => {
    expect(firstNewOpenJob([
      { id: 1, status: 'open' },
      { id: 2, status: 'accepted' },
    ], new Set(['1']))).toBeNull();
  });
});
