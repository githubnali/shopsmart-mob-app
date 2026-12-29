-- For photo search: what each product photo looks like, as a list of numbers. Photos that look alike have similar numbers.
CREATE TABLE photo_looks (
  file_name  text NOT NULL,
  model      text NOT NULL,       -- numbers from another model mean something else
  look       real[] NOT NULL,     -- empty: this file could not be read
  PRIMARY KEY (file_name, model)
);
