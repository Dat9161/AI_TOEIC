# Design Document: TOEIC Practice Platform

## Overview

TOEIC Practice Platform là một ứng dụng web luyện thi TOEIC tích hợp AI, hỗ trợ cả định dạng TOEIC 2 kỹ năng (Listening & Reading) và 4 kỹ năng. Hệ thống cung cấp ngân hàng câu hỏi, engine luyện tập và thi thử, từ điển AI, quản lý từ vựng cá nhân với flashcard spaced repetition, và dashboard thống kê học tập.

### Mục tiêu thiết kế

- **Tách biệt mối quan tâm**: Frontend (Next.js) và Backend (NestJS) là hai service độc lập, giao tiếp qua REST API có versioning.
- **Khả năng mở rộng**: Kiến trúc module hóa cho phép thêm tính năng mới mà không ảnh hưởng các module hiện có.
- **Kiểm soát chi phí AI**: Caching, rate limiting, và queue xử lý AI requests để tối ưu chi phí.
- **Non-blocking AI**: AI requests được xử lý async để không block API thread.
- **Bảo mật theo chiều sâu**: JWT với access/refresh token rotation, bcrypt password hashing, HTTPS bắt buộc.
- **Trải nghiệm người dùng mượt mà**: Offline resilience, audio preloading, và responsive design từ 320px đến 2560px.

---

## Architecture

### Kiến trúc tổng thể

Hệ thống sử dụng kiến trúc **Client-Server tách biệt** với hai deployment unit chính:

```mermaid
graph TB
    subgraph "Client Layer"
        Browser["Browser / Mobile Browser"]
    end

    subgraph "Frontend — Vercel"
        NextApp["Next.js 14+ App\n(App Router, TypeScript)\nTailwind CSS + shadcn/ui\nZustand + TanStack Query"]
    end

    subgraph "Backend — Railway"
        NestAPI["NestJS REST API\n(TypeScript, Prisma ORM)\n/api/v1/..."]
        BullQueue["Bull Queue\n(AI Request Queue)"]
        EventBus["EventBus\n(Redis Pub/Sub)"]
    end

    subgraph "Data Layer"
        Postgres["PostgreSQL\n(Supabase)"]
        Redis["Redis\n(Upstash)"]
        Storage["Object Storage\n(Supabase Storage)"]
    end

    subgraph "External Services"
        AIProvider["AI Provider\n(OpenAI GPT-4o\nconfigurable)"]
        OAuthProvider["OAuth Providers\n(Google, Facebook)"]
        CDN["CDN\n(Cloudflare)"]
        SMTP["Email Service\n(Resend / SendGrid)"]
    end

    Browser --> NextApp
    NextApp --> NestAPI
    NestAPI --> Postgres
    NestAPI --> Redis
    NestAPI --> Storage
    NestAPI --> BullQueue
    NestAPI --> EventBus
    BullQueue --> AIProvider
    NestAPI --> OAuthProvider
    Storage --> CDN
    CDN --> Browser
    NestAPI --> SMTP
```

### Kiến trúc Module NestJS Backend

```mermaid
graph LR
    subgraph "NestJS Application"
        AuthModule["Auth Module\n(JWT, OAuth, Rate Limit)"]
        UserModule["User Module\n(Profile, Settings)"]
        QuestionModule["Question Module\n(Bank, Import, Tags)"]
        PracticeModule["Practice Module\n(Session, Engine)"]
        AIModule["AI Module\n(Dictionary, Explanation)"]
        VocabModule["Vocabulary Module\n(Personal List)"]
        FlashcardModule["Flashcard Module\n(SM-2 Algorithm)"]
        AnalyticsModule["Analytics Module\n(Stats, Reports)"]
        MediaModule["Media Module\n(Audio, CDN)"]
        AdminModule["Admin Module\n(Content Management)"]
        EventBus["EventBus\n(Redis Pub/Sub)"]
        NotificationModule["Notification Module\n(Email Alerts)"]
    end

    AuthModule --> UserModule
    PracticeModule --> QuestionModule
    PracticeModule --> AnalyticsModule
    AIModule --> VocabModule
    VocabModule --> FlashcardModule
    PracticeModule --> EventBus
    VocabModule --> EventBus
    AuthModule --> EventBus
    AIModule --> EventBus
    EventBus --> AnalyticsModule
    EventBus --> FlashcardModule
    EventBus --> NotificationModule
```

### Event Bus (Internal — Redis Pub/Sub)

Hệ thống sử dụng **Redis Pub/Sub** làm internal event bus để tách biệt các module và xử lý side effects bất đồng bộ.

```mermaid
graph LR
    NestAPI["NestJS API"] --> EventBus["EventBus\n(Redis Pub/Sub)"]
    EventBus --> AnalyticsModule["AnalyticsModule\n(consume: session.completed)"]
    EventBus --> FlashcardModule["FlashcardModule\n(consume: vocabulary.saved)"]
    EventBus --> NotificationModule["NotificationModule\n(consume: suspicious.login)"]
    EventBus --> AIUsageLog["AIUsageLog\n(consume: ai.request.completed)"]
```

**Danh sách events chính:**

| Event | Publisher | Consumer | Mô tả |
|-------|-----------|----------|-------|
| `session.completed` | PracticeModule | AnalyticsModule | Cập nhật stats sau khi session xong |
| `vocabulary.saved` | VocabModule | FlashcardModule | Tự động tạo flashcard |
| `suspicious.login` | AuthModule | NotificationModule | Gửi email cảnh báo |
| `ai.request.completed` | AIModule | AIUsageLog | Ghi log usage |

### Luồng xác thực (Auth Flow)

```mermaid
sequenceDiagram
    participant C as Client
    participant API as NestJS API
    participant DB as PostgreSQL
    participant Cache as Redis

    C->>API: POST /api/v1/auth/login
    API->>DB: Verify credentials (bcrypt compare)
    DB-->>API: User record
    API->>API: Generate access_token (15min) + refresh_token (30d)
    API->>Cache: Store refresh_token hash (TTL 30d)
    API-->>C: { access_token, refresh_token }

    Note over C,API: Subsequent requests
    C->>API: GET /api/v1/... (Authorization: Bearer access_token)
    API->>API: Verify JWT signature + expiry
    API-->>C: Response

    Note over C,API: Token refresh
    C->>API: POST /api/v1/auth/refresh (refresh_token)
    API->>Cache: Validate refresh_token hash
    API->>API: Issue new access_token + rotate refresh_token
    API-->>C: { access_token, refresh_token }
```

### Luồng AI Request với Queue và Cache (Async Pattern)

