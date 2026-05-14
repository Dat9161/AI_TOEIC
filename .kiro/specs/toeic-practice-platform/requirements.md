# Requirements Document

## Introduction

Nền tảng luyện thi TOEIC tích hợp AI là một ứng dụng web giúp người dùng ở mọi trình độ — học sinh, sinh viên, người đi làm, giáo viên và trung tâm tiếng Anh — luyện tập và chuẩn bị cho kỳ thi TOEIC 2 kỹ năng (Listening & Reading) và 4 kỹ năng (Listening, Reading, Speaking, Writing). Hệ thống tích hợp AI để cung cấp tính năng tra từ điển thông minh, gợi ý từ đồng nghĩa/trái nghĩa, lưu từ vựng cá nhân và ôn tập qua flashcard. Người dùng có thể theo dõi tiến độ học tập qua thống kê và báo cáo kết quả chi tiết.

## Glossary

- **Platform**: Hệ thống web luyện thi TOEIC tích hợp AI.
- **User**: Người dùng đã đăng ký tài khoản trên Platform.
- **Guest**: Người truy cập Platform chưa đăng ký hoặc chưa đăng nhập.
- **Admin**: Quản trị viên có quyền quản lý nội dung và người dùng trên Platform.
- **Auth_Service**: Dịch vụ xác thực và phân quyền người dùng.
- **Question_Bank**: Kho câu hỏi TOEIC được quản lý trên Platform.
- **Practice_Engine**: Hệ thống xử lý phiên luyện tập và thi thử.
- **AI_Dictionary**: Tính năng tra từ điển thông minh tích hợp AI.
- **AI_Service**: Dịch vụ AI xử lý giải thích câu hỏi và hỗ trợ học tập tích hợp trong Platform.
- **AI_Provider**: Nhà cung cấp dịch vụ AI (có thể là OpenAI, Google Gemini, Anthropic Claude hoặc tương đương).
- **Vocabulary_Manager**: Hệ thống quản lý danh sách từ vựng cá nhân của User.
- **Flashcard_System**: Hệ thống tạo và ôn tập flashcard từ vựng.
- **Analytics_Service**: Dịch vụ thống kê và báo cáo kết quả học tập.
- **Session**: Một phiên luyện tập hoặc thi thử của User.
- **Part**: Một phần trong bài thi TOEIC (Part 1–7 cho L&R; Part 1–4 cho Listening, Part 5–7 cho Reading trong định dạng 4 kỹ năng).
- **TOEIC_L_R**: Định dạng thi TOEIC 2 kỹ năng Listening & Reading (Part 1–7).
- **TOEIC_4_Skills**: Định dạng thi TOEIC 4 kỹ năng (Listening, Reading, Speaking, Writing).
- **OAuth_Provider**: Nhà cung cấp xác thực mạng xã hội (Google, Facebook, v.v.).

---

## Requirements

### Requirement 1: Đăng ký và Đăng nhập Người dùng

**User Story:** As a Guest, I want to register and log in to the Platform, so that I can access personalized learning features and track my progress.

#### Acceptance Criteria

1. THE Auth_Service SHALL allow a Guest to register a new account using a valid email address and a password of at least 8 characters.
2. WHEN a Guest submits a registration form with an email address already associated with an existing account, THE Auth_Service SHALL return an error message indicating the email is already in use.
3. WHEN a Guest submits a registration form with an invalid email format, THE Auth_Service SHALL return a validation error before processing the request.
4. THE Auth_Service SHALL allow a Guest to log in using a registered email address and the corresponding password.
5. WHEN a Guest provides incorrect login credentials, THE Auth_Service SHALL return an error message and SHALL NOT grant access to the account.
6. THE Auth_Service SHALL allow a Guest to authenticate using an OAuth_Provider (Google, Facebook).
7. WHEN a Guest authenticates via OAuth_Provider for the first time, THE Auth_Service SHALL automatically create a new User account linked to the OAuth_Provider identity.
8. WHEN a User is authenticated, THE Auth_Service SHALL issue a session token with an expiry of no more than 24 hours.
9. THE Auth_Service SHALL allow a User to log out, invalidating the current session token within 1 second of the logout request.
10. IF a User's session token has expired, THEN THE Auth_Service SHALL redirect the User to the login page.

