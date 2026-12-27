-- What the shop sells. All of it is our own stock.

CREATE TABLE categories (
  id          uuid PRIMARY KEY,
  parent_id   uuid REFERENCES categories(id),    -- empty for a main group such as "Men"
  slug        text NOT NULL UNIQUE,              -- its name in an address, such as "mens-sweaters"
  name        text NOT NULL,                     -- in the menu: "Men"
  title       text NOT NULL,                     -- above its products: "Menswear"
  sort_order  int  NOT NULL DEFAULT 0
);

CREATE TABLE brands (
  id    uuid PRIMARY KEY,
  slug  text NOT NULL UNIQUE,
  name  text NOT NULL
);

CREATE TYPE product_status AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');   -- only ACTIVE is shown in the app

CREATE TABLE products (
  id                    uuid PRIMARY KEY,
  slug                  text NOT NULL UNIQUE,    -- never changes once the product is for sale
  title                 text NOT NULL,
  description           text NOT NULL,
  brand_id              uuid NOT NULL REFERENCES brands(id),
  -- Money is kept in cents, as whole numbers, so nothing is lost by rounding: 2400 is $24.00.
  price_minor           int  NOT NULL CHECK (price_minor > 0),
  original_price_minor  int  NOT NULL,           -- before the discount; the same as the price without one
  currency              char(3) NOT NULL,
  colors                text[] NOT NULL DEFAULT '{}' CHECK (
    colors <@ ARRAY['pink', 'purple', 'yellow', 'grey', 'blue', 'black', 'white', 'red', 'green', 'brown']
  ),
  status                product_status NOT NULL DEFAULT 'DRAFT',
  sort_order            int NOT NULL DEFAULT 0,  -- lowest first
  trending_rank         int,                     -- its place under "Trending now"; empty when it is not there
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CHECK (original_price_minor >= price_minor)
);
CREATE INDEX ON products (brand_id);

-- A product can be in more than one category.
CREATE TABLE product_categories (
  product_id   uuid REFERENCES products(id) ON DELETE CASCADE,
  category_id  uuid REFERENCES categories(id),
  PRIMARY KEY (product_id, category_id)
);
CREATE INDEX ON product_categories (category_id);

-- What is really on the shelf: one row for each size, or one row without a size for things like bags.
CREATE TABLE product_variants (
  id          uuid PRIMARY KEY,
  product_id  uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku         text NOT NULL UNIQUE,              -- our own code for it, for labels and lists
  size        text,
  stock_qty   int  NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  sort_order  int  NOT NULL DEFAULT 0,
  UNIQUE NULLS NOT DISTINCT (product_id, size)
);

CREATE TABLE product_photos (
  id          uuid PRIMARY KEY,
  product_id  uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  file_name   text NOT NULL,                     -- a file in the photos folder
  sort_order  int  NOT NULL DEFAULT 0            -- the first one is on the product's card
);
CREATE INDEX ON product_photos (product_id);