```mermaid
sequenceDiagram
    participant C as Client
    participant API as NestJS API
    participant Cache as Redis
    participant Queue as Bull Queue
    participant AI as AI Provider

    C->>API: POST /api/v1/ai/dictionary { word }
    API->>Cache: GET ai:dict:{word}
    alt Cache hit
        Cache-->>API: Cached result
        API-->>C: 200 { data: cached }
    else Cache miss
        API->>API: Check user rate limit (Redis counter)
        alt Rate limit exceeded
            API-->>C: 429 Too Many Requests
        else Within limit
            API->>Queue: Enqueue AI job (FIFO)
            API-->>C: 202 { job_id, status: "queued" }
            Note over C,API: Client polls for result
            C->>API: GET /api/v1/ai/jobs/:jobId
            Queue->>AI: Call AI Provider API
            AI-->>Queue: Response
            Queue->>Cache: SET ai:dict:{word} (TTL configurable)
            API-->>C: 200 { data: result } (khi job done)
        end
    end
```

> **Lưu ý**: Với dictionary lookup, hệ thống cũng hỗ trợ **Server-Sent Events (SSE)** để streaming kết quả thay vì polling, giúp trải nghiệm người dùng mượt mà hơn.

---

## Components and Interfaces

### REST API Endpoints (v1)

Tất cả endpoints đều có prefix `/api/v1/`. Các endpoint yêu cầu xác thực sử dụng `Authorization: Bearer <access_token>`.

#### Auth Module

| Method | Endpoint | Auth | Mô tả |
|--------|----------|------|-------|
| POST | `/auth/register` | Public | Đăng ký tài khoản mới |
| POST | `/auth/login` | Public | Đăng nhập email/password |
| POST | `/auth/oauth/:provider` | Public | OAuth login (google, facebook) |
| POST | `/auth/refresh` | Public | Refresh access token |
| POST | `/auth/logout` | User | Đăng xuất, invalidate refresh token |
| POST | `/auth/forgot-password` | Public | Yêu cầu reset password |
| POST | `/auth/reset-password` | Public | Đặt lại password |

#### User Module

| Method | Endpoint | Auth | Mô tả |
|--------|----------|------|-------|
| GET | `/users/me` | User | Lấy thông tin profile |
| PATCH | `/users/me` | User | Cập nhật profile |
| DELETE | `/users/me` | User | Yêu cầu xóa tài khoản |
| GET | `/users/me/export` | User | Export dữ liệu cá nhân (JSON/CSV) |

#### Question Module

| Method | Endpoint | Auth | Mô tả |
|--------|----------|------|-------|
| GET | `/questions` | User | Lấy danh sách câu hỏi (filter by part, difficulty, topic) |
| GET | `/questions/:id` | User | Lấy chi tiết câu hỏi |
| POST | `/questions` | Admin | Thêm câu hỏi mới |
| PUT | `/questions/:id` | Admin | Sửa câu hỏi |
| DELETE | `/questions/:id` | Admin | Xóa câu hỏi |
| POST | `/questions/import` | Admin | Import từ file (Excel/CSV/JSON) |
| GET | `/passages` | User | Lấy danh sách passage |
| POST | `/passages` | Admin | Tạo passage mới |

#### Practice Module

| Method | Endpoint | Auth | Mô tả |
|--------|----------|------|-------|
| POST | `/sessions` | User | Tạo session luyện tập mới |
| GET | `/sessions/:id` | User | Lấy trạng thái session |
| POST | `/sessions/:id/answers` | User | Nộp câu trả lời (idempotent) |
| POST | `/sessions/:id/complete` | User | Hoàn thành session |
| GET | `/sessions/:id/review` | User | Xem lại kết quả session |
| POST | `/sessions/:id/resume` | User | Tiếp tục session bị gián đoạn |

#### AI Module

| Method | Endpoint | Auth | Mô tả |
|--------|----------|------|-------|
| POST | `/ai/dictionary` | User | Tra từ điển AI (async — trả về job_id) |
| GET | `/ai/jobs/:jobId` | User | Poll trạng thái AI job |
| POST | `/ai/explain/:questionId` | User | Giải thích câu hỏi |
| POST | `/ai/chat/sessions` | User | Tạo chat session mới cho một question |
| POST | `/ai/chat/sessions/:chatSessionId/messages` | User | Gửi message trong chat session |
| GET | `/ai/chat/sessions/:chatSessionId/messages` | User | Lấy lịch sử chat |
| POST | `/ai/reports/:explanationId/flag` | User | Báo cáo giải thích sai |

#### Vocabulary Module

| Method | Endpoint | Auth | Mô tả |
|--------|----------|------|-------|
| GET | `/vocabulary` | User | Lấy danh sách từ vựng cá nhân |
| POST | `/vocabulary` | User | Lưu từ mới |
| DELETE | `/vocabulary/:id` | User | Xóa từ |
| GET | `/vocabulary/search` | User | Tìm kiếm trong danh sách |

#### Flashcard Module

| Method | Endpoint | Auth | Mô tả |
|--------|----------|------|-------|
| GET | `/flashcards/due` | User | Lấy danh sách card đến hạn ôn |
| POST | `/flashcards/:id/rate` | User | Đánh giá card (Easy/Medium/Hard) |
| GET | `/flashcards/stats` | User | Thống kê flashcard |

#### Analytics Module

| Method | Endpoint | Auth | Mô tả |
|--------|----------|------|-------|
| GET | `/analytics/dashboard` | User | Dữ liệu dashboard tổng quan |
| GET | `/analytics/sessions` | User | Lịch sử sessions |
| GET | `/analytics/progress` | User | Báo cáo tiến độ (filter by time range) |
| GET | `/analytics/recommendations` | User | Gợi ý học tập cá nhân hóa |

#### Admin Module

| Method | Endpoint | Auth | Mô tả |
|--------|----------|------|-------|
| GET | `/admin/users` | Admin | Quản lý người dùng |
| GET | `/admin/ai-config` | Admin | Xem cấu hình AI |
| PATCH | `/admin/ai-config` | Admin | Cập nhật rate limit, tier config |
| GET | `/admin/ai-reports` | Admin | Xem báo cáo giải thích sai |
| GET | `/admin/sync-config` | Admin | Cấu hình đồng bộ câu hỏi |
| POST | `/admin/sync-questions` | Admin | Trigger đồng bộ câu hỏi thủ công |
| GET | `/admin/ai-prompts` | Admin | Xem tất cả prompt versions |
| POST | `/admin/ai-prompts` | Admin | Tạo prompt version mới |
| PATCH | `/admin/ai-prompts/:id/activate` | Admin | Kích hoạt một prompt version |
| GET | `/admin/feature-flags` | Admin | Xem tất cả feature flags |
| PATCH | `/admin/feature-flags/:key` | Admin | Bật/tắt feature flag |
| GET | `/admin/audit-logs` | Admin | Xem audit log (filter by entity_type, actor, date range) |

