-- Wrong passwords in a row, and until when the account is closed because of them.
ALTER TABLE users
  ADD COLUMN failed_login_count smallint NOT NULL DEFAULT 0,
  ADD COLUMN locked_until       timestamptz;

-- One row for each phone where someone is logged in.
CREATE TABLE sessions (
  id                  uuid PRIMARY KEY,
  user_id             uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  refresh_token_hash  text        NOT NULL UNIQUE,   -- never the token itself
  device_id           text,
  device_name         text,                          -- e.g. "iPhone 15"
  last_used_at        timestamptz NOT NULL DEFAULT now(),
  expires_at          timestamptz NOT NULL,
  revoked_at          timestamptz,                   -- set when the person logs out
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON sessions (user_id) WHERE revoked_at IS NULL;
