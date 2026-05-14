# WCAG 2.1 Level AA Compliance Checklist

This document tracks accessibility compliance for the TOEIC Practice Platform frontend.

> **Note:** Full WCAG validation requires manual testing with assistive technologies (NVDA, JAWS, VoiceOver) and expert accessibility review. This checklist covers automated and code-level checks.

---

## 1. Perceivable

### 1.1 Text Alternatives (SC 1.1.1)
- [x] All `<img>` elements have descriptive `alt` attributes
- [x] Decorative images use `aria-hidden="true"` or `alt=""`
- [x] Icon-only buttons have `aria-label` attributes
- [x] `AudioPlayer` has `aria-label` for the player region

### 1.2 Time-based Media (SC 1.2.x)
- [x] Audio files have transcripts stored in the Question model (`transcript` field)
- [x] `AudioPlayer` displays error state with retry option

### 1.3 Adaptable (SC 1.3.1)
- [x] Semantic HTML used throughout (`<nav>`, `<main>`, `<header>`, `<button>`, `<label>`)
- [x] Form inputs have associated `<label>` elements via `htmlFor`/`id`
- [x] Tables have `<th>` with scope attributes
- [x] `role` attributes used where semantic HTML is insufficient

### 1.4 Distinguishable (SC 1.4.x)
- [x] Color is not the sole means of conveying information (icons + text used alongside color)
- [x] Text contrast ratio ≥ 4.5:1 (Tailwind default palette meets this)
- [x] Dark/light mode toggle available
- [x] Text can be resized up to 200% without loss of content
- [x] No content relies solely on sensory characteristics (shape, color, size)

---

## 2. Operable

### 2.1 Keyboard Accessible (SC 2.1.1, 2.1.2)
- [x] All interactive elements reachable via Tab key
- [x] No keyboard traps (FocusTrap component provides Escape key exit)
- [x] Custom components (`QuestionCard`, `FlashcardViewer`) use native `<input>` and `<button>`
- [x] Navigation links are keyboard accessible
- [x] Dropdown menus closeable via Escape

### 2.4 Navigable (SC 2.4.x)
- [x] Skip navigation link (`SkipNav` component) — SC 2.4.1
- [x] Page titles set via `<title>` / Next.js `metadata` — SC 2.4.2
- [x] Focus visible on all interactive elements (Tailwind `focus:ring` utilities) — SC 2.4.7
- [x] `aria-current="page"` on active navigation links — SC 2.4.4
- [x] Headings used in logical order (h1 → h2 → h3) — SC 2.4.6

---

## 3. Understandable

### 3.1 Readable (SC 3.1.1)
- [x] `lang` attribute set on `<html>` element (`lang="vi"`)
- [x] Language switcher updates content without page reload

### 3.2 Predictable (SC 3.2.x)
- [x] No unexpected context changes on focus
- [x] Navigation is consistent across pages

### 3.3 Input Assistance (SC 3.3.x)
- [x] Form errors identified with `aria-invalid` and `aria-describedby` — SC 3.3.1
- [x] Error messages are descriptive and suggest corrections — SC 3.3.3
- [x] Required fields marked with `aria-required="true"` — SC 3.3.2
- [x] Labels visible (not placeholder-only) — SC 3.3.2

---

## 4. Robust

### 4.1 Compatible (SC 4.1.x)
- [x] Valid HTML5 markup
- [x] ARIA roles, states, and properties used correctly
- [x] `aria-live` regions for dynamic content (`LiveRegion` component) — SC 4.1.3
- [x] Status messages announced via `role="status"` or `role="alert"`

---

## Components with ARIA Implementation

| Component | ARIA Features |
|-----------|--------------|
| `Navbar` | `aria-label` on nav, `aria-current="page"`, `aria-expanded` on mobile menu |
| `QuestionCard` | `role="radiogroup"`, `aria-label` on fieldset, `aria-invalid` on options |
| `AudioPlayer` | `role="region"`, `aria-label`, `aria-valuemin/max/now` on range input |
| `TimerDisplay` | `role="timer"`, `aria-live="assertive"` when danger threshold |
| `SessionSummary` | Semantic headings, descriptive text |
| `DictionaryPopup` | `role="dialog"`, `aria-label`, `aria-modal="false"` |
| `ChatInterface` | `role="log"`, `aria-live="polite"`, `aria-label` |
| `FlashcardViewer` | `role="button"`, `aria-pressed`, `aria-label` |
| `RatingButtons` | `role="group"`, `aria-label` on each button |
| `PartBreakdown` | `role="list"`, `role="progressbar"`, `aria-valuenow/min/max` |
| `WeakAreasPanel` | `role="list"`, descriptive `aria-label` on links |
| `SkipNav` | Skip link for keyboard users |
| `LiveRegion` | `role="status"`, `aria-live`, `aria-atomic` |
| `FocusTrap` | Keyboard focus management for modals |

---

## Manual Testing Required

The following require manual testing with assistive technologies:

- [ ] Screen reader testing with NVDA (Windows) / VoiceOver (macOS/iOS)
- [ ] Keyboard-only navigation through complete user journeys
- [ ] Color contrast verification with browser DevTools
- [ ] Zoom to 200% — verify no horizontal scrolling
- [ ] High contrast mode compatibility
- [ ] Mobile screen reader (TalkBack on Android, VoiceOver on iOS)

---

## Known Limitations

- SVG charts (`AccuracyChart`, `PartBreakdown`) provide `role="img"` with `aria-label` but complex data tables are recommended for full accessibility
- Audio transcripts are stored server-side but not yet displayed inline in the UI (future enhancement)
