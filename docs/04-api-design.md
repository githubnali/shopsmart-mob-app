# 04 — API Design (REST, v1)

> The contract between the mobile app, the admin panel and the backend. During implementation this becomes an **OpenAPI 3.1** spec in `packages/api-contract`, and the TypeScript client is generated from it.

---

## 1. Conventions

| Topic | Convention |
|---|---|
| Base URL | `https://api.shopsmart.app/v1` (app), `https://api.shopsmart.app/admin/v1` (admin) |
| Format | JSON, UTF-8. Field names in `camelCase`. |
| Auth | `Authorization: Bearer <accessToken>` (JWT, 15 min). Endpoints marked 🔓 are public. |
| IDs | UUID v7 strings, which sort by time. Human order number: `orderNumber` (e.g. `SS-2612-4574574`). |
| Money | `{ "amount": 2400, "currency": "INR" }`. **Amount is in the minor unit** (paise / cents); never a float. The client formats it. |
| Dates | ISO-8601 UTC (`2026-12-14T09:30:00Z`) |
| Pagination | Cursor-based: `?limit=20&cursor=<opaque>` → `{ "items": [...], "nextCursor": "...", "total": 417 }`. `total` is included where cheap (search). |
| Idempotency | `Idempotency-Key: <uuid>` header is **required** on `POST /checkout/orders`, `POST /payments/*` and `POST /orders/*/cancel`, and optional on other POSTs. The server stores keys for 24 h and replays the same response. |
| Versioning | URL major version (`/v1`). Additive changes do not bump the version. The client sends `X-App-Version` and `X-Platform: ios\|android`. |
| Localisation | `Accept-Language: en-IN`. Server messages are localised. |
| Rate limits | `429` with `Retry-After`. Headers `X-RateLimit-Limit` and `X-RateLimit-Remaining`. |
| Errors | See §2 |

---

## 2. Error model

```json
{
  "error": {
    "code": "OTP_INVALID",
    "message": "The code you entered is incorrect.",
    "details": { "attemptsRemaining": 3 },
    "requestId": "01HZX3…"
  }
}
```

| HTTP | Typical `code`s |
|---|---|
| 400 | `VALIDATION_FAILED` (with `details.fields[] = {field, rule, message}`) |
| 401 | `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS` |
| 403 | `FORBIDDEN`, `ACCOUNT_LOCKED`, `ACCOUNT_BLOCKED`, `EMAIL_NOT_VERIFIED` |
| 404 | `NOT_FOUND` |
| 409 | `EMAIL_TAKEN`, `PHONE_TAKEN`, `IDEMPOTENCY_CONFLICT`, `ORDER_NOT_CANCELLABLE`, `STATE_CONFLICT` |
| 410 | `OTP_EXPIRED`, `CHALLENGE_CONSUMED` |
| 422 | `OTP_INVALID`, `COUPON_NOT_APPLICABLE`, `OUT_OF_STOCK`, `PRICE_CHANGED`, `ADDRESS_NOT_SERVICEABLE`, `COD_NOT_AVAILABLE`, `RETURN_WINDOW_CLOSED` |
| 429 | `RATE_LIMITED`, `OTP_RESEND_TOO_SOON` (`details.retryAfterSec`) |
| 5xx | `INTERNAL`, `UPSTREAM_UNAVAILABLE` |

---

## 3. Endpoint catalogue

### 3.1 App config and onboarding

| Method | Path | Auth | Screen | Description |
|---|---|---|---|---|
| GET | `/app/config` | 🔓 | Splash | `minSupportedVersion`, `latestVersion`, feature flags, support links, `returnWindowDays` |
| GET | `/app/onboarding` | 🔓 | ONB-01..03 | Slides `[{imageUrls[], title, subtitle}]` |
| GET | `/app/content/{key}` | 🔓 | About, Terms, Privacy, Exchange instructions | CMS content (markdown) |

### 3.2 Auth

> **Built so far:** signing up, logging in and passwords as below. New since then:
>
> | Endpoint | What it does |
> |---|---|
> | `POST /auth/phone` `{phone}` | `202` and a 6-digit code by SMS. The same answer whether or not there is an account |
> | `POST /auth/otp/verify` | For that code: a login, or `{phoneToken}` when the number is new. `POST /auth/signup` accepts the token |
> | `POST /auth/google/start` `{returnTo}` | `{url, secret}`. The app opens `url`. `503 GOOGLE_NOT_SET_UP` without settings |
> | `GET /auth/google/callback` | Google sends the browser here, and it goes on to `returnTo` with a code |
> | `POST /auth/google/finish` `{secret, code}` | A login. `409 GOOGLE_NOT_LINKED` when the email has an account that Google cannot vouch for |
>
> `identifier` in login and forgot password is an email or a phone number.

| Method | Path | Auth | Screen | Description |
|---|---|---|---|---|
| POST | `/auth/signup` | 🔓 | AUTH-01..03 | Email sign-up. Sends the email OTP. |
| POST | `/auth/otp/verify` | 🔓 | AUTH-04..07, FP-03 | Verify any challenge (sign-up, phone login, reset) |
| POST | `/auth/otp/resend` | 🔓 | AUTH-04, FP-03 | Resend the code for a challenge |
| POST | `/auth/login` | 🔓 | AUTH-10..12 | Email/phone + password |
| POST | `/auth/phone/start` | 🔓 | Phone login / sign-up | Send an SMS OTP (purpose `PHONE_LOGIN`) |
| POST | `/auth/social/google` | 🔓 | AUTH-01, AUTH-10 | Exchange a Google ID token |
| POST | `/auth/social/apple` | 🔓 | iOS | Exchange an Apple identity token |
| POST | `/auth/password/forgot` | 🔓 | FP-01/02 | Start a reset; sends the OTP |
| POST | `/auth/password/reset` | 🔓 | FP-04 | Set a new password with `resetToken` |
| POST | `/auth/token/refresh` | 🔓 | (silent) | Rotate the refresh token |
| POST | `/auth/logout` | ✅ | Profile → Signout | Revoke the current session |

