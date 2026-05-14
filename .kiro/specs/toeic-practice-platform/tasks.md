# Tasks: TOEIC Practice Platform

## Phase 1: Project Setup & Infrastructure

- [x] 1.1 Khởi tạo monorepo structure với hai workspace: `backend/` (NestJS) và `frontend/` (Next.js)
- [x] 1.2 Cấu hình backend NestJS với TypeScript, Prisma ORM, và các dependencies cốt lõi (class-validator, class-transformer, @nestjs/config, @nestjs/jwt, @nestjs/bull, ioredis)
- [x] 1.3 Cấu hình frontend Next.js 14+ với App Router, TypeScript, Tailwind CSS, shadcn/ui, Zustand, TanStack Query
- [x] 1.4 Tạo Prisma schema đầy đủ với tất cả models: User, OAuthAccount, RefreshToken, Passage, Question, AnswerOption, Session, SessionAnswer, VocabularyEntry, Flashcard, AIDictionaryCache, AIExplanation, AIChatSession, AIChatMessage, AIUsageLog, SecurityLog, AIPromptConfig, FeatureFlag, AuditLog
- [x] 1.5 Tạo và chạy Prisma migrations cho database schema ban đầu
- [x] 1.6 Cấu hình Redis connection (Upstash) cho caching và Bull Queue
- [x] 1.7 Cấu hình environment variables cho cả backend và frontend (.env.example với tất cả required keys)
- [x] 1.8 Tạo seed script `prisma/seed.ts` với ~430 câu hỏi mẫu (đủ cho 2 full test + luyện tập) theo Seed Data Strategy trong design.md
- [x] 1.9 Cấu hình Docker Compose cho local development (PostgreSQL, Redis)
- [x] 1.10 Cấu hình CI/CD pipeline cơ bản (lint, type-check, test)

## Phase 2: Backend — Auth Module

- [x] 2.1 Implement `POST /api/v1/auth/register` — đăng ký với email/password, bcrypt hash (cost factor ≥ 12), validation email format và password ≥ 8 ký tự
- [x] 2.2 Implement `POST /api/v1/auth/login` — xác thực credentials, issue access token (15 phút) + refresh token (30 ngày), lưu refresh token hash vào Redis
- [x] 2.3 Implement `POST /api/v1/auth/refresh` — validate refresh token từ Redis, issue new access token, rotate refresh token (invalidate cũ, tạo mới)
- [x] 2.4 Implement `POST /api/v1/auth/logout` — invalidate refresh token trong Redis trong vòng 1 giây
- [x] 2.5 Implement `POST /api/v1/auth/oauth/:provider` — OAuth flow với Google và Facebook, tự động tạo account nếu lần đầu đăng nhập
- [x] 2.6 Implement `POST /api/v1/auth/forgot-password` và `POST /api/v1/auth/reset-password` — gửi email reset link qua SMTP
- [x] 2.7 Implement rate limiting cho login: khóa tài khoản sau 5 lần sai liên tiếp trong 15 phút, mở khóa sau 15 phút (dùng Redis counter `login:attempts:{email}`)
- [x] 2.8 Implement JwtAuthGuard và RolesGuard (USER / ADMIN) để bảo vệ các endpoints
- [x] 2.9 Implement SecurityLog: ghi log tất cả sự kiện login (thành công/thất bại), password change, account lockout
- [x] 2.10 Implement suspicious login detection: phát hiện đăng nhập từ nhiều IP khác nhau trong 1 giờ, publish event `suspicious.login` lên EventBus
- [x] 2.11 Viết unit tests cho Auth service (validation, bcrypt, token generation)
- [x] 2.12 Viết property-based tests cho Properties 1–8 (đăng ký, đăng nhập, token expiry, account locking) — dùng fast-check, minimum 100 iterations

## Phase 3: Backend — User Module

- [x] 3.1 Implement `GET /api/v1/users/me` — lấy thông tin profile của user đang đăng nhập
- [x] 3.2 Implement `PATCH /api/v1/users/me` — cập nhật display_name, avatar_url, preferred_language
- [x] 3.3 Implement `DELETE /api/v1/users/me` — soft-delete request, gửi email xác nhận trước khi xóa (Requirement 17.4), xóa hoàn toàn data trong 30 ngày
- [x] 3.4 Implement `GET /api/v1/users/me/export` — export toàn bộ dữ liệu cá nhân (account info, session history, vocabulary list) dưới dạng JSON hoặc CSV

