-- The messages behind the bell. They are written in the same transaction as what they are about.
CREATE TABLE notifications (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category    text NOT NULL CHECK (category IN
                ('ACCOUNT_ALERTS', 'SHIPMENTS', 'RECOMMENDATIONS', 'WAITLISTED_DEALS', 'SHOPPING', 'COMMUNITY')),
  title       text NOT NULL,
  text        text NOT NULL,
  -- The page that opens when it is tapped. Both empty: none.
  link_kind   text CHECK (link_kind IN ('ORDER', 'ORDERS', 'REQUEST', 'PRODUCT', 'CATEGORY', 'OFFERS', 'ACCOUNT')),
  link_id     text,                                -- which order, product or category
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON notifications (user_id, created_at DESC, id DESC);

-- The kinds of messages someone switched off. Everything that is not here is on.
CREATE TABLE muted_notifications (
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category  text NOT NULL,
  PRIMARY KEY (user_id, category)
);