#### `POST /auth/signup`
```json
// request
{ "fullName": "Kyle Garrick", "email": "kyle@email.com", "password": "S3cure!pass", "termsAccepted": true }
// 201
{ "challengeId": "0193…", "channel": "EMAIL", "maskedDestination": "ky**@email.com",
  "expiresInSec": 600, "resendAfterSec": 30, "codeLength": 4 }
```
Errors: `409 EMAIL_TAKEN` (when the existing account is unverified, the server re-sends the OTP and returns 201 instead), `400 VALIDATION_FAILED`.

#### `POST /auth/otp/verify`
```json
// request
{ "challengeId": "0193…", "code": "0001" }
// 200 for purpose SIGNUP_EMAIL / PHONE_LOGIN → session
{ "accessToken": "eyJ…", "accessTokenExpiresIn": 900, "refreshToken": "rt_…",
  "user": { "id": "…", "fullName": "Kyle Garrick", "email": "kyle@email.com", "phone": null, "isNewUser": true } }
// 200 for purpose PASSWORD_RESET → reset token
{ "resetToken": "prt_…", "expiresInSec": 600 }
// 200 for purpose RECOVERY_PHONE / CHANGE_EMAIL / CHANGE_PHONE (authenticated) → { "verified": true }
```

#### `POST /auth/login`
```json
{ "identifier": "kyle@email.com", "password": "S3cure!pass", "device": { "id": "ios-uuid", "name": "iPhone 15" } }
```
→ `200` session (same shape as above) | `401 INVALID_CREDENTIALS` | `403 ACCOUNT_LOCKED {lockedUntil}` | `403 EMAIL_NOT_VERIFIED {challengeId}` (the app goes to the OTP screen).

#### `POST /auth/phone/start`
```json
{ "phone": "+919876543210", "purpose": "PHONE_LOGIN" }   // creates the account on verify if new
```
→ `201 { challengeId, maskedDestination, ... }`. If the user is new, the verify response has `isNewUser: true` and `profileIncomplete: ["fullName"]`. The app then shows a name step and calls `PATCH /me`.

#### `POST /auth/social/google`
```json
{ "idToken": "eyJ…", "device": { … } }
```
→ `200` session. The account is linked by verified email if one exists, otherwise created.

#### `POST /auth/password/forgot` → `POST /auth/otp/verify` → `POST /auth/password/reset`
```json
// forgot
{ "identifier": "kyle@email.com" }      // always 202, so attackers cannot tell which accounts exist
// 202
{ "challengeId": "…", "channel": "EMAIL", "maskedDestination": "ky**@email.com", "codeLength": 6 }
// reset
{ "resetToken": "prt_…", "newPassword": "N3w!pass" }
// 204  (all sessions revoked, and an email says that the password was changed) | 410 RESET_EXPIRED
```

#### `POST /auth/token/refresh`
`{ "refreshToken": "rt_…" }` → `200 { accessToken, refreshToken, accessTokenExpiresIn }`. Reuse of a rotated token returns `401` and revokes the whole session family, except within 30 seconds of its first use, so that the app can retry when the answer was lost.

### 3.3 Me / profile

> **Built so far:** every answer except the codes is the whole profile: `{id, fullName, email, phone, recoveryPhones: [{id, name, phone}]}`.
> Signing up and logging in give the same as `user`, with `isNewUser`.
>
> | Endpoint | What it does |
> |---|---|
> | `GET /me`, `PATCH /me` `{fullName}` | Reads the profile, changes the name |
> | `POST /me/email` `{email, password}` | `202` and a code to the new email. Needs the password. `409 EMAIL_TAKEN` |
> | `POST /me/phone` `{phone, password}` | `202` and a code to the new number. Needs the password, because a phone number can log in |
> | `POST /me/recovery-phones` `{id?, name, phone}` | `202` and a code. With `id` it changes that one. `409 PHONE_IN_USE`, `422 TOO_MANY_RECOVERY_PHONES` (3) |
> | `POST /me/confirm` `{challengeId, code}` | Saves what the code was for. `409 PHONE_TAKEN` is only told here, after the code |
> | `PATCH`, `DELETE /me/recovery-phones/{id}` | Changes only the name, or removes it. No code needed |
>
> Differences from the plan: these codes go to `/me/confirm` and not to `/auth/otp/verify`, which works without a login.
> `/auth/otp/resend` does work for them. The table below is the full plan.