## Phase 4: Backend — Question Module

- [x] 4.1 Implement `GET /api/v1/questions` — lấy danh sách câu hỏi với filter: part_number, difficulty, skill, topic, toeic_format; hỗ trợ pagination (page, pageSize); cache kết quả với TTL configurable
- [x] 4.2 Implement `GET /api/v1/questions/:id` — lấy chi tiết câu hỏi kèm answer options
- [x] 4.3 Implement `POST /api/v1/questions` (Admin) — tạo câu hỏi mới với validation đầy đủ: required fields, single-choice constraint, Listening audio requirement, passage referential integrity
- [x] 4.4 Implement `PUT /api/v1/questions/:id` (Admin) — cập nhật câu hỏi, ghi AuditLog (before/after state)
- [x] 4.5 Implement `DELETE /api/v1/questions/:id` (Admin) — soft delete (set deleted_at), ghi AuditLog
- [x] 4.6 Implement `POST /api/v1/questions/import` (Admin) — import từ Excel/CSV/JSON; validate từng row; trả về `IMPORT_PARTIAL_FAILURE` (207) nếu có rows lỗi kèm danh sách lỗi chi tiết
- [x] 4.7 Implement `GET /api/v1/passages` và `POST /api/v1/passages` (Admin) — quản lý passages cho Part 6 và Part 7
- [x] 4.8 Viết unit tests cho Question service (validation logic, single-choice constraint, Listening requirement)
- [x] 4.9 Viết property-based tests cho Properties 9–13 (required fields, audio requirement, single-choice constraint, referential integrity, import validation) — minimum 100 iterations

## Phase 5: Backend — Practice Module

- [x] 5.1 Implement `POST /api/v1/sessions` — tạo session mới (PRACTICE hoặc FULL_TEST), chọn parts và số câu, randomize câu hỏi, tính expires_at dựa trên time_limit_seconds
- [x] 5.2 Implement `GET /api/v1/sessions/:id` — lấy trạng thái session hiện tại (câu hỏi, answers đã nộp, thời gian còn lại)
- [x] 5.3 Implement `POST /api/v1/sessions/:id/answers` — nộp câu trả lời với idempotency key (UNIQUE constraint trên idempotency_key), tính đúng/sai, cập nhật checkpoint_data trong Redis
- [x] 5.4 Implement `POST /api/v1/sessions/:id/complete` — hoàn thành session, tính correct_count, incorrect_count, accuracy_percentage, time_taken_seconds; auto-submit unanswered questions là sai nếu hết giờ; publish event `session.completed`
- [x] 5.5 Implement `GET /api/v1/sessions/:id/review` — xem lại kết quả: từng câu hỏi, đáp án user chọn, đáp án đúng, explanation
- [x] 5.6 Implement `POST /api/v1/sessions/:id/resume` — khôi phục session bị gián đoạn từ checkpoint_data trong Redis, kiểm tra session chưa expired
- [x] 5.7 Implement Full Test navigation restriction: khi `full_test_nav_restriction` feature flag = true, không cho phép navigate back trong cùng section
- [x] 5.8 Implement session expiry: server-side timer tracking, auto-complete khi hết giờ
- [x] 5.9 Implement TOEIC score estimation: tính điểm ước tính dựa trên số câu đúng theo từng section, đảm bảo kết quả trong khoảng 10–990
- [x] 5.10 Viết unit tests cho Practice service (session creation, answer recording, score calculation)
- [x] 5.11 Viết property-based tests cho Properties 14–19 (session parts filter, answer correctness, stats consistency, unanswered = incorrect, TOEIC score range, resume checkpoint) — minimum 100 iterations

## Phase 6: Backend — AI Module

