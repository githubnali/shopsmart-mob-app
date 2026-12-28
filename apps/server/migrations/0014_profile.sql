-- Such as +919876543210. Only saved after its code was entered, so a number here is always proven.
ALTER TABLE users ADD COLUMN phone text UNIQUE;

-- Numbers of people someone trusts, for when they lose their own phone. At most 3 each, see profile.service.ts.
CREATE TABLE recovery_phones (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        text NOT NULL,                     -- whose number it is
  phone       text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, phone)
);

-- What to do once the code is right, when the destination alone does not say it: {"id": …, "name": …} of a recovery phone.
ALTER TABLE verification_challenges ADD COLUMN payload jsonb;
CREATE INDEX ON verification_challenges (destination, last_sent_at DESC);
