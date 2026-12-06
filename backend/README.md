# Energy Hub Shared Backend

This is the single API server used by both mobile apps and the Superadmin web UI.

| Module | API prefix |
|---|---|
| Energy Hub mobile app | `/api/v1` |
| Service Admin mobile app | `/api` |
| Website | `/api/website` |
| Existing Superadmin API | `/api/superadmin` |
| Superadmin web-console API | `/api/superadmin/console` |

## Setup

Copy `.env.example` to `.env`, set the PostgreSQL `DB_*` fields, `BASE_URL`, a real `SUPERADMIN_EMAIL`, and a unique Superadmin password of at least 12 characters, then install dependencies. Use the same `BASE_URL` key locally and in production, changing only its value. `DATABASE_URL` is not used; all modules share the `DB_*` settings. Local development may use `DB_SSL=false`; production requires `DB_SSL=true` and verifies the database certificate. Set `DB_SSL_CA` to a trusted PEM certificate (use literal `\n` sequences for newlines) when the database uses a private CA; otherwise Node's system trust roots are used.

```powershell
Copy-Item .env.example .env
npm ci
npm run migrate
```

The migration runner applies pending SQL migrations in order and also initializes the Energy Hub partner schema from `src/db/energy_provider/schema.js`. Migration `046_website_and_legacy_superadmin.sql` owns the `website_contacts` and legacy `superadmins` tables; the database bootstrap only creates the shared database and partner schema. Backend startup applies pending migrations before initializing the Superadmin console tables.

Set `SUPERADMIN_EMAIL`, `SUPERADMIN_NAME`, and `SUPERADMIN_PASSWORD` before the first start. If migrating an existing JSON state file, set `SUPERADMIN_DATA_FILE` to its path relative to the backend folder; unset it after the first import. Superadmin console data is stored in normalized PostgreSQL tables; session and impersonation tables are initialized idempotently at startup. The legacy `/api/superadmin/auth/register` endpoint now requires an authenticated token with both the `superadmin` role and `superadmin` app claim. Public uploads use `UPLOADS_DIR` and `/uploads`; private customer attachments and Superadmin avatars use `PRIVATE_UPLOADS_DIR` and are served only through authenticated API routes. Live deployments must mount persistent storage at both configured directories.

Superadmin console allows up to four active sessions per account and client IP. A fifth login on the same IP signs out the oldest session; sessions from other IPs are unaffected. A duplicate tab opened by cloning an existing tab is still blocked in the browser. When deploying behind a trusted reverse proxy, set `TRUST_PROXY=true` so the server can determine the client IP correctly.

The forward-only migration `040_remove_demo_company_data.sql` removes only rows explicitly marked `is_demo = TRUE`; it does not delete unmarked account or customer records. Historical seed migrations remain unchanged.

Superadmin users can update their display name and phone number, manage a JPEG, PNG, or WebP profile photo, and change their password from their profile page. Photos are resized in the browser, limited to 512 KB, and stored under `PRIVATE_UPLOADS_DIR/superadmin-avatars`; sign-in email remains read-only because email verification is not configured. Password changes require the current password and a new password of 12–200 characters; the current session is retained and other active sessions are revoked.

Shared company details are stored in the Superadmin database state and can be edited only by accounts with `settings:edit`; they remain empty until configured. Access summaries identify whether page access comes from the user's role defaults or a custom assignment and link to each permitted console page.

Superadmin page visibility and API access use each signed-in account's effective `view` permission. Role defaults apply unless **User access** sets an account-specific matrix; this also allows an individual Superadmin account to be restricted without changing the full-access Superadmin role default. Accounts cannot change their own page access.

From **Users & Roles**, a signed-in Superadmin with user view/edit access can open an active non-Superadmin account directly in a separate tab without entering a password again. Normal sign-in still requires an email and password. The audit log records a standard reason for this access. The one-time launch secret is stored as a hash, expires after 60 seconds, and is bound to the active PostgreSQL-backed Superadmin session. The tab receives a 30-minute session scoped to that user and their effective permissions. The Superadmin's role and user-management access are rechecked on requests, sessions and launch secrets are revocable across backend instances, actions are audited with the initiating Superadmin, and password changes are blocked while viewing another account.

The Superadmin **App Registrations** page is available at `/directory`. It combines Energy Hub partner accounts with Service Admin user accounts, assigns stable unique registration IDs, and shows saved profile, service, payout, and customer-review rating information. Its API endpoint is `GET /api/superadmin/console/admin/registrations` and requires the `directory:view` permission. The dashboard ranks partners by customer-review average, then review count, and includes a top-three rating podium; profile photos are returned only for those three entries. Existing access-control files are migrated to deny this personal-data view to viewer accounts by default.

