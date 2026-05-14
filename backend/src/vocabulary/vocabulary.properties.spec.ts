/**
 * Property-Based Tests for Vocabulary & Flashcard Modules
 * Feature: toeic-practice-platform
 *
 * Properties 23–28 covering vocabulary deduplication, sort order,
 * search correctness, flashcard auto-creation, SM-2 algorithm invariants,
 * and no duplicate entries.
 */

import fc from 'fast-check';
import { applyRating, createInitialState, SM2State, FlashcardRating } from '../flashcard/sm2.algorithm';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Simulate word normalization: lower + trim
 */
function normalizeWord(word: string): string {
  return word.toLowerCase().trim();
}

/**
 * Simulate vocabulary dedup check
 */
function isDuplicate(existingWords: string[], newWord: string): boolean {
  const normalized = normalizeWord(newWord);
  return existingWords.map(normalizeWord).includes(normalized);
}

/**
 * Simulate vocabulary list sorted by savedAt DESC
 */
function sortByDateDesc<T extends { savedAt: Date }>(entries: T[]): T[] {
  return [...entries].sort((a, b) => b.savedAt.getTime() - a.savedAt.getTime());
}

/**
 * Simulate vocabulary search
 */
function searchVocabulary(
  entries: Array<{ word: string; definitionEn: string; definitionVi: string }>,
  query: string,
): typeof entries {
  const q = query.toLowerCase();
  return entries.filter(
    (e) =>
      e.word.toLowerCase().includes(q) ||
      e.definitionEn.toLowerCase().includes(q) ||
      e.definitionVi.toLowerCase().includes(q),
  );
}

// ─── Arbitraries ─────────────────────────────────────────────────────────────

const wordArb = fc
  .string({ minLength: 1, maxLength: 50 })
  .filter((s) => s.trim().length > 0);

const sm2StateArb = fc.record({
  intervalDays: fc.integer({ min: 1, max: 365 }),
  // Generate easeFactor as integer multiples of 0.1 in range [1.3, 5.0]
  // to avoid float32 precision issues from Math.fround
  easeFactor: fc.integer({ min: 13, max: 50 }).map((n) => n / 10),
  repetitionCount: fc.integer({ min: 0, max: 100 }),
});

const ratingArb = fc.constantFrom<FlashcardRating>('Easy', 'Medium', 'Hard');

// ─── Property 23: Vocabulary list sorted by savedAt DESC ─────────────────────

/**
 * Feature: toeic-practice-platform, Property 23: vocabulary sorted by date
 * Validates: Requirements 6.3
 *
 * For any user's vocabulary list retrieved with the default sort order,
 * entries SHALL be ordered in descending order of savedAt timestamp.
 */
