# Forno — Pizza Delivery Full-Stack Application

Dhrub Dubey · Web Development and Designing · Level 3 · Task 1

[Open Forno](https://forno-dhrub.onrender.com/) · [View screenshots and test results](screenshots/README.md)

## Try the kitchen

Open [Kitchen sign in](https://forno-dhrub.onrender.com/#kitchen) in a separate tab or private window. The same demo credentials work on Render and in the local demo.

| Email | Password |
| --- | --- |
| `admin@forno.test` | `FornoDemo123!` |

On Render, advance a sample order, change a stock count or edit a pizza. Each sign-in starts a separate kitchen with three fictional orders. Changes last up to one hour and reset on sign-out or server restart. Staff management and notifications are disabled. Live customer orders are visible only to the private kitchen team.

To see your own order move through both dashboards, run the local demo below.

![Forno pizza builder with selected toppings](screenshots/04-toppings.png)

## Objective

Let customers build and order a pizza, then follow it through the kitchen. Kitchen staff manage ingredient availability and dispatch orders. This project uses INR and accepts test transactions only.

## Try the local demo

Install Node.js 22.13 or newer. Run these commands from this folder or double-click Start-Demo.cmd in Windows.

```powershell
npm.cmd install
npm.cmd test
npm.cmd run demo
```

Open http://localhost:3000 and keep the terminal running. Stop with Ctrl+C. The demo binds to loopback. All accounts, orders and inventory reset when the server stops. Use fictional data. Local mode uses temporary sessions, prints email to the terminal, shows account links in the browser, and simulates payment success.

1. Choose Sign in → Register. Use a sample address and a password with 8+ characters and a digit. Open the demo email link, verify and sign in.
2. Customise a favourite or start from scratch. Pick one of five bases, one of five sauces, cheese and any vegetables. Review the price, enter a sample delivery address and simulate success.
3. In a private window, open the same local site. Choose Kitchen sign in in the footer and use the demo credentials above.
4. Advance the order twice. The customer's page updates without a refresh. Inventory shows the reserved quantities. Set stock below the threshold and the alert appears in the server terminal a moment later.
5. Sign out to test Forgot password. Resetting the password invalidates previous customer sessions.

## Run with persistent local MongoDB

Run `npm.cmd run local` after installing dependencies. Open http://localhost:3001 by default. If .env sets LOCAL_PORT=3000 to match the Supabase Site URL, open http://localhost:3000 instead and keep the temporary demo stopped. Stop the server with Ctrl+C. This starts a dedicated single-node MongoDB replica set on loopback port 27027. The installed MongoDB service on port 27017 is unchanged. On Windows the launcher looks in Program Files under MongoDB/Server. Set MONGOD_PATH in .env to override the executable. Data lives in %LOCALAPPDATA%/Forno/mongo, outside Git. The database name is forno_local.

This is a development environment with no MongoDB password, simulated payments, console stock alerts and the same kitchen demo credentials as above. Use fictional data on a trusted machine. Orders and inventory survive restarts. Without Supabase, local customer records persist too, and verification and recovery links appear in the browser. Sign in again after restarting the server.

## Optional customer authentication with Supabase

Use a dedicated Supabase project. No Supabase database tables are needed. MongoDB remains the store for orders and inventory. The kitchen login stays separate.

1. If .env does not exist, copy .env.example to .env. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to the project URL and the key beginning with sb_publishable_. Only these public values and the Google enable flag are returned to the client. Never enter a secret or service role key.
2. Enable email sign-in and Confirm Email. Match LOCAL_PORT to the Supabase Site URL. For the default http://localhost:3000 set LOCAL_PORT=3000, or allow http://localhost:3001/ in Redirect URLs for the other port. Add the exact configured app origin with a trailing slash when using npm start. Configure a mail sender in Supabase for delivery to external users. The Express SMTP settings handle inventory alerts separately. For matching emails, paste email-templates/confirm-sign-up.html and email-templates/reset-password.html into Authentication → Emails in Supabase.
3. For [Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), create a Google web OAuth client, register the callback URL displayed in the Supabase Google provider settings, and save the client ID and secret in Supabase. Enable the provider and use SUPABASE_GOOGLE=auto. Reload Forno after 30 seconds to pick up changes. Set the flag to false to hide Google sign-in locally.
4. Restart with npm.cmd run local or use the configured version below. The temporary npm run demo mode always uses simulated email. Try a confirmed signup, password reset and Google sign-in, then place an order and check My orders. Customer tokens are stored per browser tab. The server verifies them with Supabase and scopes orders to the user ID. Orders from the older email-based login are separate.

## Configured internship version

Use this mode when recording the final project. It needs a MongoDB replica set, SMTP mailbox and Razorpay test account. Never commit .env or show secrets on screen.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

- Put the random output in JWT_SECRET. Set ADMIN_EMAIL and a unique ADMIN_PASSWORD of at least 12 characters. The kitchen account is configured separately from customer registration.
- Set MONGODB_URI with a database name, for example a dedicated Atlas database named forno. Transactions require a replica set. Allow access for the server and provide read/write permissions for this database.
- APP_URL must be the browser origin including the port. Use http://localhost:3000 locally. Set an HTTPS origin on a host. Express serves the built React frontend and API together.
- Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM using your mail provider's verified sender and credentials. Use 465 for implicit TLS or 587 for STARTTLS. For Gmail use an app password. If the host blocks SMTP ports, as Render's free plan does, set BREVO_API_KEY with a sender verified in Brevo. The SMTP settings are then not needed.
- Use RAZORPAY_KEY_ID beginning with rzp_test_ and its matching RAZORPAY_KEY_SECRET. The server captures an authorized payment itself if the account has not, and checks the signature, amount, currency, order and captured status.
- LOW_STOCK sets the initial threshold. Subsequent changes are saved through Inventory. Run one always-on server for the scheduled job.

```powershell
npm.cmd run check
npm.cmd run build
npm.cmd start
```

npm.cmd run check tests MongoDB, email sign-in, Razorpay and Supabase without printing any secret. Add -- --send-mail to send a test message to ADMIN_EMAIL.

## Deploy on Render

Optional sign-in guidance uses a server-only Supabase secret key (`sb_secret_…`). Set `SUPABASE_SECRET_KEY` in the Render service environment only if you accept that visitors can infer account membership and Google linkage. Never commit it or put it in the frontend. After a failed password login, the server checks the Supabase Auth directory. A missing account opens registration with the email filled in. A linked Google account gets a sign-in suggestion. Without the key or if the lookup fails, the form stays on sign-in with general guidance.

render.yaml in the repository root describes one free web service that serves the React build and the API. Create it in Render as a Blueprint from the GitHub repository and enter the secret values when asked.

- Use an Atlas database and allow the host in Atlas Network Access.
- Set APP_URL to the HTTPS address Render assigns. Add the same address with a trailing slash to the Supabase redirect URLs.
- The free service sleeps after 15 minutes without visitors, and the stock job sleeps with it. The job runs again within a minute of the next visit. The first visit after a sleep takes about a minute.

## Implementation and outcome

- frontend/src contains React views, responsive CSS and an original layered canvas pizza illustration. The server supplies the catalogue and prices.
- frontend/src/Story.jsx is the scroll scene on the home page. It moves the same illustrated layers in 3D as the page scrolls, and respects the reduced motion setting.
- backend/menu.cjs defines six recipes and validates ingredient combinations. The server recalculates totals and limits each order to one pizza.
- Kitchen members manage the menu from the menu itself. They can add pizzas with a name and price they choose, and edit or hide any pizza. The six original favourites can be reset but not removed. Orders keep the name and price they were placed with. frontend/src/names.js suggests names from the ingredients using rules, with no outside service. A kitchen price covers that pizza as listed. Once a customer changes it, each ingredient is priced on its own.
- backend/server.cjs handles access controls, order transitions, inventory and the stock check, which runs about a second after stock changes and again every minute. Each ingredient is reserved once at checkout. Retrying the same pizza reuses the open reservation and Razorpay order and restarts its 15-minute window. Abandoned reservations return to stock after 15 minutes on the next scheduled check. Paid orders retain that deduction.
- backend/services.cjs handles scrypt password storage, JWT sessions, email and Razorpay test requests. Account links expire in 30 minutes.
- backend/emails.cjs builds the kitchen emails: low inventory with the full stock table, new paid orders, and logins for new team members. It also builds the account emails in email-templates.
- The kitchen owner's login comes from ADMIN_EMAIL and ADMIN_PASSWORD. Anyone signed in to the kitchen can add team members on the Team page. Forno emails each one a generated password and stores only its hash. Members get the same stock and order emails. Only the owner can remove members, and removal takes effect at once.
- Order and stock changes reach open pages at once over a streaming connection. Pages also check every five seconds as a backup.
- Customers and kitchen members can turn on system notifications from the orders page. They use web push (backend/push.cjs), so they arrive even when the Forno tab is asleep or closed, as long as the browser is running. The push keys are created on first start and kept in the database. Signing out stops them.
- backend/store.cjs provides a transactional MongoDB store and a separate in-memory demo store.
- backend/test.cjs exercises the demo API including duplicate confirmation, access controls, stock exhaustion, status updates and password resets.

## Credits

- Photos in frontend/src/photos are free under the [Unsplash License](https://unsplash.com/license): [pizza in a wood-fired oven](https://unsplash.com/photos/pizza-baking-in-wood-fired-oven-vHRFraV4U00) by Fabrizio Pullara, [dough](https://unsplash.com/photos/person-holding-dough-4yzEtTQLdL4) by @artek123, and [flour](https://unsplash.com/photos/a-person-in-an-apron-sprinkling-flour-on-a-table-SEb14_nBjc4) by @maite_paternain.
- The scroll scene takes its idea of a dish separating into labelled layers from the Emberbun design in the [MotionSites skills](https://motionsites.ai). The code, artwork and text here were made for Forno.
- Fonts are Gloock and Instrument Sans from Google Fonts.

## Before submission

Test actual email delivery, password recovery, database persistence across restarts, Razorpay test success and cancellation, low-stock email and customer tracking with two browser sessions. Check desktop and mobile layouts. Record a 3–10 minute walkthrough starting with a two-second title card showing Dhrub Dubey, Web Development and Designing, and Pizza Delivery Full-Stack Application.

This is a test project. A lost payment callback or a payment after reservation expiry requires manual reconciliation. Add webhook reconciliation before considering real transactions. Keep test mode enabled for this assignment.
