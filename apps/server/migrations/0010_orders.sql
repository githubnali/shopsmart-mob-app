-- One order is one parcel. It keeps its own copy of everything, so later changes to a product,
-- a price or a saved address never change an order that was already placed.
CREATE TABLE orders (
  id                   uuid PRIMARY KEY,
  number               text NOT NULL UNIQUE,         -- what people see, such as SS-2612-4574574
  -- Emptied when the person deletes their account. The order itself has to be kept.
  user_id              uuid REFERENCES users(id) ON DELETE SET NULL,
  -- The app makes this up for each order. The same key again gives the same order, never a second one.
  order_key            uuid NOT NULL,
  payment_method       text NOT NULL CHECK (payment_method IN ('COD')),   -- cash on delivery
  currency             char(3) NOT NULL,
  coupon               text,
  shipping_minor       int  NOT NULL CHECK (shipping_minor >= 0),

  -- Where it goes. Empty once it is finished and the person has deleted their account.
  label                text,
  recipient            text,
  phone                text,
  street               text,
  postal_code          text,
  city                 text NOT NULL,
  state                text NOT NULL,
  country              text NOT NULL,

  -- When each step happened. Empty: not yet.
  placed_at            timestamptz NOT NULL DEFAULT now(),
  ready_at             timestamptz,
  out_for_delivery_at  timestamptz,
  delivered_at         timestamptz,
  arrives_at           timestamptz NOT NULL,         -- what we promised
  UNIQUE (user_id, order_key),
  CHECK (out_for_delivery_at IS NULL OR ready_at IS NOT NULL),
  CHECK (delivered_at IS NULL OR out_for_delivery_at IS NOT NULL)
);

CREATE TABLE order_items (
  id                uuid PRIMARY KEY,
  order_id          uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  variant_id        uuid REFERENCES product_variants(id) ON DELETE SET NULL,   -- to put the stock back
  product_slug      text NOT NULL,
  sku               text NOT NULL,
  title             text NOT NULL,
  size              text,
  photo             text,                            -- a file in the photos folder
  unit_price_minor  int  NOT NULL CHECK (unit_price_minor > 0),
  quantity          int  NOT NULL CHECK (quantity > 0),
  -- Its share of the offer and the tax, so we know what is left to pay when only this item is cancelled.
  discount_minor    int  NOT NULL CHECK (discount_minor >= 0),
  tax_minor         int  NOT NULL CHECK (tax_minor >= 0),
  cancelled_at      timestamptz,
  cancel_reason     text
);
CREATE INDEX ON order_items (order_id);
CREATE INDEX ON order_items (variant_id);
