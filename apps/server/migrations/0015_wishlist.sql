-- The products someone marked with a heart. The pair is the key, so the same product can never be there twice.
CREATE TABLE wishlist_items (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id  uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);
CREATE INDEX ON wishlist_items (product_id);
