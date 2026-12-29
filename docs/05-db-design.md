# 05 — Database Design (PostgreSQL 16 + pgvector)

> PostgreSQL is the **source of truth**. OpenSearch (text search and facets) is a derived read model, rebuilt from these tables.
> Conventions: `snake_case`; `id uuid` primary keys (UUID v7, generated in the app); `created_at` / `updated_at timestamptz` on every table; money stored as **`bigint` minor units + `char(3)` currency**; soft delete only where noted (`deleted_at`).

Extensions: `citext` (case-insensitive email), `pg_trgm` (admin fuzzy lookup), `vector` (pgvector).

---

## 1. ER diagram (core)

```mermaid
erDiagram
    users ||--o{ auth_identities : has
    users ||--o{ sessions : has
    users ||--o{ verification_challenges : requests
    users ||--o{ recovery_phones : has
    users ||--o{ user_devices : has
    users ||--o{ notification_preferences : has
    users ||--o{ addresses : has
    users ||--o{ payment_methods : saves
    users ||--o{ wishlist_items : saves
    users ||--o{ search_history : has
    users ||--|| carts : owns
    users ||--o{ orders : places
    users ||--o{ notifications : receives

    merchants ||--o{ products : sells
    brands ||--o{ products : brands
    categories ||--o{ categories : parent
    categories ||--o{ products : classifies
    products ||--o{ product_images : has
    products ||--o{ product_variants : has
    products ||--o{ product_reviews : has
    products ||--o{ wishlist_items : in

    carts ||--o{ cart_items : contains
    product_variants ||--o{ cart_items : refs
    coupons ||--o{ carts : applied
    coupons ||--o{ coupon_redemptions : redeemed

    orders ||--o{ order_items : contains
    orders ||--o{ payments : paid_by
    orders ||--o{ order_status_events : history
    order_items ||--o{ order_item_status_events : history
    order_items }o--|| shipments : shipped_in
    shipments ||--o{ shipment_events : tracks
    payments ||--o{ refunds : has
    order_items ||--o{ return_requests : returned
    return_requests ||--o{ return_status_events : history
```

---

## 2. Enumerations

Postgres `ENUM` types are used for stable sets. Sets that are expected to grow use `text` + `CHECK`.

```sql
CREATE TYPE user_status        AS ENUM ('PENDING_VERIFICATION','ACTIVE','LOCKED','BLOCKED','DELETED');
CREATE TYPE auth_provider      AS ENUM ('PASSWORD','GOOGLE','APPLE','PHONE');
CREATE TYPE otp_channel        AS ENUM ('EMAIL','SMS');
CREATE TYPE otp_purpose        AS ENUM ('SIGNUP_EMAIL','PHONE_LOGIN','PASSWORD_RESET','RECOVERY_PHONE','CHANGE_EMAIL','CHANGE_PHONE','REAUTH');
CREATE TYPE notif_category     AS ENUM ('ACCOUNT_ALERTS','SHIPMENTS','RECOMMENDATIONS','WAITLISTED_DEALS','SHOPPING','COMMUNITY');
CREATE TYPE address_label      AS ENUM ('HOME','WORK','OTHER');
CREATE TYPE pm_label           AS ENUM ('PERSONAL','BUSINESS','OTHER');
CREATE TYPE product_status     AS ENUM ('DRAFT','ACTIVE','INACTIVE','ARCHIVED');
CREATE TYPE order_status       AS ENUM ('PENDING_PAYMENT','PAYMENT_FAILED','PLACED','CONFIRMED','PACKED','SHIPPED',
                                        'OUT_FOR_DELIVERY','DELIVERED','DELIVERY_FAILED','RTO','CANCELLED','PARTIALLY_CANCELLED');
CREATE TYPE item_status        AS ENUM ('PENDING_PAYMENT','PLACED','CONFIRMED','PACKED','SHIPPED','OUT_FOR_DELIVERY',
                                        'DELIVERED','DELIVERY_FAILED','RTO','CANCELLED',
                                        'RETURN_REQUESTED','RETURNED','EXCHANGE_REQUESTED','EXCHANGED');
CREATE TYPE payment_method_type AS ENUM ('CARD','UPI','GOOGLE_PAY','NETBANKING','COD');
CREATE TYPE payment_status     AS ENUM ('CREATED','REQUIRES_ACTION','PROCESSING','AUTHORIZED','CAPTURED','FAILED',
                                        'CANCELLED','PENDING_COLLECTION','PARTIALLY_REFUNDED','REFUNDED');
CREATE TYPE refund_status      AS ENUM ('PENDING','PROCESSING','SUCCEEDED','FAILED');
CREATE TYPE return_type        AS ENUM ('RETURN','EXCHANGE');
CREATE TYPE return_status      AS ENUM ('REQUESTED','APPROVED','REJECTED','PICKUP_SCHEDULED','OUT_FOR_PICKUP','PICKUP_FAILED',
                                        'PICKED_UP','RECEIVED','REFUNDED','REPLACEMENT_SHIPPED','COMPLETED','CANCELLED');
CREATE TYPE coupon_type        AS ENUM ('PERCENT','FLAT','FREE_SHIPPING');
```

---

## 3. Tables

### 3.1 Identity and account

> **Built so far** (`migrations/0014_profile.sql`): `users.phone` instead of `phone_e164`, `recovery_phones` and `verification_challenges.payload`.
> `migrations/0019_phone_and_google_login.sql`: `users.google_id` and `users.has_password` instead of a table of identities, `google_logins`, and codes without a user.
> A number is only saved after its code, so there are no `verified_at` columns for phones.

