import { describe, expect, it } from 'vitest';
import { describeQueued, replayOutcome } from '@/lib/sync/offline-replay';

describe('replaying changes saved offline', () => {
  it('drops refused changes for staff to see, retries only what may still work', () => {
    expect(replayOutcome(200)).toBe('done');
    expect(replayOutcome(409)).toBe('rejected'); // slot taken meanwhile: used to vanish silently
    expect(replayOutcome(400)).toBe('rejected'); // used to be retried forever
    expect(replayOutcome(403)).toBe('rejected');
    expect(replayOutcome(429)).toBe('retry');
    expect(replayOutcome(503)).toBe('retry');
    expect(replayOutcome(null)).toBe('retry');
  });

  it('says what the change was', () => {
    expect(describeQueued({ action: 'register_and_book', payload: { fullName: 'Ali', appointmentDate: '2026-12-10', scheduledTime: '16:30' } })).toEqual([
      'حجز Ali (2026-12-10 16:30)',
      'Booking for Ali (2026-12-10 16:30)',
    ]);
    expect(describeQueued({ action: 'something_else' })[1]).toBe('A change saved offline');
  });
});