#### System Endpoints

| Method | Endpoint | Auth | Mô tả |
|--------|----------|------|-------|
| GET | `/health` | Public | Health check |
| GET | `/metrics` | Internal | Prometheus metrics |

### Frontend Components (Next.js)

```
app/
├── (auth)/
│   ├── login/page.tsx
│   ├── register/page.tsx
│   └── oauth-callback/page.tsx
├── (dashboard)/
│   ├── dashboard/page.tsx          # Analytics dashboard
│   ├── practice/
│   │   ├── page.tsx                # Chọn Part để luyện tập
│   │   └── [sessionId]/page.tsx    # Giao diện luyện tập
│   ├── test/
│   │   ├── page.tsx                # Chọn loại thi thử
│   │   └── [sessionId]/page.tsx    # Giao diện thi thử
│   ├── vocabulary/page.tsx         # Danh sách từ vựng
│   ├── flashcards/page.tsx         # Ôn tập flashcard
│   └── profile/page.tsx
├── admin/
│   ├── questions/page.tsx
│   ├── users/page.tsx
│   └── settings/page.tsx
└── (public)/
    ├── page.tsx                    # Landing page
    ├── privacy/page.tsx
    └── terms/page.tsx

components/
├── practice/
│   ├── QuestionCard.tsx            # Hiển thị câu hỏi
│   ├── AudioPlayer.tsx             # Phát audio Listening
│   ├── AnswerOptions.tsx           # Các lựa chọn đáp án
│   ├── TimerDisplay.tsx            # Đồng hồ đếm ngược
│   └── SessionSummary.tsx          # Tóm tắt kết quả
├── ai/
│   ├── DictionaryPopup.tsx         # Popup tra từ điển
│   ├── ExplanationPanel.tsx        # Panel giải thích AI
│   └── ChatInterface.tsx           # Chat follow-up
├── flashcard/
│   ├── FlashcardViewer.tsx         # Hiển thị flashcard
│   └── RatingButtons.tsx           # Nút Easy/Medium/Hard
├── analytics/
│   ├── AccuracyChart.tsx           # Biểu đồ accuracy
│   ├── PartBreakdown.tsx           # Breakdown theo Part
│   └── WeakAreasPanel.tsx          # Khu vực cần cải thiện
└── ui/                             # shadcn/ui components
```

---

## Data Models

### Entity Relationship Diagram

```mermaid
erDiagram
    User {
        uuid id PK
        string email UK
        string password_hash "nullable (OAuth users)"
        string display_name
        string avatar_url
        enum role "USER | ADMIN"
        enum subscription_tier "FREE | PREMIUM"
        string preferred_language "vi | en"
        boolean is_active
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at "soft delete"
    }

    OAuthAccount {
        uuid id PK
        uuid user_id FK
        string provider "google | facebook"
        string provider_account_id UK
        timestamp created_at
    }

    RefreshToken {
        uuid id PK
        uuid user_id FK
        string token_hash UK
        timestamp expires_at
        boolean is_revoked
        string ip_address
        timestamp created_at
    }

    Passage {
        uuid id PK
        text content
        string image_url "nullable"
        timestamp created_at
        timestamp updated_at
    }

    Question {
        uuid id PK
        uuid passage_id FK "nullable"
        enum toeic_format "L_R | FOUR_SKILLS"
        int part_number "1-7"
        enum skill "LISTENING | READING | SPEAKING | WRITING"
        enum difficulty "EASY | MEDIUM | HARD"
        string topic
        enum question_type "SINGLE_CHOICE | MULTIPLE_CHOICE | FILL_IN_THE_BLANK"
        text question_text
        text explanation
        string audio_url "nullable"
        text transcript "nullable"
        int order_in_passage "nullable"
        boolean is_active
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at "nullable — soft delete"
    }

    AnswerOption {
        uuid id PK
        uuid question_id FK
        string label "A | B | C | D"
        text content
        boolean is_correct
    }

    Session {
        uuid id PK
        uuid user_id FK
        enum session_type "PRACTICE | FULL_TEST"
        enum toeic_format "L_R | FOUR_SKILLS"
        int[] selected_parts
        int total_questions
        int correct_count
        int incorrect_count
        float accuracy_percentage
        int time_taken_seconds
        enum status "IN_PROGRESS | COMPLETED | INTERRUPTED"
        timestamp started_at
        timestamp completed_at
        timestamp expires_at "server-computed: started_at + time_limit_seconds"
        int time_limit_seconds "official time limit, stored at session creation"
        int elapsed_seconds "server-tracked elapsed time, updated on checkpoint"
        jsonb checkpoint_data "last known state for resume"
    }

    SessionAnswer {
        uuid id PK
        uuid session_id FK
        uuid question_id FK
        string selected_answer "nullable"
        boolean is_correct
        int time_spent_seconds
        string idempotency_key UK "UNIQUE — prevents duplicate submissions"
        timestamp answered_at
        "UNIQUE CONSTRAINT: (session_id, question_id)"
    }

    VocabularyEntry {
        uuid id PK
        uuid user_id FK
        string word "original casing preserved"
        string normalized_word "lower(trim(word)) — used for dedup"
        text definition_en
        text definition_vi
        string pronunciation_ipa
        string part_of_speech
        text[] example_sentences
        text[] synonyms
        text[] antonyms
        timestamp saved_at
        "UNIQUE CONSTRAINT: (user_id, normalized_word)"
    }

    Flashcard {
        uuid id PK
        uuid vocabulary_entry_id FK
        uuid user_id FK
        date next_review_date
        int interval_days
        float ease_factor
        int repetition_count
        timestamp last_reviewed_at
    }

    AIDictionaryCache {
        uuid id PK
        string word_key UK "normalized lowercase"
        jsonb result_data
        timestamp cached_at
        timestamp expires_at
    }

    AIExplanation {
        uuid id PK
        uuid question_id FK
        uuid user_id FK
        text explanation_text
        int token_count
        boolean is_flagged
        timestamp created_at
    }

    AIChatSession {
        uuid id PK
        uuid question_id FK
        uuid user_id FK
        timestamp started_at
        timestamp last_message_at
        boolean is_active
    }

    AIChatMessage {
        uuid id PK
        uuid chat_session_id FK "groups messages in one conversation"
        uuid question_id FK
        uuid user_id FK
        enum role "USER | ASSISTANT"
        text content
        int token_count
        timestamp created_at
    }

    AIUsageLog {
        uuid id PK
        uuid user_id FK
        enum request_type "DICTIONARY | EXPLANATION | CHAT"
        int token_count
        string ai_provider
        timestamp created_at
    }

    SecurityLog {
        uuid id PK
        uuid user_id FK "nullable"
        enum event_type "LOGIN_SUCCESS | LOGIN_FAILED | PASSWORD_CHANGE | ACCOUNT_LOCKED | SUSPICIOUS_LOGIN"
        string ip_address
        string user_agent
        jsonb metadata
        timestamp created_at
    }

    AIPromptConfig {
        uuid id PK
        enum prompt_type "DICTIONARY | EXPLANATION | CHAT"
        int version "auto-increment per type"
        text prompt_template "Handlebars/Mustache template"
        boolean is_active "only one active per type"
        string created_by FK "Admin user_id"
        timestamp created_at
        timestamp activated_at "nullable"
    }

    FeatureFlag {
        uuid id PK
        string flag_key UK "e.g., 'ai_explanation_enabled'"
        boolean is_enabled
        jsonb config "optional config payload"
        string description
        timestamp updated_at
        string updated_by FK "Admin user_id"
    }

    AuditLog {
        uuid id PK
        uuid actor_id FK "Admin user_id who performed the action"
        string entity_type "e.g., 'Question', 'User', 'AIPromptConfig'"
        uuid entity_id "ID of the affected entity"
        enum action "CREATE | UPDATE | DELETE | ACTIVATE | DEACTIVATE"
        jsonb before_state "nullable — snapshot before change"
        jsonb after_state "nullable — snapshot after change"
        string ip_address
        timestamp created_at
    }

    User ||--o{ OAuthAccount : "has"
    User ||--o{ RefreshToken : "has"
    User ||--o{ Session : "takes"
    User ||--o{ VocabularyEntry : "saves"
    User ||--o{ Flashcard : "reviews"
    User ||--o{ AIExplanation : "requests"
    User ||--o{ AIChatSession : "starts"
    User ||--o{ AIChatMessage : "sends"
    User ||--o{ AIUsageLog : "generates"
    User ||--o{ SecurityLog : "triggers"
    User ||--o{ AuditLog : "performs"
    Session ||--o{ SessionAnswer : "contains"
    Question ||--o{ AnswerOption : "has"
    Question ||--o{ SessionAnswer : "answered in"
    Question ||--o{ AIExplanation : "explained by"
    Question ||--o{ AIChatSession : "discussed in"
    AIChatSession ||--o{ AIChatMessage : "contains"
    Passage ||--o{ Question : "groups"
    VocabularyEntry ||--|| Flashcard : "generates"
```

