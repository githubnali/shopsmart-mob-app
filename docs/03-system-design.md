# 03 — System Design

> Builds on the [PRD](02-PRD.md) and its assumptions A1–A6. The design favours **simple to build and run for a small team** in v1, with clear seams for scaling later.

---

## 1. Architecture at a glance

```mermaid
flowchart LR
    subgraph Clients
        APP[Mobile app<br/>React Native · iOS/Android]
        ADM[Admin web<br/>React + Vite]
    end

    subgraph Edge
        CDN[CDN<br/>images, static]
        WAF[WAF + Load balancer]
    end

    subgraph Core["Backend: modular monolith (NestJS, TypeScript)"]
        API[REST API /v1]
        WRK[Background workers<br/>BullMQ consumers]
    end

    subgraph ML["Visual search service (Python, FastAPI)"]
        EMB[Image embedding model<br/>CLIP/SigLIP, self-hosted]
    end

    subgraph Data
        PG[(PostgreSQL 16<br/>+ pgvector)]
        RD[(Redis<br/>cache · rate-limit · queues)]
        OS[(OpenSearch<br/>text search + facets)]
        S3[(Object storage<br/>S3-compatible)]
    end

    subgraph External["External providers"]
        PGW[Payment gateway<br/>Razorpay / Stripe]
        SMS[SMS OTP provider]
        MAIL[Email provider<br/>SES]
        FCM[FCM / APNs]
        GOOG[Google / Apple identity]
        LOG3[Logistics / merchant APIs]
    end

    APP -->|HTTPS| WAF --> API
    ADM -->|HTTPS| WAF
    APP --> CDN --> S3
    API --> PG & RD & OS & S3
    API -->|gRPC/HTTP| EMB
    API --> RD
    RD --> WRK
    WRK --> PG & OS & EMB & SMS & MAIL & FCM & LOG3
    API --> PGW
    PGW -->|webhooks| WAF
    LOG3 -->|webhooks| WAF
    API --> GOOG
```

### 1.1 Why a modular monolith (not microservices) for v1
- One deployable, one database, and simple transactions across cart → order → payment.
- Module boundaries are enforced in code: each module owns its tables and exposes a service interface; there are no cross-module table reads.
- The ML visual search runs as a **separate service** from day one, because it has different runtime needs (Python, GPU or high CPU).
- The workers run the **same codebase** with a different entrypoint (`node dist/worker.js`).
- If load or team size grows, the modules most likely to be split out are Search, Notifications and Orders.

---

## 2. Technology stack (recommended)

