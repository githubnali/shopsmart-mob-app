ALTER TABLE sessions ADD COLUMN revoke_reason text;   -- LOGOUT or TOKEN_REUSE

-- Refresh tokens that were already swapped for a new one. Seeing one again means that someone copied it.
CREATE TABLE used_refresh_tokens (
  token_hash  text PRIMARY KEY,
  session_id  uuid        NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  used_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON used_refresh_tokens (session_id);