```sql
CREATE TABLE users (
  id                  uuid PRIMARY KEY,
  full_name           varchar(80)  NOT NULL,
  email               citext UNIQUE,                       -- nullable: phone-only users
  email_verified_at   timestamptz,
  phone_e164          varchar(16)  UNIQUE,                 -- '+919876543210'
  phone_verified_at   timestamptz,
  password_hash       text,                                -- argon2id; null for social/phone-only
  avatar_key          text,                                -- object storage key
  status              user_status  NOT NULL DEFAULT 'PENDING_VERIFICATION',
  failed_login_count  smallint     NOT NULL DEFAULT 0,
  locked_until        timestamptz,
  first_order_at      timestamptz,                         -- null → eligible for FIRSTPURCHASE
  terms_accepted_at   timestamptz  NOT NULL,
  marketing_consent   boolean      NOT NULL DEFAULT false,
  locale              varchar(10)  NOT NULL DEFAULT 'en-IN',
  deleted_at          timestamptz,                         -- deletion requested; anonymised by job
  created_at          timestamptz  NOT NULL DEFAULT now(),
  updated_at          timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT users_contact_chk CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL)
);

CREATE TABLE auth_identities (                 -- one row per login method
  id              uuid PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider        auth_provider NOT NULL,
  provider_uid    text NOT NULL,               -- google 'sub', apple 'sub', phone e164, email
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_uid)
);
CREATE INDEX ON auth_identities (user_id);

CREATE TABLE verification_challenges (         -- OTPs for every purpose
  id              uuid PRIMARY KEY,
  user_id         uuid REFERENCES users(id) ON DELETE CASCADE,   -- null for phone sign-up before account exists
  purpose         otp_purpose NOT NULL,
  channel         otp_channel NOT NULL,
  destination     text NOT NULL,               -- email or e164 (target being verified)
  code_hash       text NOT NULL,               -- HMAC-SHA256(code, pepper)
  attempts        smallint NOT NULL DEFAULT 0,
  max_attempts    smallint NOT NULL DEFAULT 5,
  send_count      smallint NOT NULL DEFAULT 1,
  last_sent_at    timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL,
  consumed_at     timestamptz,
  payload         jsonb,                       -- e.g. {"newEmail": "..."} or {"recoveryPhoneId": "..."}
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON verification_challenges (destination, purpose, created_at DESC);
-- purge job: delete where created_at < now() - interval '24 hours'

CREATE TABLE password_reset_tokens (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash    text NOT NULL UNIQUE,
  expires_at    timestamptz NOT NULL,
  used_at       timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (                        -- refresh-token families
  id                 uuid PRIMARY KEY,
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash text NOT NULL UNIQUE,     -- current token in the family
  device_id          text,
  device_name        text,
  ip                 inet,
  user_agent         text,
  last_used_at       timestamptz NOT NULL DEFAULT now(),
  expires_at         timestamptz NOT NULL,
  revoked_at         timestamptz,
  revoke_reason      text,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON sessions (user_id) WHERE revoked_at IS NULL;

CREATE TABLE used_refresh_tokens (             -- for reuse detection: every token already swapped, not only the last
  token_hash  text PRIMARY KEY,
  session_id  uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  used_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON used_refresh_tokens (session_id);

CREATE TABLE recovery_phones (
  id              uuid PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            varchar(60) NOT NULL,        -- "Roach"
  phone_e164      varchar(16) NOT NULL,
  verified_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, phone_e164)
);
-- app-level limit: max 3 per user

CREATE TABLE user_devices (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id     text NOT NULL,
  platform      text NOT NULL CHECK (platform IN ('ios','android')),
  push_token    text,
  app_version   varchar(20),
  locale        varchar(10),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, device_id)
);
CREATE INDEX ON user_devices (push_token);

CREATE TABLE notification_preferences (
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category       notif_category NOT NULL,
  push_enabled   boolean NOT NULL DEFAULT true,
  email_enabled  boolean NOT NULL DEFAULT true,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category)
);
-- rows created lazily; missing row = defaults from app config
```

### 3.2 Addresses and serviceability

> **Built so far:** `addresses`, simpler than below, in `apps/server/migrations/0009_addresses.sql`. A deleted address is
> really deleted, because an order will keep its own copy.

```sql
CREATE TABLE addresses (
  id              uuid PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label           address_label NOT NULL DEFAULT 'HOME',
  custom_label    varchar(30),                 -- when label = OTHER, or a person's name ("Anuj Dubey")
  recipient_name  varchar(80) NOT NULL,
  phone_e164      varchar(16) NOT NULL,
  line1           varchar(200) NOT NULL,
  line2           varchar(200),
  landmark        varchar(120),
  city            varchar(80) NOT NULL,
  state           varchar(80) NOT NULL,
  postal_code     varchar(12) NOT NULL,
  country_code    char(2) NOT NULL,
  latitude        numeric(9,6),
  longitude       numeric(9,6),
  is_default      boolean NOT NULL DEFAULT false,
  deleted_at      timestamptz,                 -- soft delete; orders keep a snapshot anyway
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON addresses (user_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX addresses_one_default ON addresses (user_id) WHERE is_default AND deleted_at IS NULL;

CREATE TABLE serviceable_postal_codes (
  country_code    char(2) NOT NULL,
  postal_code     varchar(12) NOT NULL,
  cod_available   boolean NOT NULL DEFAULT true,
  delivery_days   smallint NOT NULL DEFAULT 4,
  is_active       boolean NOT NULL DEFAULT true,
  PRIMARY KEY (country_code, postal_code)
);
```