| Method | Path | Screen | Description |
|---|---|---|---|
| GET | `/me` | PRF-01 | Profile + counters `{ordersCount, addressesSummary:"Work, Office +3", paymentMethodsCount}` |
| PATCH | `/me` | ACC-01 | Update `fullName`, `avatarKey`. An email or phone change returns `202 {challengeId}`, and the change is applied after OTP verification. |
| POST | `/me/avatar/upload-url` | PRF-01 | Pre-signed upload URL for the avatar |
| POST | `/me/password` | (change password) | `{currentPassword, newPassword}` |
| DELETE | `/me` | Delete account | `{password, reason?}` → `204`, erased at once. Later also `reauthToken` for people without a password, and orders kept without personal details. |
| GET | `/me/recovery-phones` | ACC-04 | List |
| POST | `/me/recovery-phones` | ACC-02 | `{name, phone}` → `201 {id, challengeId}` |
| PATCH | `/me/recovery-phones/{id}` | ACC-04 ✏ | `{name?, phone?}` (a phone change triggers a new challenge) |
| DELETE | `/me/recovery-phones/{id}` | ACC-04 🗑 | |
| GET | `/me/notification-preferences` | NOTIF-01 | `[{category, pushEnabled, emailEnabled, locked}]` |
| PUT | `/me/notification-preferences` | NOTIF-01 | `{ "preferences": [{ "category": "SHIPMENTS", "pushEnabled": false }] }` |
| POST | `/me/devices` | (app start / login) | `{deviceId, platform, pushToken, appVersion, locale}` (upsert) |
| DELETE | `/me/devices/{deviceId}` | Signout | |

`GET /me` response:
```json
{
  "id": "…", "fullName": "Kyle Garrick", "email": "kylegarrick@email.com", "emailVerified": true,
  "phone": "+919876543210", "phoneVerified": true, "avatarUrl": "https://cdn…/u/…/avatar_360.webp",
  "stats": { "ordersCount": 23, "addressesSummary": "Work, Office +3", "paymentMethodsCount": 3 },
  "isFirstPurchase": false, "createdAt": "2026-01-10T…Z"
}
```

> Someone who signed up with Google has no password yet. What needs one then gives `403 NO_PASSWORD`; they choose one with "forgot password".

### 3.4 Addresses

> **Built so far:** `GET` and `POST /addresses`, `PUT` and `DELETE /addresses/{id}`, and `POST /addresses/{id}/select`.
> Every change returns the whole list, `{items: [...]}`. Differences from the plan: "default" is called `selected`, and the
> next order goes there, so `PUT /cart/address` is not needed; `label` holds any name; the fields are `recipient`, `phone`,
> `street`, `city`, `state`, `postalCode` and `country`. Checking whether we deliver somewhere comes later.

| Method | Path | Screen |
|---|---|---|
| GET | `/addresses` | ADDR-01, Profile |
| POST | `/addresses` | Add address *(to design)* |
| PATCH | `/addresses/{id}` | Edit |
| DELETE | `/addresses/{id}` | Delete |
| POST | `/addresses/{id}/default` | Set default |
| GET | `/serviceability?postalCode=33935` 🔓 | Pincode check → `{serviceable, codAvailable, estimatedDeliveryDays}` |

Address object:
```json
{ "id": "…", "label": "WORK", "customLabel": null, "recipientName": "Anuj Dubey", "phone": "+919876543210",
  "line1": "550 Hickpoochee Ave", "line2": null, "landmark": null, "city": "LaBelle", "state": "Florida",
  "postalCode": "33935", "country": "US", "isDefault": true }
```

### 3.5 Home and merchandising

| Method | Path | Screen | Description |
|---|---|---|---|
| GET | `/home` | HOME-01 | Aggregated payload (one round-trip) |
| GET | `/trending?limit&cursor` | HOME-02 | Trending products |
| GET | `/brands?featured=true&limit&cursor` | Brands "See more" | Brand list with campaigns |

`GET /home` response:
```json
{
  "greetingName": "Anuj",
  "quickCategories": [ { "id": "…", "name": "Mens", "slug": "men", "iconUrl": "…" }, … , { "type": "MORE" } ],
  "banners": [ { "id": "…", "title": "Get 50% off on your first purchase with Shopsmart",
                 "imageUrl": "…", "ctaLabel": "Shop now", "deepLink": "shopsmart://c/women?coupon=FIRSTPURCHASE",
                 "bgColor": "#FFF3D6" } ],
  "sections": [
    { "type": "TRENDING", "title": "Trending now", "subtitle": "See what's trending",
      "seeMoreLink": "shopsmart://trending", "items": [ /* ProductCard[] */ ] },
    { "type": "BRANDS", "title": "Brands", "subtitle": "Brands you may like",
      "items": [ { "brandId": "…", "name": "Menswire", "discountLabel": "60% OFF", "bgColor": "#2B4A55", "imageUrl": "…" } ] }
  ],
  "unreadNotifications": 2, "wishlistCount": 5, "cartCount": 2
}
```
The section list is server-driven, so new section types can be added without an app release. The app skips unknown types.

### 3.6 Catalogue

> **Decided 2026-12-27:** Shopsmart sells its own stock, so there are no merchants. Ignore `merchant` and `merchantId` below.
>
> **Built so far:** `GET /categories` (groups with their categories) and `GET /products`. Both need no login. `/products`
> sends everything that is for sale in one answer, and the app filters, sorts and searches it itself. Paging, filters
> on the server, facets and the page of one product come when there are too many products for that. Photos are under
> `/v1/photos/`; the answer has only the path (`/photos/shirt-1.jpg`), which the app adds to the server's address.

