# Forno screenshots

The customer and kitchen screens come from [Forno on Render](https://forno-dhrub.onrender.com/). Solid bars hide contact details and delivery addresses. Local tests and API results are identified below. The mobile views use a narrow Chrome viewport.

## Test payment and live tracking

The customer placed a ₹274 order through Razorpay test mode. The [checkout screen](15-razorpay-checkout.png) was captured on a separate attempt for the same amount, which was cancelled. The [payment confirmation](16-payment-api.png) shows selected fields from the paid order’s Razorpay API response. The amount is in paise.

| Customer view | Kitchen action |
| --- | --- |
| [Order Received](20a-order-received.png) | [View the incoming order](20b-kitchen-action.png) |
| [In Kitchen](20c-in-kitchen.png) | Start preparing the pizza |
| [Sent to Delivery](20d-sent-to-delivery.png) | Dispatch the order |

The customer page updated automatically as the kitchen advanced the same order in another Chrome window.

## Account recovery and alerts

[Forgot password on Render](21-forgot-password.png) · [New password form in local demo](22-new-password.png)

A local test captured the HTML generated during [email verification](17-email-verification.png), [password recovery](18-password-reset.png) and a [low-stock alert](19-low-inventory.png). The test reduced the classic base count to 19 against a threshold of 20. These captures show the generated emails with links disabled. They do not establish inbox delivery.

## Customer experience

[Home](01-home.png) · [Menu](02-menu.png) · [Pizza base](03-builder.png) · [Toppings](04-toppings.png) · [Order summary](05-summary.png)

[Sign in](06-sign-in.png) · [Registration](07-registration.png) · [Order tracking](08-tracking.png)

![Customer order tracking](08-tracking.png)

## Kitchen

[Inventory and alert threshold](10-inventory.png) · [Menu management](11-kitchen-menu.png) · [Pizza editor](14-menu-editor.png)

The first two orders match the customer view above. The third order is waiting for the kitchen to start preparing it.

![Kitchen order queue](09-kitchen-orders.png)

## Mobile layout

[Home](12-mobile-home.png) · [Pizza builder](13-mobile-builder.png)
