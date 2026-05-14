import { applyRating, createInitialState, SM2State } from './sm2.algorithm';

describe('SM-2 Algorithm', () => {
  // ─── createInitialState ───────────────────────────────────────────────────────

  describe('createInitialState', () => {
    it('should return interval=1, easeFactor=2.5, repetitionCount=0', () => {
      const state = createInitialState();
      expect(state.intervalDays).toBe(1);
      expect(state.easeFactor).toBe(2.5);
      expect(state.repetitionCount).toBe(0);
    });
  });

  // ─── Easy rating ─────────────────────────────────────────────────────────────

  describe('Easy rating', () => {
    it('should increase interval by multiplying with easeFactor', () => {
      const state: SM2State = { intervalDays: 4, easeFactor: 2.5, repetitionCount: 2 };
      const result = applyRating(state, 'Easy');
      expect(result.newIntervalDays).toBe(Math.round(4 * 2.5)); // 10
    });

    it('should increase easeFactor by 0.1', () => {
      const state: SM2State = { intervalDays: 4, easeFactor: 2.5, repetitionCount: 2 };
      const result = applyRating(state, 'Easy');
      expect(result.newEaseFactor).toBeCloseTo(2.6);
    });

    it('should increment repetitionCount by 1', () => {
      const state: SM2State = { intervalDays: 4, easeFactor: 2.5, repetitionCount: 2 };
      const result = applyRating(state, 'Easy');
      expect(result.newRepetitionCount).toBe(3);
    });

    it('should cap easeFactor at 5.0', () => {
      const state: SM2State = { intervalDays: 4, easeFactor: 4.95, repetitionCount: 10 };
      const result = applyRating(state, 'Easy');
      expect(result.newEaseFactor).toBe(5.0);
    });
  });

  // ─── Medium rating ────────────────────────────────────────────────────────────

  describe('Medium rating', () => {
    it('should keep interval unchanged', () => {
      const state: SM2State = { intervalDays: 7, easeFactor: 2.5, repetitionCount: 3 };
      const result = applyRating(state, 'Medium');
      expect(result.newIntervalDays).toBe(7);
    });

    it('should keep easeFactor unchanged', () => {
      const state: SM2State = { intervalDays: 7, easeFactor: 2.5, repetitionCount: 3 };
      const result = applyRating(state, 'Medium');
      expect(result.newEaseFactor).toBe(2.5);
    });

    it('should increment repetitionCount by 1', () => {
      const state: SM2State = { intervalDays: 7, easeFactor: 2.5, repetitionCount: 3 };
      const result = applyRating(state, 'Medium');
      expect(result.newRepetitionCount).toBe(4);
    });
  });

  // ─── Hard rating ─────────────────────────────────────────────────────────────

  describe('Hard rating', () => {
    it('should halve the interval (floor)', () => {
      const state: SM2State = { intervalDays: 10, easeFactor: 2.5, repetitionCount: 5 };
      const result = applyRating(state, 'Hard');
      expect(result.newIntervalDays).toBe(Math.floor(10 * 0.5)); // 5
    });

    it('should decrease easeFactor by 0.2', () => {
      const state: SM2State = { intervalDays: 10, easeFactor: 2.5, repetitionCount: 5 };
      const result = applyRating(state, 'Hard');
      expect(result.newEaseFactor).toBeCloseTo(2.3);
    });

    it('should not let interval go below 1', () => {
      const state: SM2State = { intervalDays: 1, easeFactor: 2.5, repetitionCount: 0 };
      const result = applyRating(state, 'Hard');
      expect(result.newIntervalDays).toBe(1);
    });

    it('should increment repetitionCount by 1', () => {
      const state: SM2State = { intervalDays: 10, easeFactor: 2.5, repetitionCount: 5 };
      const result = applyRating(state, 'Hard');
      expect(result.newRepetitionCount).toBe(6);
    });
  });

  // ─── easeFactor floor ─────────────────────────────────────────────────────────

  describe('easeFactor floor', () => {
    it('should never go below 1.3 after Hard rating', () => {
      const state: SM2State = { intervalDays: 5, easeFactor: 1.4, repetitionCount: 10 };
      const result = applyRating(state, 'Hard');
      expect(result.newEaseFactor).toBeCloseTo(1.3);
    });

    it('should stay at 1.3 when already at minimum and rated Hard', () => {
      const state: SM2State = { intervalDays: 5, easeFactor: 1.3, repetitionCount: 10 };
      const result = applyRating(state, 'Hard');
      expect(result.newEaseFactor).toBeCloseTo(1.3);
    });
  });

  // ─── nextReviewDate ───────────────────────────────────────────────────────────

  describe('nextReviewDate', () => {
    it('should always be >= today (start of day)', () => {
      const state: SM2State = { intervalDays: 1, easeFactor: 2.5, repetitionCount: 0 };
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const result = applyRating(state, 'Easy');
      expect(result.nextReviewDate.getTime()).toBeGreaterThanOrEqual(today.getTime());
    });

    it('should be set to start of day (midnight)', () => {
      const state: SM2State = { intervalDays: 3, easeFactor: 2.5, repetitionCount: 1 };
      const result = applyRating(state, 'Medium');
      expect(result.nextReviewDate.getHours()).toBe(0);
      expect(result.nextReviewDate.getMinutes()).toBe(0);
      expect(result.nextReviewDate.getSeconds()).toBe(0);
      expect(result.nextReviewDate.getMilliseconds()).toBe(0);
    });

    it('should be intervalDays days from today for Easy', () => {
      const state: SM2State = { intervalDays: 5, easeFactor: 2.0, repetitionCount: 3 };
      const result = applyRating(state, 'Easy');
      const expectedInterval = Math.round(5 * 2.0); // 10

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const expectedDate = new Date(today);
      expectedDate.setDate(expectedDate.getDate() + expectedInterval);

      expect(result.nextReviewDate.getTime()).toBe(expectedDate.getTime());
    });
  });
});