---

### Requirement 2: Quản lý Ngân hàng Câu hỏi

**User Story:** As an Admin, I want to manage the question bank, so that the Platform always has up-to-date and accurate TOEIC practice content.

#### Acceptance Criteria

1. THE Question_Bank SHALL store questions for all Parts of both TOEIC_L_R (Part 1–7) and TOEIC_4_Skills formats.
2. THE Admin SHALL be able to add new questions to the Question_Bank manually via an admin interface.
3. THE Admin SHALL be able to import questions into the Question_Bank from files in Excel, CSV, or JSON format.
4. WHEN an imported file contains a question with missing required fields (question text, answer options, correct answer, Part number), THE Question_Bank SHALL reject that question and report the invalid row to the Admin.
5. THE Admin SHALL be able to edit existing questions in the Question_Bank.
6. THE Admin SHALL be able to delete questions from the Question_Bank.
7. WHERE an external question API is configured, THE Question_Bank SHALL synchronize questions from the external API on a schedule defined by the Admin.
8. THE Question_Bank SHALL tag each question with at least: Part number, skill category (Listening/Reading/Speaking/Writing), difficulty level (Easy/Medium/Hard), and topic.
9. THE Question_Bank SHALL store the question type for each question, classified as one of: single choice, multiple choice, or fill-in-the-blank.
10. THE Question_Bank SHALL store an explanation for each question describing why the correct answer is correct.
11. THE Question_Bank SHALL store an audio_url for each Listening question referencing the associated audio file.
12. THE Question_Bank SHALL store a transcript for each Listening question containing the full text of the audio content.
13. THE Question_Bank SHALL support grouping multiple questions into a passage, enabling Part 6 and Part 7 question sets to share a common reading or context block.
14. THE Question_Bank SHALL enforce referential integrity between questions and passages, ensuring no question references a non-existent passage.
15. THE Question_Bank SHALL ensure that each question of type single choice has exactly one answer option marked as correct.
16. THE Question_Bank SHALL validate that all answer options for a question are non-empty before the question is saved.

---

### Requirement 3: Luyện tập theo Part

**User Story:** As a User, I want to practice specific TOEIC Parts, so that I can focus on improving my weakest areas.

#### Acceptance Criteria

1. THE Practice_Engine SHALL allow a User to start a practice Session by selecting one or more Parts and a number of questions between 5 and 100.
2. WHEN a User starts a practice Session, THE Practice_Engine SHALL present questions in the selected Parts in a randomized order.
3. WHILE a practice Session is active, THE Practice_Engine SHALL display the remaining time if a time limit is set by the User.
4. WHEN a User submits an answer during a practice Session, THE Practice_Engine SHALL record the answer and indicate whether it is correct or incorrect.
5. WHEN a User completes a practice Session, THE Practice_Engine SHALL display a summary showing: total questions, number correct, number incorrect, accuracy percentage, and time taken.
6. THE Practice_Engine SHALL support audio playback for Listening Part questions at the original audio quality.
7. IF audio playback fails during a Listening Part question, THEN THE Practice_Engine SHALL display an error message and offer the User the option to retry playback or skip the question.
8. AFTER a practice Session is completed, THE Practice_Engine SHALL allow a User to review each question in the Session, displaying: the User's selected answer, the correct answer, and the question's explanation.

---

### Requirement 4: Thi thử (Full Test Simulation)

**User Story:** As a User, I want to take a full simulated TOEIC test, so that I can experience real exam conditions and assess my overall readiness.

#### Acceptance Criteria