| Layer | Choice | Reasoning / alternatives |
|---|---|---|
| Mobile | **React Native (Expo, bare workflow / dev-client) + TypeScript** | One codebase for both platforms. Strong libraries for camera (`react-native-vision-camera`), payments (Razorpay/Stripe SDKs) and push. Alternative: Flutter. |
| Mobile state / data | TanStack Query (server state), Zustand (UI state), React Hook Form + Zod (forms) | Caching, retries and optimistic updates (wishlist, cart) |
| Navigation | React Navigation (native stack + bottom tabs) | Matches the tab bar with a centre FAB |
| Secure storage | `expo-secure-store` (Keychain / Keystore) | Refresh tokens |
| Backend | **Node.js 22 + NestJS + TypeScript** | Modular structure, DI, validation, OpenAPI generation. Alternatives: Spring Boot, Go. |
| ORM / migrations | Prisma or Drizzle + SQL migrations | Typed queries. Raw SQL for search and vector queries. |
| Primary DB | **PostgreSQL 16** (managed: RDS / Cloud SQL) with **pgvector** | Relational integrity for commerce. Vector search for v1 image similarity. |
| Search engine | **OpenSearch 2.x** (managed) | Full-text, typo tolerance, synonyms, faceted counts for the Filter screen. Alternative: Meilisearch / Typesense for a smaller scale. |
| Cache / queue | **Redis 7** + **BullMQ** | Sessions, rate limits, OTP throttling, cached Home, job queues |
| Object storage | S3-compatible + CDN | Product images (multiple sizes), user avatars, visual-search uploads |
| Visual search | Python 3.12 + FastAPI + **open-source CLIP / SigLIP** model (ONNX Runtime) | Self-hosted, so images stay in the company account (org policy). GPU optional: ~50 ms on GPU, ~300 ms on CPU per image. |
| Payments | **Razorpay** (India: UPI/GPay, net banking, cards, COD flows) or **Stripe** (US) behind a `PaymentProvider` interface | Tokenisation keeps us in PCI SAQ-A scope |
| Push | Firebase Cloud Messaging (Android + iOS via APNs) | |
| Email / SMS | Amazon SES / an enterprise SMTP; SMS through an Indian DLT-compliant provider (MSG91 / Twilio) | OTP, transactional mail |
| Admin panel | React + Vite + an admin UI kit (e.g. Refine / React-Admin) on the same API under `/admin/v1` | |
| Infrastructure | AWS (or the company's cloud), **containers on ECS Fargate / Kubernetes**, Terraform | All in the company's own account |
| CI/CD | Company-hosted Git (GitHub Enterprise / GitLab self-managed), pipelines, **EAS Build / Fastlane** for mobile | Keeps code inside the enterprise |
| Observability | OpenTelemetry → Grafana / Prometheus / Loki / Tempo (or CloudWatch). Sentry (self-hosted) or Crashlytics for app crashes. | |
| Feature flags / remote config | Firebase Remote Config or a self-hosted Unleash | Onboarding slides, kill switches, force update |

---

## 3. Backend module map

| Module | Responsibility | Owns tables |
|---|---|---|
| `auth` | Sign-up, login, OTP challenges, social login, tokens, password reset | `auth_identities`, `verification_challenges`, `sessions` |
| `users` | Profile, recovery phones, devices, notification preferences, account deletion | `users`, `recovery_phones`, `user_devices`, `notification_preferences` |
| `addresses` | Address book, serviceability | `addresses`, `serviceable_pincodes` |
| `catalog` | Products, variants, categories, brands, merchants, reviews | `products`, `product_variants`, `product_images`, `categories`, `brands`, `merchants`, `product_reviews` |
| `search` | Text search, suggestions, facets, recent searches, visual search orchestration | `search_history`, `visual_search_requests` (+ OpenSearch index, pgvector) |
| `merch` (merchandising) | Banners, brand campaigns, trending, onboarding content, app config | `banners`, `brand_campaigns`, `trending_scores`, `app_config` |
| `wishlist` | Wishlist and price alerts | `wishlist_items`, `price_alerts` |
| `cart` | Cart, pricing engine, coupon evaluation | `carts`, `cart_items` |
| `promotions` | Coupons and redemptions | `coupons`, `coupon_redemptions` |
| `orders` | Order creation, state machine, cancellation, tracking | `orders`, `order_items`, `order_status_events`, `shipments`, `shipment_events` |
| `payments` | Payment intents, webhooks, saved methods, refunds | `payments`, `payment_methods`, `refunds`, `webhook_events` |
| `returns` | Return and exchange requests | `return_requests`, `return_request_items`, `return_status_events` |
| `notifications` | Push, email, SMS dispatch, inbox, preference checks | `notifications` |
| `fulfilment` | Merchant / logistics adapters (order relay, tracking poll, pickup) | `merchant_orders` (integration state) |
| `admin` | RBAC, audit log, admin endpoints | `admin_users`, `admin_roles`, `audit_logs` |

Communication inside the monolith: **in-process domain events** (e.g. `OrderPlaced`, `PaymentCaptured`, `ShipmentUpdated`) are published to an **outbox table**, then relayed to BullMQ for async consumers (notifications, search re-index, fulfilment). This gives reliable side effects without distributed transactions.

---

## 4. Key flows

### 4.1 Email sign-up with OTP

```mermaid
sequenceDiagram
    participant A as App
    participant API as API (auth)
    participant DB as Postgres
    participant R as Redis
    participant Q as Queue/Worker
    participant M as Email provider

    A->>API: POST /v1/auth/signup {name,email,password,termsAccepted}
    API->>R: rate-limit check (IP + email)
    API->>DB: insert user (status=PENDING_VERIFICATION, argon2id hash)
    API->>DB: insert verification_challenge (code_hash, expires 10m)
    API->>Q: enqueue SendOtpEmail
    API-->>A: 201 {challengeId, resendAfterSec:30}
    Q->>M: send email "Your code is 0154"
    A->>API: POST /v1/auth/otp/verify {challengeId, code}
    API->>DB: compare hash, attempts++, mark consumed
    API->>DB: user.email_verified_at = now, status=ACTIVE; create session
    API-->>A: 200 {accessToken, refreshToken, user}
```

### 4.2 Checkout and payment (merchant of record = Shopsmart)

```mermaid
sequenceDiagram
    participant A as App
    participant API as API
    participant DB as Postgres
    participant PG as Payment gateway
    participant W as Worker

    A->>API: POST /v1/checkout/orders (Idempotency-Key, addressId, paymentMethod)
    API->>DB: BEGIN; re-price cart; validate coupon/stock/serviceability
    API->>DB: reserve stock (variant.reserved_qty += qty)
    API->>DB: insert order (PENDING_PAYMENT) + items + payment (CREATED); COMMIT
    API->>PG: create order / payment intent (amount, currency, receipt=orderId)
    API-->>A: 201 {order, payment:{provider, clientPayload}}
    A->>PG: Gateway SDK checkout (card token / UPI intent / netbanking / 3DS)
    PG-->>A: success callback (not trusted)
    A->>API: POST /v1/payments/{id}/confirm {providerPaymentId, signature}
    API->>PG: verify signature / fetch status
    PG-->>API: webhook payment.captured
    API->>DB: store webhook_event (dedupe by event id)
    API->>DB: payment=CAPTURED, order=PLACED, cart cleared, coupon redeemed, outbox OrderPlaced
    W->>W: OrderPlaced → notify user, relay to merchant/3PL, analytics
    Note over API,DB: If no capture within 15 min, a job sets order=PAYMENT_FAILED and releases stock
```

COD goes straight from `PENDING_PAYMENT` to `PLACED` with `payment.method=COD, status=PENDING`. The payment is captured when the shipment is delivered.

### 4.3 Visual search

```mermaid
sequenceDiagram
    participant A as App
    participant API as API (search)
    participant S3 as Object storage
    participant ML as Embedding service
    participant DB as Postgres (pgvector)

    A->>API: POST /v1/search/visual/upload-url
    API-->>A: {uploadUrl (pre-signed, 5 min), imageKey}
    A->>S3: PUT image (≤1024px JPEG)
    A->>API: POST /v1/search/visual {imageKey}
    API->>ML: embed(imageKey)  (also: detect category, crop main object)
    ML-->>API: vector[768], predictedCategory
    API->>DB: ANN query: ORDER BY embedding <=> $v LIMIT 500 (HNSW index)
    API->>API: re-rank (category boost, in-stock, popularity), dedupe per product
    API->>DB: save visual_search_request(+result ids), search_history
    API-->>A: {searchId, total, items[0..20], facets}
    A->>API: GET /v1/search/visual/{searchId}/results?cursor&filters&sort
```

**Catalogue indexing:** when a product image is created or updated, the outbox event `ProductImageUpserted` makes a worker call ML `embed` and store the vector in `product_images.embedding`. A full backfill job handles bulk imports.

**Scaling path:** above ~5M vectors, or when p95 latency suffers, move the vectors to the OpenSearch k-NN plugin or a dedicated vector DB (Qdrant, self-hosted).

### 4.4 Text search and facets
- Products are denormalised into an OpenSearch document: title, description, brand, category path, merchant, price, discount %, colours, sizes, rating, popularity, in-stock flag and status.
- Sync: an outbox event (`ProductChanged`) triggers a worker that re-indexes the product. A nightly full reconcile job catches drift.
- Queries use `multi_match` (title^3, brand^2, category^2, description) with fuzziness `AUTO`, a synonym filter, and boosts by popularity and in-stock.
- Facets use `terms` aggregations (category, brand, colour, size, merchant) and `range`/`stats` aggregations (price, discount). This powers the counts on the Filter screen and "Show results (714)" (a `size=0` count query).
- Suggestions use a `completion` suggester over product titles, brands and categories, plus popular queries from `search_history`.

### 4.5 Order state machine

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT
    PENDING_PAYMENT --> PLACED: payment captured / COD
    PENDING_PAYMENT --> PAYMENT_FAILED: failed / timeout 15m
    PLACED --> CONFIRMED: merchant accepted
    CONFIRMED --> PACKED: ready to deliver
    PACKED --> SHIPPED
    SHIPPED --> OUT_FOR_DELIVERY
    OUT_FOR_DELIVERY --> DELIVERED
    OUT_FOR_DELIVERY --> DELIVERY_FAILED
    DELIVERY_FAILED --> OUT_FOR_DELIVERY: re-attempt
    DELIVERY_FAILED --> RTO: returned to origin
    PLACED --> CANCELLED: user/admin cancel
    CONFIRMED --> CANCELLED
    PACKED --> CANCELLED: admin only
    DELIVERED --> [*]
    CANCELLED --> [*]
```

- Status is tracked **per order item**, because one cart can contain items from several merchants that ship separately. The order-level status is derived from its items: the least-advanced active item wins.
- The UI labels map to states. "Ready to deliver" = `PACKED`. "Out for delivery" = `OUT_FOR_DELIVERY`. "Order delivered" = `DELIVERED`.

### 4.6 Return / exchange state machine

```mermaid
stateDiagram-v2
    [*] --> REQUESTED
    REQUESTED --> APPROVED
    REQUESTED --> REJECTED
    APPROVED --> PICKUP_SCHEDULED
    PICKUP_SCHEDULED --> OUT_FOR_PICKUP
    OUT_FOR_PICKUP --> PICKED_UP
    OUT_FOR_PICKUP --> PICKUP_FAILED
    PICKUP_FAILED --> PICKUP_SCHEDULED
    PICKED_UP --> RECEIVED: QC at warehouse/merchant
    RECEIVED --> REFUNDED: type=RETURN
    RECEIVED --> REPLACEMENT_SHIPPED: type=EXCHANGE
    REPLACEMENT_SHIPPED --> COMPLETED: delivered
    REFUNDED --> COMPLETED
    REJECTED --> [*]
    COMPLETED --> [*]
```

### 4.7 Fulfilment adapters
The `fulfilment` module uses an **adapter per merchant or logistics partner** behind a single interface:

```ts
interface FulfilmentAdapter {
  createOrder(order: MerchantOrderPayload): Promise<{ externalOrderId: string }>;
  cancelOrder(externalOrderId: string, reason: string): Promise<void>;
  getTracking(externalOrderId: string): Promise<TrackingEvent[]>;
  createReturnPickup(req: PickupRequest): Promise<{ externalReturnId: string }>;
}
```

- Partners that support webhooks push updates to `/v1/webhooks/fulfilment/{partner}`. For the others, a worker polls every 30 min.
- A `ManualAdapter` lets ops update statuses from the admin panel. It covers merchants without an API and makes an MVP launch possible before integrations exist.

---

## 5. Mobile app architecture

```
apps/mobile/
├── app/                       # navigation (stacks, tabs)
│   ├── (onboarding)/
│   ├── (auth)/                # signup, login, otp, forgot-password
│   ├── (tabs)/                # home, orders, search, cart, profile
│   └── modals/                # filters, sort, permission sheet, coupon list
├── src/
│   ├── features/              # one folder per domain: auth, catalog, search, cart, checkout, orders, profile ...
│   │   └── <feature>/ {screens, components, hooks, api.ts, types.ts}
│   ├── ui/                    # design system: tokens, Button, TextInput, OtpInput, ProductCard, Timeline, BottomSheet...
│   ├── lib/                   # api client (fetch + interceptors), auth store, analytics, i18n, deep links
│   └── config/
└── assets/
```

- **API client:**
  - Typed client generated from OpenAPI (`openapi-typescript`).
  - Interceptors attach the access token and refresh once on 401, using a single-flight refresh.
  - They also attach `Idempotency-Key` on mutations and an `X-App-Version` header.
- **Caching:** TanStack Query with persisted cache (MMKV) for Home, categories, wishlist and cart, which enables offline viewing.
- **Optimistic updates:** wishlist toggles and cart quantity changes roll back on error.
- **Images:** `expo-image` with CDN-resized URLs (`?w=360`), blurhash placeholders and an LRU disk cache.
- **Camera:** `react-native-vision-camera` (capture) and `expo-image-picker` (gallery). On-device resize with `expo-image-manipulator`.
- **Deep links:** universal links / app links for `shopsmart.app/p/:slug`, `/o/:orderId`, `/c/:category`. Push notifications carry a `deepLink`.
- **Force update:** on start, `GET /v1/app/config` returns `minSupportedVersion`. If the app is older, it shows a blocking update screen.

---

## 6. Security design

| Concern | Control |
|---|---|
| Passwords | Argon2id (m=64MB, t=3, p=1). Breach-list check (k-anonymity, optional). |
| OTP | 4-digit code (as designed) **plus** strict limits: 10 min TTL, 5 attempts per challenge, 5 sends per hour per destination, IP rate limits. Stored as HMAC-SHA256 with a server pepper. *Recommendation: 6 digits for password reset.* |
| Tokens | Access token is a JWT (RS256 / EdDSA, 15 min) carrying `sub`, `sid` and `scope`. The refresh token is an opaque random 256-bit value, stored hashed, **rotated on each use**, with reuse detection that revokes the whole session family. |
| Social login | Verify the Google / Apple ID token signature, `aud`, `iss` and `exp` on the server. |
| Transport | TLS 1.2+, HSTS. Optional certificate pinning on mobile, with backup pins. |
| API | WAF, per-IP and per-user rate limits (Redis token bucket), request size limits, validation (class-validator / Zod), output encoding, no mass assignment. |
| Authorisation | Users can only reach their own resources: every query is scoped by `user_id` (IDOR protection). Admin uses RBAC with an audit log of every write. |
| Payments | Card data only in gateway SDKs (SAQ-A). Webhook signature verification and an event-id dedupe table. Amounts are always computed on the server. |
| Uploads | Pre-signed URLs with content-type and size limits (≤ 5 MB). Images are re-encoded on the server to strip EXIF / GPS. Malware scan is optional. |
| Secrets | Cloud secrets manager. Nothing in the repo or the app bundle besides public keys. |
| Mobile | Tokens in the Keychain / Keystore. Release builds are obfuscated (Hermes bytecode + ProGuard/R8). Jailbreak / root detection is advisory only. No PII in logs. |
| Privacy | PII encrypted at rest (RDS encryption). Column-level encryption for phone and email is optional. Data retention jobs (visual-search images 30 days, OTPs 24 h). Account deletion anonymisation job. |
| Enterprise policy | Source code in company-hosted repos and CI. Every runtime component (including the ML model) runs in the company cloud account. No third-party AI APIs receive user images. |

---

## 7. Caching strategy

| Data | Where | TTL / invalidation |
|---|---|---|
| Home payload (banners, campaigns, trending) | Redis (global, with per-segment variants) + CDN-cacheable `GET /home` with `Cache-Control: max-age=60` | 60 s; purged on admin publish |
| Category tree | Redis + app persisted cache | 1 h; purged on change |
| Product detail | Redis per product | 5 min; purged on `ProductChanged` |
| Listing / search results | OpenSearch itself (no extra cache) | — |
| Facet counts for popular categories | Redis | 2 min |
| User cart | Postgres (source of truth); totals recomputed on read | — |
| Rate-limit counters, OTP throttles | Redis | Sliding window |

---

## 8. Scalability and performance

- **Stateless API** containers scale horizontally (target 60% CPU). Workers scale separately by queue depth.
- **Postgres:** one primary plus read replica(s) for catalogue reads. PgBouncer for connection pooling. Partition `order_status_events` and `notifications` by month once they get large.
- **OpenSearch:** 3-node cluster, 1 replica. Index alias swaps allow zero-downtime re-index.
- **Images:** originals in S3. On-the-fly resizing (CloudFront + Lambda@Edge or imgproxy) to the sizes 160 / 360 / 720 / 1080 px, served as WebP / AVIF.
- **Visual search:** the ML service autoscales. Batch embedding for catalogue import runs on a GPU spot instance. pgvector HNSW index (`m=16, ef_construction=64`, query `ef_search=100`).
- **Hot paths:** Home and listing are served from cache or OpenSearch and never hit Postgres joins.

Capacity estimate at launch (100k MAU, ~10k DAU):
- ~60 requests per session × 10k ≈ 600k requests/day, peaking at ~50 RPS.
- One API task with 2 vCPU handles about 300 RPS, so 2–3 tasks are enough, with headroom.

---

## 9. Environments and delivery

| Env | Purpose | Notes |
|---|---|---|
| `local` | Developers | Docker Compose: Postgres + pgvector, Redis, OpenSearch, MinIO, Mailpit, ML service on CPU |
| `dev` | Integration | Auto-deploys from `main`. Gateway in test mode. |
| `staging` | UAT, pre-release | Production-like. Anonymised data. |
| `prod` | Live | Multi-AZ. Daily backups plus PITR (point-in-time recovery, 7–35 days). |

- **Backend CI:** lint → unit tests → integration tests (Testcontainers) → build image → scan (Trivy) → deploy dev. Promotion to staging or prod needs a manual approval.
- **Mobile CI:** lint → unit (Jest) → E2E (Maestro / Detox) on PR. EAS / Fastlane builds go to TestFlight and Play Internal. **OTA updates** (EAS Update / self-hosted) are for JS-only fixes.
- **DB migrations:** versioned and forward-only, run as a pre-deploy job. Changes follow expand / contract.
- **Repo layout (monorepo, company-hosted):**
  ```
  shopsmart/
  ├── apps/mobile        (React Native)
  ├── apps/admin         (React admin)
  ├── services/api       (NestJS: API + workers)
  ├── services/visual-search (Python FastAPI)
  ├── packages/api-contract  (OpenAPI spec + generated TS types)
  ├── packages/ui-tokens
  ├── infra/terraform
  └── docs/
  ```

---

## 10. Observability

- **Logs:** structured JSON, with `requestId`, `userId` (hashed) and `route`. No PII or secrets.
- **Metrics:** RED (rate, errors, duration) per route. Queue depth. Payment success rate. OTP delivery rate. Visual-search latency and empty-result rate.
- **Tracing:** OpenTelemetry across API → DB → ML → external calls.
- **Alerts:**
  - Payment success < 90% over 15 min.
  - 5xx > 1%.
  - Webhook backlog > 100.
  - OTP send failures > 5%.
  - p95 > SLO.
- **Business dashboards:** funnel (signup → order), GMV, search terms with zero results, return rate per category.

---

## 11. Disaster recovery

| Item | Target |
|---|---|
| RPO (data loss) | ≤ 5 min (PITR) |
| RTO (downtime) | ≤ 1 h |
| Backups | Automated daily snapshots, 30-day retention, cross-region copy. Restore drill every quarter. |
| OpenSearch | Rebuildable from Postgres (full re-index job) |
| Vector embeddings | Stored in Postgres; can be regenerated from images |

---

## 12. Architecture decisions (summary)

| ADR | Decision | Status |
|---|---|---|
| 001 | React Native (Expo) for mobile | Proposed |
| 002 | Modular monolith (NestJS) + separate Python ML service | Proposed |
| 003 | PostgreSQL as the source of truth, OpenSearch as a derived read model for search | Proposed |
| 004 | pgvector for visual search in v1; move to a dedicated vector store at > 5M vectors | Proposed |
| 005 | Payment provider abstraction; Razorpay for India launch | Pending Q2 |
| 006 | Order item-level status to support multi-merchant carts | Proposed |
| 007 | Transactional outbox + BullMQ for side effects | Proposed |
| 008 | Self-hosted embedding model (no third-party AI APIs) per enterprise data policy | Proposed |
