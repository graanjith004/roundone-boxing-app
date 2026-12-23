# RoundOne AI Billing Cloud Functions (Razorpay + Route)

These Firebase Cloud Functions implement live Razorpay billing when `VITE_BILLING_MODE=razorpay`.
**Do not deploy yet** — deploying Cloud Functions requires upgrading the Firebase project (`roundone-ai-live`) to the **Blaze** plan and completing **Razorpay KYC + Route activation**.

## What is included

1. **`createProTrialSubscription`**: Creates a Razorpay Subscription for the India Student Pro plan (₹1 upfront addon, ₹249/month recurring starting `now + 30 days`).
2. **`createClubPlanSubscription`**: Creates a Razorpay Subscription for the Coach Club plan (free 30-day trial, then ₹500/month, up to 25 students).
3. **`createCoachLinkedAccount`**: Creates a Razorpay Route linked account for a coach. PAN and bank account details are entered only on Razorpay's hosted KYC page — RoundOne never stores PAN or bank numbers.
4. **`createStudentClubFeeOrder`**: Creates a student club-fee order with an automatic Razorpay Route transfer: **70% to the coach**, **30% to RoundOne** (Razorpay gateway fees come out of RoundOne's 30%).
5. **`refundStudentClubFee`**: Refunds a student club-fee payment and reverses both coach and platform shares in the exact 70/30 ratio.
6. **`razorpayWebhook`**: Verifies `x-razorpay-signature` and handles `subscription.activated`, `subscription.charged`, `subscription.halted`, and `subscription.cancelled` to update `proBilling/{uid}`, `clubBilling/{clubId}`, and `users/{uid}`.

## Required Server Environment Variables (Cloud Functions only)

Never put `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` in client `.env` files or `.env.example` values.

- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `RAZORPAY_PRO_MONTHLY_PLAN_ID` (Razorpay Plan ID for ₹249/month)
- `RAZORPAY_CLUB_MONTHLY_PLAN_ID` (Razorpay Plan ID for ₹500/month)

## Web App Environment Variables (when switching from preview to live)

- `VITE_BILLING_MODE=razorpay` (defaults to `preview`)
- `VITE_BILLING_API_BASE=https://<region>-roundone-ai-live.cloudfunctions.net`

## Google Play Billing Note (Android Launch)

- **Student Pro** unlocks digital features inside the app. Inside the Android app, Google Play requires **Google Play Billing** (or User Choice Billing in India). Razorpay Checkout must only run on the **web flow**, never inside an Android app wrapper.
- **Club monthly fees** pay for an in-person gym membership (the coach's physical service), not digital content; keep them on the web flow for now and review Google Play Payments policy before publishing on Android.
