-- Why people leave. On purpose it does not say who: that person asked us to forget them.
CREATE TABLE account_deletions (
  id          uuid PRIMARY KEY,
  reason      text CHECK (reason IN ('NOT_USING', 'OTHER_ACCOUNT', 'PRIVACY', 'OTHER')),   -- empty: not given
  deleted_on  date NOT NULL DEFAULT current_date
);
