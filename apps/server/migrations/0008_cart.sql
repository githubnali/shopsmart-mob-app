-- Everyone has one cart. The row is made when they add their first item.
CREATE TABLE carts (
  user_id  uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  -- A code they picked, or 'NONE' when they want no offer. Empty: we pick the offer that saves most.
  coupon   text
);

-- No prices here on purpose: the cart always uses today's price of the product.
CREATE TABLE cart_items (
  user_id     uuid NOT NULL REFERENCES carts(user_id) ON DELETE CASCADE,
  variant_id  uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  quantity    int  NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  added_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, variant_id)              -- the same size twice is one line with a higher quantity
);
CREATE INDEX ON cart_items (variant_id);

-- The cart adds prices up, so they must all be in the same currency. Change this together with CURRENCY in bill.ts.
ALTER TABLE products ADD CONSTRAINT one_currency CHECK (currency = 'USD');
