import { describe, expect, it } from '@jest/globals';
import { canAcceptJob, firstNewOpenJob, serviceOfferSecondsRemaining } from '../jobFeed';

describe('firstNewOpenJob', () => {
  it('finds an open request that arrived since the previous feed refresh', () => {
    const jobs = [
      { id: 1, status: 'open' },
      { id: 2, status: 'open' },
    ];

    expect(firstNewOpenJob(jobs, new Set(['1']))).toEqual(jobs[1]);
  });

  describe('service offer availability', () => {
    const now = Date.parse('2026-12-07T06:00:00.000Z');

    it('uses the server offer deadline and stops accepting after expiry', () => {
      const offer = {
        jobType: 'service',
        offerState: 'offered' as const,
        offerExpiresAt: '2026-12-07T06:00:20.000Z',
      };

      expect(serviceOfferSecondsRemaining(offer.offerExpiresAt, now)).toBe(20);
      expect(canAcceptJob(offer, now)).toBe(true);
      expect(canAcceptJob(offer, now + 20_000)).toBe(false);
    });

    it('does not allow queued service jobs to be accepted but keeps other job types compatible', () => {
      expect(canAcceptJob({ jobType: 'service', offerState: 'waiting' }, now)).toBe(false);
      expect(canAcceptJob({ jobType: 'repair' }, now)).toBe(true);
      expect(canAcceptJob({ jobType: 'service', offerState: 'offered' }, now)).toBe(true);
    });
  });

  it('ignores existing and non-open jobs', () => {
    expect(firstNewOpenJob([
      { id: 1, status: 'open' },
      { id: 2, status: 'accepted' },
    ], new Set(['1']))).toBeNull();
  });
});