- [x] 6.1 Implement Bull Queue setup cho AI requests (FIFO processing, retry với exponential backoff tối đa 3 lần)
- [x] 6.2 Implement `POST /api/v1/ai/dictionary` — kiểm tra cache Redis trước, nếu miss thì enqueue job, trả về 202 với job_id; hỗ trợ SSE streaming
- [x] 6.3 Implement `GET /api/v1/ai/jobs/:jobId` — poll trạng thái AI job (queued/processing/completed/failed)
- [x] 6.4 Implement AI dictionary job processor: gọi AI Provider với Prompt Template 1 (Dictionary Lookup), parse JSON response, lưu vào AIDictionaryCache với TTL configurable
- [x] 6.5 Implement `POST /api/v1/ai/explain/:questionId` — giải thích câu hỏi với Prompt Template 2, lưu vào AIExplanation, enforce 750 token limit
- [x] 6.6 Implement `POST /api/v1/ai/chat/sessions` — tạo AIChatSession mới cho một question
- [x] 6.7 Implement `POST /api/v1/ai/chat/sessions/:chatSessionId/messages` — gửi message với Prompt Template 3, maintain conversation context, lưu AIChatMessage
- [x] 6.8 Implement `GET /api/v1/ai/chat/sessions/:chatSessionId/messages` — lấy lịch sử chat
- [x] 6.9 Implement `POST /api/v1/ai/reports/:explanationId/flag` — báo cáo explanation sai, set is_flagged = true
- [x] 6.10 Implement AI rate limiting: đếm requests theo user/ngày trong Redis (`rate:ai:{user_id}:{date}`), enforce limit theo subscription tier, trả về `AI_RATE_LIMIT_EXCEEDED` khi vượt
- [x] 6.11 Implement AIUsageLog: consume event `ai.request.completed` từ EventBus, ghi log user_id, timestamp, request_type, token_count
- [x] 6.12 Implement AIPromptConfig: load active prompt template theo type từ DB, hỗ trợ Handlebars/Mustache template rendering
- [x] 6.13 Viết unit tests cho AI service (cache hit/miss, rate limiting, prompt rendering)
- [x] 6.14 Viết property-based tests cho Properties 20–22 (dictionary response fields, cache prevents duplicate calls, rate limit enforcement) — minimum 100 iterations

## Phase 7: Backend — Vocabulary & Flashcard Module

- [x] 7.1 Implement `GET /api/v1/vocabulary` — lấy danh sách từ vựng cá nhân, sort by saved_at DESC, hỗ trợ pagination
- [x] 7.2 Implement `POST /api/v1/vocabulary` — lưu từ mới, normalize word (lower + trim) để dedup, trả về `VOCABULARY_DUPLICATE` nếu đã tồn tại; publish event `vocabulary.saved`
- [x] 7.3 Implement `DELETE /api/v1/vocabulary/:id` — xóa từ khỏi danh sách
- [x] 7.4 Implement `GET /api/v1/vocabulary/search` — tìm kiếm theo word hoặc definition
- [x] 7.5 Implement FlashcardModule: consume event `vocabulary.saved`, tự động tạo Flashcard với initial values (interval=1, ease_factor=2.5, next_review_date=today)
- [x] 7.6 Implement `GET /api/v1/flashcards/due` — lấy danh sách cards đến hạn ôn (next_review_date ≤ today)
- [x] 7.7 Implement `POST /api/v1/flashcards/:id/rate` — đánh giá card (Easy/Medium/Hard), tính next_review_date theo SM-2 algorithm (ease_factor floor = 1.3)
- [x] 7.8 Implement `GET /api/v1/flashcards/stats` — thống kê: tổng cards, cards due hôm nay, phân bổ Easy/Medium/Hard
- [x] 7.9 Viết unit tests cho SM-2 algorithm (edge cases: ease_factor floor, interval calculation)
- [x] 7.10 Viết property-based tests cho Properties 23–28 (vocabulary dedup, flashcard auto-creation, SM-2 correctness, no duplicate entries) — minimum 100 iterations

## Phase 8: Backend — Analytics Module