| Method | Path | Auth | Screen |
|---|---|---|---|
| GET | `/categories` | 🔓 | CAT-01 (full tree, cacheable) |
| GET | `/products` | 🔓* | LIST-01/02, category listings, brand listings |
| GET | `/products/facets` | 🔓 | FILT-01 (facet values + counts) |
| GET | `/products/count` | 🔓 | FILT-01 "Show results (N)" |
| GET | `/products/{idOrSlug}` | 🔓* | PDP-01 |
| GET | `/products/{id}/similar?limit=10` | 🔓 | PDP, ORD-OK "Similar items" |
| GET | `/products/{id}/reviews?sort=recent&cursor` | 🔓 | Reviews list |
| POST | `/products/{id}/reviews` | ✅ | Write a review (verified purchase) |

\* If a token is sent, each response includes the per-user field `isWishlisted`.

**List / search query parameters** (shared by `/products`, `/search`, `/trending` and visual results):

| Param | Example | Notes |
|---|---|---|
| `q` | `t-shirt` | Text query (optional on `/products`) |
| `categoryId` / `category` | `men-tshirts` | Includes descendants |
| `brandId` | `b1,b2` | Comma-separated = OR |
| `merchantId` | `myntra` | |
| `color` | `white,black` | |
| `size` | `M,L` | |
| `priceMin` / `priceMax` | `0` / `12300` | Minor units |
| `discountMin` | `60` | Percent |
| `inStock` | `true` | Default `true` |
| `sort` | `relevance` \| `popular` \| `price_asc` \| `price_desc` \| `newest` \| `discount` \| `rating` | |
| `limit`, `cursor` | `20` | |

`GET /products` response:
```json
{
  "total": 417,
  "items": [
    {
      "id": "…", "slug": "fashion-style-plain-t-shirt-…", "title": "Fashion style plain T-shirt",
      "shortDescription": "Keep this hip this season…",
      "imageUrl": "https://cdn…/p/…_360.webp", "imageBlurhash": "LEHV6n…",
      "price": { "amount": 2400, "currency": "INR" }, "mrp": { "amount": 4800, "currency": "INR" }, "discountPercent": 50,
      "merchant": { "id": "…", "name": "Myntra", "logoUrl": "…" },
      "rating": 3.5, "ratingCount": 174, "isWishlisted": false
    }
  ],
  "nextCursor": "eyJzIjpbMS4yLCIwMTkz…"
}
```

