-- citext compares text without looking at capitals, so Kyle@Email.com and kyle@email.com are one account.
CREATE EXTENSION IF NOT EXISTS citext WITH SCHEMA public;

CREATE TYPE user_status AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'LOCKED', 'BLOCKED', 'DELETED');

-- Later features add their own columns, such as the phone number.
CREATE TABLE users (
  id                 uuid PRIMARY KEY,
  full_name          varchar(80) NOT NULL,
  email              citext      NOT NULL UNIQUE,
  email_verified_at  timestamptz,                -- empty until the emailed code is entered
  password_hash      text        NOT NULL,       -- never the password itself
  status             user_status NOT NULL DEFAULT 'PENDING_VERIFICATION',
  terms_accepted_at  timestamptz NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
