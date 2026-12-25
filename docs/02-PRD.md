# 02 — Product Requirements Document (PRD)

| | |
|---|---|
| Product | **Shopsmart**: a multi-merchant shopping app with visual search |
| Platforms | iOS and Android (native mobile app) + web admin panel (back-office) |
| Version | 1.0 (MVP), draft for review |
| Date | 14 Dec 2026 |
| Status | Draft. Assumptions in §10 must be confirmed (see [01-screen-analysis §7](01-screen-analysis.md#7-open-questions-for-the-client-blocking)). |

---

## 1. Overview

### 1.1 Problem
Shoppers jump between several shopping apps (Myntra, Amazon and others) to find a product, compare prices and track orders. They often see something they like in real life or on social media and cannot describe it well enough to search for it.

### 1.2 Solution
One app that:
- Brings products from several merchants into one catalogue, with category browsing, trending items and brand deals.
- Lets users **search by photo** (camera or gallery) as well as by text or voice.
- Offers **one checkout** with coupons, saved cards, UPI/Google Pay, net banking and COD.
- Handles **tracking, cancellation, exchange and return** in one place.

### 1.3 Goals (MVP)
| Goal | Metric | Target (first 6 months after launch) |
|---|---|---|
| Activation | Onboarding → account created | ≥ 45% |
| Engagement | Weekly active / monthly active users | ≥ 30% |
| Search effectiveness | Searches leading to a PDP view (text / visual) | ≥ 55% / ≥ 40% |
| Conversion | PDP → order placed | ≥ 3% |
| Checkout health | Payment success rate | ≥ 95% |
| Quality | Crash-free sessions | ≥ 99.5% |
| Support | Orders with return/exchange resolved within SLA | ≥ 90% |

### 1.4 Non-goals (MVP)
- Seller self-service portal (catalogue arrives through feeds or admin uploads).
- Social / community features ("Smartshop community" appears only as a notification topic until it is defined).
- Wallet, loyalty points, gift cards, BNPL.
- Live chat support (a support email / FAQ link is enough for v1).
- Web storefront for shoppers.

---

## 2. Personas

| Persona | Description | Key needs |
|---|---|---|
| **Trend-seeker Tara** (18–28) | Follows fashion on social media and screenshots outfits. | Visual search, trending, fast checkout |
| **Deal-hunter Dev** (25–40) | Compares prices across apps and uses coupons. | Brand deals, discounts, filters by discount, price alerts |
| **Busy parent Priya** (30–45) | Buys for the family (kids, gadgets), wants reliability. | Saved addresses and cards, tracking, easy returns |
| **Ops admin Omar** (internal) | Runs catalogue, promotions and order exceptions. | Admin panel, order state control, refunds |

---

## 3. Scope: feature list and priority

Priority: **P0** = MVP must-have, **P1** = MVP if capacity allows, **P2** = post-MVP.

| # | Epic | Feature | Priority | Screens |
|---|---|---|---|---|
| E1 | Onboarding | 3-slide carousel, first launch only | P0 | ONB-01..03 |
| E2 | Auth | Email + password sign-up with email OTP | P0 | AUTH-01..07 |
| | | Google sign-in / sign-up | P0 | AUTH-01, AUTH-10 |
| | | Phone sign-up / login with SMS OTP | P0 | *to design* |
| | | Email/phone + password login | P0 | AUTH-10..12 |
| | | Forgot / reset password via OTP | P0 | FP-01..05 |
| | | Sign in with Apple (**needed for App Store approval if Google login is offered on iOS**) | P0 | *to design* |
| E3 | Home | Greeting, quick categories, promo banners, Trending carousel, Brands carousel | P0 | HOME-01 |
| | | Trending full list | P0 | HOME-02 |
| E4 | Catalogue | Category tree (accordion) | P0 | CAT-01 |
| | | Product listing, grid/list toggle, infinite scroll, result count | P0 | LIST-01/02 |
| | | Sort | P0 | *to design* |
| | | Filters (category, brand, price, colour, discount) with live result count | P0 | FILT-01 |
| | | Product detail: gallery, rating, size selection, share, merchant badge | P0 | PDP-01 |
| | | Reviews list | P1 | *to design* |
| | | Write a review (verified buyers) | P2 | — |
| E5 | Search | Text search with suggestions / autocomplete | P0 | SRCH-01/02 |
| | | Recent searches (re-run, clear) | P0 | SRCH-01 |
| | | Voice search (device speech-to-text) | P1 | SRCH-01 |
| | | **Visual search** (camera and gallery) with permission flow | P0 | VS-01..04 |
| E6 | Wishlist | Add / remove from any card or PDP, wishlist screen | P0 | *screen to design* |
| | | Price-drop / back-in-stock alerts ("waitlisted deals") | P1 | *to design* |
| E7 | Cart | Add, update quantity, remove, persistent server-side cart | P0 | CART-01 |
| | | Coupons: auto-apply best, list, manual entry | P0 | CART-01 |
| | | Bill breakdown (item total, shipping, discount, taxes) | P0 | CART-01 |
| E8 | Address | Select, add, edit, delete, set default; serviceability check | P0 | ADDR-01 + *form to design* |
| E9 | Payments | Saved cards (tokenised), add card with label | P0 | PAY-01, CARD-01 |
| | | Google Pay / UPI | P0 (India) | PAY-01 |
| | | Net banking | P1 | PAY-01 |
| | | Cash on delivery (with limits) | P0 (India) | PAY-01 |
| | | Payment failure / retry | P0 | *to design* |
| E10 | Orders | Order success with similar items | P0 | ORD-OK |
| | | Orders list with tabs (All, Placed, Delivered, Exchange, Return) | P0 | ORD-01 |
| | | Order details and tracking timeline | P0 | TRK-01 |
| | | Cancel order (before shipping) | P0 | TRK-01 |
| | | Return request with pickup | P0 | RET-01 + *flow to design* |
| | | Exchange request (size swap) with pickup | P1 | EXC-01 + *flow to design* |
| | | Invoice download | P1 | — |
| E11 | Profile | View / edit profile (name, email, phone, avatar) | P0 | PRF-01, ACC-01 |
| | | Alternate recovery phone(s) with OTP verify | P1 | ACC-02..04 |
| | | Manage addresses, payment methods | P0 | *to design* |
| | | Notification preferences (6 topics) | P0 | NOTIF-01 |
| | | Rate app (native store prompt), About, Sign out | P0 | PRF-01 |
| | | **Delete account** (App Store / Play Store requirement) | P0 | *to design* |
| E12 | Notifications | Push (order status, account alerts, deals), in-app inbox | P0 push / P1 inbox | *inbox to design* |
| E13 | Admin panel | Catalogue, categories, brands, banners, coupons, orders, returns, refunds, users, reports | P0 (minimal) | *web app, to design* |
| E14 | Platform | Analytics, crash reporting, force-update, deep links (product share), feature flags | P0 | — |

---

## 4. Functional requirements

### FR-1 Onboarding
1. Show the carousel only on first launch. A local `hasSeenOnboarding` flag controls this.
2. The user can swipe between slides. Page dots show progress.
3. "Get started" opens Sign-up. "Sign in" opens Login.
4. Slide content (image, title, subtitle) comes from remote config, so it can change without an app release. Bundled defaults are used offline.

### FR-2 Authentication
1. **Email sign-up**: full name (2–60 chars), email (RFC-valid, unique), password (min 8 chars, with at least 1 letter and 1 number), terms checkbox. The CTA is disabled until the three fields are valid (as in the design); pressing it with the terms box unticked shows a message instead of continuing.
2. On submit, the account is created as `PENDING_VERIFICATION` and a **4-digit OTP** is emailed.
   - The OTP is valid for 10 minutes and allows at most 5 wrong attempts.
   - Resend is allowed after 30 s, up to 5 sends per hour.
3. Successful OTP verification marks the email verified, issues a session and lands on Home.
4. **Phone sign-up / login**: country code + number → SMS OTP → verify. A new number creates an account and asks for the full name.
5. **Google / Apple**: native SDK → ID token sent to the backend → account is created or linked by verified email.
6. **Login**: one identifier field accepts an email or a phone number. Error messages are generic ("Invalid credentials"). After 5 failures the account is locked for 15 min.
7. **Forgot password**: identifier → OTP to email or SMS → verify → short-lived reset token → new password + confirm (must match the password rules) → success → Login. Resetting the password signs out all other sessions.
8. Sessions use a short-lived access token (15 min) and a rotating refresh token (30 days), stored in the device's secure storage (Keychain / Keystore).
9. Sign out revokes the refresh token and removes the device push token.
10. "Having trouble logging in? Click here" goes to Forgot password.

### FR-3 Home
1. The greeting uses the user's first name.
2. Quick categories: up to 4 configurable categories plus "More", which opens the category tree.
3. Promo banners: configurable from admin (image, title, CTA, deep link, schedule, audience, e.g. "first-time buyers only").
4. Trending now: top products by a trending score (views, wishlists and purchases over the last 7 days, with time decay). "See more" opens the trending grid.
5. Brands: brand campaigns with a discount label and background colour. Tapping one opens a listing filtered by brand.
6. Header icons: Wishlist (with count) and Notifications (with unread dot).
7. Pull-to-refresh. The last response is cached, so Home renders instantly offline.

### FR-4 Catalogue, listing and product details
1. The listing shows the result count, a grid/list toggle (preference remembered), and 20 items per page with infinite scroll.
2. Each card shows: primary image, title (max 2 lines), short description (1 line), price (plus MRP struck through and discount %, when available), merchant name and logo, and a wishlist toggle.
3. **Sort**: Relevance (default), Popularity, Price ↑, Price ↓, Newest, Discount, Rating.
4. **Filters**:
   - Facets: category, brand (searchable), price range (dynamic min/max), colour, discount (≥ 10/20/…/70%), size, merchant.
   - Every facet value shows a count. The "Show results (N)" button updates live (debounced at 300 ms).
   - A badge shows the number of active filters. Filters persist while the user is inside that listing.
5. **PDP**:
   - Image carousel, merchant banner ("You are shopping from {merchant}"), rating and review count, title, description, price.
   - Variant selection (size, and colour if present). Out-of-stock sizes are shown but disabled.
   - "Add to cart" without a size selected prompts the user to pick one.
   - "Share" creates a deep link (`https://shopsmart.app/p/{slug}`) that opens the app, or the store if it is not installed.
   - Similar products are shown below the fold.
6. Product view events are recorded for trending and recommendations.

### FR-5 Search
1. **Text**:
   - Autocomplete suggestions appear after 2 characters (debounced at 250 ms) and include product terms, categories and brands.
   - Results use the same listing UI with sort and filters.
   - Typo tolerance and synonyms ("tee" = "t-shirt").
2. **Recent searches**: the last 10 per user, each with a thumbnail and a re-run icon. The user can clear them one at a time or all at once.
3. **Quick search by categories** on the search screen.
4. **Voice**: the mic uses on-device speech recognition and fills the search box.
5. **Visual search**:
   - On first use, show the explainer sheet (VS-01) before the OS permission prompt. If permission was denied, link to Settings.
   - Camera view with flash toggle, scan animation, a gallery picker and a shutter.
   - The image is compressed on the device (longest side 1024 px, JPEG quality 0.8) and uploaded. **Results within 3 s at p95.**
   - Results appear first in a draggable bottom sheet over the camera. Expanding it opens the full results screen with sort and filters.
   - Each visual search is saved to recent searches with its thumbnail.
   - Uploaded images are kept for 30 days for quality improvement, then deleted. This is stated in the privacy policy.

### FR-6 Wishlist
1. The heart toggle on every product card and on the PDP. It works optimistically and syncs to the server.
2. The wishlist screen lists saved products, with "Move to cart" (which asks for a size if needed).
3. (P1) Price-drop / back-in-stock alerts on wishlisted items. These are delivered as "waitlisted deals" notifications.

### FR-7 Cart
1. A server-side cart per user that persists across devices.
2. Quantity stepper from 1 to 10, limited by stock. Setting quantity to 0 asks "Remove item?".
3. The cart shows the selected delivery address (the default one if none was chosen). Tapping it opens address selection.
4. **Coupons**:
   - The best eligible coupon is auto-applied (for example FIRSTPURCHASE for a user's first order).
   - "View all" lists eligible coupons and grays out ineligible ones with the reason. The user can also type a code.
   - Only one coupon per order.
5. **Bill**:
   - Item total = Σ(unit price × qty).
   - Shipping is set by rules (for example, free above a threshold, per merchant).
   - Discount = the coupon value.
   - Taxes are calculated by the tax engine for the market.
   - To pay = item total + shipping − discount + taxes.
   - **All amounts are calculated on the server.** The client only displays them.
6. Price or stock changes since an item was added are flagged in the cart ("Price changed from $20 to $24").
7. "Place order" needs a valid address and at least one item that is in stock.

### FR-8 Addresses
1. Fields: label (Home / Work / Other + custom), recipient name, phone, line 1, line 2, landmark, city, state, postal code, country. Location pin is optional.
2. A pincode / postal-code serviceability check runs before "Go to payment".
3. One default address. Up to 10 addresses per user.

### FR-9 Payments
1. Methods: saved cards, new card, Google Pay / UPI, net banking, COD.
2. **Card data never touches Shopsmart servers.**
   - Card fields are tokenised by the payment gateway SDK (Stripe / Razorpay).
   - Only the token, brand, last 4 digits, expiry and the label (Personal / Business / custom) are stored.
3. The "Use for" label is saved with the card and shown as the card's name ("Personal ••••3532").
4. "Make payment" creates the order (`PENDING_PAYMENT`) and a payment intent.
   - The client finishes any 3-DS / UPI step in the gateway SDK.
   - The backend confirms the payment from the **gateway webhook**, not from the client.
5. Payment failure shows a retry screen. Inventory is held for 15 min while payment is pending.
6. COD:
   - Available only if the order is under the COD limit (e.g. ₹5,000), the pincode supports COD, and the user has had fewer than 2 COD refusals.
   - A COD fee can be configured.
7. **Idempotency:** every order-create and payment call carries an `Idempotency-Key`, so a double tap never charges twice.

### FR-10 Orders, tracking, cancel, return and exchange
1. The order success screen shows the order, "Track orders", "Continue shopping" and similar items.
2. The orders list has tabs All · Placed (active) · Delivered · Exchange · Return. It is paginated and newest first.
3. **Tracking timeline** (order-level, or per shipment if a cart splits by merchant):

   `Order placed → Ready to deliver (packed) → Shipped → Out for delivery → Delivered`

   Each step shows a timestamp and a description. The ETA appears in the header ("Arriving on …"). The delivery address card is shown.
4. **Cancel**:
   - Allowed until the item is shipped. The user picks a reason and confirms.
   - The refund goes to the original payment method. COD orders have nothing to refund.
5. **Return**:
   - Allowed within the return window (configurable per category, default 7 days after delivery).
   - The user picks items and quantity, a reason, optional photos, and the pickup address.
   - The refund method is the original payment method; for COD the user chooses bank or UPI.
   - Statuses: `Requested → Approved → Out for pickup → Picked up → Received → Refunded`. The user can also see `Rejected` with a reason.
6. **Exchange**:
   - The same window as returns. The user picks a different size of the same product, subject to stock.
   - Statuses: `Requested → Out for pickup → Picked up → Replacement shipped → Delivered`.
   - The "How to prepare your item" instructions come from CMS.
7. Push notifications are sent on every status change, if the "Your shipments" preference is on.

### FR-11 Profile and settings
1. Profile header with avatar (upload from camera or gallery), name, email. Counters: orders, addresses, payment methods.
2. **Edit account**:
   - Name, email and phone can be edited.
   - Changing the email or phone requires an OTP sent to the new value.
   - "Save" is enabled only when something has changed. A toast confirms the save.
3. **Alternate recovery phone**:
   - Add a name and phone → OTP → verified. Up to 3 per user.
   - Each can be edited or deleted. A recovery phone can receive the forgot-password OTP.
4. **Notification preferences**: the 6 toggles in the design are stored on the server and respected by the notification service.
5. Rate our app (native in-app review API), About (version, terms, privacy, licences), Sign out (with confirmation).
6. **Delete account**:
   - Confirm, then re-authenticate.
   - Personal data is anonymised within 30 days. Order records are kept as the law requires.

### FR-12 Notifications
1. Push through FCM (Android) and APNs (iOS, through FCM).
2. Categories match the preference toggles: `ACCOUNT_ALERTS`, `SHIPMENTS`, `RECOMMENDATIONS`, `WAITLISTED_DEALS`, `SHOPPING`, `COMMUNITY`.
3. Account alerts (security events, such as a new login or a password change) **cannot be fully disabled**. The toggle controls push only; the email still goes out.
4. In-app inbox (P1): list, mark read, deep link to the target.

### FR-13 Admin panel (minimum for MVP)
- Catalogue: products, variants, images, bulk CSV / feed import, publish/unpublish.
- Taxonomy: categories (tree, icons, quick-category flags), brands, merchants.
- Merchandising: banners, brand campaigns, trending overrides, onboarding slides.
- Promotions: coupons (rules, limits, schedule).
- Orders: search, view, change status, cancel, mark shipped (tracking number), refunds.
- Returns / exchanges: approve or reject, schedule pickup, complete.
- Users: search, view, block, reset sessions.
- Reports: orders, GMV, top products, search terms with zero results.
- Roles: Super admin, Catalogue manager, Ops / support (RBAC).

---

## 5. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | App cold start < 2.5 s on a mid-range Android. API p95 < 300 ms for reads and < 800 ms for checkout. Visual search p95 < 3 s. Listing scroll at 60 fps. |
| Availability | 99.9% monthly for the API. Payment webhooks are processed at least once and idempotently. |
| Scalability | Designed for 100k MAU at launch, scalable to 1M MAU. Catalogue size 1M+ SKUs. |
| Security | OWASP MASVS L1 (app) and OWASP ASVS L2 (API). TLS 1.2+. Secrets in a vault. Argon2id password hashing. Hashed OTPs. Rate limits. PCI-DSS SAQ-A scope through gateway tokenisation. |
| Privacy | Data residency and processing inside the company's own cloud account (org policy). User data export and deletion. Consent for marketing notifications. Applicable laws: India DPDP Act / GDPR / CCPA depending on market. |
| Offline | Cached Home, categories, wishlist and cart are viewable offline. Actions are queued or blocked with a clear offline banner. |
| Accessibility | WCAG 2.1 AA: dynamic type, screen-reader labels, 44×44 pt touch targets, contrast ≥ 4.5:1. |
| Localisation | All strings externalised. Currency and number formatting per locale. RTL-ready layout (not required at launch). |
| Observability | Crash reporting, structured logs, distributed tracing, product analytics funnel. |
| Compatibility | iOS 15+, Android 8 (API 26)+. Phones only. |
| App store compliance | Account deletion, Sign in with Apple, permission rationale strings, privacy nutrition labels / data safety form. |

---

## 6. Analytics events (minimum)

`app_open`, `onboarding_viewed{slide}`, `signup_started{method}`, `signup_completed{method}`, `login{method}`, `otp_sent{purpose}`, `otp_verified{purpose}`, `home_viewed`, `banner_clicked{id}`, `category_viewed{id}`, `search{query,type}`, `visual_search{latency_ms,result_count}`, `filter_applied{facets}`, `sort_applied{key}`, `product_viewed{id,merchant}`, `wishlist_add/remove`, `add_to_cart{variant,qty}`, `coupon_applied{code}`, `checkout_started`, `address_selected`, `payment_method_selected{type}`, `payment_success/failure{reason}`, `order_placed{value,items}`, `order_cancelled`, `return_requested`, `exchange_requested`, `notification_opened{category}`.

---

## 7. Release plan (high level)

| Phase | Content | Indicative duration |
|---|---|---|
| 0. Discovery | Resolve open questions, finish missing designs, choose vendors | 2 weeks |
| 1. Foundation | Repo, CI/CD, design system, auth, profile, infrastructure | 4 weeks |
| 2. Catalogue and search | Home, categories, listing, filters, PDP, text search, wishlist, admin catalogue | 5 weeks |
| 3. Commerce | Cart, coupons, addresses, payments, orders, tracking, notifications, admin orders | 5 weeks |
| 4. Visual search and post-purchase | Image search pipeline, return / exchange, admin returns | 4 weeks |
| 5. Hardening | Performance, security test, UAT, store submission | 3 weeks |
| **Total** | | **≈ 23 weeks** (team: 2 mobile, 2 backend, 1 ML/data (part-time), 1 QA, 1 designer (part-time), 1 PM) |

---

## 8. Acceptance criteria (examples)

- **AC-AUTH-1:** Given a new email, when the user submits valid sign-up details and enters the correct OTP within 10 min, then the account is active, the user lands on Home and sees "Welcome {firstName}".
- **AC-AUTH-2:** Given 5 wrong OTP attempts, the challenge is invalidated and the user must request a new code.
- **AC-CART-1:** Given a first-time buyer with an eligible cart, FIRSTPURCHASE is auto-applied and the bill shows the discount line.
- **AC-PAY-1:** Given a double tap on "Make payment", exactly one order and one charge exist.
- **AC-PAY-2:** Given the app is killed after payment succeeds, the order still becomes `PLACED` (from the webhook) and shows in Orders on the next open.
- **AC-VS-1:** Given a clear photo of a white hoodie, the top 10 visual matches contain at least 6 hoodies or sweatshirts (offline evaluation set).
- **AC-ORD-1:** Given an order in `SHIPPED`, the Cancel button is hidden.

---

## 9. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| No API access to place orders on third-party merchants | Checkout model breaks | Settle Q1 first. Fall back to the affiliate deep-link model for non-partner merchants. |
| Use of third-party brand names / logos without agreement | Legal | Partner agreements, or generic merchant names |
| Visual search quality | Poor retention of the headline feature | Curated evaluation set, category-aware re-ranking, user feedback ("not relevant") |
| COD fraud / RTO (return to origin) | Losses | COD limits, risk scoring, OTP-confirmed COD |
| Payment gateway outage | Lost revenue | Retry UX. A secondary gateway can be added later behind a provider interface. |
| Scope creep from undesigned screens | Delay | Finish design for §6 of the screen analysis during Discovery |

---

## 10. Assumptions (to be confirmed)

1. **A1:** Shopsmart is the **merchant of record**. It collects payment and fulfils through merchant / partner integrations. Products carry a `merchant` attribute shown as a badge.
2. **A2:** The launch market is **India** (+91, UPI/Google Pay, net banking, COD). The designs' "$" is a placeholder, and the system is currency-agnostic.
3. **A3:** The catalogue comes from partner feeds plus admin uploads.
4. **A4:** A minimal admin web panel is in scope.
5. **A5:** Visual search runs on a **self-hosted** embedding model inside the company's cloud (org data policy).
6. **A6:** iOS and Android launch together, from one cross-platform codebase.