The Superadmin **Inventory** page uses the PostgreSQL-backed register in `superadmin.inventory_items`, with suppliers in `superadmin.suppliers_vendors`, locations in `superadmin.warehouse_locations`, and an auditable stock ledger in `superadmin.stock_movements`. Migration `028_superadmin_inventory.sql` is applied by the shared migration runner during server startup (or with `npm run migrate`). Inventory changes require the corresponding `inventory:create`, `inventory:edit`, or `inventory:delete` permission; viewer accounts do not receive purchase or selling costs.

The Superadmin **Partner Verification** page reviews the canonical `energy_provider.partner_applications` and `energy_provider.partner_documents` records. Migration `029_partner_verification.sql` adds the review metrics and document metadata; approvals, re-upload requests, rejection, and re-verification are permission-checked and audited. Re-verification pauses job offers and payout marking until approval and bank confirmation are restored. Document previews accept only bounded inline PDF/image data, and viewer roles cannot access document content.

The Superadmin **Disputes & Resolution** page uses `energy_provider.dispute_cases`, `dispute_case_events`, and `dispute_case_evidence` from migration `030_disputes_workflow.sql`. Migration `031_dispute_suspension_restore.sql` stores the partner-application status to restore after a temporary dispute suspension expires. Customers submit/list cases through `/api/customer/disputes`; partners use `/api/v1/marketplace/disputes`. Admin actions are permission-checked and recorded in both the workflow event log and Superadmin audit log. Unresolved disputes and pending non-release settlement instructions hold eligible partner payouts. Verdicts are instructions only: this workflow does not issue refunds, transfers, or payment-provider operations. A non-release verdict reduces the partner trust score by 10; three confirmed partner-fault cases on distinct jobs within 30 days apply a 30-day partner-application suspension. Demo cases must be inserted into the development database with `is_demo = TRUE`; they never hold real payouts or affect trust scores.

Partner payouts use the manual RazorpayX workflow in migrations `036_razorpayx_payouts.sql` and `037_razorpayx_bank_fingerprint.sql`. Configure `RAZORPAYX_KEY_ID`, `RAZORPAYX_KEY_SECRET`, `RAZORPAYX_ACCOUNT_NUMBER`, and `RAZORPAYX_WEBHOOK_SECRET` as deployment secrets; no credentials belong in source control or tests. A Superadmin with `finance:edit` permission initiates one IMPS payout per earning through `POST /api/superadmin/console/admin/operations/payouts/:earningId/transfer` with `{ "confirm": true }`. The service rechecks partner approval, bank verification, and dispute holds, refuses low-balance queueing, stores provider IDs and attempt history without partner bank account numbers, and marks an earning paid only after a provider-confirmed `processed` state. Uncertain retries reuse the stored idempotency key and verify the original request body and bank fingerprint have not changed. Configure RazorpayX webhooks to `POST /api/superadmin/console/webhooks/razorpayx`; the endpoint validates the signature against the raw request body and deduplicates provider event IDs. Partners cannot mark their own earnings paid. No real transfer or production credentials are used by automated tests.

Multi-day service schedules and milestone finance use migrations `041_private_communication_and_location.sql` and `042_service_milestone_payments.sql`. Migration `041` stores public customer UUID identities as text and safely converts any legacy bigint customer ID column. The migrations were applied to the candidate disposable/local PostgreSQL database and then recorded as already applied by a no-op rerun. Partners propose dated work days and milestones; customer approval is required, and schedule overlap is checked before approval. Daily progress is recorded, unpaid milestones pause later work, and changes after work starts require a reasoned Superadmin reschedule and customer approval. Configure platform fee, partner tax, and customer tax explicitly in Superadmin Finance before creating milestone links; the system does not apply default rates. Payment links preserve a rate snapshot, signed Razorpay webhooks must match the saved amount, and a Superadmin must verify the captured payment before an earning is created or becomes eligible for payout. Approved milestone schedules cannot use the legacy final-service payment link. These provider operations are covered with mocked tests only; configure approved rates and provider secrets for staging and production use.

Customer/partner in-app job chat is scoped to the assigned job, rejects phone-like message content, and supports block/report. Customer UUIDs remain text values alongside numeric partner IDs; migration `044_uuid_safe_job_communication.sql` converts existing chat identity columns to text. Personal-number dial fallbacks are disabled. Masked calling remains unavailable until a compliant provider-mediated call bridge and required legal configuration are implemented; `MASKED_CALL_PROXY` alone is not a two-party bridge. Schedule-change push notifications are not wired, so do not promise OS-level delivery.