### 3.3 Catalogue

> **Decided 2026-12-27:** Shopsmart sells its own stock, so there is no `merchants` table.
>
> **Built so far:** a simpler version, in `apps/server/migrations/0007_catalog.sql`. A product can be in several
> categories (`product_categories`), its price is the same for every size, and each size has its own stock
> (`product_variants`). The plan below stays for later: reserved stock, prices per size, photo search and reviews.

```sql
CREATE TABLE merchants (                       -- "Myntra", "Amazon", own sellers
  id                uuid PRIMARY KEY,
  name              varchar(80) NOT NULL,
  slug              varchar(80) NOT NULL UNIQUE,
  logo_key          text,
  integration_type  text NOT NULL DEFAULT 'MANUAL' CHECK (integration_type IN ('MANUAL','API','FEED','AFFILIATE')),
  integration_config jsonb NOT NULL DEFAULT '{}',   -- non-secret config; secrets in vault
  return_window_days smallint NOT NULL DEFAULT 7,
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE brands (
  id            uuid PRIMARY KEY,
  name          varchar(80) NOT NULL,
  slug          varchar(80) NOT NULL UNIQUE,
  logo_key      text,
  is_featured   boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id                uuid PRIMARY KEY,
  parent_id         uuid REFERENCES categories(id),
  name              varchar(80) NOT NULL,
  slug              varchar(120) NOT NULL UNIQUE,
  path              text NOT NULL,             -- materialised path 'men/t-shirts' for descendant queries
  depth             smallint NOT NULL,
  icon_key          text,
  sort_order        int NOT NULL DEFAULT 0,
  is_quick_category boolean NOT NULL DEFAULT false,   -- Home/Search chips
  quick_sort_order  int,
  return_window_days smallint,                 -- overrides merchant default
  is_returnable     boolean NOT NULL DEFAULT true,
  is_exchangeable   boolean NOT NULL DEFAULT true,
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON categories (parent_id, sort_order);
CREATE INDEX ON categories (path text_pattern_ops);

CREATE TABLE products (
  id                 uuid PRIMARY KEY,
  merchant_id        uuid NOT NULL REFERENCES merchants(id),
  brand_id           uuid REFERENCES brands(id),
  category_id        uuid NOT NULL REFERENCES categories(id),
  external_ref       text,                     -- merchant's product id
  slug               varchar(200) NOT NULL UNIQUE,
  title              varchar(200) NOT NULL,
  short_description  varchar(200),
  description        text,
  attributes         jsonb NOT NULL DEFAULT '{}',  -- material, fit, specs...
  option_names       text[] NOT NULL DEFAULT '{}', -- e.g. {'Size','Color'}
  -- denormalised for listing speed (maintained by triggers/app on variant change):
  min_price_minor    bigint NOT NULL,
  min_mrp_minor      bigint,
  currency           char(3) NOT NULL,
  max_discount_pct   smallint NOT NULL DEFAULT 0,
  in_stock           boolean NOT NULL DEFAULT true,
  rating_avg         numeric(2,1) NOT NULL DEFAULT 0,
  rating_count       int NOT NULL DEFAULT 0,
  popularity_score   double precision NOT NULL DEFAULT 0,
  status             product_status NOT NULL DEFAULT 'DRAFT',
  published_at       timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, external_ref)
);
CREATE INDEX ON products (category_id) WHERE status = 'ACTIVE';
CREATE INDEX ON products (brand_id)    WHERE status = 'ACTIVE';
CREATE INDEX ON products USING gin (title gin_trgm_ops);   -- admin search only

CREATE TABLE product_variants (
  id               uuid PRIMARY KEY,
  product_id       uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku              varchar(64) NOT NULL UNIQUE,
  external_ref     text,
  options          jsonb NOT NULL,             -- {"Size":"M","Color":"White"}
  color_name       varchar(40),
  color_hex        char(7),
  size             varchar(20),
  price_minor      bigint NOT NULL CHECK (price_minor >= 0),
  mrp_minor        bigint,
  currency         char(3) NOT NULL,
  stock_qty        int NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  reserved_qty     int NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  is_active        boolean NOT NULL DEFAULT true,
  sort_order       int NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT variants_reserved_chk CHECK (reserved_qty <= stock_qty)
);
CREATE INDEX ON product_variants (product_id);

CREATE TABLE product_images (
  id             uuid PRIMARY KEY,
  product_id     uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id     uuid REFERENCES product_variants(id) ON DELETE SET NULL,  -- colour-specific images
  storage_key    text NOT NULL,
  width          int, height int,
  blurhash       varchar(40),
  sort_order     int NOT NULL DEFAULT 0,
  embedding      vector(768),                  -- visual search (CLIP/SigLIP); null until processed
  embedding_model varchar(40),                 -- model version for re-index
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON product_images (product_id, sort_order);
CREATE INDEX product_images_embedding_hnsw ON product_images
  USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);

CREATE TABLE product_reviews (
  id             uuid PRIMARY KEY,
  product_id     uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id),
  order_item_id  uuid,                         -- verified purchase
  rating         smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title          varchar(120),
  body           text,
  status         text NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PENDING','PUBLISHED','REJECTED')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, user_id)
);
CREATE INDEX ON product_reviews (product_id, created_at DESC) WHERE status = 'PUBLISHED';
```

### 3.4 Merchandising and config

