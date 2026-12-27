# Forno — Pizza Delivery Full-Stack Application

Dhrub Dubey · Web Development and Designing · Level 3 · Task 1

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
3. In a private window, open the same site. Choose Kitchen sign in in the footer. Local demo only — admin@forno.test / FornoDemo123!
4. Advance the order twice. The customer's My orders page polls every five seconds. Inventory shows the reserved quantities. Set stock below the threshold and check the server terminal after a minute.
5. Sign out to test Forgot password. Resetting the password invalidates previous customer sessions.

## Configured internship version

Use this mode when recording the final project. It needs a MongoDB replica set, SMTP mailbox and Razorpay test account. Never commit .env or show secrets on screen.

```powershell
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

- Put the random output in JWT_SECRET. Set ADMIN_EMAIL and a unique ADMIN_PASSWORD of at least 12 characters. The kitchen account is configured separately from customer registration.
- Set MONGODB_URI with a database name, for example a dedicated Atlas database named forno. Transactions require a replica set. Allow access for the server and provide read/write permissions for this database.
- APP_URL must be the browser origin including the port. Use http://localhost:3000 locally. Set an HTTPS origin on a host. Express serves the built React frontend and API together.
- Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM using your mail provider's verified sender and credentials. Use 465 for implicit TLS or 587 for STARTTLS.
- Use RAZORPAY_KEY_ID beginning with rzp_test_ and its matching RAZORPAY_KEY_SECRET. Enable automatic capture in the test account. The server checks the signature, amount, currency, order and captured status.
- LOW_STOCK sets the initial threshold. Subsequent changes are saved through Inventory. Run one always-on server for the scheduled job.

```powershell
npm.cmd run build
npm.cmd start
```

## Implementation and outcome

- frontend/src contains React views, responsive CSS and an original layered canvas pizza illustration. The server supplies the catalogue and prices.
- backend/menu.cjs defines six recipes and validates ingredient combinations. The server recalculates totals and limits each order to one pizza.
- backend/server.cjs handles access controls, order transitions, inventory and the one-minute stock check. Each ingredient is reserved once at checkout. Abandoned reservations return to stock after 15 minutes on the next scheduled check. Paid orders retain that deduction.
- backend/services.cjs handles scrypt password storage, JWT sessions, email and Razorpay test requests. Account links expire in 30 minutes.
- backend/store.cjs provides a transactional MongoDB store and a separate in-memory demo store.
- backend/test.cjs exercises the demo API including duplicate confirmation, access controls, stock exhaustion, status updates and password resets.

## Before submission

Test actual email delivery, password recovery, database persistence across restarts, Razorpay test success and cancellation, low-stock email and customer tracking with two browser sessions. Add the screenshots described in screenshots/README.md. Check desktop and mobile layouts. Record a 3–10 minute walkthrough starting with a two-second title card showing Dhrub Dubey, Web Development and Designing, and Pizza Delivery Full-Stack Application.

This is a test project. A lost payment callback or a payment after reservation expiry requires manual reconciliation. Add webhook reconciliation before considering real transactions. Keep test mode enabled for this assignment.
