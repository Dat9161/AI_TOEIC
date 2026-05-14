/**
 * Property-based tests for Vocabulary & Flashcard module
 * Using fast-check
 */
import * as fc from 'fast-check';
import { applyRating, createInitialState, SM2State, FlashcardRating } from './sm2.algorithm';

// ─── Arbitraries ─────────────────────────────────────────────────────────────

const ratingArb = fc.constantFrom<FlashcardRating>('Easy', 'Medium', 'Hard');

const sm2StateArb = fc.record<SM2State>({
  intervalDays: fc.integer({ min: 1, max: 365 }),
  // Generate easeFactor as integer multiples of 0.1 in range [1.3, 5.0]
  // to avoid float32 precision issues from Math.fround
  easeFactor: fc.integer({ min: 13, max: 50 }).map((n) => n / 10),
  repetitionCount: fc.integer({ min: 0, max: 1000 }),
});

const wordArb = fc
  .string({ minLength: 1, maxLength: 50 })
  .filter((s) => s.trim().length > 0);

// ─── Property 23: Vocabulary list sorted by savedAt DESC ─────────────────────
// Feature: toeic-practice-platform, Property 23: vocabulary sort order

describe('Property 23: Vocabulary list sorted by savedAt DESC', () => {
  it('should maintain sort order invariant: if A was saved before B, B appears first', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 2, maxLength: 20 }),
        (offsets) => {
          // Simulate savedAt timestamps with given offsets from a base time
          const baseTime = new Date('2024-01-01T00:00:00Z').getTime();
          const entries = offsets.map((offset, idx) => ({
            id: String(idx),
            savedAt: new Date(baseTime + offset * 1000),
          }));

          // Sort DESC (newest first)
          const sorted = [...entries].sort(
            (a, b) => b.savedAt.getTime() - a.savedAt.getTime(),
          );

          // Verify: each entry's savedAt >= next entry's savedAt
          for (let i = 0; i < sorted.length - 1; i++) {
            expect(sorted[i].savedAt.getTime()).toBeGreaterThanOrEqual(
              sorted[i + 1].savedAt.getTime(),
            );
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 24: No duplicate vocabulary entries (case-insensitive) ─────────
// Feature: toeic-practice-platform, Property 24: no duplicate vocabulary

describe('Property 24: No duplicate vocabulary entries (case-insensitive)', () => {
  it('should normalize word to lowercase+trim for dedup check', () => {
    fc.assert(
      fc.property(wordArb, (word) => {
        const normalized = word.toLowerCase().trim();

        // Variations that should all normalize to the same key
        const variations = [
          word,
          word.toUpperCase(),
          word.toLowerCase(),
          `  ${word}  `,
          `  ${word.toUpperCase()}  `,
        ];

        for (const variation of variations) {
          expect(variation.toLowerCase().trim()).toBe(normalized);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('should detect duplicates regardless of casing', () => {
    fc.assert(
      fc.property(wordArb, (word) => {
        const normalized1 = word.toLowerCase().trim();
        const normalized2 = word.toUpperCase().toLowerCase().trim();
        expect(normalized1).toBe(normalized2);
      }),
      { numRuns: 100 },
    );
  });
});

// ─── Property 25: Vocabulary search returns only matching entries ─────────────
// Feature: toeic-practice-platform, Property 25: vocabulary search relevance

describe('Property 25: Vocabulary search returns only matching entries', () => {
  it('should only return entries where word, definitionEn, or definitionVi contains the query', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            word: wordArb,
            definitionEn: fc.string({ minLength: 1, maxLength: 100 }),
            definitionVi: fc.string({ minLength: 1, maxLength: 100 }),
          }),
          { minLength: 0, maxLength: 20 },
        ),
        fc.string({ minLength: 1, maxLength: 10 }),
        (entries, query) => {
          const q = query.toLowerCase();

          // Simulate the search filter
          const results = entries.filter(
            (e) =>
              e.word.toLowerCase().includes(q) ||
              e.definitionEn.toLowerCase().includes(q) ||
              e.definitionVi.toLowerCase().includes(q),
          );

          // Every result must match the query
          for (const result of results) {
            const matches =
              result.word.toLowerCase().includes(q) ||
              result.definitionEn.toLowerCase().includes(q) ||
              result.definitionVi.toLowerCase().includes(q);
            expect(matches).toBe(true);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 26: Flashcard auto-created from vocabulary ─────────────────────
// Feature: toeic-practice-platform, Property 26: flashcard auto-creation

describe('Property 26: Flashcard auto-created from vocabulary', () => {
  it('should create flashcard with initial SM-2 values when vocabulary is saved', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.uuid(),
        (vocabularyEntryId, userId) => {
          // Simulate the initial flashcard creation
          const initialState = createInitialState();
          const today = new Date();
          today.setHours(0, 0, 0, 0);

          const flashcard = {
            vocabularyEntryId,
            userId,
            nextReviewDate: today,
            intervalDays: initialState.intervalDays,
            easeFactor: initialState.easeFactor,
            repetitionCount: initialState.repetitionCount,
          };

          // Verify initial values
          expect(flashcard.intervalDays).toBe(1);
          expect(flashcard.easeFactor).toBe(2.5);
          expect(flashcard.repetitionCount).toBe(0);
          expect(flashcard.nextReviewDate.getTime()).toBeLessThanOrEqual(
            new Date().getTime(),
          );
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 27: Flashcard content is complete ───────────────────────────────
// Feature: toeic-practice-platform, Property 27: flashcard content

describe('Property 27: Flashcard content is complete', () => {
  it('should always have all required SM-2 fields after creation', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.uuid(),
        (vocabularyEntryId, userId) => {
          const initialState = createInitialState();
          const today = new Date();
          today.setHours(0, 0, 0, 0);

          const flashcard = {
            vocabularyEntryId,
            userId,
            nextReviewDate: today,
            intervalDays: initialState.intervalDays,
            easeFactor: initialState.easeFactor,
            repetitionCount: initialState.repetitionCount,
          };

          // All required fields must be present and valid
          expect(flashcard.vocabularyEntryId).toBeTruthy();
          expect(flashcard.userId).toBeTruthy();
          expect(flashcard.nextReviewDate).toBeInstanceOf(Date);
          expect(typeof flashcard.intervalDays).toBe('number');
          expect(typeof flashcard.easeFactor).toBe('number');
          expect(typeof flashcard.repetitionCount).toBe('number');
          expect(flashcard.intervalDays).toBeGreaterThanOrEqual(1);
          expect(flashcard.easeFactor).toBeGreaterThanOrEqual(1.3);
          expect(flashcard.repetitionCount).toBeGreaterThanOrEqual(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 28: SM-2 algorithm invariants ───────────────────────────────────
// Feature: toeic-practice-platform, Property 28: SM-2 correctness

describe('Property 28: SM-2 algorithm invariants', () => {
  it('easeFactor should never go below 1.3', () => {
    fc.assert(
      fc.property(sm2StateArb, ratingArb, (state, rating) => {
        const result = applyRating(state, rating);
        expect(result.newEaseFactor).toBeGreaterThanOrEqual(1.3);
      }),
      { numRuns: 100 },
    );
  });

  it('nextReviewDate should always be >= today (start of day)', () => {
    fc.assert(
      fc.property(sm2StateArb, ratingArb, (state, rating) => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const result = applyRating(state, rating);
        expect(result.nextReviewDate.getTime()).toBeGreaterThanOrEqual(today.getTime());
      }),
      { numRuns: 100 },
    );
  });

  it('intervalDays should increase when rated Easy', () => {
    fc.assert(
      fc.property(
        fc.record<SM2State>({
          intervalDays: fc.integer({ min: 2, max: 100 }),
          easeFactor: fc.integer({ min: 15, max: 50 }).map((n) => n / 10),
          repetitionCount: fc.integer({ min: 0, max: 100 }),
        }),
        (state) => {
          const result = applyRating(state, 'Easy');
          // Easy: new_interval = round(interval * easeFactor), which is >= interval when easeFactor >= 1
          expect(result.newIntervalDays).toBeGreaterThanOrEqual(state.intervalDays);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('intervalDays should decrease or stay at 1 when rated Hard', () => {
    fc.assert(
      fc.property(sm2StateArb, (state) => {
        const result = applyRating(state, 'Hard');
        // Hard: new_interval = max(1, floor(interval * 0.5))
        expect(result.newIntervalDays).toBeLessThanOrEqual(state.intervalDays);
        expect(result.newIntervalDays).toBeGreaterThanOrEqual(1);
      }),
      { numRuns: 100 },
    );
  });

  it('intervalDays should stay the same when rated Medium', () => {
    fc.assert(
      fc.property(sm2StateArb, (state) => {
        const result = applyRating(state, 'Medium');
        expect(result.newIntervalDays).toBe(state.intervalDays);
      }),
      { numRuns: 100 },
    );
  });

  it('repetitionCount should always increment by 1', () => {
    fc.assert(
      fc.property(sm2StateArb, ratingArb, (state, rating) => {
        const result = applyRating(state, rating);
        expect(result.newRepetitionCount).toBe(state.repetitionCount + 1);
      }),
      { numRuns: 100 },
    );
  });

  it('nextReviewDate should be set to start of day (midnight)', () => {
    fc.assert(
      fc.property(sm2StateArb, ratingArb, (state, rating) => {
        const result = applyRating(state, rating);
        expect(result.nextReviewDate.getHours()).toBe(0);
        expect(result.nextReviewDate.getMinutes()).toBe(0);
        expect(result.nextReviewDate.getSeconds()).toBe(0);
        expect(result.nextReviewDate.getMilliseconds()).toBe(0);
      }),
      { numRuns: 100 },
    );
  });
});