### Prisma Schema (tóm tắt các model chính)

```prisma
// Enums
enum Role { USER ADMIN }
enum SubscriptionTier { FREE PREMIUM }
enum ToeicFormat { L_R FOUR_SKILLS }
enum Skill { LISTENING READING SPEAKING WRITING }
enum Difficulty { EASY MEDIUM HARD }
enum QuestionType { SINGLE_CHOICE MULTIPLE_CHOICE FILL_IN_THE_BLANK }
enum SessionType { PRACTICE FULL_TEST }
enum SessionStatus { IN_PROGRESS COMPLETED INTERRUPTED }
enum AIRequestType { DICTIONARY EXPLANATION CHAT }
enum SecurityEventType {
  LOGIN_SUCCESS LOGIN_FAILED PASSWORD_CHANGE
  ACCOUNT_LOCKED SUSPICIOUS_LOGIN
}

// Indexes quan trọng
// Question: (part_number, difficulty, skill, is_active), soft delete via deleted_at — filter WHERE deleted_at IS NULL in all queries
// Session: (user_id, status, started_at)
// SessionAnswer: UNIQUE(session_id, question_id), UNIQUE(idempotency_key)
// VocabularyEntry: UNIQUE(user_id, normalized_word) — replaces UNIQUE(user_id, word)
// Flashcard: (user_id, next_review_date)
// AIUsageLog: (user_id, created_at) — cho rate limiting
// AIDictionaryCache: (word_key) UNIQUE, (expires_at) — cho cleanup
```

### Caching Strategy (Redis)

| Key Pattern | TTL | Mô tả |
|-------------|-----|-------|
| `ai:dict:{normalized_word}` | Configurable (default 7 ngày) | Cache kết quả tra từ điển |
| `rate:ai:{user_id}:{date}` | 24 giờ | Đếm số AI requests trong ngày |
| `session:checkpoint:{session_id}` | = session expires_at | Checkpoint session để resume |
| `questions:part:{part}:diff:{diff}` | Configurable (default 1 giờ) | Cache danh sách câu hỏi |
| `login:attempts:{email}` | 15 phút | Đếm số lần đăng nhập sai |
| `refresh:token:{token_hash}` | 30 ngày | Validate refresh token |

### SM-2 Spaced Repetition Algorithm

Flashcard_System triển khai thuật toán SM-2:

```
Sau mỗi lần đánh giá:
- Easy (q=5):   new_interval = interval * ease_factor; ease_factor += 0.1
- Medium (q=3): new_interval = interval (không đổi); ease_factor không đổi
- Hard (q=1):   new_interval = max(1, interval * 0.5); ease_factor = max(1.3, ease_factor - 0.2)

next_review_date = today + new_interval (days)
ease_factor khởi tạo = 2.5, tối thiểu = 1.3
interval khởi tạo = 1 ngày
```

### Feature Flags

Hệ thống sử dụng **Feature Flag** để bật/tắt tính năng mà không cần deploy lại. Admin có thể quản lý qua `/admin/feature-flags`.

**Danh sách flags mặc định:**

| Flag Key | Default | Mô tả |
|----------|---------|-------|
| `ai_explanation_enabled` | true | Bật/tắt AI explanation |
| `ai_dictionary_enabled` | true | Bật/tắt AI dictionary |
| `full_test_nav_restriction` | true | Giới hạn navigation trong Full Test |
| `ai_chat_enabled` | true | Bật/tắt AI chat |

### AI Prompt Versioning

Mỗi loại AI prompt (`DICTIONARY`, `EXPLANATION`, `CHAT`) có thể có nhiều versions. Chỉ một version được `is_active = true` tại một thời điểm. Admin có thể tạo version mới và kích hoạt qua `/admin/ai-prompts`.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*


### Property 1: Đăng ký tài khoản hợp lệ thành công

*For any* valid email address and password of length ≥ 8 characters, submitting a registration request SHALL result in a new user account being created and retrievable in the system.

**Validates: Requirements 1.1**

---

### Property 2: Email trùng lặp bị từ chối

*For any* email address that is already associated with an existing account, attempting to register a new account with that same email SHALL return an error response indicating the email is already in use, and no new account SHALL be created.

**Validates: Requirements 1.2**

---

### Property 3: Email không hợp lệ bị từ chối trước khi xử lý

*For any* string that does not conform to a valid email format (e.g., missing "@", missing domain, empty string), submitting it as the email field in a registration request SHALL return a validation error, and no account creation SHALL be attempted.

