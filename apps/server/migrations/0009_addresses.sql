CREATE TABLE addresses (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label        text NOT NULL,                    -- "Home", "Work" or a name the person chose
  recipient    text NOT NULL,
  phone        text NOT NULL,                    -- for the courier, such as +919876543210
  street       text NOT NULL,
  city         text NOT NULL,
  state        text NOT NULL,
  postal_code  text NOT NULL,
  country      text NOT NULL,
  selected     boolean NOT NULL DEFAULT false,   -- the next order goes here
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON addresses (user_id);
-- The database itself makes sure that nobody has two selected addresses.
CREATE UNIQUE INDEX addresses_one_selected ON addresses (user_id) WHERE selected;