`GET /products/facets?categoryId=…&q=…` response (the current filters are applied, except each facet's own selection, so the counts stay meaningful):
```json
{
  "categories": [ { "id": "…", "name": "Shirt", "count": 4784 }, { "id": "…", "name": "Jeans", "count": 4784 } ],
  "brands":     [ { "id": "…", "name": "Roadster", "count": 3374 }, { "id": "…", "name": "Puma", "count": 2294 } ],
  "colors":     [ { "name": "Red", "hex": "#F28B82", "count": 120 } ],
  "sizes":      [ { "value": "M", "count": 900 } ],
  "price":      { "min": 0, "max": 12300, "currency": "INR" },
  "discount":   { "max": 80, "steps": [10,20,30,40,50,60,70] }
}
```
`GET /products/count?…filters` → `{ "total": 714 }`. The app debounces this at 300 ms.

`GET /products/{id}` response (PDP):
```json
{
  "id": "…", "title": "Fashion style plain T-shirt", "description": "…", "brand": { "id": "…", "name": "HRX" },
  "merchant": { "id": "…", "name": "Myntra", "logoUrl": "…" },
  "images": [ { "url": "…_1080.webp", "thumbUrl": "…_160.webp", "blurhash": "…" } ],
  "rating": 3.5, "ratingCount": 174,
  "price": { "amount": 2400, "currency": "INR" }, "mrp": { … }, "discountPercent": 50,
  "options": [ { "name": "Size", "values": ["S","M","L","XL","XXL","3XL"], "primaryValues": ["S","M","L","XL"] } ],
  "variants": [ { "id": "…", "sku": "HRX-TS-WH-M", "attributes": { "Size": "M" },
                  "price": { … }, "inStock": true, "lowStock": false } ],
  "shareUrl": "https://shopsmart.app/p/fashion-style-plain-t-shirt-…",
  "returnPolicy": { "returnable": true, "exchangeable": true, "windowDays": 7 },
  "isWishlisted": false
}
```

### 3.6a Reviews

> **Built so far:** `GET`, `PUT` `{stars, text}` and `DELETE /products/{productId}/reviews`. Each gives `{rating, mine, items}`.
> Only after delivery (`403 NOT_BOUGHT`), one for each person and product, with a short name such as "Kyle G.".
> The shop hides one with `POST /admin/reviews/{id}/hide`, and sends messages with `POST /admin/messages`.

### 3.7 Search

> **Built so far:** `POST /search/photo` with a JPEG as base64 text gives `{items: [productId, ...]}`, the most alike first, at most 20.
> `503 PHOTO_SEARCH_NOT_READY` without the model, `422 NOT_A_PHOTO`. The photo is not kept. Searching with words happens in the app.

| Method | Path | Auth | Screen |
|---|---|---|---|
| GET | `/search?q=…&…filters` | 🔓* | SRCH-02 (same response as `/products`, plus `didYouMean`) |
| GET | `/search/suggestions?q=tsh` | 🔓 | SRCH-01 typing |
| GET | `/search/recent?limit=10` | ✅ | SRCH-01 "Your recent searches" |
| DELETE | `/search/recent/{id}` | ✅ | Remove one |
| DELETE | `/search/recent` | ✅ | Clear all |
| POST | `/search/visual/upload-url` | ✅ | VS-02 → `{uploadUrl, imageKey, expiresInSec:300, maxBytes:5242880}` |
| POST | `/search/visual` | ✅ | VS-03: run the search |
| GET | `/search/visual/{searchId}/results?…filters&sort&cursor` | ✅ | VS-04: page, filter or sort the visual results |
| GET | `/search/visual/{searchId}/facets` | ✅ | Filters on visual results |

`GET /search/suggestions` response:
```json
{ "suggestions": [
    { "type": "QUERY", "text": "t-shirts for men" },
    { "type": "CATEGORY", "text": "T-shirt", "categoryId": "…" },
    { "type": "BRAND", "text": "Tommy Hilfiger", "brandId": "…" } ] }
```

`GET /search/recent` response:
```json
{ "items": [ { "id": "…", "type": "TEXT", "query": "T-shirts", "thumbnailUrl": "…", "createdAt": "…" },
             { "id": "…", "type": "VISUAL", "searchId": "…", "thumbnailUrl": "…", "createdAt": "…" } ] }
```

`POST /search/visual`:
```json
// request
{ "imageKey": "vs/2026/12/14/0193….jpg", "source": "CAMERA", "crop": { "x": 0.1, "y": 0.05, "w": 0.8, "h": 0.9 } }
// 200
{ "searchId": "…", "total": 7174, "detectedCategory": { "id": "…", "name": "Hoodies & Sweatshirts" },
  "items": [ /* ProductCard[] + "similarity": 0.83 */ ], "nextCursor": "…" }
```
Errors: `422 IMAGE_UNREADABLE`, `422 NO_PRODUCT_DETECTED`, `413 IMAGE_TOO_LARGE`.

### 3.8 Wishlist

> **Built so far:** `GET /wishlist`, `PUT` and `DELETE /wishlist/{productId}`. Each gives `{items: [productId, ...]}`, the newest first,
> with the product's name in the address as its id. The app has the rest from `GET /products`. At most 200 (`422 WISHLIST_FULL`).
> "Move to cart" is `POST /cart/items` and then `DELETE`. A lower price or new stock gives a message behind the bell (§3.13).

| Method | Path | Screen |
|---|---|---|
| GET | `/wishlist?cursor` | Wishlist *(to design)* |
| PUT | `/wishlist/{productId}` | Heart on (idempotent) |
| DELETE | `/wishlist/{productId}` | Heart off |
| POST | `/wishlist/{productId}/move-to-cart` | `{variantId, quantity}` |
| PUT | `/price-alerts/{productId}` | `{targetPrice?, backInStock: true}` (P1) |
| DELETE | `/price-alerts/{productId}` | |

### 3.9 Cart and coupons

> **Built so far:** `GET` and `DELETE /cart`, `POST /cart/items`, `PATCH` and `DELETE /cart/items/{variantId}`, `POST` and
> `DELETE /cart/coupon`. Differences from the plan: an item is known by its `variantId`; the offers come inside the cart
> (`offers`), so there is no `/coupons/available`; an item with too little stock has `problem` (`SOLD_OUT` or
> `NOT_ENOUGH`). Errors: `422 OUT_OF_STOCK`, `TOO_MANY`, `CART_FULL`, `COUPON_INVALID`, `COUPON_NOT_ELIGIBLE`, and
> `404 PRODUCT_NOT_FOUND`, `NOT_IN_CART`. The address is not in the cart: see §3.4.

| Method | Path | Screen | Description |
|---|---|---|---|
| GET | `/cart` | CART-01 | Full priced cart |
| POST | `/cart/items` | PDP "Add to cart" | `{variantId, quantity}`. Merges with an existing line. |
| PATCH | `/cart/items/{itemId}` | Qty stepper | `{quantity}` (0 = remove) |
| DELETE | `/cart/items/{itemId}` | Remove | |
| PUT | `/cart/address` | ADDR-01 select | `{addressId}` (re-prices shipping and tax) |
| GET | `/coupons/available` | "View all" offers | `[{code, title, description, eligible, ineligibleReason, savings}]` |
| POST | `/cart/coupon` | Apply | `{code}` |
| DELETE | `/cart/coupon` | Remove | |

Every cart mutation returns the **full cart**:
```json
{
  "id": "…",
  "address": { /* Address */ },
  "items": [
    { "id": "…", "productId": "…", "variantId": "…", "title": "Product title goes here", "description": "Description",
      "imageUrl": "…", "attributes": { "Size": "M" }, "merchant": { "name": "Myntra" },
      "unitPrice": { "amount": 4800, "currency": "INR" }, "quantity": 2, "maxQuantity": 10,
      "lineTotal": { "amount": 9600, "currency": "INR" },
      "warnings": [ { "code": "PRICE_CHANGED", "message": "Price changed from ₹40 to ₹48" } ] }
  ],
  "coupon": { "code": "FIRSTPURCHASE", "applied": true, "savings": { "amount": 500, "currency": "INR" }, "autoApplied": true },
  "summary": {
    "itemTotal":  { "amount": 6500, "currency": "INR" },
    "shipping":   { "amount": 1500, "currency": "INR" },
    "discount":   { "amount": 500,  "currency": "INR" },
    "tax":        { "amount": 500,  "currency": "INR" },
    "total":      { "amount": 8000, "currency": "INR" },
    "itemCount": 2
  },
  "canCheckout": true, "blockingIssues": []
}
```

### 3.10 Checkout and payments

| Method | Path | Screen | Description |
|---|---|---|---|
| GET | `/checkout/payment-options` | PAY-01 | Recommended (saved cards, UPI apps) + Others, each with `available` and `reason` (e.g. COD over the limit) |
| POST | `/checkout/orders` | PAY-01 "Make payment" | Create the order from the cart. **Idempotency-Key required.** |
| POST | `/payments/{paymentId}/confirm` | after the gateway SDK | Client hint to verify immediately. The webhook is still authoritative. |
| GET | `/payments/{paymentId}` | Polling on the "Processing" screen | Status |
| POST | `/payments/{paymentId}/retry` | Payment failed screen | New attempt, possibly with another method |
| GET | `/me/payment-methods` | Profile → Payment methods | Saved cards |
| POST | `/me/payment-methods/setup` | CARD-01 open | Gateway setup intent / customer token → `{provider, clientPayload}` |
| POST | `/me/payment-methods` | CARD-01 "Add" | `{providerToken, label:"PERSONAL"\|"BUSINESS"\|"OTHER", customLabel?:"Family"}` |
| PATCH | `/me/payment-methods/{id}` | Edit label / default | |
| DELETE | `/me/payment-methods/{id}` | Remove | |
| POST | `/webhooks/payments/{provider}` | (gateway → server) | Signature verified; deduplicated by event id |

> **Built so far:** `POST /orders` instead of `POST /checkout/orders`, for cash on delivery; paying online is below. The key is `orderKey` in the
> body instead of a header, and is kept forever: the same key again gives the same order. There is no `cartId`, because
> everyone has one cart. The answer is the whole list of orders (§3.11). Refusals: `CART_EMPTY`, `OUT_OF_STOCK`,
> `PRICE_CHANGED` (422) and `ADDRESS_NOT_FOUND` (404).
>
> Paying online: the order is made after the payment, not before.
>
> | Endpoint | What it does |
> |---|---|
> | `GET /payments` | `{online, practice, cards: [{id, brand, last4, expiry}]}` |
> | `POST /payments` `{orderKey, addressId, expectedTotal}` | `{id, page, status, orderNumber, problem}`. The app opens `page` (after the server's address) in the browser |
> | `GET /payments/{id}` | The same. The app asks every 2 seconds. `status` is `WAITING`, `ORDERED`, `NO_ORDER` (paid, and the money goes back) or `EXPIRED` (30 minutes) |
> | `DELETE /payments/cards/{id}` | Removes a saved card. Gives the same as `GET /payments` |
> | `GET /pay/{key}` | The payment page itself, without a login. The key is a long secret |
>
> There are no webhooks: the server asks the payment company itself, also in the background for about two days.

`POST /checkout/orders`:
```json
// headers: Idempotency-Key: 6b0e…
// request
{ "cartId": "…", "addressId": "…", "expectedTotal": { "amount": 8000, "currency": "INR" },
  "payment": { "method": "SAVED_CARD", "paymentMethodId": "…" } }
// method ∈ SAVED_CARD | NEW_CARD | UPI | GOOGLE_PAY | NETBANKING | COD ; NETBANKING adds "bankCode"
// 201
{ "order": { "id": "…", "orderNumber": "SS-2612-4574574", "status": "PENDING_PAYMENT", "total": { … } },
  "payment": { "id": "…", "status": "REQUIRES_ACTION", "provider": "RAZORPAY",
               "clientPayload": { "orderId": "order_Nx…", "keyId": "rzp_live_…", "amount": 8000, "currency": "INR",
                                  "prefill": { "email": "…", "contact": "…" } } } }
// 201 for COD → order.status = "PLACED", payment.status = "PENDING_COLLECTION"
```
Errors: `422 PRICE_CHANGED` (`expectedTotal` does not match the server's total; returns the fresh cart), `422 OUT_OF_STOCK {items[]}`, `422 ADDRESS_NOT_SERVICEABLE`, `422 COD_NOT_AVAILABLE`, `409 IDEMPOTENCY_CONFLICT`.

`POST /payments/{id}/confirm`:
```json
{ "providerPaymentId": "pay_…", "providerOrderId": "order_…", "signature": "…" }
// 200 { "status": "CAPTURED", "orderId": "…", "orderStatus": "PLACED" }  |  { "status": "PROCESSING" } → poll GET /payments/{id}
```

### 3.11 Orders and tracking

> **Built so far:** `GET /orders` (everything, newest first, with items, address, amounts and the time of each step) and
> `POST /orders/items/{itemId}/cancel` `{reason: CHANGED_MIND|BETTER_PRICE|TOO_SLOW|MISTAKE}`, until the parcel leaves (then
> `409 ORDER_NOT_CANCELLABLE`). Tabs and the timeline are worked out in the app. Invoices and pages of older
> orders are not built. Placing, each step and cancelling also send emails; no endpoint is needed for that.

| Method | Path | Screen |
|---|---|---|
| GET | `/orders?tab=ALL\|PLACED\|DELIVERED\|EXCHANGE\|RETURN&cursor` | ORD-01 tabs |
| GET | `/orders/{orderId}` | Order details / ORD-OK |
| GET | `/orders/{orderId}/tracking` | TRK-01 |
| POST | `/orders/{orderId}/cancel` | Cancel order `{itemIds?: [], reasonCode, comment?}` |
| GET | `/orders/cancel-reasons` | Cancel dialog |
| GET | `/orders/{orderId}/invoice` | 302 to a signed PDF URL (P1) |

`GET /orders?tab=ALL` response (cards grouped the way the design groups them):
```json
{
  "items": [
    { "kind": "ORDER_ITEM", "orderId": "…", "orderItemId": "…", "orderNumber": "SS-2612-4574574",
      "title": "HRX by Hrithik Roshan", "imageUrl": "…", "quantity": 3, "placedAt": "2026-01-12T…Z",
      "group": "PLACED",
      "status": { "code": "PACKED", "label": "Ready to deliver",
                  "description": "Your item has been picked. Soon it will be out for delivery",
                  "estimatedDeliveryAt": "2026-01-14T14:00:00Z" } },
    { "kind": "EXCHANGE", "requestId": "…", "orderItemId": "…", "title": "HRX by Hrithik Roshan", "quantity": 1,
      "initiatedAt": "…", "group": "EXCHANGE",
      "status": { "code": "OUT_FOR_PICKUP", "label": "Out for pickup",
                  "description": "Our agent is out to pick the item. Soon you will get a call from us." },
      "tip": "Pack the item properly" }
  ],
  "nextCursor": null
}
```

`GET /orders/{id}/tracking` response:
```json
{
  "orderId": "…", "orderNumber": "SS-2612-4574574",
  "headline": "Arriving on Thursday 13 Jan, 2026", "estimatedDeliveryAt": "…",
  "item": { "title": "HRX by Hrithik Roshan", "subtitle": "Men Yellow Printed", "imageUrl": "…" },
  "timeline": [
    { "code": "PLACED",           "label": "Order placed",     "description": "Your package is waiting to leave", "at": "…", "state": "DONE" },
    { "code": "PACKED",           "label": "Ready to deliver", "description": "Your item has been picked…",        "at": "…", "state": "DONE" },
    { "code": "OUT_FOR_DELIVERY", "label": "Out for delivery", "description": "Your package is waiting to leave the facility", "at": null, "state": "CURRENT" },
    { "code": "DELIVERED",        "label": "Order delivered",  "description": null, "at": null, "state": "PENDING" }
  ],
  "deliveryAddress": { /* Address */ }, "deliveryAddressTitle": "Delivering to Work",
  "shipment": { "carrier": "Delhivery", "trackingNumber": "…", "trackingUrl": "…" },
  "actions": { "canCancel": true, "canReturn": false, "canExchange": false, "returnWindowEndsAt": null }
}
```
The app shows buttons only from `actions`. This fixes the design defect D8, where Cancel showed after delivery.

### 3.12 Returns and exchanges

> **Built so far:** three addresses under the ordered item instead of `/returns`: `POST /orders/items/{itemId}/return`
> `{reason: DOES_NOT_FIT|NOT_AS_DESCRIBED|FAULTY|CHANGED_MIND}`, `.../exchange` `{variantId}` and `.../keep` (stop it, until the
> courier leaves). The answer is the whole list of orders, where each item has `refund`, `returnUntil` and `request`. Refusals:
> `NOT_DELIVERED`, `RETURN_TOO_LATE`, `REQUEST_EXISTS`, `REQUEST_NOT_CANCELLABLE` (409) and `OUT_OF_STOCK` (422). Always the
> whole quantity, no photos, picked up at the address of the order. The refund goes back the way it was paid.

| Method | Path | Screen |
|---|---|---|
| GET | `/returns/reasons?type=RETURN\|EXCHANGE` | Start flow *(to design)* |
| POST | `/order-items/{orderItemId}/return-eligibility` | Check eligibility, refund preview, exchange sizes |
| POST | `/returns` | Create a return or exchange |
| GET | `/returns/{requestId}` | EXC-01 / RET-01 detail |
| POST | `/returns/{requestId}/cancel` | Withdraw the request |
| POST | `/returns/photos/upload-url` | Evidence photos |

`POST /returns`:
```json
{ "type": "EXCHANGE", "orderItemId": "…", "quantity": 1, "reasonCode": "SIZE_TOO_SMALL", "comment": "",
  "photoKeys": [], "pickupAddressId": "…",
  "exchangeVariantId": "…",                 // EXCHANGE only
  "refundMethod": null }                    // RETURN: ORIGINAL | UPI {vpa} | BANK {account, ifsc} (COD orders)
// 201
{ "id": "…", "type": "EXCHANGE", "status": "REQUESTED", "orderNumber": "…",
  "estimatedPickupAt": "…", "estimatedDeliveryAt": "…",
  "instructions": { "title": "How to Prepare Your Item for Exchange",
                    "steps": [ { "title": "Pack the Item Securely", "body": "Place the item in its original packaging…" },
                               { "title": "Include All Accessories", "body": "Ensure all accessories, manuals…" } ] } }
```

### 3.13 Notifications

> **Built so far:** `GET /notifications` gives `{items, choices}`; `POST /notifications/read` `{ids}` or `{all: true}`; and
> `PUT /notifications/choices/{category}` `{on}`. Only messages inside the app: nothing appears on a locked phone yet.

| Method | Path | Screen |
|---|---|---|
| GET | `/notifications?cursor` | Inbox *(to design)* |
| GET | `/notifications/unread-count` | Bell badge |
| POST | `/notifications/read` | `{ids: [...]}` or `{all: true}` |

Push payload (FCM `data`):
```json
{ "notificationId": "…", "category": "SHIPMENTS", "title": "Out for delivery",
  "body": "Your HRX T-shirt will arrive today", "deepLink": "shopsmart://orders/0193…/tracking", "imageUrl": "…" }
```

### 3.14 Webhooks (inbound)

| Path | Source | Handling |
|---|---|---|
| `POST /webhooks/payments/razorpay` (or `/stripe`) | Payment gateway | Verify HMAC signature → insert into `webhook_events` (unique provider+eventId) → `200` fast → process async |
| `POST /webhooks/fulfilment/{partner}` | Merchant / 3PL | Verify signature or shared secret → map partner status to `shipment_events` → update item status → notify |

---

## 4. Admin API (`/admin/v1`), summary

> **Built so far** (`apps/server/src/admin`), under `/v1/admin`. It needs a normal login of an account marked as staff
> with `npm run staff`; others get `403 NOT_STAFF`. There are no separate roles or 2FA yet. Every write goes to `shop_history`.
>
> | Endpoint | What it does |
> |---|---|
> | `GET /todo` | How many orders and requests are waiting |
> | `GET /orders`, `GET /requests` `?show=todo\|finished&search&page` | 50 at a time, with `more` |
> | `POST /orders/{number}/step` `{step: ready\|out\|delivered}` | One step further. `409 STEP_NOT_POSSIBLE` when it is not its turn |
> | `POST /requests/{number}/step` `{step: pickup\|received\|refunded\|sent\|delivered}` | The same for an exchange or return |
> | `POST /requests/{number}/reject` `{reason}` | Says no |
> | `GET /products` | All products with stock, and the brands and categories to choose from |
> | `POST /products`, `PUT /products/{id}` | The whole product. `409 PRODUCT_CHANGED`, `STOCK_CHANGED` or `SIZE_WAS_ORDERED` |
> | `POST /photos` (the JPEG itself, at most 3 MB) | Gives the `name` to use in a product |
> | `GET /history` | The last 200 changes |
>
> The table below is the full plan.

All admin routes need an admin JWT with roles. Every write goes to the audit log.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login` (+ TOTP 2FA), `POST /auth/refresh` |
| Catalogue | `GET/POST/PATCH/DELETE /products`, `/products/{id}/variants`, `/products/{id}/images`, `POST /products/import` (CSV / feed, async job), `GET /jobs/{id}` |
| Taxonomy | `/categories` (tree ops: move, reorder), `/brands`, `/merchants` |
| Merchandising | `/banners`, `/brand-campaigns`, `/trending/overrides`, `/onboarding-slides`, `/content/{key}` |
| Promotions | `/coupons`, `/coupons/{id}/redemptions` |
| Orders | `GET /orders?status&q&from&to`, `GET /orders/{id}`, `POST /orders/{id}/items/{itemId}/status`, `POST /orders/{id}/cancel`, `POST /orders/{id}/shipments` |
| Payments | `GET /payments`, `POST /payments/{id}/refunds` |
| Returns | `GET /returns`, `POST /returns/{id}/approve`, `/reject`, `/schedule-pickup`, `/mark-received`, `/complete` |
| Users | `GET /users?q`, `GET /users/{id}`, `POST /users/{id}/block`, `POST /users/{id}/revoke-sessions` |
| Config | `GET/PUT /app-config`, `/serviceability` (pincode upload) |
| Reports | `/reports/sales`, `/reports/search-zero-results`, `/reports/returns` |

---

## 5. Screen → API map (quick reference)

| Screen | Calls |
|---|---|
| Splash | `GET /app/config`; when logged in: `POST /auth/token/refresh`, `POST /me/devices` |
| Onboarding | `GET /app/onboarding` (cached) |
| Sign-up / OTP | `POST /auth/signup` → `POST /auth/otp/verify` (`/auth/otp/resend`) |
| Login | `POST /auth/login` \| `/auth/social/google` \| `/auth/phone/start` + `/auth/otp/verify` |
| Forgot password | `POST /auth/password/forgot` → `/auth/otp/verify` → `/auth/password/reset` |
| Home | `GET /home` |
| Trending | `GET /trending` |
| Categories | `GET /categories` |
| Listing | `GET /products` + `GET /products/facets` + `GET /products/count` |
| Search | `GET /search/recent`, `GET /search/suggestions`, `GET /search` |
| Visual search | `POST /search/visual/upload-url` → PUT to storage → `POST /search/visual` → `GET /search/visual/{id}/results` |
| PDP | `GET /products/{id}`, `GET /products/{id}/similar`, `PUT/DELETE /wishlist/{id}`, `POST /cart/items` |
| Cart | `GET /cart`, `PATCH /cart/items/{id}`, `GET /coupons/available`, `POST/DELETE /cart/coupon` |
| Select address | `GET /addresses`, `PUT /cart/address` |
| Payment | `GET /checkout/payment-options`, `POST /checkout/orders`, gateway SDK, `POST /payments/{id}/confirm` |
| Add card | `POST /me/payment-methods/setup` → gateway SDK tokenise → `POST /me/payment-methods` |
| Order success | `GET /orders/{id}`, `GET /products/{id}/similar` |
| Orders tabs | `GET /orders?tab=…` |
| Track order | `GET /orders/{id}/tracking`, `POST /orders/{id}/cancel` |
| Exchange / return | `POST /order-items/{id}/return-eligibility`, `POST /returns`, `GET /returns/{id}` |
| Profile | `GET /me` |
| Edit account | `PATCH /me`, `/auth/otp/verify` (if email or phone changed) |
| Recovery phone | `POST /me/recovery-phones` → `/auth/otp/verify`, `PATCH`, `DELETE` |
| Notification settings | `GET/PUT /me/notification-preferences` |
| Sign out | `POST /auth/logout`, `DELETE /me/devices/{id}` |