1. THE Practice_Engine SHALL provide a Full Test mode that simulates the complete TOEIC_L_R exam (200 questions, 120 minutes) or the complete TOEIC_4_Skills exam.
2. WHEN a User starts a Full Test Session, THE Practice_Engine SHALL enforce the official time limit for each section and SHALL automatically advance to the next section when the time limit is reached.
3. WHILE a Full Test Session is active, THE Practice_Engine SHALL display a countdown timer accurate to within 1 second.
4. WHEN a Full Test Session is completed, THE Practice_Engine SHALL calculate and display an estimated TOEIC score based on the number of correct answers per section, using the official scoring scale.
5. WHEN a Full Test Session is completed, THE Analytics_Service SHALL store the Session result, including score, accuracy per Part, and time taken per Part.
6. THE Practice_Engine SHALL prevent a User from pausing a Full Test Session once it has started.
7. WHEN the time limit of a Full Test Session expires, THE Practice_Engine SHALL auto-submit all unanswered questions, treating them as incorrect.
8. WHERE the TOEIC navigation restriction is enabled in configuration, THE Practice_Engine SHALL restrict a User from navigating back to previously answered questions within a section.
9. IF a Full Test Session is interrupted (e.g., due to network loss or browser crash), THE Platform SHALL allow the User to resume the Session from the point of interruption within the remaining time window, provided the session has not yet expired.

---

### Requirement 5: Tra từ điển thông minh bằng AI

**User Story:** As a User, I want to look up words using an AI-powered dictionary, so that I can quickly understand vocabulary in context and improve my word knowledge.

#### Acceptance Criteria

1. THE AI_Dictionary SHALL allow a User to look up a word by typing it manually into a search field.
2. THE AI_Dictionary SHALL allow a User to look up a word by highlighting text within a practice question and selecting the lookup action.
3. WHEN a User submits a word lookup request, THE AI_Dictionary SHALL return a response within 5 seconds under normal network conditions.
4. WHEN a word lookup is performed, THE AI_Dictionary SHALL display: the word's definition in English and Vietnamese, pronunciation (IPA notation), part of speech, and at least 2 example sentences in context.
5. WHEN a word lookup is performed, THE AI_Dictionary SHALL display at least 3 synonyms and 3 antonyms where they exist in the language.
6. IF the AI_Provider is unavailable, THEN THE AI_Dictionary SHALL return an error message to the User within 10 seconds and SHALL NOT display partial or incorrect data.
7. THE AI_Dictionary SHALL use a configurable AI_Provider so that the Platform can switch providers without requiring code changes to the AI_Dictionary interface.
8. WHEN a User highlights text within a practice question, THE Platform SHALL display a contextual popup containing the AI_Dictionary lookup results for the highlighted text without navigating away from the current page.

---

### Requirement 6: Lưu từ vựng cá nhân

**User Story:** As a User, I want to save words to my personal vocabulary list, so that I can review them later and build my word bank.

#### Acceptance Criteria

1. WHEN a User views a word lookup result in the AI_Dictionary, THE Vocabulary_Manager SHALL provide an option to save the word to the User's personal vocabulary list.
2. THE Vocabulary_Manager SHALL store for each saved word: the word, definition, pronunciation, part of speech, example sentences, synonyms, antonyms, and the date it was saved.
3. THE Vocabulary_Manager SHALL allow a User to view all words in their personal vocabulary list, sorted by date saved (newest first by default).
4. THE Vocabulary_Manager SHALL allow a User to delete a word from their personal vocabulary list.
5. WHEN a User attempts to save a word that already exists in their personal vocabulary list, THE Vocabulary_Manager SHALL notify the User that the word is already saved and SHALL NOT create a duplicate entry.
6. THE Vocabulary_Manager SHALL allow a User to search their personal vocabulary list by word or definition.

---

### Requirement 7: Flashcard ôn tập từ vựng

**User Story:** As a User, I want to review my saved vocabulary using flashcards, so that I can memorize words efficiently through spaced repetition.

