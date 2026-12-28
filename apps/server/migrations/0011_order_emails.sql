-- Emails about orders that still have to be sent. A row is saved together with the change it is about, so an
-- email is never forgotten, and an order never fails because the email company is slow. The text is not kept
-- here: it is written at the moment of sending.
CREATE TABLE order_emails (
  id           uuid PRIMARY KEY,
  order_id     uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id      uuid REFERENCES order_items(id) ON DELETE CASCADE,          -- only for CANCELLED
  event        text NOT NULL CHECK (event IN ('PLACED', 'READY', 'OUT', 'DELIVERED', 'CANCELLED')),
  recipient    text NOT NULL CHECK (recipient IN ('CUSTOMER', 'SHOP')),
  attempts     int  NOT NULL DEFAULT 0,
  next_try_at  timestamptz DEFAULT now(),          -- empty: finished, nothing more to do
  sent_at      timestamptz,                        -- finished but empty: no longer useful, or given up
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK ((event = 'CANCELLED') = (item_id IS NOT NULL))
);
CREATE INDEX ON order_emails (id) WHERE next_try_at IS NOT NULL;
CREATE INDEX ON order_emails (order_id);
CREATE INDEX ON order_emails (item_id);
