# 06 — Implementation Plan, Testing and Delivery

> Read with the [PRD §7](02-PRD.md#7-release-plan-high-level). Estimates assume the team in the PRD and are **indicative** until the open questions are closed.

---

## 1. Phase 0: Discovery (2 weeks) — exit criteria
- [ ] Q1–Q10 answered ([screen analysis §7](01-screen-analysis.md#7-open-questions-for-the-client-blocking)). Assumptions A1–A6 confirmed or changed.
- [ ] Missing screens designed ([screen analysis §6](01-screen-analysis.md#6-missing-screens-and-states-must-be-designed-or-confirmed)), with copy fixes D1–D13.
- [ ] Vendors chosen: payment gateway, SMS, email, logistics / 3PL, cloud account.
- [ ] Design tokens and a component library exported from Figma.
- [ ] Repo, CI and environments provisioned inside the company's infrastructure.
- [ ] OpenAPI v1 contract frozen for Phase 1–2 endpoints.

## 2. Milestones and sprint backlog (2-week sprints)

| Sprint | Mobile | Backend / admin | ML / data |
|---|---|---|---|
| S1 | App shell, navigation, design system (tokens, Button, Input, OTP, Toast, BottomSheet), API client | NestJS skeleton, DB migrations 0001–0003, auth: sign-up, OTP, login, refresh | Choose model, build an evaluation set (≈2k labelled query images) |
| S2 | Onboarding, sign-up, login, forgot password, Google / Apple / phone | Social login, phone OTP, password reset, `/me`, devices, rate limits | Embedding service prototype (ONNX, CPU) |
| S3 | Profile, edit account, recovery phones, notification settings, addresses | Addresses, serviceability, notification preferences, push sending | — |
| S4 | Home, categories, listing (grid / list), PDP | Catalogue module, admin catalogue CRUD + CSV import, OpenSearch sync | Catalogue embedding backfill job |
| S5 | Filters, sort, text search, suggestions, recent searches, wishlist | Search module (OpenSearch, facets, counts), wishlist, trending job, banners / campaigns admin | — |
| S6 | Cart, coupons, address select | Cart and pricing engine, coupons, tax and shipping rules | — |
| S7 | Payment methods, add card, checkout, payment SDK, failure / retry, success | Orders, payments (gateway, webhooks, idempotency), stock reservation, saved cards | — |
| S8 | Orders tabs, tracking, cancel, notifications inbox | Order state machine, fulfilment adapters (manual + first partner), admin orders, shipment webhooks | — |
| S9 | Visual search: permission, camera, gallery, results sheet, results page | Visual search API, ANN + re-rank, retention job | Tune re-ranking, evaluate against target (AC-VS-1) |
| S10 | Return / exchange flows | Returns module, refunds, admin returns, 3PL pickup | — |
| S11 | Polish, accessibility, offline, deep links, force update, analytics | Performance tuning, reports, audit logs, load test | — |
| S12 | Bug bash, store assets, submission | Security test fixes, production readiness, DR drill | — |

## 3. Testing strategy

| Level | Tooling | Scope / gate |
|---|---|---|
| Unit | Jest (mobile + API), pytest (ML) | Pricing, coupons, state machines and validators ≥ 90% branch coverage. Overall ≥ 70%. |
| Integration | Testcontainers (Postgres, Redis, OpenSearch) | Every API endpoint, including error paths. Webhook replay / dedupe. |
| Contract | OpenAPI schema validation in CI; generated client compile check | Breaking change → CI fails |
| E2E mobile | Maestro (or Detox) on emulators | Critical paths: sign-up → OTP → home; search → PDP → cart → pay (gateway test mode) → track; return request |
| Visual search quality | Offline evaluation: recall@10, MRR on the labelled set | Recall@10 ≥ 0.6 before launch |
| Performance | k6 load tests | 3× expected peak (150 RPS) with p95 within SLO |
| Security | SAST (Semgrep), dependency scan, container scan, **third-party penetration test** (API + mobile, OWASP MASVS) | No high or critical findings open at launch |
| Accessibility | Manual VoiceOver / TalkBack pass, automated lint | WCAG 2.1 AA for P0 screens |
| Device matrix | iPhone SE → 15 Pro Max (iOS 15–18); Android 8–15 low / mid / high (e.g. Redmi, Samsung A-series, Pixel) | Smoke on every release |

## 4. Definition of Done (per story)
- Code reviewed, tests pass, no lint errors. OpenAPI updated if the API changed.
- Analytics events added (PRD §6). Strings externalised. Loading, empty and error states built.
- Accessibility labels added. Works offline or degrades gracefully.
- Deployed to `dev` and verified by QA against the acceptance criteria.

## 5. Launch checklist
- [ ] Privacy policy, terms, refund / return policy pages live (`/app/content`).
- [ ] App Store privacy labels and Play Data Safety form filled.
- [ ] Sign in with Apple, account deletion and permission strings present.
- [ ] Payment gateway live keys and webhook endpoints registered. A small real transaction tested and refunded.
- [ ] DLT templates registered for SMS OTP (India).
- [ ] Monitoring dashboards and alerts on, with an on-call rotation.
- [ ] Backups verified with a restore drill.
- [ ] Seed catalogue, categories, banners and the FIRSTPURCHASE coupon configured.
- [ ] Force-update / min-version flag tested.

## 6. Cost drivers (monthly, indicative at launch scale)
| Item | Driver |
|---|---|
| Compute | 2–3 API tasks, 1–2 workers, ML service (CPU, or 1 small GPU for batch backfill on spot) |
| Managed Postgres | 1 primary + 1 replica (Multi-AZ) |
| OpenSearch | 3 small nodes |
| Redis | 1 small cluster |
| CDN / storage | Image egress dominates |
| SMS OTP | Per message: the biggest variable cost; rate limits keep it in check |
| Payment gateway | % of GMV (gateway fees) |