- [x] 8.1 Implement AnalyticsModule: consume event `session.completed`, cập nhật aggregated stats cho user
- [x] 8.2 Implement `GET /api/v1/analytics/dashboard` — dữ liệu dashboard: total sessions, overall accuracy trend, accuracy per Part, total vocabulary saved, cards due today
- [x] 8.3 Implement `GET /api/v1/analytics/sessions` — lịch sử sessions với pagination, filter by date range
- [x] 8.4 Implement `GET /api/v1/analytics/progress` — báo cáo tiến độ với time range filter (7/30/90 ngày / all time), accuracy per Part dưới dạng chart data
- [x] 8.5 Implement weak areas identification: tìm 3 Parts có accuracy thấp nhất, hiển thị trong "Areas for Improvement"
- [x] 8.6 Implement `GET /api/v1/analytics/recommendations` — gợi ý học tập cá nhân hóa dựa trên weak areas và error categorization
- [x] 8.7 Viết unit tests cho Analytics service (stats calculation, weak areas identification)

## Phase 9: Backend — Admin Module

- [x] 9.1 Implement `GET /api/v1/admin/users` — danh sách users với filter và pagination
- [x] 9.2 Implement AI config management: `GET /api/v1/admin/ai-config` và `PATCH /api/v1/admin/ai-config` — cập nhật rate limit và tier config
- [x] 9.3 Implement `GET /api/v1/admin/ai-reports` — xem danh sách explanations bị flag
- [x] 9.4 Implement AI Prompt versioning: `GET /api/v1/admin/ai-prompts`, `POST /api/v1/admin/ai-prompts`, `PATCH /api/v1/admin/ai-prompts/:id/activate` — chỉ một version active per type
- [x] 9.5 Implement Feature Flags: `GET /api/v1/admin/feature-flags` và `PATCH /api/v1/admin/feature-flags/:key` — bật/tắt features không cần deploy
- [x] 9.6 Implement `GET /api/v1/admin/audit-logs` — xem audit log với filter by entity_type, actor, date range
- [x] 9.7 Implement AuditLog middleware: tự động ghi log cho tất cả Admin actions (CREATE/UPDATE/DELETE/ACTIVATE/DEACTIVATE) với before/after state snapshots
- [x] 9.8 Implement `GET /api/v1/health` — health check endpoint trả về status của DB, Redis, và AI Provider
- [x] 9.9 Implement `GET /api/v1/metrics` — Prometheus metrics: API response time (p50/p95/p99), error rate per endpoint, AI request latency

## Phase 10: Backend — Notification & Media Module

- [x] 10.1 Implement NotificationModule: consume event `suspicious.login`, gửi email cảnh báo qua SMTP (Resend/SendGrid)
- [x] 10.2 Implement email templates: suspicious login alert, password reset, account deletion confirmation
- [x] 10.3 Implement MediaModule: serve audio files qua CDN (Cloudflare), implement fallback origin server khi CDN fail
- [x] 10.4 Implement audio preloading hint trong session response (trả về URL của audio câu tiếp theo để frontend preload)

## Phase 11: Frontend — Auth & Layout

- [x] 11.1 Tạo layout chính với navigation, responsive từ 320px đến 2560px, hỗ trợ dark/light mode
- [x] 11.2 Implement trang đăng ký `/register` với form validation (email format, password ≥ 8 ký tự), hiển thị lỗi từ API
- [x] 11.3 Implement trang đăng nhập `/login` với email/password form, OAuth buttons (Google, Facebook)
- [x] 11.4 Implement OAuth callback handler `/oauth-callback` — xử lý redirect từ OAuth provider
- [x] 11.5 Implement silent token refresh: TanStack Query interceptor tự động gọi `/auth/refresh` khi access token hết hạn, không yêu cầu user re-login
- [x] 11.6 Implement language switcher (Tiếng Việt / English) không cần reload trang, lưu preference vào localStorage và user profile
- [x] 11.7 Implement Zustand auth store: lưu user info, access token, xử lý logout

## Phase 12: Frontend — Practice & Test Interface

