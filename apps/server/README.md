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
| `npm run orders` | Shows the orders that still have to be delivered. See "Handling orders" below. |
| `npm run staff` | Shows or changes who may use the shop page. See "The shop page" below. |
| `npm run photos:model` | Downloads the model for photo search, about 90 MB. Only once on each computer. |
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

## Text messages

Without an SMS company, codes for phone numbers are not sent to a phone. They are written in the terminal where
`npm run dev` runs. Look for `SMS (not really sent)`.

To send them for real, make an account at twilio.com, fill in the three `TWILIO_` settings in `.env` and restart the server.
In India, your business must also be registered for this (DLT). For another company, add a class like `src/sms/twilio-texter.ts`.

With `NODE_ENV=production` the server never writes codes in its log. Without the settings, phone numbers do not work there.

## Login with Google

1. At console.cloud.google.com, make a project, fill in the "OAuth consent screen", and make an "OAuth client ID" of the type "Web application".
2. Under "Authorised redirect URIs" add `http://localhost:4100/v1/auth/google/callback`.
3. Put the client ID and the client secret in `.env` and restart the server.

This works in the preview in a browser. A real phone needs the server on the internet with an https address, because Google
does not accept an address like 192.168.1.5. Put that address in `PUBLIC_ADDRESS` and add it at Google as well.

## Paying online

Without a payment company, "Pay online" opens a practice page with buttons for "paid" and "failed". No money is involved.
With `NODE_ENV=production` that page does not exist, and only cash is possible until there are real keys.

1. Make an account at razorpay.com and put its **test** keys in `.env`. Restart the server and pay with their test cards.
2. Prices are in dollars, so ask Razorpay to switch on international payments, or change the shop to rupees.
3. Ask them to switch on saved cards, if you want those.
4. When all of that works, replace the test keys with the live keys on the real server.

- Card numbers are only typed on Razorpay's page. They never reach the app or this server.
- The order is made after the money has arrived. When that is not possible any more, e.g. because the last one was just sold,
  the money goes back by itself.
- Cancelled products and returns that were paid online are refunded by the server. If that keeps failing for about a day,
  the shop gets an email to do it by hand.
- After changing to other keys, older payments can no longer be refunded from here. Do that on Razorpay's website.

## Photo search

Run `npm run photos:model` once. The model then runs on this computer, so the photos of customers go nowhere else, and they are not kept.
A new product photo is looked at by itself, before the next search.

## The shop page

http://localhost:4100/admin is for the people who work in the shop: orders, exchanges and returns, products and stock,
reviews, messages to customers,
and a history of who changed what. It uses the same accounts as the app.

1. Sign up in the app, including the emailed code.
2. Give that account access: `npm run staff -- add you@email.com`
3. Open the page and log in.

`npm run staff` shows who has access, and `npm run staff -- remove you@email.com` takes it away at once.

- Everyone with access can do everything on the page, and sees names, phone numbers and addresses. Give it only to people who need it.
- Closing the tab logs you out.
- A product cannot be deleted, because old orders need it. Choose "Out of the shop" instead.
- New photos are kept in `uploads/`, which Git ignores. Make a copy of that folder when you copy the database.
  On a hosting service, set `UPLOADS_FOLDER` to a disk that stays: many free plans empty their disk at every restart.

## Handling orders

The shop page does this with buttons. The command below does the same: `npm run orders` shows what to pack, where it goes and how much cash to collect.
Then tell the customer how far it is, one step at a time:

```
npm run orders -- SS-2612-4574574 ready
npm run orders -- SS-2612-4574574 out
npm run orders -- SS-2612-4574574 delivered
```

Use `delivered` only when the cash was paid, unless the order says it is already paid online. A step cannot be taken back.

### Exchanges and returns

`npm run orders` also shows what customers want to send back, with the next step. These numbers start with `SR`:

```
npm run orders -- SR-2612-4574574 pickup      the courier leaves to get it
npm run orders -- SR-2612-4574574 received    it is back in the shop: check it now
npm run orders -- SR-2612-4574574 refunded    a return: you gave the cash back, or the server sends it back online
npm run orders -- SR-2612-4574574 sent        an exchange: the new size left
npm run orders -- SR-2612-4574574 delivered   an exchange: the new size arrived
npm run orders -- SR-2612-4574574 reject "It was worn"
```

- Customers can ask for 7 days after delivery, once for each product, and stop it until the courier leaves.
- The new size of an exchange is taken from the stock at once. The old one goes back when you type `refunded` or `sent`,
  unless the customer said it was faulty.
- A return gives back what the customer paid for the product, without the shipping.

### Order emails

The customer gets an email for a new order, for each step above, and for a cancelled product. The shop gets one for a new
order, a cancelled product, and an exchange or return that is asked for or stopped. They go to `SHOP_EMAIL` in `.env`, or to the address you send from when that is empty.

- The server sends them, within about 5 seconds. While it is stopped they wait, and go out when it starts again.
- When sending fails, it tries again for about a day. The order itself is never affected.
- With a real email account in `.env`, test orders send real emails too. Use an account with your own email address.

## Folders

- `src/main.ts` starts the server, and `src/app.ts` lists its features.
- `migrations/` holds the tables, as numbered files that run once, in order.
- `src/auth/` is signing up, the emailed codes, logging in, staying logged in, logging out and forgotten passwords.
  With a phone number (`phone-login.service.ts`) or Google (`google.service.ts`) too.
- `src/me/` is for the person who is logged in: their name, email, phone and recovery phones (`profile.service.ts`), and deleting the account.
- `src/sms/` sends text messages, or writes them in the terminal when there is no SMS company.
- `src/catalog/` is what the shop sells: categories, products, sizes and stock. The photos are in `photos/`.
- `src/cart/` is the cart: what is in it, whether we have enough, and the bill. Shipping, tax and offers are in `bill.ts`.
- `src/wishlist/` is the products people marked with a heart.
- `src/addresses/` is where people want their orders: up to 10 each, with one selected.
- `src/orders/` is what people bought: placing an order, cancelling it, exchanges and returns (`returns.service.ts`), the command for the shop (`shop.ts`),
  and the emails about it (`letters.ts` is the text).
- `src/payments/` is paying online: `payments.service.ts` is the order of the steps, `razorpay.ts` talks to the company, and `payments-worker.ts` gives money back.
- `src/reviews/` is stars and reviews, only from people who got the product.
- `src/notifications/` is the messages behind the bell. `notify.ts` writes one.
- `src/search/` finds products that look like a photo.
- `src/admin/` is the server side of the shop page, and `admin/` is the page itself: plain HTML, CSS and JavaScript.
- `src/mail/` sends emails, or writes them in the terminal when there is no email account.
- `src/health/` is the health check, `src/database/` the connection, and `src/common/` is shared by all features.
- `scripts/db.mjs` creates and starts the test database.