```sql
CREATE TABLE banners (
  id            uuid PRIMARY KEY,
  placement     text NOT NULL DEFAULT 'HOME_TOP',
  title         varchar(120) NOT NULL,
  subtitle      varchar(200),
  image_key     text NOT NULL,
  bg_color      char(7),
  cta_label     varchar(30),
  deep_link     text NOT NULL,
  audience      text NOT NULL DEFAULT 'ALL' CHECK (audience IN ('ALL','NEW_USERS','FIRST_PURCHASE','RETURNING')),
  priority      int NOT NULL DEFAULT 0,
  starts_at     timestamptz NOT NULL,
  ends_at       timestamptz,
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE brand_campaigns (                 -- Home "Brands" cards
  id              uuid PRIMARY KEY,
  brand_id        uuid NOT NULL REFERENCES brands(id),
  discount_label  varchar(20) NOT NULL,        -- '60% OFF'
  bg_color        char(7),
  image_key       text,
  deep_link       text,
  priority        int NOT NULL DEFAULT 0,
  starts_at       timestamptz NOT NULL,
  ends_at         timestamptz,
  is_active       boolean NOT NULL DEFAULT true
);

CREATE TABLE trending_products (               -- recomputed hourly by a job
  product_id     uuid PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  score          double precision NOT NULL,
  is_pinned      boolean NOT NULL DEFAULT false,    -- admin override
  pin_position   int,
  computed_at    timestamptz NOT NULL
);
CREATE INDEX ON trending_products (is_pinned DESC, pin_position, score DESC);

CREATE TABLE product_events_daily (            -- aggregated counters for trending/popularity
  product_id     uuid NOT NULL,
  day            date NOT NULL,
  views          int NOT NULL DEFAULT 0,
  wishlists      int NOT NULL DEFAULT 0,
  add_to_carts   int NOT NULL DEFAULT 0,
  purchases      int NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, day)
);

CREATE TABLE onboarding_slides (
  id          uuid PRIMARY KEY,
  title       varchar(80) NOT NULL,
  subtitle    varchar(120),
  image_keys  text[] NOT NULL,                 -- collage of 3
  sort_order  int NOT NULL,
  is_active   boolean NOT NULL DEFAULT true
);

CREATE TABLE app_config (
  key         varchar(80) PRIMARY KEY,         -- 'minSupportedVersion.ios', 'cod.maxOrderMinor', 'returnWindowDays'...
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid
);

CREATE TABLE cms_content (                     -- About, Terms, Privacy, exchange instructions
  key         varchar(80) NOT NULL,
  locale      varchar(10) NOT NULL DEFAULT 'en',
  title       varchar(160),
  body_md     text NOT NULL,
  data        jsonb,                           -- structured, e.g. instruction steps
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (key, locale)
);
```

### 3.5 Wishlist, search history and visual search

> **Built so far** (`migrations/0015_wishlist.sql`): `wishlist_items`, with an index on `product_id` instead of the one below.
> For photo search `photo_looks` (`migrations/0020_photo_search.sql`): numbers per photo file, compared in the server instead of with pgvector.

```sql
CREATE TABLE wishlist_items (
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id   uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);
CREATE INDEX ON wishlist_items (user_id, created_at DESC);

CREATE TABLE price_alerts (                    -- "waitlisted deals" (P1)
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id        uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id        uuid REFERENCES product_variants(id) ON DELETE CASCADE,
  target_price_minor bigint,
  back_in_stock     boolean NOT NULL DEFAULT false,
  last_notified_at  timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE visual_search_requests (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  image_key        text NOT NULL,              -- deleted after 30 days (retention job)
  source           text NOT NULL CHECK (source IN ('CAMERA','GALLERY')),
  embedding        vector(768),
  detected_category_id uuid REFERENCES categories(id),
  result_product_ids uuid[] NOT NULL DEFAULT '{}',   -- top-N ranked snapshot (≤500) for paging/filtering
  result_count     int NOT NULL DEFAULT 0,
  latency_ms       int,
  model_version    varchar(40),
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON visual_search_requests (user_id, created_at DESC);

CREATE TABLE search_history (
  id                uuid PRIMARY KEY,
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type              text NOT NULL CHECK (type IN ('TEXT','VISUAL')),
  query             varchar(200),              -- TEXT
  normalized_query  varchar(200),              -- lowercased/trimmed: dedupe key
  visual_search_id  uuid REFERENCES visual_search_requests(id) ON DELETE CASCADE,
  thumbnail_key     text,
  result_count      int,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON search_history (user_id, created_at DESC);
CREATE UNIQUE INDEX search_history_dedupe ON search_history (user_id, normalized_query) WHERE type = 'TEXT';
-- upsert bumps created_at; keep latest 50 per user (cleanup job)

CREATE TABLE search_query_log (                -- analytics; partitioned by month
  id            bigserial,
  user_id       uuid,
  query         varchar(200),
  filters       jsonb,
  result_count  int,
  clicked_product_id uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);
```

### 3.6 Cart and promotions

> **Built so far:** `carts` and `cart_items`, simpler than below, in `apps/server/migrations/0008_cart.sql`. The offers,
> shipping and tax are in `apps/server/src/cart/bill.ts`. They move to tables when an admin page can change them.

