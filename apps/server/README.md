# Shopsmart server

The back office of the app: NestJS (the program) and PostgreSQL (the database).

You need Node.js 22.14 or newer, and PostgreSQL installed on this computer.

| Command (run in `apps/server`) | What it does |
|---|---|
| `npm install` | Downloads the tools the server needs. Only the first time. |
| `npm run dev` | Starts the test database and the server. It restarts when a file changes. Stop it with Ctrl+C. |
| `npm test` | Checks that everything works, in a temporary place that leaves your data alone. The test database must be running. |
| `npm run db:migrate` | Adds new tables from `migrations/`. `npm run dev` does this too. |
| `npm run db:samples` | Puts the made-up products in the shop. Run it once. Later runs leave your changes alone. |
| `npm run db:open` | Opens the test database to look inside. Type `\q` to leave. |
| `npm run db:start` / `npm run db:stop` | Starts or stops only the test database. Its data stays. |

Then open http://localhost:4100/v1/health.

- `.env` holds this computer's passwords and `.local-db/` holds the test data. Git ignores both. Never share them.
- The test database runs on port 5433, apart from any PostgreSQL already on this computer.

## Real emails

Without an email account, the codes are only written in the terminal. To send them for real:

1. Fill in the `SMTP_` settings in `.env`. The person who looks after your email can give you them.
2. Try them with `npm run mail:test -- your@address.com`.
3. Stop `npm run dev` with Ctrl+C and start it again.

## Changing a product

There is no page for this yet. Run `npm run db:open` and type, for example:

```sql
-- A new price, in cents
UPDATE products SET price_minor = 1999 WHERE slug = 'skeleton-print-t-shirt';
-- How many we have of one size
UPDATE product_variants SET stock_qty = 0 WHERE sku = 'SKELETON-PRINT-T-SHIRT-M';
-- Take something out of the shop
UPDATE products SET status = 'ARCHIVED' WHERE slug = 'groove-x53';
```

## Folders

- `src/main.ts` starts the server, and `src/app.ts` lists its features.
- `migrations/` holds the tables, as numbered files that run once, in order.
- `src/auth/` is signing up, the emailed codes, logging in, staying logged in, logging out and forgotten passwords.
- `src/me/` is for the person who is logged in: their details, and deleting the account.
- `src/catalog/` is what the shop sells: categories, products, sizes and stock. The photos are in `photos/`.
- `src/cart/` is the cart: what is in it, whether we have enough, and the bill. Shipping, tax and offers are in `bill.ts`.
- `src/addresses/` is where people want their orders: up to 10 each, with one selected.
- `src/mail/` sends emails, or writes them in the terminal when there is no email account.
- `src/health/` is the health check, `src/database/` the connection, and `src/common/` is shared by all features.
- `scripts/db.mjs` creates and starts the test database.