- [x] 12.1 Tạo trang chọn luyện tập `/practice` — chọn Part(s), số câu (5–100), bắt đầu session
- [x] 12.2 Implement `QuestionCard` component — hiển thị câu hỏi, answer options, trạng thái đã chọn/chưa chọn
- [x] 12.3 Implement `AudioPlayer` component — phát audio cho Listening questions, preload audio câu tiếp theo, hiển thị lỗi và retry khi audio fail
- [x] 12.4 Implement `TimerDisplay` component — đồng hồ đếm ngược chính xác đến 1 giây, cảnh báo khi còn ít thời gian
- [x] 12.5 Implement trang luyện tập `/practice/[sessionId]` — hiển thị câu hỏi, nộp đáp án, điều hướng giữa các câu, offline resilience (lưu answers vào localStorage khi mất mạng)
- [x] 12.6 Implement `SessionSummary` component — hiển thị kết quả sau khi hoàn thành: tổng câu, đúng/sai, accuracy, thời gian
- [x] 12.7 Tạo trang thi thử `/test` — chọn Full Test (L&R 200 câu / 4 Skills), bắt đầu session
- [x] 12.8 Implement trang thi thử `/test/[sessionId]` — Full Test mode với navigation restriction, không cho pause, auto-submit khi hết giờ, hiển thị điểm TOEIC ước tính sau khi xong
- [x] 12.9 Implement session resume: khi user quay lại trang session đang dở, tự động resume từ checkpoint

## Phase 13: Frontend — AI Features

- [x] 13.1 Implement `DictionaryPopup` component — popup tra từ điển khi highlight text trong câu hỏi, hiển thị definition EN/VI, IPA, part of speech, examples, synonyms, antonyms
- [x] 13.2 Implement dictionary search bar — cho phép user gõ từ để tra, poll job status, hiển thị loading state
- [x] 13.3 Implement `ExplanationPanel` component — hiển thị AI explanation sau khi nộp đáp án: correct answer rationale, incorrect answer rationales, TOEIC tip
- [x] 13.4 Implement `ChatInterface` component — chat follow-up với AI về câu hỏi, hiển thị conversation history, gửi message mới
- [x] 13.5 Implement "Report explanation" button — cho phép user báo cáo explanation sai/không hữu ích
- [x] 13.6 Implement "Save word" button trong DictionaryPopup — lưu từ vào vocabulary list, hiển thị thông báo nếu từ đã tồn tại

## Phase 14: Frontend — Vocabulary & Flashcard

- [x] 14.1 Tạo trang vocabulary `/vocabulary` — danh sách từ vựng cá nhân, sort by date saved, search bar, nút xóa từng từ
- [x] 14.2 Tạo trang flashcard `/flashcards` — hiển thị `FlashcardViewer` với flip animation (front: word, back: definition + IPA + example)
- [x] 14.3 Implement `RatingButtons` component — nút Easy/Medium/Hard, gọi API rate, chuyển sang card tiếp theo
- [x] 14.4 Hiển thị số cards due hôm nay trên dashboard và navigation badge

## Phase 15: Frontend — Analytics Dashboard

- [x] 15.1 Tạo trang dashboard `/dashboard` — tổng quan: total sessions, accuracy trend (line chart), accuracy per Part (bar chart), vocabulary count, cards due
- [x] 15.2 Implement `AccuracyChart` component — line chart accuracy theo thời gian với time range selector (7/30/90 ngày / all time)
- [x] 15.3 Implement `PartBreakdown` component — bar chart accuracy theo từng Part
- [x] 15.4 Implement `WeakAreasPanel` component — hiển thị 3 Parts yếu nhất, nút "Luyện tập ngay" pre-select Part đó
- [x] 15.5 Tạo trang progress report `/dashboard/progress` — báo cáo chi tiết với error categorization theo grammar/skill type

## Phase 16: Frontend — Admin Panel

- [x] 16.1 Tạo Admin layout với sidebar navigation, chỉ accessible với role ADMIN
- [x] 16.2 Tạo trang quản lý câu hỏi `/admin/questions` — danh sách, filter, tạo mới, sửa, xóa, import file
- [x] 16.3 Tạo trang quản lý users `/admin/users` — danh sách users, filter, xem thông tin
- [x] 16.4 Tạo trang cài đặt `/admin/settings` — quản lý AI config, feature flags, AI prompt versions, xem audit logs
- [x] 16.5 Implement AI prompt editor — tạo prompt version mới, preview với sample data, kích hoạt version

## Phase 17: Property-Based Tests (Backend)