```sql
CREATE TABLE coupons (
  id                   uuid PRIMARY KEY,
  code                 citext NOT NULL UNIQUE,     -- 'FIRSTPURCHASE'
  title                varchar(120) NOT NULL,
  description          text,
  type                 coupon_type NOT NULL,
  value                bigint NOT NULL,            -- percent (e.g. 50) or minor-unit amount
  max_discount_minor   bigint,                     -- cap for percent coupons
  min_order_minor      bigint NOT NULL DEFAULT 0,
  currency             char(3) NOT NULL,
  first_purchase_only  boolean NOT NULL DEFAULT false,
  auto_apply           boolean NOT NULL DEFAULT false,
  usage_limit_total    int,
  usage_limit_per_user int NOT NULL DEFAULT 1,
  used_count           int NOT NULL DEFAULT 0,
  applicable_category_ids uuid[],                  -- null = all
  applicable_brand_ids    uuid[],
  applicable_merchant_ids uuid[],
  starts_at            timestamptz NOT NULL,
  ends_at              timestamptz,
  is_active            boolean NOT NULL DEFAULT true,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE carts (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,  -- one active cart
  address_id       uuid REFERENCES addresses(id) ON DELETE SET NULL,
  coupon_id        uuid REFERENCES coupons(id) ON DELETE SET NULL,
  coupon_auto_applied boolean NOT NULL DEFAULT false,
  version          int NOT NULL DEFAULT 0,      -- optimistic concurrency
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cart_items (
  id                    uuid PRIMARY KEY,
  cart_id               uuid NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  variant_id            uuid NOT NULL REFERENCES product_variants(id),
  quantity              smallint NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  price_at_add_minor    bigint NOT NULL,        -- to flag "price changed"
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cart_id, variant_id)
);

CREATE TABLE coupon_redemptions (
  id            uuid PRIMARY KEY,
  coupon_id     uuid NOT NULL REFERENCES coupons(id),
  user_id       uuid NOT NULL REFERENCES users(id),
  order_id      uuid NOT NULL UNIQUE,            -- one coupon per order
  discount_minor bigint NOT NULL,
  status        text NOT NULL DEFAULT 'APPLIED' CHECK (status IN ('APPLIED','REVERSED')),  -- reversed on cancel/payment fail
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON coupon_redemptions (coupon_id, user_id);
```

### 3.7 Orders, shipments and tracking

> **Built so far:** `orders` and `order_items`, simpler than below, in `apps/server/migrations/0010_orders.sql`. One order is
> one parcel, so the steps are times on the order (`ready_at`, `out_for_delivery_at`, `delivered_at`) and there is no status
> column. An item can only be cancelled. Its `discount_minor` and `tax_minor` tell what is left to pay after that. When an
> account is deleted, `user_id` is emptied, and name, phone and street too once the parcel has arrived.
> `order_emails` (`0011_order_emails.sql`) lists the emails that still have to be sent. It is a small version of the outbox
> in §3.10: saved together with the change, sent by the server a few seconds later, and tried again when that fails.

```sql
CREATE SEQUENCE order_number_seq;

CREATE TABLE orders (
  id                    uuid PRIMARY KEY,
  order_number          varchar(24) NOT NULL UNIQUE,     -- 'SS-2612-4574574'
  user_id               uuid NOT NULL REFERENCES users(id),
  status                order_status NOT NULL DEFAULT 'PENDING_PAYMENT',   -- derived from items
  currency              char(3) NOT NULL,
  item_total_minor      bigint NOT NULL,
  shipping_minor        bigint NOT NULL DEFAULT 0,
  discount_minor        bigint NOT NULL DEFAULT 0,
  tax_minor             bigint NOT NULL DEFAULT 0,
  cod_fee_minor         bigint NOT NULL DEFAULT 0,
  total_minor           bigint NOT NULL,
  coupon_id             uuid REFERENCES coupons(id),
  coupon_code           citext,
  payment_method_type   payment_method_type NOT NULL,
  shipping_address      jsonb NOT NULL,                  -- immutable snapshot of the address
  address_id            uuid,                            -- reference only (may be deleted later)
  estimated_delivery_at timestamptz,
  placed_at             timestamptz,
  delivered_at          timestamptz,
  cancelled_at          timestamptz,
  cancel_reason         text,
  idempotency_key       uuid NOT NULL,
  client_meta           jsonb,                           -- app version, platform
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key),
  CONSTRAINT orders_total_chk CHECK (total_minor = item_total_minor + shipping_minor - discount_minor + tax_minor + cod_fee_minor)
);
CREATE INDEX ON orders (user_id, created_at DESC);
CREATE INDEX ON orders (status, created_at) WHERE status IN ('PENDING_PAYMENT','PLACED','CONFIRMED','PACKED','SHIPPED','OUT_FOR_DELIVERY');

CREATE TABLE order_items (
  id                   uuid PRIMARY KEY,
  order_id             uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id           uuid NOT NULL REFERENCES products(id),
  variant_id           uuid NOT NULL REFERENCES product_variants(id),
  merchant_id          uuid NOT NULL REFERENCES merchants(id),
  shipment_id          uuid,                             -- FK added below
  -- snapshots (product may change later):
  title                varchar(200) NOT NULL,
  subtitle             varchar(200),                     -- 'Men Yellow Printed'
  image_key            text,
  options              jsonb NOT NULL,                   -- {"Size":"M"}
  sku                  varchar(64) NOT NULL,
  unit_price_minor     bigint NOT NULL,
  unit_mrp_minor       bigint,
  quantity             smallint NOT NULL CHECK (quantity > 0),
  discount_minor       bigint NOT NULL DEFAULT 0,        -- coupon share allocated to this line
  tax_minor            bigint NOT NULL DEFAULT 0,
  line_total_minor     bigint NOT NULL,
  status               item_status NOT NULL DEFAULT 'PENDING_PAYMENT',
  external_order_ref   text,                             -- merchant/3PL order id
  return_window_ends_at timestamptz,                     -- set on delivery
  delivered_at         timestamptz,
  cancelled_at         timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON order_items (order_id);
CREATE INDEX ON order_items (merchant_id, status);

CREATE TABLE order_item_status_events (        -- drives the tracking timeline
  id             bigserial PRIMARY KEY,
  order_item_id  uuid NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  from_status    item_status,
  to_status      item_status NOT NULL,
  title          varchar(80),                  -- 'Ready to deliver'
  description    varchar(240),
  actor_type     text NOT NULL CHECK (actor_type IN ('SYSTEM','USER','ADMIN','MERCHANT','CARRIER')),
  actor_id       uuid,
  occurred_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON order_item_status_events (order_item_id, occurred_at);

CREATE TABLE order_status_events (             -- order-level audit (payment, cancel)
  id          bigserial PRIMARY KEY,
  order_id    uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status order_status,
  to_status   order_status NOT NULL,
  actor_type  text NOT NULL,
  actor_id    uuid,
  note        text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE shipments (
  id                    uuid PRIMARY KEY,
  order_id              uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  merchant_id           uuid NOT NULL REFERENCES merchants(id),
  carrier               varchar(60),
  tracking_number       varchar(80),
  tracking_url          text,
  status                item_status NOT NULL,
  estimated_delivery_at timestamptz,
  shipped_at            timestamptz,
  delivered_at          timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE order_items ADD CONSTRAINT order_items_shipment_fk FOREIGN KEY (shipment_id) REFERENCES shipments(id);
CREATE UNIQUE INDEX ON shipments (carrier, tracking_number) WHERE tracking_number IS NOT NULL;

CREATE TABLE shipment_events (                 -- raw carrier scans
  id            bigserial PRIMARY KEY,
  shipment_id   uuid NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  raw_status    varchar(80) NOT NULL,
  mapped_status item_status,
  location      varchar(120),
  description   varchar(240),
  occurred_at   timestamptz NOT NULL,
  payload       jsonb,
  UNIQUE (shipment_id, raw_status, occurred_at)  -- idempotent ingestion
);
```

