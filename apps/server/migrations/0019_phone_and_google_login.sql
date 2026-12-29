-- A code to log in with a phone number is sent before we know whether there is an account.
ALTER TABLE verification_challenges ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE users
  ADD COLUMN google_id    text UNIQUE,                    -- never changes, unlike the email of a Google account
  ADD COLUMN has_password boolean NOT NULL DEFAULT true;  -- false for someone who signed up with Google

-- One row for each visit to Google's login page.
CREATE TABLE google_logins (
  id           uuid PRIMARY KEY,
  secret_hash  text NOT NULL,             -- the app that started it keeps the secret
  state_hash   text NOT NULL UNIQUE,      -- goes to Google and comes back
  verifier     text NOT NULL,             -- proves to Google that the same server started it
  nonce        text NOT NULL,
  return_to    text NOT NULL,             -- the address of our app
  person       jsonb,                     -- who it is, according to Google
  code_hash    text UNIQUE,               -- goes to the app through the browser, and works once
  expires_at   timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);