- [x] 17.1 Cài đặt fast-check cho backend test suite
- [x] 17.2 Viết property test cho Property 16: Session stats mathematical consistency — `correct_count + incorrect_count = total_questions` và `accuracy = correct/total * 100` cho mọi phân bổ đáp án
- [x] 17.3 Viết property test cho Property 28: SM-2 algorithm correctness — `ease_factor` không bao giờ xuống dưới 1.3, `next_review_date` luôn ≥ today, interval tăng khi Easy và giảm khi Hard
- [x] 17.4 Viết property test cho Property 36: Answer submission idempotency — nộp cùng một answer nhiều lần với cùng idempotency_key không tạo duplicate records
- [x] 17.5 Viết property test cho Property 21: Dictionary cache — sau khi lookup thành công, lookup lại cùng từ không gọi AI Provider thêm lần nào
- [x] 17.6 Viết property test cho Property 18: TOEIC score range — mọi kết quả thi đều cho điểm trong khoảng 10–990 và monotonically non-decreasing theo số câu đúng
- [x] 17.7 Viết property test cho Property 24: No duplicate vocabulary — thêm cùng một từ (kể cả khác casing/whitespace) không tạo duplicate entry
- [x] 17.8 Viết property test cho Property 4: Login round-trip — đăng ký thành công với email/password hợp lệ, sau đó đăng nhập với cùng credentials phải thành công
- [x] 17.9 Viết property test cho Property 11: Single-choice constraint — mọi câu hỏi single-choice đều có đúng 1 đáp án đúng
- [x] 17.10 Viết property test cho Property 14: Session parts filter — mọi câu hỏi trong session đều thuộc các Parts đã chọn

## Phase 18: Integration & E2E Tests

- [x] 18.1 Viết integration tests cho Auth flows: OAuth callback, token refresh, logout invalidation (dùng Jest + Supertest + test DB)
- [x] 18.2 Viết integration tests cho file import: Excel/CSV/JSON với valid và invalid data, kiểm tra partial failure response
- [x] 18.3 Viết integration tests cho AI integration: dictionary lookup với mocked AI provider, cache behavior
- [x] 18.4 Viết integration tests cho media delivery: audio CDN fallback behavior
- [x] 18.5 Viết E2E test (Playwright) cho critical journey 1: Đăng ký → Đăng nhập → Bắt đầu luyện tập → Hoàn thành → Xem kết quả
- [x] 18.6 Viết E2E test (Playwright) cho critical journey 2: Tra từ điển → Lưu từ vựng → Ôn tập flashcard
- [x] 18.7 Viết E2E test (Playwright) cho critical journey 3: Thi thử full test → Xem điểm → Xem dashboard analytics

## Phase 19: Security & Compliance

- [x] 19.1 Kiểm tra và đảm bảo HTTPS/TLS 1.2+ cho tất cả connections
- [x] 19.2 Đảm bảo không expose passwords, tokens, API keys trong client-side code hoặc API responses
- [x] 19.3 Implement GDPR compliance: Privacy Policy page, Terms of Service page, explicit consent checkbox khi đăng ký
- [x] 19.4 Implement data export endpoint (`GET /api/v1/users/me/export`) trả về JSON/CSV đầy đủ
- [x] 19.5 Implement account deletion flow với email confirmation (Requirement 17.4)
- [x] 19.6 Cấu hình CORS, Helmet, rate limiting middleware cho NestJS

## Phase 20: Performance & Observability

- [x] 20.1 Implement question list caching với Redis (key: `questions:part:{part}:diff:{diff}`, TTL configurable)
- [x] 20.2 Implement Prometheus metrics endpoint (`/api/v1/metrics`): API response time (p50/p95/p99), error rate per endpoint, AI request latency
- [x] 20.3 Cấu hình alerting: khi error rate vượt threshold trong 5 phút rolling window, gửi alert qua email/webhook
- [x] 20.4 Implement structured logging cho tất cả critical events (5xx errors, AI Provider failures)
- [x] 20.5 Cấu hình automated daily backups (Supabase point-in-time recovery), verify backup integrity, alert khi backup fail
- [x] 20.6 Implement API deprecation warning header cho các API versions scheduled for retirement
- [x] 20.7 Kiểm tra WCAG 2.1 Level AA compliance: keyboard navigation, ARIA labels cho tất cả interactive elements
- [x] 20.8 Performance audit: đảm bảo page load ≤ 3 giây trên 10 Mbps, audio preloading hoạt động đúng