### 3.8 Payments and refunds

> **Built so far** (`migrations/0018_payments.sql`): `payments`, `refunds` and `payment_customers`, simpler than below. A payment comes
> before its order. Card numbers and tokens are not in our database; the payment company keeps the cards.

```sql
CREATE TABLE payment_methods (                 -- saved, tokenised instruments
  id                   uuid PRIMARY KEY,
  user_id              uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider             varchar(20) NOT NULL,   -- 'RAZORPAY' | 'STRIPE'
  provider_customer_id text NOT NULL,
  provider_token       text NOT NULL,          -- token / payment_method id; never a PAN
  type                 payment_method_type NOT NULL DEFAULT 'CARD',
  card_brand           varchar(20),            -- 'VISA'
  card_last4           char(4),
  card_exp_month       smallint,
  card_exp_year        smallint,
  card_holder_name     varchar(80),
  label                pm_label NOT NULL DEFAULT 'PERSONAL',
  custom_label         varchar(30),            -- 'Family'
  fingerprint          text,                   -- provider fingerprint, dedupe same card
  is_default           boolean NOT NULL DEFAULT false,
  deleted_at           timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider, fingerprint)
);
CREATE INDEX ON payment_methods (user_id) WHERE deleted_at IS NULL;

CREATE TABLE payments (
  id                    uuid PRIMARY KEY,
  order_id              uuid NOT NULL REFERENCES orders(id),
  user_id               uuid NOT NULL REFERENCES users(id),
  attempt_no            smallint NOT NULL DEFAULT 1,
  method_type           payment_method_type NOT NULL,
  payment_method_id     uuid REFERENCES payment_methods(id),
  provider              varchar(20),           -- null for COD
  provider_order_id     text,
  provider_payment_id   text,
  amount_minor          bigint NOT NULL,
  currency              char(3) NOT NULL,
  status                payment_status NOT NULL DEFAULT 'CREATED',
  failure_code          varchar(60),
  failure_message       text,
  captured_at           timestamptz,
  raw                   jsonb,                 -- last provider response (no sensitive data)
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, attempt_no)
);
CREATE UNIQUE INDEX ON payments (provider, provider_payment_id) WHERE provider_payment_id IS NOT NULL;
CREATE INDEX ON payments (status, created_at) WHERE status IN ('CREATED','REQUIRES_ACTION','PROCESSING');

CREATE TABLE refunds (
  id                  uuid PRIMARY KEY,
  payment_id          uuid NOT NULL REFERENCES payments(id),
  order_id            uuid NOT NULL REFERENCES orders(id),
  order_item_id       uuid REFERENCES order_items(id),
  return_request_id   uuid,                    -- FK below
  amount_minor        bigint NOT NULL CHECK (amount_minor > 0),
  currency            char(3) NOT NULL,
  reason              varchar(60) NOT NULL,    -- 'CANCELLED','RETURNED','GOODWILL'
  destination         text NOT NULL DEFAULT 'ORIGINAL' CHECK (destination IN ('ORIGINAL','UPI','BANK')),
  destination_details jsonb,                   -- encrypted at app level (UPI VPA / bank acct) for COD refunds
  provider_refund_id  text,
  status              refund_status NOT NULL DEFAULT 'PENDING',
  idempotency_key     uuid NOT NULL UNIQUE,
  processed_at        timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE webhook_events (                  -- inbound dedupe + replay
  id            uuid PRIMARY KEY,
  source        varchar(40) NOT NULL,          -- 'razorpay', 'delhivery'
  event_id      text NOT NULL,
  event_type    varchar(80) NOT NULL,
  payload       jsonb NOT NULL,
  received_at   timestamptz NOT NULL DEFAULT now(),
  processed_at  timestamptz,
  error         text,
  UNIQUE (source, event_id)
);

CREATE TABLE idempotency_keys (
  user_id        uuid NOT NULL,
  key            uuid NOT NULL,
  route          varchar(120) NOT NULL,
  request_hash   text NOT NULL,                -- same key + different body → 409
  response_code  smallint,
  response_body  jsonb,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
-- purge after 24 h
```