**Validates: Requirements 1.3**

---

### Property 4: Đăng nhập round-trip sau đăng ký

*For any* valid email and password combination used to successfully register an account, subsequently submitting those same credentials in a login request SHALL return a successful authentication response with valid tokens.

**Validates: Requirements 1.4**

---

### Property 5: Thông tin đăng nhập sai bị từ chối

*For any* registered user account, submitting a login request with an incorrect password SHALL return an error response and SHALL NOT issue any access or refresh token.

**Validates: Requirements 1.5**

---

### Property 6: Token expiry trong giới hạn quy định

*For any* successful login, the issued access token SHALL have an expiry of no more than 15 minutes, and the issued refresh token SHALL have an expiry of no more than 30 days.

**Validates: Requirements 1.8, 10.6**

---

### Property 7: Silent token refresh hoạt động đúng

*For any* user with an expired access token and a valid, non-revoked refresh token, submitting a token refresh request SHALL return a new valid access token with expiry ≤ 15 minutes, and the old refresh token SHALL be rotated (invalidated and replaced).

**Validates: Requirements 10.7**

---

### Property 8: Khóa tài khoản sau 5 lần đăng nhập sai

*For any* user account, after exactly 5 consecutive failed login attempts within a 15-minute window, the 6th login attempt within that window SHALL be rejected with an account-locked error, regardless of whether the credentials are correct.

**Validates: Requirements 10.3**

---

### Property 9: Required fields của câu hỏi phải đầy đủ

*For any* question stored in the Question_Bank, the question SHALL have all of the following fields populated with non-empty values: part_number, skill, difficulty, topic, question_type, question_text, and explanation. Any attempt to save a question with any of these fields missing or empty SHALL be rejected.

**Validates: Requirements 2.8, 2.9, 2.10, 2.16**

---

### Property 10: Câu hỏi Listening phải có audio_url và transcript

*For any* question with skill = LISTENING, the question SHALL have a non-null audio_url and a non-null transcript. Any attempt to save a Listening question without these fields SHALL be rejected.

**Validates: Requirements 2.11, 2.12**

---

### Property 11: Câu hỏi single choice có đúng một đáp án đúng

*For any* question of type SINGLE_CHOICE, the set of answer options SHALL contain exactly one option marked as correct. Any attempt to save a single-choice question with zero or more than one correct answer SHALL be rejected.

**Validates: Requirements 2.15**

---

### Property 12: Referential integrity giữa câu hỏi và passage

*For any* question that references a passage_id, that passage_id SHALL correspond to an existing passage in the system. Any attempt to create or update a question with a non-existent passage_id SHALL be rejected.

**Validates: Requirements 2.14**

---

### Property 13: Import câu hỏi thiếu required fields bị từ chối

*For any* question record in an imported file that is missing one or more required fields (question text, answer options, correct answer, Part number), that specific question SHALL be rejected and the invalid row SHALL be reported to the Admin, while valid rows in the same file SHALL still be processed.

**Validates: Requirements 2.4**

---

### Property 14: Session chỉ chứa câu hỏi từ các Part đã chọn

*For any* practice session created with a specified set of Parts, every question presented in that session SHALL belong to one of the selected Parts, and no question from an unselected Part SHALL appear.

**Validates: Requirements 3.2**

---

### Property 15: Câu trả lời được ghi nhận với trạng thái đúng/sai chính xác

*For any* answer submitted during a practice session, the system SHALL record the answer and SHALL correctly determine and store whether it is correct or incorrect based on the question's correct answer option(s).

**Validates: Requirements 3.4**

---

### Property 16: Thống kê session nhất quán về mặt toán học

*For any* completed practice or full test session, the following invariants SHALL hold: correct_count + incorrect_count = total_questions, and accuracy_percentage = (correct_count / total_questions) × 100, rounded to two decimal places.

**Validates: Requirements 3.5, 4.5**

---

### Property 17: Câu hỏi chưa trả lời khi hết giờ bị tính là sai

*For any* full test session where the time limit expires with unanswered questions remaining, all unanswered questions SHALL be automatically submitted and marked as incorrect, contributing to the incorrect_count in the session summary.

**Validates: Requirements 4.7**

---

### Property 18: Điểm TOEIC ước tính nằm trong khoảng hợp lệ

*For any* completed full test session with any distribution of correct and incorrect answers, the calculated estimated TOEIC score SHALL fall within the valid TOEIC score range (10–990 for L&R, or the equivalent range for 4-Skills format) and SHALL be monotonically non-decreasing as the number of correct answers increases.

**Validates: Requirements 4.4**

---

### Property 19: Resume session khôi phục đúng trạng thái checkpoint

*For any* full test session that was interrupted (due to network loss or browser crash) and has not yet expired, resuming the session SHALL restore the exact state at the point of interruption, including all previously submitted answers and the remaining time.

**Validates: Requirements 4.9**

---

### Property 20: Kết quả tra từ điển chứa đầy đủ các trường bắt buộc

*For any* successful word lookup result returned by the AI_Dictionary, the response SHALL contain all of the following fields with non-empty values: definition in English, definition in Vietnamese, IPA pronunciation, part of speech, and at least 2 example sentences. Where synonyms and antonyms exist in the language, the response SHALL include at least 3 synonyms and at least 3 antonyms.

**Validates: Requirements 5.4, 5.5**

---

### Property 21: Cache từ điển ngăn gọi AI Provider lần thứ hai

*For any* word that has been successfully looked up and cached, a subsequent lookup of the same word (case-insensitive, normalized) SHALL return the cached result without issuing a new request to the AI Provider, and the returned data SHALL be identical to the original lookup result.

**Validates: Requirements 12.1**

---

### Property 22: Từ vựng được lưu với đầy đủ các trường

*For any* word saved to a user's personal vocabulary list, all of the following fields SHALL be stored and retrievable: word, definition_en, definition_vi, pronunciation_ipa, part_of_speech, example_sentences (≥1), synonyms, antonyms, and saved_at timestamp.

**Validates: Requirements 6.2**

---

### Property 23: Danh sách từ vựng được sắp xếp theo ngày lưu mới nhất

*For any* user's vocabulary list retrieved with the default sort order, the entries SHALL be ordered in descending order of saved_at timestamp (newest first), such that for any two consecutive entries i and i+1, entry[i].saved_at ≥ entry[i+1].saved_at.

**Validates: Requirements 6.3**

---

### Property 24: Không tạo từ vựng trùng lặp

*For any* word already present in a user's personal vocabulary list, attempting to save the same word again (regardless of case or leading/trailing whitespace) SHALL result in exactly one entry for that word in the list (no duplicate created), and the system SHALL return a notification indicating the word is already saved.

**Validates: Requirements 6.5**

