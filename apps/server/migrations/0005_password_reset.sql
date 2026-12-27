-- Proof that someone entered the right reset code. Good for one new password.
CREATE TABLE password_reset_tokens (
  id          uuid PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash  text        NOT NULL UNIQUE,   -- never the token itself
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON password_reset_tokens (user_id);