### 3.9 Returns and exchanges

> **Built so far:** `return_requests`, simpler than below, in `apps/server/migrations/0012_return_requests.sql`. As with orders,
> the steps are times and there is no status column. Quantity, price and address are read from the order. There is no
> `refunds` link here: money paid online goes back through `refunds` (§3.8), and cash by hand.

```sql
CREATE TABLE return_requests (
  id                   uuid PRIMARY KEY,
  request_number       varchar(24) NOT NULL UNIQUE,
  type                 return_type NOT NULL,
  user_id              uuid NOT NULL REFERENCES users(id),
  order_id             uuid NOT NULL REFERENCES orders(id),
  order_item_id        uuid NOT NULL REFERENCES order_items(id),
  quantity             smallint NOT NULL CHECK (quantity > 0),
  reason_code          varchar(40) NOT NULL,
  comment              text,
  photo_keys           text[] NOT NULL DEFAULT '{}',
  pickup_address       jsonb NOT NULL,             -- snapshot
  exchange_variant_id  uuid REFERENCES product_variants(id),   -- EXCHANGE only
  replacement_order_item_id uuid REFERENCES order_items(id),   -- created when replacement ships
  refund_method        text CHECK (refund_method IN ('ORIGINAL','UPI','BANK')),
  refund_amount_minor  bigint,
  status               return_status NOT NULL DEFAULT 'REQUESTED',
  rejection_reason     text,
  external_ref         text,                       -- 3PL pickup id
  estimated_pickup_at  timestamptz,
  estimated_delivery_at timestamptz,
  completed_at         timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exchange_variant_chk CHECK (type <> 'EXCHANGE' OR exchange_variant_id IS NOT NULL)
);
CREATE INDEX ON return_requests (user_id, created_at DESC);
CREATE INDEX ON return_requests (status) WHERE status NOT IN ('COMPLETED','REJECTED','CANCELLED');
ALTER TABLE refunds ADD CONSTRAINT refunds_return_fk FOREIGN KEY (return_request_id) REFERENCES return_requests(id);

CREATE TABLE return_status_events (
  id                 bigserial PRIMARY KEY,
  return_request_id  uuid NOT NULL REFERENCES return_requests(id) ON DELETE CASCADE,
  from_status        return_status,
  to_status          return_status NOT NULL,
  title              varchar(80),
  description        varchar(240),
  actor_type         text NOT NULL,
  actor_id           uuid,
  occurred_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reason_codes (                    -- cancel / return / exchange reasons
  code        varchar(40) PRIMARY KEY,
  kind        text NOT NULL CHECK (kind IN ('CANCEL','RETURN','EXCHANGE')),
  label       varchar(120) NOT NULL,
  requires_photo boolean NOT NULL DEFAULT false,
  sort_order  int NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true
);
```

### 3.10 Notifications, outbox, admin and audit

> **Built so far** (`migrations/0016_reviews.sql`, `0017_notifications.sql`): `reviews`, `notifications`, and `muted_notifications` with only the kinds
> that someone switched off.

> **Built so far** (`migrations/0013_staff.sql`): instead of `admin_users`, `users.is_staff` says who may use the shop page,
> and `shop_history` is the simple form of `audit_logs`: who, what, and the change in words.

```sql
CREATE TABLE notifications (                   -- in-app inbox + send log; partition by month at scale
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category      notif_category NOT NULL,
  title         varchar(120) NOT NULL,
  body          varchar(300),
  image_url     text,
  deep_link     text,
  data          jsonb,
  push_status   text CHECK (push_status IN ('SKIPPED_PREF','SENT','FAILED','NO_DEVICE')),
  read_at       timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON notifications (user_id, created_at DESC);
CREATE INDEX ON notifications (user_id) WHERE read_at IS NULL;

CREATE TABLE outbox_events (                   -- transactional outbox
  id             bigserial PRIMARY KEY,
  aggregate_type varchar(40) NOT NULL,         -- 'order','product','payment','return'
  aggregate_id   uuid NOT NULL,
  event_type     varchar(80) NOT NULL,         -- 'OrderPlaced','ProductChanged',...
  payload        jsonb NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  published_at   timestamptz
);
CREATE INDEX ON outbox_events (id) WHERE published_at IS NULL;

CREATE TABLE admin_users (
  id             uuid PRIMARY KEY,
  email          citext NOT NULL UNIQUE,
  full_name      varchar(80) NOT NULL,
  password_hash  text NOT NULL,
  totp_secret_enc bytea,                       -- encrypted
  roles          text[] NOT NULL,              -- {'SUPER_ADMIN','CATALOG','OPS','SUPPORT'}
  is_active      boolean NOT NULL DEFAULT true,
  last_login_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id            bigserial PRIMARY KEY,
  actor_type    text NOT NULL,                 -- 'ADMIN','USER','SYSTEM'
  actor_id      uuid,
  action        varchar(80) NOT NULL,          -- 'order.cancel','coupon.update'
  entity_type   varchar(40) NOT NULL,
  entity_id     uuid,
  before        jsonb,
  after         jsonb,
  ip            inet,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON audit_logs (entity_type, entity_id, created_at DESC);
```