---

### Property 25: Tìm kiếm từ vựng trả về kết quả liên quan

*For any* non-empty search query submitted against a user's vocabulary list, every entry in the returned results SHALL contain the query string (case-insensitive) in either the word field or the definition field. No entry that does not match the query SHALL appear in the results.

**Validates: Requirements 6.6**

---

### Property 26: Flashcard được tạo tự động từ từ vựng

*For any* word added to a user's personal vocabulary list, a corresponding flashcard SHALL be automatically created for that user, with the flashcard linked to the vocabulary entry and initialized with default SM-2 values (ease_factor = 2.5, interval = 1 day, next_review_date = today).

**Validates: Requirements 7.1**

---

### Property 27: Nội dung flashcard đầy đủ

*For any* flashcard presented during a review session, the front of the card SHALL display the word, and the back SHALL display the definition, IPA pronunciation, and at least one example sentence.

**Validates: Requirements 7.2**

---

### Property 28: Thuật toán SM-2 cập nhật đúng các giá trị

*For any* flashcard rated with any of the three ratings (Easy, Medium, Hard), the resulting next_review_date, interval_days, and ease_factor SHALL satisfy all of the following invariants:
- Easy: new_interval > old_interval, ease_factor increases by 0.1
- Medium: new_interval = old_interval, ease_factor unchanged
- Hard: new_interval = max(1, floor(old_interval × 0.5)), ease_factor = max(1.3, ease_factor − 0.2)
- next_review_date = today + new_interval (in days)
- ease_factor SHALL never fall below 1.3

**Validates: Requirements 7.3, 7.6, 7.7**

---

### Property 29: Số lượng card đến hạn khớp với dữ liệu thực tế

*For any* user's flashcard collection at any point in time, the count of cards due for review displayed on the dashboard SHALL equal the exact number of flashcards where next_review_date ≤ current_date.

**Validates: Requirements 7.4**

---

### Property 30: Thống kê session flashcard nhất quán

*For any* completed flashcard review session, the summary SHALL accurately reflect: total cards reviewed = count of cards rated, and the Easy/Medium/Hard distribution SHALL sum to the total cards reviewed.

**Validates: Requirements 7.5**

---

### Property 31: Kết quả session được lưu đầy đủ vào Analytics

*For any* completed practice or full test session, the Analytics_Service SHALL store a record containing all of the following: date, session_type, selected_parts, total_questions, accuracy per Part, and time_taken_seconds. The stored record SHALL be retrievable via the analytics API.

**Validates: Requirements 8.1, 4.5**

---

### Property 32: Lọc báo cáo theo khoảng thời gian chính xác

*For any* time range filter applied to a user's progress report (7 days, 30 days, 90 days, or all time), every session returned in the filtered results SHALL have a completed_at timestamp that falls within the specified time range. No session outside the range SHALL appear in the results.

**Validates: Requirements 8.3**

---

### Property 33: 3 Part yếu nhất được xác định chính xác

*For any* user's session history with data across multiple Parts, the 3 Parts identified as "Areas for Improvement" SHALL be exactly the 3 Parts with the lowest average accuracy across all completed sessions. If fewer than 3 Parts have data, only those with data SHALL be shown.

**Validates: Requirements 8.4**

---

### Property 34: Phân loại lỗi theo skill type chính xác

*For any* set of incorrect answers where the associated questions have skill type tags, the error categorization in the progress report SHALL correctly assign each error to its corresponding skill type category, and the count per category SHALL equal the actual number of errors with that tag.

**Validates: Requirements 8.6**

---

### Property 35: Rate limit AI requests được thực thi

*For any* user who has reached their configured daily AI request limit, any subsequent AI request within the same calendar day SHALL be rejected with a rate-limit error (HTTP 429), and no request SHALL be forwarded to the AI Provider.

**Validates: Requirements 12.2**

---

### Property 36: Idempotency của việc nộp câu trả lời

*For any* session answer submission with a given idempotency_key, submitting the same request multiple times (with the same idempotency_key) SHALL result in exactly one SessionAnswer record in the database, and all subsequent submissions with the same key SHALL return the same response as the first successful submission without creating duplicate records.

**Validates: Requirements 12.9**

---

### Property 37: Log AI usage được tạo cho mỗi request

*For any* AI request that is processed (dictionary lookup, explanation, or chat), a corresponding AIUsageLog record SHALL be created containing: user_id, timestamp, request_type, and token_count (where available from the provider). No AI request SHALL be processed without a corresponding log entry.

**Validates: Requirements 12.5**

---

### Property 38: Security log được tạo cho các sự kiện xác thực

*For any* login attempt (successful or failed), a SecurityLog record SHALL be created containing: event_type (LOGIN_SUCCESS or LOGIN_FAILED), ip_address, user_agent, and timestamp. The log SHALL be created regardless of whether the login succeeds or fails.

**Validates: Requirements 10.9**

---

## Error Handling

### Chiến lược xử lý lỗi tổng quát

> **Server-side Timer**: Thời gian thi được tính hoàn toàn server-side. `expires_at` được tính tại thời điểm tạo session (`started_at + time_limit_seconds`). Khi resume, thời gian còn lại = `expires_at - NOW()`. Client chỉ hiển thị countdown dựa trên giá trị server trả về, không tự tính.

Tất cả API responses tuân theo cấu trúc lỗi chuẩn:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "details": [
    { "field": "email", "message": "Invalid email format" }
  ],
  "requestId": "uuid-v4",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Phân loại lỗi theo domain

| Domain | Lỗi | HTTP Status | Xử lý |
|--------|-----|-------------|-------|
| Auth | Invalid credentials | 401 | Trả về lỗi chung, không tiết lộ email có tồn tại không |
| Auth | Account locked | 423 | Trả về thời gian unlock còn lại |
| Auth | Token expired | 401 | Client tự động refresh token |
| Auth | Refresh token invalid | 401 | Redirect về login |
| Question | Missing required fields | 422 | Liệt kê các field bị thiếu |
| Question | Invalid passage reference | 422 | Thông báo passage không tồn tại |
| Practice | Session not found | 404 | Trả về 404 |
| Practice | Session already completed | 409 | Trả về 409 Conflict |
| Practice | Session expired | 410 | Trả về 410 Gone |
| AI | Provider unavailable | 503 | Trả về lỗi trong 10 giây, không trả partial data |
| AI | Rate limit exceeded | 429 | Trả về thời gian reset limit |
| AI | Response too long | 500 | Truncate tại 750 tokens, log warning |
| Media | Audio CDN failure | 503 | Fallback về origin server tự động |
| Import | Invalid file format | 400 | Báo cáo các row lỗi cụ thể |

### Retry với Exponential Backoff

Áp dụng cho tất cả calls đến external services (AI Provider, OAuth Provider, CDN):

