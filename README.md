# A Spoonful of Poppinz

Independent, invitation-only AI interview assistant for friends and colleagues of Nathan Altman (Mary A. Poppinz). Text-first; device dictation works in the text field. No automatic email submission.

## Deploy a private pilot

1. Import `namelessmasses/spoonfulofpoppinz` into Vercel. Use the **Other** framework preset, repository root, no build command and default output directory.
2. Add server-only environment variables in Vercel:
   - `OPENAI_API_KEY`: project-scoped key from Ngarimu LLC / spoonfulofpoppinz.
   - `SITE_CODE`: long, random invitation code (at least 20 characters).
   - `INTERVIEW_MODEL` (optional, default `gpt-6.2-astra`).
   - `SYNTHESIS_MODEL` (optional, default `gpt-6.2-astra`).
3. Deploy. Confirm the OpenAI project has access to both models; change model variables if necessary.
4. Test an interview using fictional data, including skipped questions, corrections, revision, failed requests and phone dictation. Review email accuracy and check browser network requests for absence of secrets.
5. Configure Vercel Firewall rate limits for /api/interview, project rate limits and billing alerts before distributing the invitation. Enable the OpenAI project hard spending limit separately from alerts; enforcement may have a small delay. This MVP has only best-effort per-instance rate limiting and request size/output limits; do not open unrestricted public access.
6. Add spoonfulofpoppinz.com in Vercel Domains and follow the displayed DNS records. Share the invitation code separately.

The app temporarily saves the transcript, unsent answer, letter, signature fields and revision request in browser sessionStorage, with no server-side interview database. Refreshing the same tab restores progress; the invitation code is never saved and must be re-entered to resume AI requests. Closing the tab normally clears session storage, although browser restoration can retain it. Use Clear interview and start over to erase the saved session. Each model request sends the relevant content to OpenAI with store:false. Provider retention and processing policies still apply. Avoid confidential information. No interviews are sent to the organizers by the app. Do not log request bodies or model outputs. Never put API keys in GitHub or client-side variables.

## Architecture

Static HTML/CSS/JS + Vercel Node.js function using OpenAI Responses API. Separate interview, evidence analysis, letter composition and factual review calls. The participant must review, edit and send their own email. Text-first to minimize deployment complexity. Future voice features can reuse the transcript interface.

Model availability and real API calls require a configured project key. Deployment and end-to-end verification are required before public launch.

## Reasoning effort configuration

The default interview reasoning effort is `medium`; analysis, composition and verification default to `high`. Optional server-side configuration variables (not secrets):

| Variable | Default |
| --- | --- |
| `INTERVIEW_REASONING_EFFORT` | `medium` |
| `ANALYSIS_REASONING_EFFORT` | `high` |
| `COMPOSITION_REASONING_EFFORT` | `high` |
| `VERIFICATION_REASONING_EFFORT` | `high` |

Accepted overrides: `low`, `medium`, `high`, `xhigh`, `max` (subject to selected model support). Invalid values fall back to the stage default. Redeploy after changing variables. Higher reasoning can increase latency and billed tokens; evaluate with representative interviews. The current per-request upstream timeout remains 55 seconds.

## Refresh recovery and signatures

The participant enters their preferred name (including a playa name or chosen name), optional title or affiliation, and closing independently of the AI-generated email body. No legal name is required. The app requires a name and affirmative review before enabling copy or mailto; this is self-attestation, not identity verification. Approval resets after refresh or editing. Browser autosave is tab- and origin-specific; it does not synchronize between devices or domains. Test by refreshing mid-interview, with an unsent answer, and on the review screen. Check that Clear interview removes the session, failed requests preserve unsent text, and the invitation code is not persisted. If refreshed during an AI request, the last completed step is restored and the request may need retrying.

## Optional private contact requests

The homepage includes a public, optional form for requesting an offline discussion before obtaining an invitation. A real name is optional, and participants may use a separate email account they can access. It sends only the participant's optional name, email and optional note to the operator; it does not include interview data, does not call OpenAI and does not save contact requests in browser sessionStorage or an application database. Contact requests are sent through Resend and retained by the email provider and receiving mailbox according to their policies.

