-- What buyers think of a product: one review for each person and product. Changing it replaces the old one.
CREATE TABLE reviews (
  id          uuid PRIMARY KEY,
  product_id  uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stars       smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  text        text NOT NULL DEFAULT '',            -- empty: only stars
  hidden_at   timestamptz,                         -- set by the shop, for example because of swearing
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, user_id)
);
CREATE INDEX ON reviews (user_id);
CREATE INDEX ON reviews (updated_at DESC, id DESC);