```
Attempt 1: Immediate
Attempt 2: Wait 1 second
Attempt 3: Wait 2 seconds
Attempt 4: Wait 4 seconds (max 3 retries = 4 total attempts)
After 3 retries: Return error to caller
```

Chỉ retry với transient errors (5xx, network timeout). Không retry với client errors (4xx).

### Media Delivery — CDN Fallback Strategy

```
1. Attempt 1: Fetch từ CDN (Cloudflare)
2. Nếu CDN timeout (>3s) hoặc 5xx: Attempt 2 — retry CDN
3. Nếu CDN retry thất bại: Attempt 3 — fallback về Supabase Storage origin
4. Nếu origin cũng thất bại: Hiển thị lỗi cho user với option retry thủ công
```

### Offline Resilience (Frontend)

Khi mất kết nối trong session luyện tập:
1. Lưu câu trả lời hiện tại vào `localStorage` với key `session:{sessionId}:checkpoint`
2. Hiển thị banner "Mất kết nối — đang lưu tiến độ cục bộ"
3. Khi kết nối được khôi phục, tự động sync checkpoint lên server
4. Nếu session đã hết hạn khi reconnect, thông báo cho user

---

## Testing Strategy

### Tổng quan

Dự án sử dụng **dual testing approach**: unit/integration tests cho các ví dụ cụ thể và edge cases, property-based tests cho các invariants phổ quát.

### Property-Based Testing

**Library được chọn**: `fast-check` (TypeScript/JavaScript) — thư viện PBT phổ biến nhất cho hệ sinh thái Node.js/TypeScript.

**Cấu hình**:
- Minimum **100 iterations** per property test
- Seed cố định cho reproducibility trong CI
- Shrinking tự động để tìm minimal failing example

**Tag format cho mỗi property test**:
```typescript
// Feature: toeic-practice-platform, Property {N}: {property_text}
```

**Ví dụ triển khai**:

```typescript
import fc from 'fast-check';

// Feature: toeic-practice-platform, Property 16: Session stats are mathematically consistent
it('session summary stats are consistent', () => {
  fc.assert(
    fc.property(
      fc.array(fc.boolean(), { minLength: 1, maxLength: 100 }),
      (answers) => {
        const correctCount = answers.filter(Boolean).length;
        const incorrectCount = answers.filter(a => !a).length;
        const total = answers.length;
        const summary = calculateSessionSummary(answers);

        expect(summary.correctCount).toBe(correctCount);
        expect(summary.incorrectCount).toBe(incorrectCount);
        expect(summary.totalQuestions).toBe(total);
        expect(summary.accuracyPercentage).toBeCloseTo(
          (correctCount / total) * 100, 2
        );
      }
    ),
    { numRuns: 100 }
  );
});
```

**Các property tests ưu tiên cao** (theo thứ tự quan trọng):
1. Property 28: SM-2 algorithm correctness
2. Property 16: Session stats mathematical consistency
3. Property 36: Answer submission idempotency
4. Property 21: Dictionary cache prevents duplicate AI calls
5. Property 18: TOEIC score within valid range
6. Property 24: No duplicate vocabulary entries

### Unit Tests

Tập trung vào:
- **Validation logic**: Email format, password strength, question field validation
- **Business rules**: Single-choice exactly one correct answer, Listening question requires audio
- **Calculations**: TOEIC score formula, SM-2 algorithm edge cases (ease_factor floor at 1.3)
- **Error conditions**: AI provider unavailable, session expired, rate limit exceeded

**Framework**: Jest + ts-jest

### Integration Tests

Tập trung vào:
- **Auth flows**: OAuth callback, token refresh, logout invalidation
- **File import**: Excel/CSV/JSON import với valid và invalid data
- **AI integration**: Dictionary lookup với mocked AI provider
- **Media delivery**: Audio CDN fallback behavior
- **External API sync**: Question bank sync với mocked external API

**Framework**: Jest + Supertest (API integration), với Docker Compose cho test database

### End-to-End Tests

Tập trung vào critical user journeys:
1. Đăng ký → Đăng nhập → Bắt đầu luyện tập → Hoàn thành → Xem kết quả
2. Tra từ điển → Lưu từ vựng → Ôn tập flashcard
3. Thi thử full test → Xem điểm → Xem dashboard analytics

**Framework**: Playwright

### Test Coverage Targets

| Layer | Target Coverage |
|-------|----------------|
| Business logic (services) | ≥ 80% |
| API controllers | ≥ 70% |
| Data access layer | ≥ 60% |
| Property tests | 100% của các properties được định nghĩa |

### CI/CD Pipeline

```yaml
# Thứ tự chạy trong CI
1. Lint + Type check (tsc --noEmit)
2. Unit tests (jest --testPathPattern=unit)
3. Property-based tests (jest --testPathPattern=property, numRuns=100)
4. Integration tests (jest --testPathPattern=integration, với test DB)
5. E2E tests (playwright, với staging environment)
6. Build + Deploy
```

---

## API Contract

**Nguyên tắc**: Response format KHÔNG được thay đổi sau khi đã publish. Mọi thay đổi breaking phải tạo API version mới.

### Standard Success Response

```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "uuid-v4",
    "timestamp": "2024-01-15T10:30:00Z"
  }
}
```

### Standard Error Response

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message",
    "details": []
  },
  "meta": {
    "requestId": "uuid-v4",
    "timestamp": "2024-01-15T10:30:00Z"
  }
}
```

### Paginated List Response

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 150,
    "totalPages": 8
  },
  "meta": {
    "requestId": "uuid-v4",
    "timestamp": "2024-01-15T10:30:00Z"
  }
}
```

### Async Job Response (202)

```json
{
  "success": true,
  "data": {
    "jobId": "uuid-v4",
    "status": "queued",
    "estimatedWaitSeconds": 3
  },
  "meta": {
    "requestId": "uuid-v4",
    "timestamp": "2024-01-15T10:30:00Z"
  }
}
```

### Job Poll Response

```json
{
  "success": true,
  "data": {
    "jobId": "uuid-v4",
    "status": "completed",
    "result": {}
  },
  "meta": {
    "requestId": "uuid-v4",
    "timestamp": "2024-01-15T10:30:00Z"
  }
}
```

### Error Codes

