# Forno · Pizza Delivery Full-Stack Application

Dhrub Dubey · Oasis Infobyte · Web Development and Designing · Level 3, Task 1

[Open Forno](https://forno-dhrub.onrender.com/) · [Kitchen sign in](https://forno-dhrub.onrender.com/#kitchen) · [Screenshots and test results](screenshots/README.md)

I built Forno around what happens after someone places an order. The kitchen needs to know which ingredients are still available, and the customer needs to know when the pizza is on its way. Both screens update as the order moves from **Order Received** to **In Kitchen** to **Sent to Delivery**.

## Demo kitchen

| Email | Password |
| --- | --- |
| `admin@forno.test` | `FornoDemo123!` |

The same login works on the website and in the local demo. On [Render](https://forno-dhrub.onrender.com/#kitchen) it opens the real Forno kitchen as a team member, with live orders, sales, stock and the menu. Place an order as a customer in another window, then find it under **Orders** and move it to **In Kitchen**.

Everyone who uses this login shares the same kitchen, so changes are real and visible to other visitors. Please use a sample name and address when you order. To try both sides on your own machine, use the [two-window demo](#following-one-order-in-two-windows).

![Forno’s pizza builder showing the toppings on a Spicy Napoli](screenshots/04-toppings.png)

## How ordering works

There are six house favourites. You can start with one of them or build a pizza from scratch using five bases, five sauces, four cheeses and eight vegetables. An order can have up to 20 pizzas in one checkout. The [cart](screenshots/05-summary.png) stays in the browser until you pay. The kitchen sets the price of a listed pizza. Once you change the recipe, the server adds up the individual ingredient prices.

I reserve ingredients when checkout opens. That way two people can’t both buy the last base. Retrying the same cart reuses the reservation and Razorpay order and restarts the 15-minute timer. A successful payment keeps the deduction. If checkout is abandoned, the next stock check after expiry puts the ingredients back.

Forno uses **Razorpay test mode** and prices in INR. The server checks the payment signature, order, currency, amount and capture status. A missing callback or a payment that arrives after the reservation expires still needs manual reconciliation.

[See the ₹274 test payment and live order tracking](screenshots/README.md#test-payment-and-live-tracking)

## Following one order in two windows

I use this setup to test both sides of the same order. It runs on Node.js 22.13 or newer with npm. On Windows, double-click [Start-Demo.cmd](Start-Demo.cmd) or run these commands from the project folder.

```powershell
npm.cmd install
npm.cmd run demo
```

1. Open [Forno locally](http://localhost:3000). Choose **Sign in → Register**, enter a fictional email and a password with at least eight characters and a number, then open the demo verification link.
2. Sign in, customise a pizza, enter a sample address and choose **Simulate success**. Leave **My orders** open.
3. Open the [local kitchen](http://localhost:3000/#kitchen) in a private window and sign in with the demo credentials above. Advance the order twice and watch the customer window update.
4. Under **Inventory**, reduce an ingredient below the alert threshold. The stock email appears in the terminal. You can also sign out of the customer window and try **Forgot password**.

The demo keeps everything in memory and simulates payments and email. Pressing Ctrl+C stops the server and clears the demo data.

## How I run Forno

I use React and Vite for the interface and Express for the API. On Render, Express serves both from the same address. MongoDB stores orders, stock and menu changes. Supabase handles customer sign-in, while the kitchen has its own login.

### Local MongoDB

When I want orders and stock to survive a restart, I run `npm.cmd run local` with MongoDB installed. This still uses simulated payments and the demo kitchen login. The default address is [localhost:3001](http://localhost:3001).

The [local launcher](backend/local.cjs) starts a single-node replica set on `127.0.0.1:27027` and leaves the MongoDB service on port 27017 alone. The database is `forno_local`. On Windows the files live in `%LOCALAPPDATA%\Forno\mongo`. If MongoDB is installed outside the usual Program Files folder, `MONGOD_PATH` points to the executable.

This instance has no database password. I use it on a trusted machine with sample data. Local accounts persist unless Supabase handles sign-in. Sessions end when the server stops.

### Server configuration

I keep local settings in `.env` and deployment settings in Render. The [example file](.env.example) lists the variables. The first command below creates a local copy if needed. The second generates a random value for `JWT_SECRET`.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

| Setting | How Forno uses it |
| --- | --- |
| `APP_URL` | The browser origin, including the port locally. My Render deployment uses `https://forno-dhrub.onrender.com`. |
| `MONGODB_URI` | A connection string including the database name. Inventory and order updates use transactions, so the server needs read/write access to a replica set. |
| `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The signing secret and the private kitchen owner login. The owner password needs at least 12 characters. The demo login above is a separate team member. |
| `MAIL_FROM`, `BREVO_API_KEY` | A verified sender and the Brevo key for kitchen emails over HTTPS. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | The SMTP alternative to Brevo, with the same `MAIL_FROM`. Port 465 uses implicit TLS and 587 uses STARTTLS. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | A matching pair of Razorpay test keys. The ID starts with `rzp_test_`. |
| `LOW_STOCK` | The initial alert threshold, normally 20. After the first run, changes made in **Inventory** are stored in MongoDB. |

### Customer sign-in

For email verification and [Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), I use Supabase Auth. No application tables are needed in Supabase. The server verifies the customer session and looks up orders by user ID. Older local accounts are separate.

- `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` connect the app to the project. The publishable key starts with `sb_publishable_`.
- Email sign-in and **Confirm Email** are enabled. The site URL and allowed redirects match the app address, including the trailing slash on redirects. For local testing, I use `LOCAL_PORT=3000` with the temporary demo stopped, or allow `http://localhost:3001/`.
- Supabase sends account emails through its own mail settings. The [verification](email-templates/confirm-sign-up.html) and [reset](email-templates/reset-password.html) templates are in this repo.
- The Google OAuth client uses the callback URL shown in Supabase. Its client ID and secret stay in Supabase. With `SUPABASE_GOOGLE=auto`, Forno checks whether Google is enabled every 30 seconds. Setting it to `false` hides the button.

The optional `SUPABASE_SECRET_KEY` stays on the server. After a failed password login, Forno can suggest Google or open registration with the email filled in. This can reveal whether an address has an account or uses Google. Without the key, or if the lookup fails, Forno gives general sign-in guidance.

### Running with the connected services

After installing dependencies and filling in the settings, I use these commands to check the connections, build React and start Express.

```powershell
npm.cmd run check
npm.cmd run build
npm.cmd start
```

The check covers MongoDB, mail, Razorpay and Supabase when enabled. `npm.cmd run check -- --send-mail` also sends a test message to the kitchen owner.

My [Render Blueprint](../render.yaml) builds the app from this folder. The server needs access through Atlas Network Access, and the Render URL needs to be allowed in Supabase. The free service can take a little time to wake up. Scheduled stock checks pause while it sleeps and resume once it’s running.

## A few implementation details

- **Pizza preview.** I used the same illustrated layers in the builder and the [home page animation](frontend/src/Story.jsx). The animation respects the browser’s reduced motion setting.
- **Menu edits.** The kitchen can add, edit and hide pizzas. The six original recipes can be restored. Past orders keep their original names and prices. [Name suggestions](frontend/src/names.js) come from the selected ingredients.
- **Overview.** The [sales figures](backend/overview.cjs) come from paid orders and stock. Days follow Indian time. The kitchen can select a day in the chart, list paid orders by month or year, and open any order from the list. See the [overview](screenshots/27-overview.png) and [past orders](screenshots/29-past-orders.png).
- **Sold out.** A [sold-out pizza](screenshots/35-sold-out.png) can’t be ordered as listed when one of its ingredients runs out. Customers can still swap that ingredient. Restocking brings the pizza back on open pages.
- **Profiles.** In their [profile](screenshots/26-profile.png), customers can save a name, photo, addresses and favourites, and turn order notifications off. **Order now** on a favourite adds it to the cart and opens the order summary. The kitchen sees the name and photo with each order, but not the saved addresses or favourites. The browser shrinks the photo before upload. The [server](backend/profile.cjs) keeps profiles under the signed-in customer’s ID.
- **Receipts.** The [PDF receipt](frontend/src/receipt.js) is made in the browser and says it is for a test payment. Here is a [sample](screenshots/36-receipt.png).
- **Order updates.** The [Express server](backend/server.cjs) tells open pages when something changes. They also check every five seconds. [Web push](backend/push.cjs) is optional and can notify a signed-in user with the tab closed while the browser is running.
- **Kitchen alerts.** Stock is checked shortly after a change and once a minute. The [email templates](backend/emails.cjs) cover low stock, paid orders and staff logins. In the private kitchen, team members can invite other staff. Only the owner can remove them, including the public login above. It gets no emails. Members can change their own password under **Team**.
- **Storage and sessions.** [MongoDB transactions](backend/store.cjs) keep orders and stock together. If the owner removes the public login, it opens a [sample kitchen](backend/previews.cjs) kept in memory instead. [Local password handling](backend/services.cjs) uses scrypt. Forno’s own verification and reset links expire after 30 minutes.

## Tests

`npm.cmd test` runs the [demo API tests](backend/test.cjs) and [configured server tests](backend/configured.test.cjs). They cover pricing, carts, sales figures, profiles, duplicate payment confirmations, stock limits, password resets, kitchen permissions, removal of the public login and isolation between sample kitchens. The configured tests use stand-ins for external services.

## Credits

- Photos in frontend/src/photos are free under the [Unsplash License](https://unsplash.com/license): [pizza in a wood-fired oven](https://unsplash.com/photos/pizza-baking-in-wood-fired-oven-vHRFraV4U00) by Fabrizio Pullara, [dough](https://unsplash.com/photos/person-holding-dough-4yzEtTQLdL4) by @artek123, and [flour](https://unsplash.com/photos/a-person-in-an-apron-sprinkling-flour-on-a-table-SEb14_nBjc4) by @maite_paternain.
- The Emberbun design inspired the way the pizza separates into layers as you scroll.
- Fonts are Gloock and Instrument Sans from Google Fonts.
