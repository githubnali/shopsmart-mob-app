CREATE TYPE otp_purpose AS ENUM
  ('SIGNUP_EMAIL', 'PHONE_LOGIN', 'PASSWORD_RESET', 'RECOVERY_PHONE', 'CHANGE_EMAIL', 'CHANGE_PHONE', 'REAUTH');
CREATE TYPE otp_channel AS ENUM ('EMAIL', 'SMS');

-- One row for each code we wait for. Sending it again changes the code but keeps the row.
CREATE TABLE verification_challenges (
  id            uuid PRIMARY KEY,
  user_id       uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purpose       otp_purpose NOT NULL,
  channel       otp_channel NOT NULL,
  destination   text        NOT NULL,            -- the email address
  code_hash     text        NOT NULL,            -- never the code itself
  attempts      smallint    NOT NULL DEFAULT 0,  -- wrong tries
  send_count    smallint    NOT NULL DEFAULT 1,
  last_sent_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  consumed_at   timestamptz,                     -- set when it was used, or replaced by a newer one
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON verification_challenges (user_id, purpose, last_sent_at DESC);