Create a Resend account, verify a sending domain (a subdomain such as mail.spoonfulofpoppinz.com works), and create a sending-only API key scoped to that domain. Add the following server-side Vercel environment variables:

| Variable | Type | Purpose |
| --- | --- | --- |
| RESEND_API_KEY | Secret | Resend sending credential |
| CONTACT_TO_EMAIL | Secret | Operator's private receiving email |
| CONTACT_FROM_EMAIL | Config | Sender on verified Resend domain, e.g. A Spoonful of Poppinz <notifications@mail.spoonfulofpoppinz.com> |

Redeploy after configuration. No invitation code or interview session identifier is required. The endpoint accepts only a fixed recipient and subject, validates inputs, limits request size, uses a honeypot field, and reserves an atomic quota in the connected Redis database before sending: three requests per pseudonymous network fingerprint per UTC hour and twenty requests per UTC day across the deployment environment. Redis keys expire within two hours or two days, respectively. The network fingerprint is a keyed, hourly hash; no raw network address, message, email address or name is stored in Redis. The contact endpoint fails closed if Redis is unavailable or not configured. Do not expose secrets in frontend code, logs or Git. If mail credentials or Redis are unavailable, the form reports that requests are unavailable and suggests contacting the inviter. Test a request with fictional contact details before sharing. For responses, use a dedicated alias or mailbox if the operator wishes to keep their personal address private. The provider accepting an email is not proof that it reached the inbox.

## Single-use invitations (optional migration)

The shared code remains active until `INVITATIONS_REQUIRED=true` is deployed. To enable the new registry, install an Upstash Redis free database through Vercel Storage/Marketplace and connect it to this project. Use a dedicated database; select a free plan without automatic paid upgrades. Production and non-production keys are namespaced separately within the registry.

| Variable | Type | Value |
| --- | --- | --- |
| INVITATIONS_KV_REST_API_URL | Config | Redis HTTPS REST URL (integration-managed) |
| INVITATIONS_KV_REST_API_TOKEN | Secret | Redis write-capable REST token (integration-managed) |
| INVITATION_ADMIN_CODE | Secret | Independently generated random code, at least 32 characters |
| INVITATIONS_REQUIRED | Config | true to enforce individual codes; leave unset until ready |
| CAMPAIGN_INTERVIEW_LIMIT | Config | Optional, default 750 cumulative interview attempts |
| CAMPAIGN_EDITORIAL_LIMIT | Config | Optional, default 250 cumulative editorial attempts |

Both the invitation registry and contact limiter require the integration-generated `INVITATIONS_KV_REST_API_URL` and `INVITATIONS_KV_REST_API_TOKEN` pair. Do not use a read-only token. Keep all tokens and administrator codes server-side. Never publish codes or put them into URLs. Redeploy after changing environment variables. Visit /admin.html, unlock with the administrator code, create codes, and copy them immediately; only hashes are saved. The displayed fingerprints help identify invitations to revoke. Codes expire after a configurable redemption period (default 14 days); redemption binds a code to one browser-session identifier for 48 hours. Refreshing preserves this identifier and transcript, but requires re-entry of the invitation code. Clearing the session or losing the browser tab requires a replacement code. Contact requests are independent of invitation redemption and use separate short-lived spam-prevention counters.

Each invitation allows 45 interview attempts and five attempts per each editorial stage (analysis, composition, verification), counted atomically before calling OpenAI. Failed attempts count. Separate campaign ceilings reserve editorial request capacity from interview use; they are counts, not estimated dollars, and do not guarantee enough remaining calls to finish every letter. Admin pause prevents new redemptions and code issuance, not previously redeemed sessions; revoke stops one invitation. The provider hard limit can interrupt active sessions. Browser drafts remain editable and copyable. Registry unavailability fails closed when individual invitations are required. No raw codes, names, email addresses, interview text, or letters are stored in the registry: only code hashes, hashed random session identifiers, deadlines, revocation/redemption state, pause state and anonymous counts. Expired records are pruned on later registry activity after seven days; the registry expires after 90 days of inactivity, including its campaign counters. No identities are stored in the registry. A duplicated/restored tab may share the same browser-session identifier; this is single redemption, not verified identity.