#### Acceptance Criteria

1. THE Flashcard_System SHALL generate flashcards automatically from words in the User's personal vocabulary list managed by the Vocabulary_Manager.
2. WHEN a User starts a flashcard review session, THE Flashcard_System SHALL present each flashcard showing the word on the front and the definition, pronunciation, and example sentence on the back.
3. WHEN a User rates a flashcard as "Easy", "Medium", or "Hard" after reviewing it, THE Flashcard_System SHALL schedule the next review of that card using a spaced repetition algorithm (interval increases for "Easy", stays the same for "Medium", decreases for "Hard").
4. THE Flashcard_System SHALL display the number of cards due for review on the User's dashboard.
5. WHEN a User completes a flashcard review session, THE Flashcard_System SHALL display a summary showing the number of cards reviewed and the distribution of Easy/Medium/Hard ratings.
6. THE Flashcard_System SHALL store for each card: next_review_date, interval (in days), and ease_factor (a numeric multiplier).
7. THE Flashcard_System SHALL implement a spaced repetition algorithm equivalent to SM-2, using the stored interval and ease_factor to calculate the next_review_date after each rating.

---

### Requirement 8: Thống kê và Báo cáo Kết quả

**User Story:** As a User, I want to view detailed statistics and progress reports, so that I can understand my strengths and weaknesses and track my improvement over time.

#### Acceptance Criteria

1. THE Analytics_Service SHALL record the result of every completed practice Session and Full Test Session for each User, including: date, Session type, Parts practiced, number of questions, accuracy per Part, and total time taken.
2. THE Analytics_Service SHALL display a dashboard showing: total Sessions completed, overall accuracy trend over time (as a line chart), accuracy per Part (as a bar chart), and total vocabulary words saved.
3. WHEN a User views their progress report, THE Analytics_Service SHALL display data for selectable time ranges: last 7 days, last 30 days, last 90 days, and all time.
4. THE Analytics_Service SHALL identify the 3 Parts with the lowest accuracy across all Sessions and display them as "Areas for Improvement" on the User's dashboard.
5. THE Analytics_Service SHALL retain Session history for a minimum of 12 months per User.
6. WHERE question metadata includes grammar or skill type tags, THE Analytics_Service SHALL categorize a User's errors by grammar or skill type (e.g., tense, part of speech, preposition) and display the breakdown in the progress report.
7. THE Analytics_Service SHALL provide personalized study recommendations based on the User's identified weak areas, derived from error categorization and Part accuracy data.
8. THE Platform SHALL allow a User to start a new practice Session directly from a recommended weak area displayed on the dashboard, pre-selecting the relevant Part and question filters.

---

### Requirement 9: Giao diện Web và Trải nghiệm Người dùng

**User Story:** As a User, I want a responsive and accessible web interface, so that I can use the Platform comfortably on any device and browser.

#### Acceptance Criteria

1. THE Platform SHALL render correctly on screen widths from 320px (mobile) to 2560px (large desktop) without horizontal scrolling.
2. THE Platform SHALL support the latest two major versions of Chrome, Firefox, Safari, and Edge browsers.
3. WHEN a page is loaded, THE Platform SHALL display the main content within 3 seconds on a connection speed of 10 Mbps or faster.
4. THE Platform SHALL provide all interactive elements with keyboard navigation support and ARIA labels compliant with WCAG 2.1 Level AA.
5. THE Platform SHALL support both Vietnamese and English as display languages, switchable by the User at any time without requiring a page reload.
6. IF network connectivity is lost during an active Session, THE Platform SHALL preserve the User's current progress and answers locally and SHALL attempt to resynchronize with the server when connectivity is restored.

---

### Requirement 10: Bảo mật và Bảo vệ Dữ liệu

**User Story:** As a User, I want my personal data and account to be secure, so that I can use the Platform with confidence.

#### Acceptance Criteria