---

## 4. Key queries and how the schema supports them

| Use case | Query approach |
|---|---|
| Category listing with descendants | `categories.path LIKE 'men/%'` → ids → OpenSearch `terms` filter (Postgres fallback: `products.category_id = ANY(...)`) |
| Visual search ANN | `SELECT pi.product_id, 1 - (pi.embedding <=> $1) AS sim FROM product_images pi JOIN products p ON p.id = pi.product_id AND p.status='ACTIVE' AND p.in_stock ORDER BY pi.embedding <=> $1 LIMIT 500;` with `SET hnsw.ef_search = 100`, then dedupe by product in the app |
| Orders tab "Placed" | `order_items` joined to `orders` `WHERE user_id=$1 AND status IN ('PLACED','CONFIRMED','PACKED','SHIPPED','OUT_FOR_DELIVERY') ORDER BY created_at DESC` |
| Orders tab "Exchange" / "Return" | `return_requests WHERE user_id=$1 AND type=$2 ORDER BY created_at DESC` |
| Tracking timeline | `order_item_status_events WHERE order_item_id=$1 ORDER BY occurred_at` merged with the static list of expected future steps |
| First-purchase coupon eligibility | `users.first_order_at IS NULL` AND no `coupon_redemptions` (status `APPLIED`) for the user and coupon |
| Profile counters | `count(orders)`, `addresses` labels (first 2 + "+N"), `count(payment_methods)`, cached in Redis for 5 min |
| Stock reservation | `UPDATE product_variants SET reserved_qty = reserved_qty + $q WHERE id=$v AND stock_qty - reserved_qty >= $q` (0 rows → OUT_OF_STOCK). Released on payment fail or timeout. Decremented from stock on `PLACED`. |

---

## 5. Integrity and concurrency rules

1. **Order creation** runs in a single transaction: re-price, reserve stock, insert the order, items and payment, and insert the outbox event. `SERIALIZABLE` is not required. The conditional `UPDATE` for stock plus `UNIQUE(user_id, idempotency_key)` are enough.
2. **Cart concurrency:** `carts.version` is checked on mutation. A mismatch triggers a retry on the server side.
3. **Webhooks:** `UNIQUE(source, event_id)` gives exactly-once processing. Handlers are idempotent: state transitions check `from_status`.
4. **State transitions** are validated in the domain layer, using the state machines in [03-system-design §4.5–4.6](03-system-design.md). Every transition writes an `*_status_events` row in the same transaction.
5. **Snapshots:** an order stores the address, titles, prices and options as they were at purchase time. Later catalogue edits never change historical orders.
6. **Money:** integer minor units only. Coupon discount is allocated to lines pro rata, and the rounding remainder goes to the largest line, so partial refunds add up exactly.

---

## 6. Data lifecycle and privacy

| Data | Retention | Mechanism |
|---|---|---|
| `verification_challenges` | 24 h | Nightly purge |
| `idempotency_keys` | 24 h | Nightly purge |
| Visual-search images (`image_key`) | 30 days | Storage lifecycle rule + null out the column |
| `search_history` | Latest 50 per user | Cleanup job |
| `sessions` (revoked or expired) | 90 days | Purge |
| `notifications` | 180 days | Partition drop |
| Deleted users | Anonymise within 30 days: name → "Deleted user", email/phone → null, addresses and payment methods deleted, gateway customer deleted. Orders kept (legal / tax, ~8 years in India) with a snapshot of PII minimised. | `AccountDeletion` job |
| Backups | 30 days | Managed DB snapshots |

PII columns are `users.email`, `users.phone_e164`, `users.full_name`, `addresses.*`, `recovery_phones.*` and `orders.shipping_address`. They are encrypted at rest at the storage level, never logged, and masked in the admin UI for roles below OPS.

---

## 7. OpenSearch index (derived): `products_v1`

```json
{
  "mappings": {
    "properties": {
      "id":            { "type": "keyword" },
      "title":         { "type": "text", "analyzer": "english_synonyms", "fields": { "raw": { "type": "keyword" } } },
      "description":   { "type": "text", "analyzer": "english" },
      "brand":         { "type": "keyword" },  "brandName":    { "type": "text" },
      "merchantId":    { "type": "keyword" },
      "categoryIds":   { "type": "keyword" },  "categoryNames":{ "type": "text" },
      "colors":        { "type": "keyword" },  "sizes":        { "type": "keyword" },
      "price":         { "type": "long" },     "discountPct":  { "type": "integer" },
      "rating":        { "type": "float" },    "popularity":   { "type": "float" },
      "inStock":       { "type": "boolean" },  "status":       { "type": "keyword" },
      "publishedAt":   { "type": "date" },
      "suggest":       { "type": "completion" }
    }
  }
}
```
Writes go to the alias `products` → `products_v1`. A full re-index builds `products_v2` and then swaps the alias.

---

## 8. Migration and seed plan

1. `0001_extensions_enums.sql`: extensions and enum types.
2. `0002_identity.sql` … `0010_audit.sql`: one migration per section above.
3. Seed data:
   - Category tree (Womens, Men → Shirt, T-shirt, Jeans, Sweaters, Kurta, Pants, Shorts; Kids; Beauty & grooming; Festive wears; Accessories; Gadgets → Earphones; Handbags).
   - Quick categories (Mens, Womens, Kids, Gadgets).
   - Merchants (placeholder names until Q1 is resolved).
   - Notification categories, reason codes, the `FIRSTPURCHASE` coupon, and `app_config` defaults.
