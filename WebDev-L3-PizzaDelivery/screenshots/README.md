# Forno screenshots

The customer and kitchen screens come from the local demo, which I filled with made-up customers and orders. It runs the same code as [Forno on Render](https://forno-dhrub.onrender.com/) with simulated payments. The Razorpay screens and email tests are identified below. The mobile views use a narrow Chrome viewport.

## Test payment and live tracking

On Render, I paid for a ₹274 order through Razorpay test mode. The [checkout screen](15-razorpay-checkout.png) was captured on a separate attempt for the same amount, which was cancelled. The [payment confirmation](16-payment-api.png) shows selected fields from the paid order’s Razorpay API response. The amount is in paise.

The tracking screens show a separate order for the same pizza in the local demo, with a simulated payment and the customer and kitchen in separate Chrome profiles.

| Customer view | Kitchen action |
| --- | --- |
| [Order Received](20a-order-received.png) | [View the incoming order](20b-kitchen-action.png) |
| [In Kitchen](20c-in-kitchen.png) | Start preparing the pizza |
| [Sent to Delivery](20d-sent-to-delivery.png) | Dispatch the order |

The customer page updated automatically as the kitchen advanced the order.

[Payment success](23-payment-success.png) · [New order alert in the kitchen](24-new-order-alert.png) · [PDF receipt](36-receipt.png)

## Account recovery and alerts

[Forgot password](21-forgot-password.png) · [New password form](22-new-password.png)

A local test captured the HTML generated during [email verification](17-email-verification.png), [password recovery](18-password-reset.png) and a [low-stock alert](19-low-inventory.png). The test reduced the classic base count to 19 against a threshold of 20. These captures show the generated emails with links disabled. They do not establish inbox delivery.

## Customer experience

[Home](01-home.png) · [Menu](02-menu.png) · [Pizza base](03-builder.png) · [Toppings](04-toppings.png) · [Cart and order summary](05-summary.png) · [Sold-out pizzas](35-sold-out.png)

[Sign in](06-sign-in.png) · [Registration](07-registration.png) · [Order tracking](08-tracking.png) · [Order history](25-order-history.png) · [Profile and favourites](26-profile.png)

![Customer order tracking](08-tracking.png)

## Kitchen

[Overview](27-overview.png) · [Sales for one day](28-overview-day.png) · [Past orders](29-past-orders.png) · [Opening an order](30-open-order.png)

[Inventory and alert threshold](10-inventory.png) · [Menu management](11-kitchen-menu.png) · [Pizza editor](14-menu-editor.png) · [Kitchen team](31-kitchen-team.png)

![Kitchen overview with a week of sample sales](27-overview.png)

The first order matches the customer view above. The third order is waiting for the kitchen to start preparing it.

![Kitchen order queue](09-kitchen-orders.png)

## Mobile layout

[Home](12-mobile-home.png) · [Pizza builder](13-mobile-builder.png) · [Cart](32-mobile-cart.png) · [Order tracking](33-mobile-tracking.png) · [Kitchen overview](34-mobile-overview.png)