| Code | HTTP | Mô tả |
|------|------|-------|
| `VALIDATION_ERROR` | 422 | Request body/params không hợp lệ |
| `AUTH_INVALID_CREDENTIALS` | 401 | Email hoặc password sai |
| `AUTH_ACCOUNT_LOCKED` | 423 | Tài khoản bị khóa tạm thời |
| `AUTH_TOKEN_EXPIRED` | 401 | Access token đã hết hạn |
| `AUTH_TOKEN_INVALID` | 401 | Token không hợp lệ hoặc đã bị revoke |
| `AUTH_REFRESH_TOKEN_INVALID` | 401 | Refresh token không hợp lệ |
| `AUTH_EMAIL_ALREADY_EXISTS` | 409 | Email đã được đăng ký |
| `QUESTION_NOT_FOUND` | 404 | Câu hỏi không tồn tại |
| `QUESTION_INVALID_PASSAGE_REF` | 422 | Passage không tồn tại |
| `QUESTION_SINGLE_CHOICE_CONSTRAINT` | 422 | Single choice phải có đúng 1 đáp án đúng |
| `SESSION_NOT_FOUND` | 404 | Session không tồn tại |
| `SESSION_ALREADY_COMPLETED` | 409 | Session đã hoàn thành |
| `SESSION_EXPIRED` | 410 | Session đã hết hạn, không thể resume |
| `SESSION_CANNOT_PAUSE` | 409 | Không thể tạm dừng Full Test session |
| `AI_PROVIDER_UNAVAILABLE` | 503 | AI Provider không khả dụng |
| `AI_RATE_LIMIT_EXCEEDED` | 429 | Đã đạt giới hạn AI requests trong ngày |
| `AI_JOB_NOT_FOUND` | 404 | AI job không tồn tại |
| `AI_JOB_PENDING` | 202 | AI job đang xử lý |
| `VOCABULARY_DUPLICATE` | 409 | Từ đã có trong danh sách |
| `VOCABULARY_NOT_FOUND` | 404 | Từ vựng không tồn tại |
| `MEDIA_CDN_UNAVAILABLE` | 503 | Không thể tải audio file |
| `IMPORT_INVALID_FORMAT` | 400 | File import không đúng định dạng |
| `IMPORT_PARTIAL_FAILURE` | 207 | Một số rows bị lỗi khi import |
| `FEATURE_DISABLED` | 403 | Tính năng đang bị tắt bởi feature flag |
| `RATE_LIMIT_EXCEEDED` | 429 | Vượt quá rate limit chung |
| `INTERNAL_SERVER_ERROR` | 500 | Lỗi server không xác định |

---

## AI Prompt Templates

Các prompt được lưu trong `AIPromptConfig` table và có thể cập nhật qua Admin UI mà không cần deploy.

### Prompt 1: Dictionary Lookup

```
System: You are a concise English-Vietnamese dictionary assistant for TOEIC learners. Always respond in valid JSON format only. No extra text outside JSON.

User: Look up the word: "{{word}}"
Context (if provided): "{{context}}"

Respond with this exact JSON structure:
{
  "word": "{{word}}",
  "ipa": "/pronunciation/",
  "partOfSpeech": "noun|verb|adjective|adverb|...",
  "definitionEn": "Clear English definition",
  "definitionVi": "Định nghĩa tiếng Việt",
  "examples": [
    "Example sentence 1 using the word in TOEIC context.",
    "Example sentence 2 using the word in TOEIC context."
  ],
  "synonyms": ["word1", "word2", "word3"],
  "antonyms": ["word1", "word2", "word3"]
}
```

### Prompt 2: Question Explanation

```
System: You are a TOEIC expert tutor. Explain questions clearly for B1-B2 English learners. Always respond in valid JSON format only. Keep explanations concise (under 750 tokens total).

User: 
Question: "{{questionText}}"
Options:
A. {{optionA}}
B. {{optionB}}
C. {{optionC}}
D. {{optionD}}
Correct Answer: {{correctAnswer}}
Part: {{partNumber}}
{{#if transcript}}Audio Transcript: "{{transcript}}"{{/if}}

Explain why the correct answer is correct and why each wrong answer is wrong. Include a TOEIC tip if relevant.

Respond with this exact JSON structure:
{
  "correctAnswerRationale": "Why {{correctAnswer}} is correct...",
  "incorrectAnswerRationales": {
    "A": "Why A is wrong (omit if A is correct)",
    "B": "Why B is wrong (omit if B is correct)",
    "C": "Why C is wrong (omit if C is correct)",
    "D": "Why D is wrong (omit if D is correct)"
  },
  "toeicTip": "Optional: A relevant TOEIC strategy tip for this question type"
}
```

### Prompt 3: AI Chat Follow-up

```
System: You are a helpful TOEIC tutor. Answer follow-up questions about a specific TOEIC question. Be concise and educational. Respond in plain text (not JSON). Keep responses under 300 words.

Context:
- Question: "{{questionText}}"
- Correct Answer: {{correctAnswer}}
- Previous explanation: {{previousExplanation}}

Conversation history:
{{#each messages}}
{{role}}: {{content}}
{{/each}}

User: {{currentMessage}}
```

---

## Seed Data Strategy

**Mục tiêu**: Có đủ data để test toàn bộ luồng từ ngày đầu.

### Cấu trúc seed data cần thiết

| Loại | Số lượng tối thiểu | Ghi chú |
|------|-------------------|---------|
| Admin account | 1 | email: admin@toeic.dev |
| Test user accounts | 5 | Các trình độ khác nhau |
| Passages (Part 6) | 10 | Reading passages |
| Passages (Part 7) | 20 | Single + double passages |
| Questions Part 1 | 30 | Photograph description |
| Questions Part 2 | 60 | Question-response |
| Questions Part 3 | 60 | Short conversations (nhóm 3 câu) |
| Questions Part 4 | 60 | Short talks (nhóm 3 câu) |
| Questions Part 5 | 80 | Incomplete sentences |
| Questions Part 6 | 40 | Text completion (nhóm 4 câu) |
| Questions Part 7 | 80 | Reading comprehension |
| **Tổng** | **~430 câu** | Đủ cho 2 full test + luyện tập |

### Yêu cầu mỗi câu hỏi

- `question_text`: Nội dung câu hỏi đầy đủ
- `explanation`: Giải thích tại sao đáp án đúng
- `difficulty`: Phân bổ 30% Easy / 50% Medium / 20% Hard
- `topic`: Tag chủ đề (business, travel, health, technology, etc.)
- Part 1-4: `audio_url` trỏ đến file audio mẫu + `transcript`

### Nguồn seed data gợi ý

1. Tạo bằng AI (GPT-4) với prompt chuẩn TOEIC format
2. Sử dụng câu hỏi TOEIC mẫu từ ETS Official Guide (chỉ cho mục đích dev/test)
3. Tạo script `prisma/seed.ts` để import từ JSON file

### Script seed

```typescript
// prisma/seed.ts
// Chạy: npx prisma db seed
// Data file: prisma/seed-data/questions.json
```

---

*Design document này được tạo dựa trên requirements.md đã được approve với 17 requirements. Mọi thay đổi về requirements cần được phản ánh lại trong design document này.*
