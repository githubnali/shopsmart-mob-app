-- People who may use the shop page (/admin). Only "npm run staff" can change this, never the app or the page.
ALTER TABLE users ADD COLUMN is_staff boolean NOT NULL DEFAULT false;

-- Who changed what in the shop. Written in the same transaction as the change itself.
CREATE TABLE shop_history (
  id          uuid PRIMARY KEY,
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,   -- emptied when that person deletes their account
  source      text NOT NULL CHECK (source IN ('PAGE', 'COMMAND')),   -- COMMAND: "npm run orders"
  subject     text NOT NULL,                                  -- an order or request number, or a product's title
  change      text NOT NULL,                                  -- in words, such as "price $17 → $15"
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON shop_history (created_at DESC, id DESC);
