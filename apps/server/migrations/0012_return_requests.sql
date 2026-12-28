-- Asking to send one delivered product back: for the money (RETURN) or for another size (EXCHANGE).
-- It is always about the whole quantity of that product. The courier uses the address of the order.
CREATE TABLE return_requests (
  id              uuid PRIMARY KEY,
  number          text NOT NULL UNIQUE,            -- what the shop types, such as SR-2612-4574574
  item_id         uuid NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  type            text NOT NULL CHECK (type IN ('RETURN', 'EXCHANGE')),
  reason          text CHECK (reason IN ('DOES_NOT_FIT', 'NOT_AS_DESCRIBED', 'FAULTY', 'CHANGED_MIND')),
  -- The new size. Taken off the shelf at once, so that it is still there when the old one arrives.
  new_variant_id  uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  new_sku         text,
  new_size        text,
  expected_at     timestamptz NOT NULL,            -- what we promised: RETURN the pickup, EXCHANGE the new size

  -- When each step happened. Empty: not yet.
  requested_at    timestamptz NOT NULL DEFAULT now(),
  pickup_at       timestamptz,                     -- the courier left to get it
  received_at     timestamptz,                     -- it is back in the shop
  sent_at         timestamptz,                     -- EXCHANGE only: the new size left
  finished_at     timestamptz,                     -- the money was given back, or the new size arrived
  -- Or it stopped:
  withdrawn_at    timestamptz,                     -- by the customer
  rejected_at     timestamptz,                     -- by the shop
  reject_reason   text,

  CHECK ((type = 'RETURN') = (reason IS NOT NULL)),
  CHECK ((type = 'EXCHANGE') = (new_sku IS NOT NULL)),
  CHECK (received_at IS NULL OR pickup_at IS NOT NULL),
  CHECK (sent_at IS NULL OR (received_at IS NOT NULL AND type = 'EXCHANGE')),
  CHECK (finished_at IS NULL OR (CASE type WHEN 'RETURN' THEN received_at ELSE sent_at END) IS NOT NULL),
  CHECK (num_nonnulls(finished_at, withdrawn_at, rejected_at) <= 1),
  CHECK ((rejected_at IS NULL) = (reject_reason IS NULL))
);
-- One for each product. Only after withdrawing it can the customer ask again.
CREATE UNIQUE INDEX ON return_requests (item_id) WHERE withdrawn_at IS NULL;
CREATE INDEX ON return_requests (item_id);
CREATE INDEX ON return_requests (new_variant_id);

-- The emails about it wait in the same list as the other order emails.
ALTER TABLE order_emails
  ADD COLUMN request_id uuid REFERENCES return_requests(id) ON DELETE CASCADE,
  DROP CONSTRAINT order_emails_event_check,
  ADD CONSTRAINT order_emails_event_check CHECK (event IN (
    'PLACED', 'READY', 'OUT', 'DELIVERED', 'CANCELLED',
    'REQUESTED', 'WITHDRAWN', 'PICKUP', 'RECEIVED', 'SENT', 'FINISHED', 'REJECTED')),
  ADD CONSTRAINT order_emails_request_check CHECK ((request_id IS NOT NULL) =
    (event IN ('REQUESTED', 'WITHDRAWN', 'PICKUP', 'RECEIVED', 'SENT', 'FINISHED', 'REJECTED')));
CREATE INDEX ON order_emails (request_id);