### Migration and verification

1. Provision Redis and add the administrator code; leave the enforcement flag unset. Redeploy, visit /admin.html, create a few pilot codes, and confirm they appear in the registry.
2. Set the flag true for production and any externally reachable environments that will use the production API key. Redeploy; the shared SITE_CODE is no longer accepted on the updated deployment. Existing participants must receive individual codes. Give active shared-code participants time to finish before switching.
3. Test a valid redemption, wrong/expired/revoked codes, a second independent browser trying the same code, refresh and resume, pause/resume, quota enforcement, and public contact requests (including their independent quota). Use a dedicated test environment and fictional data. Confirm Redis receives no interview content or contact details.
4. Older Vercel deployment URLs may still contain legacy credentials. Protect/delete obsolete deployments, or rotate the OpenAI project key after successful migration and revoke the old key; ensure the new key is only used in enforced deployments. Do the same for old email credentials if legacy contact access must be blocked. Review Firewall rules (Hobby supports one rate-limit rule; target /api/ with a path-prefix condition if available), usage notifications, and Redis free-tier quotas. Do not assume a request ceiling is a dollar ceiling; retain the OpenAI hard spending cap and notifications.

This feature is not enabled or live-tested until Redis and the enforcement flag are configured. No OpenAI administrative key is needed in the application.

## Authentication throttles

These optional server-side configuration variables have built-in defaults:

| Variable | Type | Default |
| --- | --- | --- |
| INVITATION_REDEMPTION_LIMIT | Config | 10 |
| INVITATION_REDEMPTION_WINDOW_SECONDS | Config | 900 |
| ADMIN_AUTH_FAILURE_LIMIT | Config | 5 |
| ADMIN_AUTH_WINDOW_SECONDS | Config | 900 |
| GLOBAL_INVITATION_FAILURE_LIMIT | Config | 200 |
| GLOBAL_INVITATION_FAILURE_WINDOW_SECONDS | Config | 3600 |

All redemption attempts count toward the per-network ceiling, including successful redemptions and refresh/resume. The global redemption-failure counter and administrator failure counter reserve slots atomically before authentication and release them for non-authentication failures or valid credentials, as applicable. In-flight requests temporarily occupy slots. These are fixed UTC windows, not sliding windows. Once a ceiling is reached, authentication is blocked until the next window, even for valid credentials. Existing authenticated interviews are not subject to redemption throttling until reauthentication is needed; their existing interview quotas remain enforced. Redis failures block redemption and administrator authentication rather than allowing an unlimited fallback. Counters contain only short-lived, keyed network fingerprints and aggregate counts, with TTLs of twice the relevant window. No raw network addresses, invitation codes, administrator codes or interview content are stored in these counters. Test in a nonproduction environment with low thresholds and fictional data before launch. These controls protect the invitation/administration endpoint, not every possible request to the hosting platform.

## Invitation lookup and export

On /admin.html, paste an original 64-character invitation code into Identify an invitation and select Find invitation. Web Crypto computes its full SHA-256 digest locally, highlights the corresponding registry row and clears the input. No lookup code is sent to the API, saved in browser storage, or added to the registry. The displayed fingerprint is the first 12 characters; matching uses the full digest. Refresh reloads registry state without submitting the original code.

Newly generated batches offer Download CSV and Copy CSV for secure note. The CSV includes invitation_code, fingerprint, and redemption_deadline_utc (ISO 8601 UTC, calculated by the registry when the invitation is issued). These exports contain live credentials and are unencrypted. Keep them in a secure vault such as a 1Password Secure Note; avoid ordinary spreadsheets that may alter numeric-looking codes, and remove unnecessary downloaded copies and clipboard contents. The original codes are only available in the current generated batch, not recoverable from Redis. Clearing the batch or locking/reloading the dashboard removes the in-page export data, not any copies already saved elsewhere. Existing invitations can be identified from their original codes but cannot be re-exported as a batch from the registry.

Verify by finding an existing code, checking that only its matching row is highlighted, then issuing a test batch and comparing CSV fingerprints and redemption deadlines to the registry. Test an unknown code, clearing the display, and locking the dashboard. Confirm no lookup request is sent over the network.