1. THE Auth_Service SHALL store User passwords using a cryptographic hashing algorithm (bcrypt with a minimum cost factor of 12 or equivalent).
2. THE Platform SHALL transmit all data between the client and server over HTTPS using TLS 1.2 or higher.
3. THE Auth_Service SHALL limit failed login attempts to 5 consecutive failures per account within a 15-minute window, after which THE Auth_Service SHALL temporarily lock the account for 15 minutes.
4. THE Platform SHALL not expose User passwords, session tokens, or AI_Provider API keys in client-side code or API responses.
5. WHEN a User requests deletion of their account, THE Platform SHALL permanently delete all personal data associated with that account within 30 days of the request.
6. THE Auth_Service SHALL issue both a short-lived access token (expiry no more than 15 minutes) and a long-lived refresh token (expiry no more than 30 days) upon successful authentication.
7. THE Platform SHALL support silent token refresh: WHEN a User's access token expires, THE Platform SHALL automatically use the refresh token to obtain a new access token without requiring the User to re-login.
8. WHEN a User logs out, THE Auth_Service SHALL invalidate the associated refresh token within 1 second of the logout request.
9. THE Platform SHALL log security-related events including: login attempts (successful and failed), password changes, and account lockouts, retaining these logs for a minimum of 90 days.
10. THE Platform SHALL detect and flag suspicious login activity, such as successful logins from multiple distinct IP locations within a 1-hour window, and SHALL notify the User by email.

---

### Requirement 11: AI Learning Assistant

**User Story:** As a User, I want AI to explain questions and answer my learning queries, so that I can understand my mistakes and improve faster.

#### Acceptance Criteria

1. THE Platform SHALL allow a User to request an AI-generated explanation for any question after the User has submitted an answer for that question.
2. WHEN a User requests an explanation, THE AI_Service SHALL return: the reason why the correct answer is correct, and the reason why each incorrect answer is wrong.
3. THE AI_Service SHALL provide explanations in simple English suitable for TOEIC learners at B1–B2 proficiency level.
4. THE Platform SHALL allow a User to ask follow-up questions about a question in a chat interface displayed alongside the question.
5. WHILE a chat Session for a question is active, THE AI_Service SHALL maintain conversation context so that follow-up questions are answered with reference to the prior exchanges within that Session.
6. THE AI_Service SHALL enforce a maximum response length of 750 tokens per explanation to prevent excessively long responses.
7. THE AI_Service SHALL format explanation responses in a structured layout with clearly separated sections: correct answer rationale, and incorrect answer rationale for each distractor.
8. THE Platform SHALL allow a User to report an AI-generated explanation as incorrect or unhelpful, and SHALL store the report for operator review.

---

### Requirement 12: Performance & AI Cost Control

**User Story:** As the Platform operator, I want to control AI usage costs and ensure system performance, so that the Platform remains financially sustainable and responsive under load.

#### Acceptance Criteria

1. THE Platform SHALL cache AI_Dictionary lookup results for each unique word query, returning the cached result for repeated lookups of the same word without issuing a new request to the AI_Provider.
2. THE Platform SHALL enforce a configurable rate limit on AI requests per User, with a default maximum of 50 AI requests per day for free-tier Users.
3. WHEN a User exceeds the AI request rate limit, THE Platform SHALL notify the User that the daily limit has been reached and SHALL NOT process further AI requests for that User until the limit resets.
4. WHEN system load causes AI request processing to exceed normal response times, THE Platform SHALL queue incoming AI requests and process them in first-in-first-out order.
5. THE Platform SHALL log each AI API call per User, recording at minimum: User identifier, timestamp, request type, and token count where the AI_Provider makes it available.
6. THE Platform SHALL support multiple subscription tiers (e.g., Free, Premium) with configurable AI request limits per tier.
7. THE Platform SHALL allow an Admin to dynamically configure the AI request limit for each subscription tier without requiring a code deployment.
8. THE Platform SHALL cache frequently accessed Question_Bank data (e.g., question lists by Part and difficulty) to reduce database load, with a configurable cache TTL.
9. THE Platform SHALL ensure idempotency for critical write operations (e.g., session answer submission, AI request dispatch) so that retrying a failed request does not produce duplicate records or duplicate AI calls.
10. WHEN a request to an external service (e.g., AI_Provider) fails due to a transient error, THE Platform SHALL retry the request using exponential backoff with a maximum of 3 retry attempts before returning an error to the caller.