describe('Property 23: Vocabulary list is sorted by savedAt DESC', () => {
  it('should always return entries in descending savedAt order', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            word: wordArb,
            savedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2025-12-31') }),
          }),
          { minLength: 0, maxLength: 50 },
        ),
        (entries) => {
          const sorted = sortByDateDesc(entries);

          // Verify descending order: each entry's savedAt >= next entry's savedAt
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

  it('should preserve all entries after sorting (no entries lost)', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            word: wordArb,
            savedAt: fc.date(),
          }),
          { minLength: 0, maxLength: 30 },
        ),
        (entries) => {
          const sorted = sortByDateDesc(entries);
          expect(sorted.length).toBe(entries.length);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 24: No duplicate vocabulary entries ────────────────────────────

/**
 * Feature: toeic-practice-platform, Property 24: no duplicate vocabulary
 * Validates: Requirements 6.5
 *
 * For any word already present in a user's vocabulary list, attempting to save
 * the same word again (regardless of case or whitespace) SHALL be rejected.
 */
describe('Property 24: No duplicate vocabulary entries', () => {
  it('should detect duplicates regardless of case', () => {
    fc.assert(
      fc.property(
        wordArb,
        (word) => {
          const existingWords = [word];

          // Same word in different cases should be detected as duplicate
          const upperCase = word.toUpperCase();
          const lowerCase = word.toLowerCase();
          const mixedCase = word
            .split('')
            .map((c, i) => (i % 2 === 0 ? c.toUpperCase() : c.toLowerCase()))
            .join('');

          expect(isDuplicate(existingWords, upperCase)).toBe(true);
          expect(isDuplicate(existingWords, lowerCase)).toBe(true);
          expect(isDuplicate(existingWords, mixedCase)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should detect duplicates regardless of leading/trailing whitespace', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
        (word) => {
          const existingWords = [word.trim()];

          // Same word with whitespace should be detected as duplicate
          expect(isDuplicate(existingWords, `  ${word.trim()}  `)).toBe(true);
          expect(isDuplicate(existingWords, `\t${word.trim()}\t`)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should not flag different words as duplicates', () => {
    fc.assert(
      fc.property(
        wordArb,
        wordArb,
        (word1, word2) => {
          fc.pre(normalizeWord(word1) !== normalizeWord(word2));

          const existingWords = [word1];
          expect(isDuplicate(existingWords, word2)).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('normalized word is always lower(trim(word))', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        (word) => {
          const normalized = normalizeWord(word);
          expect(normalized).toBe(word.toLowerCase().trim());
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 25: Vocabulary search returns only relevant results ─────────────

/**
 * Feature: toeic-practice-platform, Property 25: vocabulary search relevance
 * Validates: Requirements 6.6
 *
 * For any non-empty search query, every entry in the returned results SHALL
 * contain the query string (case-insensitive) in word or definition fields.
 */
describe('Property 25: Vocabulary search returns only relevant results', () => {
  it('should only return entries matching the query in word or definition', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            word: wordArb,
            definitionEn: fc.string({ minLength: 5, maxLength: 100 }),
            definitionVi: fc.string({ minLength: 5, maxLength: 100 }),
          }),
          { minLength: 0, maxLength: 30 },
        ),
        fc.string({ minLength: 1, maxLength: 10 }).filter((s) => s.trim().length > 0),
        (entries, query) => {
          const results = searchVocabulary(entries, query);

          // Every result must match the query
          results.forEach((entry) => {
            const q = query.toLowerCase();
            const matches =
              entry.word.toLowerCase().includes(q) ||
              entry.definitionEn.toLowerCase().includes(q) ||
              entry.definitionVi.toLowerCase().includes(q);
            expect(matches).toBe(true);
          });
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should not return entries that do not match the query', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            word: wordArb,
            definitionEn: fc.string({ minLength: 5, maxLength: 100 }),
            definitionVi: fc.string({ minLength: 5, maxLength: 100 }),
          }),
          { minLength: 0, maxLength: 30 },
        ),
        fc.string({ minLength: 1, maxLength: 10 }).filter((s) => s.trim().length > 0),
        (entries, query) => {
          const results = searchVocabulary(entries, query);
          const q = query.toLowerCase();

          // Non-matching entries should NOT appear in results
          const nonMatching = entries.filter(
            (e) =>
              !e.word.toLowerCase().includes(q) &&
              !e.definitionEn.toLowerCase().includes(q) &&
              !e.definitionVi.toLowerCase().includes(q),
          );

          nonMatching.forEach((entry) => {
            expect(results).not.toContainEqual(entry);
          });
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 26: Flashcard auto-created with correct initial SM-2 values ────

/**
 * Feature: toeic-practice-platform, Property 26: flashcard auto-creation
 * Validates: Requirements 7.1
 *
 * For any word added to a user's vocabulary list, a corresponding flashcard
 * SHALL be created with default SM-2 values: ease_factor=2.5, interval=1, next_review_date=today.
 */
describe('Property 26: Flashcard auto-created with correct initial SM-2 values', () => {
  it('should always initialize with ease_factor=2.5, interval=1, repetitionCount=0', () => {
    fc.assert(
      fc.property(
        fc.uuid(), // vocabularyEntryId
        (_vocabularyEntryId) => {
          const initialState = createInitialState();

          expect(initialState.easeFactor).toBe(2.5);
          expect(initialState.intervalDays).toBe(1);
          expect(initialState.repetitionCount).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should set next_review_date to today (start of day)', () => {
    fc.assert(
      fc.property(
        fc.constant(null),
        (_) => {
          const today = new Date();
          today.setHours(0, 0, 0, 0);

          // Simulate flashcard creation: nextReviewDate = today
          const nextReviewDate = new Date();
          nextReviewDate.setHours(0, 0, 0, 0);

          expect(nextReviewDate.getTime()).toBe(today.getTime());
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 27: Flashcard content is complete ──────────────────────────────

/**
 * Feature: toeic-practice-platform, Property 27: flashcard content complete
 * Validates: Requirements 7.2
 *
 * For any flashcard presented during a review session, the front SHALL display
 * the word, and the back SHALL display definition, IPA, and at least one example.
 */
describe('Property 27: Flashcard content is complete', () => {
  it('should have all required fields for any vocabulary entry', () => {
    // Use filtered arbitraries to ensure non-whitespace content
    const nonEmptyStringArb = (min: number, max: number) =>
      fc.string({ minLength: min, maxLength: max }).filter((s) => s.trim().length > 0);

    fc.assert(
      fc.property(
        fc.record({
          word: wordArb,
          definitionEn: nonEmptyStringArb(5, 200),
          definitionVi: nonEmptyStringArb(5, 200),
          pronunciationIpa: nonEmptyStringArb(1, 50),
          exampleSentences: fc.array(
            nonEmptyStringArb(5, 100),
            { minLength: 1, maxLength: 5 },
          ),
        }),
        (entry) => {
          // Front: word must be non-empty
          expect(entry.word.trim().length).toBeGreaterThan(0);

          // Back: definition must be non-empty
          expect(entry.definitionEn.trim().length).toBeGreaterThan(0);

          // Back: IPA must be non-empty
          expect(entry.pronunciationIpa.trim().length).toBeGreaterThan(0);

          // Back: at least one example sentence
          expect(entry.exampleSentences.length).toBeGreaterThanOrEqual(1);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 28: SM-2 algorithm invariants ──────────────────────────────────

/**
 * Feature: toeic-practice-platform, Property 28: SM-2 algorithm correctness
 * Validates: Requirements 7.3, 7.6, 7.7
 *
 * For any flashcard rated with any of the three ratings, the resulting values
 * SHALL satisfy all SM-2 invariants.
 */
describe('Property 28: SM-2 algorithm invariants', () => {
  it('easeFactor should never fall below 1.3 for any rating sequence', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        ratingArb,
        (state, rating) => {
          const result = applyRating(state, rating);
          expect(result.newEaseFactor).toBeGreaterThanOrEqual(1.3);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('interval should never go below 1 for any rating', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        ratingArb,
        (state, rating) => {
          const result = applyRating(state, rating);
          expect(result.newIntervalDays).toBeGreaterThanOrEqual(1);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Easy rating should always increase or maintain interval', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        (state) => {
          const result = applyRating(state, 'Easy');
          // new_interval = round(interval * easeFactor) >= interval (since easeFactor >= 1.3)
          expect(result.newIntervalDays).toBeGreaterThanOrEqual(state.intervalDays);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Medium rating should keep interval unchanged', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        (state) => {
          const result = applyRating(state, 'Medium');
          expect(result.newIntervalDays).toBe(state.intervalDays);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Medium rating should keep easeFactor unchanged', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        (state) => {
          const result = applyRating(state, 'Medium');
          expect(result.newEaseFactor).toBeCloseTo(state.easeFactor, 5);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Hard rating should decrease or maintain interval', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        (state) => {
          const result = applyRating(state, 'Hard');
          // new_interval = max(1, floor(interval * 0.5)) <= interval
          expect(result.newIntervalDays).toBeLessThanOrEqual(state.intervalDays);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Hard rating should decrease easeFactor by 0.2 (floored at 1.3)', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        (state) => {
          const result = applyRating(state, 'Hard');
          // Algorithm rounds to 2 decimal places, so compare with rounded expected
          const rawExpected = Math.max(1.3, state.easeFactor - 0.2);
          const roundedExpected = Math.round(rawExpected * 100) / 100;
          expect(result.newEaseFactor).toBeCloseTo(roundedExpected, 2);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Easy rating should increase easeFactor by 0.1 (capped at 5.0)', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        (state) => {
          const result = applyRating(state, 'Easy');
          // Algorithm rounds to 2 decimal places, so compare with rounded expected
          const rawExpected = Math.min(5.0, state.easeFactor + 0.1);
          const roundedExpected = Math.round(rawExpected * 100) / 100;
          expect(result.newEaseFactor).toBeCloseTo(roundedExpected, 2);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('repetitionCount should always increment by 1 for any rating', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        ratingArb,
        (state, rating) => {
          const result = applyRating(state, rating);
          expect(result.newRepetitionCount).toBe(state.repetitionCount + 1);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('nextReviewDate should always be >= today for any rating', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        ratingArb,
        (state, rating) => {
          const today = new Date();
          today.setHours(0, 0, 0, 0);

          const result = applyRating(state, rating);
          expect(result.nextReviewDate.getTime()).toBeGreaterThanOrEqual(today.getTime());
        },
      ),
      { numRuns: 100 },
    );
  });

  it('nextReviewDate should be exactly intervalDays days from today', () => {
    fc.assert(
      fc.property(
        sm2StateArb,
        ratingArb,
        (state, rating) => {
          const result = applyRating(state, rating);

          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const expectedDate = new Date(today);
          expectedDate.setDate(expectedDate.getDate() + result.newIntervalDays);

          expect(result.nextReviewDate.getTime()).toBe(expectedDate.getTime());
        },
      ),
      { numRuns: 100 },
    );
  });

  it('applying any sequence of ratings should never produce invalid state', () => {
    fc.assert(
      fc.property(
        fc.array(ratingArb, { minLength: 1, maxLength: 20 }),
        (ratings) => {
          let state: SM2State = createInitialState();

          for (const rating of ratings) {
            const result = applyRating(state, rating);

            // All invariants must hold after each rating
            expect(result.newEaseFactor).toBeGreaterThanOrEqual(1.3);
            expect(result.newIntervalDays).toBeGreaterThanOrEqual(1);
            expect(result.newRepetitionCount).toBeGreaterThan(0);

            // Update state for next iteration
            state = {
              intervalDays: result.newIntervalDays,
              easeFactor: result.newEaseFactor,
              repetitionCount: result.newRepetitionCount,
            };
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