Energy Hub partners can share foreground GPS while checked in to an active service job. The app requests location permission at check-in, sends updates only while the job workflow is open in the foreground, and stops tracking when the job is completed. Customers can access authorized partner location; location history expires after seven days, while Superadmin profile access hides coordinates older than two minutes. Expired history is cleaned at server startup and hourly. No background tracking is performed. Device permissions, real GPS accuracy, and the customer map flow have not been verified on physical devices.

Completed Quick Service requests support one immutable 1–5-star review from the requester or a company manager, with an optional comment up to 1000 characters. The customer uses `GET` and `POST /api/customer/service-requests/:id/rating`; submission requires both the customer request and assigned Energy Hub job to be completed. Migration `043_customer_job_ratings.sql` stores the review and the partner's `users.rating` is refreshed from the review average. Superadmin registration data includes the real review count and average; the dashboard ranks by average, review count, experience, completed services, display name, and registration ID, shows a photo or initials on the top-three podium, and keeps the remaining providers in the ranked list. Automated service, directory, Angular tests and the build pass, but migration 043 has not been applied to a verified staging database and the authenticated mobile journey has not been run on an emulator.

## Run

```powershell
npm run dev
```

The shared API listens on the `HOST` and `PORT` values in `.env` (the template uses port 3000). From `E:\gravityhub\superadmin\frontend`, run `npm ci` once and `npm start -- --host 127.0.0.1`; its `/api` proxy points to this server.

## Local multi-device testing

Put the development computer and phones on the same trusted Wi-Fi network. Set backend `HOST=0.0.0.0` and `BASE_URL=http://<computer-LAN-IP>:3000`. Energy Hub resolves its local API host from the Metro device connection; for a physical Service Admin device, set `EXPO_PUBLIC_API_URL=http://<computer-LAN-IP>:3000` in that app's environment. Add any browser-based app origins to `CORS_ORIGIN`/`CORS_ORIGINS`, and allow inbound TCP port 3000 on the computer's private-network firewall. Do not expose the database port or development server to the public internet. For Service Admin OTP testing, use `SMS_PROVIDER=dev` and explicitly enable `ENABLE_DEV_MAILBOX=true` only in development. Razorpay webhooks cannot reach a LAN-only server; testing webhook-driven payment status requires a temporary public HTTPS endpoint and the matching webhook secret.

## Temporary mobile demo mode

Mobile API URLs are configured independently in `energy_hub_app/src/config/apiConfig.ts` and `service_admin_app/src/config/apiConfig.js`; each app selects its local URL in development and its live URL in release builds. Demo behavior is also enabled within each app. It uses fixed/simulated coordinates instead of device GPS, relaxes partner expertise and service-area matching (while retaining role, account approval, delivery verification, and declined-job checks), and shows a brief notice when a new open job appears. Service Admin demo payment actions use separate authenticated endpoints; they never create a Razorpay link or charge money.

The backend defaults to `DEMO_MODE_ENABLED=false`. The `X-Demo-Mode: true` app header is rejected unless this server flag is explicitly enabled, so demo builds fail closed against a backend that is not configured for the demo. Release demo mobile builds set `DEMO_BUILD=true` and keep each app's live API URL. Enable demo mode only on an isolated test deployment/database with test accounts; it disables real service-payment links and broadens job visibility for approved partners. Do not enable it on a backend serving real users. Demo payment rows are retained and labeled `demo_paid`; they are not captured money, and the database must not be reused for live payments without cleaning or separating test data.

For mobile demo OTP display, set `DEMO_OTP_ALLOWLIST` on that same isolated backend to a comma-separated list of test-only phone numbers and/or email addresses. With `DEMO_MODE_ENABLED=true`, OTPs for those identities are returned in the auth response and are not sent by SMS/email; other identities retain normal delivery and never receive the OTP in the response. Keep allowlisted accounts test-only and low-privilege. To restore normal mobile behavior, set `DEMO_MODE_ENABLED=false` on the test backend and build a regular release without `DEMO_BUILD=true`. Keep the live API URL in each app's local config unchanged unless the API host itself changes.

## Scale boundary

The local single-process setup has not been load-tested and is not certified for 20 million concurrent users. PostgreSQL pools are capped per process, and some marketplace/admin list queries are not yet paginated. Production scale requires load-tested horizontal API workers, a managed PostgreSQL connection pooler, bounded/paginated reads, durable background dispatch, rate limiting, observability, and an independently load-tested deployment. Local multi-phone testing verifies connectivity and workflow behavior only, not production capacity.

## Tests

```powershell
npm test
```

The suite includes Superadmin authentication, permissions, storage, and a shared-process integration test, along with the provider and service backend checks.