---

### Requirement 13: Media Delivery

**User Story:** As a User, I want audio files to load quickly and reliably, so that Listening practice is smooth without buffering interruptions.

#### Acceptance Criteria

1. THE Platform SHALL serve all audio files via a CDN or optimized media server to minimize delivery latency for Users regardless of geographic location.
2. WHILE a User is answering a question that has an associated audio file, THE Practice_Engine SHALL preload the audio file for the next question in the background so that it is ready to play without buffering delay.
3. IF the CDN fails to deliver an audio file, THE Platform SHALL automatically attempt to retrieve the audio from a configured fallback origin server and SHALL serve it to the User transparently.

---

### Requirement 14: API Versioning

**User Story:** As a developer integrating with the Platform, I want all public APIs to be versioned, so that future changes do not break existing integrations.

#### Acceptance Criteria

1. THE Platform SHALL expose all public API endpoints under a versioned URL path (e.g., /api/v1/...).
2. WHEN a new API version is released, THE Platform SHALL continue to support the previous version for a minimum of 6 months before deprecation.
3. THE Platform SHALL return a deprecation warning header in responses from API versions that are scheduled for retirement.

---

### Requirement 15: Observability

**User Story:** As the Platform operator, I want to monitor system health and receive alerts, so that I can detect and resolve issues before they impact Users.

#### Acceptance Criteria

1. THE Platform SHALL log all critical operational events, including: API errors (5xx responses), AI_Provider failures, and any payment-related events.
2. THE Platform SHALL expose a health check endpoint (e.g., /health) that returns the current operational status of the Platform and its dependent services.
3. THE Platform SHALL track and expose the following metrics: API response time (p50, p95, p99), error rate per endpoint, and AI request latency.
4. WHEN the error rate for any endpoint exceeds a configurable threshold within a rolling 5-minute window, THE Platform SHALL trigger an alert to the operator via a configured notification channel (e.g., email or webhook).

---

### Requirement 16: Data Backup & Recovery

**User Story:** As the Platform operator, I want automated data backups and recovery capabilities, so that critical data can be restored in the event of failure or data loss.

#### Acceptance Criteria

1. THE Platform SHALL perform automated daily backups of all critical data, including: User accounts, Session results, vocabulary lists, and Question_Bank content.
2. THE Platform SHALL support point-in-time recovery for any point within the past 7 days.
3. THE Platform SHALL store backups in a location separate from the primary database to ensure recoverability in the event of primary storage failure.
4. THE Platform SHALL verify backup integrity automatically after each backup operation and SHALL alert the operator if a backup fails or fails verification.

---

### Requirement 17: Legal & Privacy Compliance

**User Story:** As a User, I want to understand how my data is used and have control over it, so that I can trust the Platform with my personal information.

#### Acceptance Criteria

1. THE Platform SHALL provide a Privacy Policy and Terms of Service document accessible to all visitors without requiring login.
2. THE Platform SHALL obtain explicit consent from a User for data collection and processing before the User completes registration.
3. THE Platform SHALL allow a User to export all of their personal data (account information, Session history, vocabulary list) in a machine-readable format (e.g., JSON or CSV).
4. WHEN a User requests account deletion, THE Platform SHALL confirm the deletion request via email before processing it.

---

## Phase 2 Considerations

- **Gamification:** Daily streak tracking and XP points system to increase User engagement.
- **Question Bookmarking:** Allow Users to bookmark difficult questions for later review.
