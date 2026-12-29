-- Paying online. We never see or keep a card number: the payment company shows its own page for that.
ALTER TABLE orders
  DROP CONSTRAINT orders_payment_method_check,
  ADD CONSTRAINT orders_payment_method_check CHECK (payment_method IN ('COD', 'ONLINE'));

-- One try to pay for a cart. The order is only made once the money is there.
CREATE TABLE payments (
  id                   uuid PRIMARY KEY,
  user_id              uuid REFERENCES users(id) ON DELETE SET NULL,
  order_key            uuid NOT NULL,              -- becomes the key of the order
  address_id           uuid NOT NULL,
  cart                 jsonb NOT NULL,             -- what they are paying for: [{"variantId": …, "quantity": …}]
  amount_minor         int  NOT NULL CHECK (amount_minor > 0),
  currency             char(3) NOT NULL,
  page_key             text NOT NULL UNIQUE,       -- the secret part of the address of the payment page
  account              text NOT NULL,              -- our account at the payment company, or PRACTICE
  company_order_id     text NOT NULL,              -- its name there
  company_payment_id   text,
  order_id             uuid REFERENCES orders(id) ON DELETE SET NULL,
  problem              text,                       -- paid, but no order: why. The money goes back.
  checks               int  NOT NULL DEFAULT 0,
  next_check_at        timestamptz DEFAULT now() + interval '1 minute',   -- empty: finished
  paid_at              timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account, company_order_id),
  UNIQUE (account, company_payment_id)
);
CREATE INDEX ON payments (user_id, order_key);
CREATE INDEX ON payments (order_id);
CREATE INDEX ON payments (next_check_at) WHERE next_check_at IS NOT NULL;

-- Money to give back. Written together with its reason, and sent to the payment company a moment later.
CREATE TABLE refunds (
  id                 uuid PRIMARY KEY,
  payment_id         uuid NOT NULL REFERENCES payments(id),
  item_id            uuid REFERENCES order_items(id) ON DELETE SET NULL,
  reason             text NOT NULL CHECK (reason IN ('CANCELLED', 'RETURNED', 'NO_ORDER')),
  amount_minor       int  NOT NULL CHECK (amount_minor > 0),
  attempts           int  NOT NULL DEFAULT 0,
  next_try_at        timestamptz DEFAULT now(),    -- empty: finished, or given up
  company_refund_id  text,
  done_at            timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (payment_id, item_id, reason)
);
CREATE INDEX ON refunds (item_id);

-- Who someone is at the payment company, which keeps their saved cards.
CREATE TABLE payment_customers (
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account      text NOT NULL,
  customer_id  text NOT NULL,
  PRIMARY KEY (user_id, account)
);
