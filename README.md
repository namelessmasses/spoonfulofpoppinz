# A Spoonful of Poppinz

A private, invitation-only, text-first AI interview experience for friends and colleagues who want to contribute their own personal or professional experiences to a testimonial supporting Poppinz's candidacy for Board Member & CEO of Burning Man Project.

Participants talk with an AI interviewer, review an evidence-based draft, edit it, sign it using their **preferred name** (including a playa or chosen name), and decide whether to send it themselves. The site does not send testimonials automatically. Device keyboard dictation is supported; a dedicated voice interview is not implemented.

## Current deployment

- **Production site:** https://www.spoonfulofpoppinz.com
- **Hosting and functions:** Vercel Hobby, connected to this GitHub repository.
- **Source:** `namelessmasses/spoonfulofpoppinz`, production branch `main`.
- **Build:** Static HTML/CSS/JavaScript plus native Vercel Node.js functions. The AWS SES and Vercel OIDC SDK dependencies are declared in `package.json`; there is no application build step. See `vercel.json`.
- **AI:** OpenAI Responses API, called directly from `api/interview.mjs`. The current Vercel model settings are `gpt-6.2-sol` for both interview and synthesis.
- **Invitation registry and quotas:** Upstash Redis via the Vercel integration.
- **Email:** The offline-discussion backend now uses Amazon SES via Vercel OIDC. Production end-to-end delivery has been verified: a submitted contact request arrived at the configured recipient inbox.
- **Hosting decision:** Keep the application on Vercel for now. CloudFront/S3/Lambda was considered but is not the current deployment plan. The existing CloudFront distribution in the AWS account is for a separate API Gateway URL-shortener and must not be repurposed for this application.

## Deploy and configure Vercel

Vercel automatically deploys pushes to the connected production branch. The project is configured as a static Node project with npm dependency installation, no application build command and the repository root as the output directory. The interview function has a 60-second Vercel maximum duration; its upstream OpenAI request timeout is 55 seconds.

Set server-side environment variables in the Vercel project. Never expose secrets in browser code or `NEXT_PUBLIC_*` variables.

### Required production variables

| Variable | Type | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | Secret | Project-scoped OpenAI API key |
| `INTERVIEW_MODEL` | Config | Currently `gpt-6.2-sol` |
| `SYNTHESIS_MODEL` | Config | Currently `gpt-6.2-sol` |
| `INVITATIONS_REQUIRED` | Config | Currently `true`; enforces individual invitations |
| `INVITATIONS_KV_REST_API_URL` | Config/Integration | Upstash Redis REST endpoint |
| `INVITATIONS_KV_REST_API_TOKEN` | Secret/Integration | Upstash write-capable REST token; do not use the read-only token |
| `INVITATION_ADMIN_CODE` | Secret | Random administrator password, at least 32 characters |
| `CAMPAIGN_INTERVIEW_LIMIT` | Config | Currently `750` cumulative interview requests |
| `CAMPAIGN_EDITORIAL_LIMIT` | Config | Currently `250` cumulative editorial-stage requests |

The Upstash integration was installed with the custom prefix `INVITATIONS_KV`. The application intentionally reads only `INVITATIONS_KV_REST_API_URL` and `INVITATIONS_KV_REST_API_TOKEN`; it does not use the integration's general URL, read-only token, or legacy KV/Upstash variable names.

### Optional model reasoning overrides

The code defaults to `medium` reasoning for the interview and `high` for analysis, composition and verification. Optional server-side configuration variables are:

| Variable | Code default |
| --- | --- |
| `INTERVIEW_REASONING_EFFORT` | `medium` |
| `ANALYSIS_REASONING_EFFORT` | `high` |
| `COMPOSITION_REASONING_EFFORT` | `high` |
| `VERIFICATION_REASONING_EFFORT` | `high` |

Accepted values are `low`, `medium`, `high`, `xhigh`, and `max`, subject to model support. Invalid values fall back to the stage default. Higher reasoning can increase latency and billed tokens.

### Authentication throttles

The following overrides are optional; the defaults are embedded in `lib/invitations.mjs`.

| Variable | Default | Meaning |
| --- | ---: | --- |
| `INVITATION_REDEMPTION_LIMIT` | 10 | Redemption attempts per network fingerprint per fixed window |
| `INVITATION_REDEMPTION_WINDOW_SECONDS` | 900 | 15-minute redemption window |
| `ADMIN_AUTH_FAILURE_LIMIT` | 5 | Failed administrator logins per network fingerprint |
| `ADMIN_AUTH_WINDOW_SECONDS` | 900 | 15-minute administrator window |
| `GLOBAL_INVITATION_FAILURE_LIMIT` | 200 | Failed redemption attempts across the environment |
| `GLOBAL_INVITATION_FAILURE_WINDOW_SECONDS` | 3600 | One-hour global window |

These are fixed UTC windows, not sliding windows. Every redemption attempt consumes the per-network allowance, including successful attempts and refresh/resume. The global failure counter is released for successful authentication. Administrator failures are counted; successful administrator authentication releases its reservation. Redis failures block redemption and administrator authentication (fail closed). Counters use keyed, short-lived network fingerprints and expire automatically; raw IP addresses, codes and interview content are not written to these counters.

### Legacy migration variables

- `SITE_CODE` remains in the Vercel project only as a migration fallback if `INVITATIONS_REQUIRED` is ever set to anything other than `true`. It is not accepted by the current production deployment while the flag is `true`.
- Do not turn off `INVITATIONS_REQUIRED`. Once old deployments and the fallback have been safely retired, remove `SITE_CODE`, the fallback branch in `lib/invitations.mjs`, and the feature flag. This cleanup has not yet been done.

Redeploy after changing environment variables.

## Invitation operations

The administrator dashboard is at https://www.spoonfulofpoppinz.com/admin.html. It uses the `INVITATION_ADMIN_CODE` password field and supports:

- Generate 1–25 single-use invitations with a 1–30 day redemption deadline (default 14 days).
- Bind a redeemed invitation to one browser-session identifier for 48 hours.
- Pause/resume new invitation issuance and redemption. Existing redeemed sessions can continue within their remaining limits.
- Revoke an invitation, immediately blocking further AI requests from that session.
- View campaign and per-invitation usage counters.
- Identify an invitation by pasting its original code. Web Crypto computes the SHA-256 fingerprint locally; the code is not sent to the server.
- Export a newly generated batch as CSV or copy the CSV for a 1Password Secure Note.

Each invitation permits up to 45 interview requests and up to five attempts at each editorial stage (analysis, draft, verification). Attempts are reserved before calling OpenAI and count even if the upstream request fails. Campaign ceilings are separate: 750 interview requests and 250 editorial-stage requests by current configuration. These are request counts, not dollar estimates; retain the OpenAI project spending limit and notifications as the financial backstop.

The registry stores only invitation hashes, hashed random browser-session bindings, expiry/redemption/revocation state, pause state and usage counts. It does not store participant names, contact details, interview transcripts or letters. The registry has a 200-record cap; expired records are pruned during later registry activity after the expiry/session deadline plus seven days. The Redis key expires after 90 days of inactivity.

**Invitation codes are credentials.** The CSV is unencrypted and includes live codes. Save it in a secure vault such as 1Password; avoid leaving plaintext downloads or clipboard copies. Redis stores only hashes, so existing raw codes cannot be recovered from the registry.

## Browser session and privacy behavior

The interview transcript, unsent answer, letter, signature fields and revision request are saved in browser `sessionStorage`, not in an application interview database. Refreshing the same tab restores the work, but the participant must re-enter the invitation code to resume AI requests. Closing the tab normally loses the session; some browsers may restore closed tabs. Starting again requires a new invitation. A sticky reminder appears during the interview and testimonial review. The invitation code itself is never saved.

OpenAI requests use the Responses API with `store:false`. The application does not automatically submit or email testimonials. Participants must review the content, enter their preferred name, affirm that the letter reflects their views, and copy it or open their own email application. Standard provider/infrastructure processing and retention policies may still apply; do not promise that information sent to a provider is never retained.

The homepage's privacy statement says the application does not maintain a permanent interview database, does not implement visitor analytics, and does not automatically share participant stories with organizers or the selection committee. OpenAI/Vercel organization data-sharing and logging controls are separate account settings and should be rechecked periodically.

## Offline discussion contact form

The homepage has a public optional **Request an offline discussion** form. It does not require an invitation or a real/legal name. A reply email address is required; name and message are optional. The form does not attach interview or testimonial content and does not call OpenAI.

The form uses separate Redis spam controls: up to three requests per pseudonymous network fingerprint per UTC hour and twenty requests per UTC day. The fingerprint is keyed and rotating; raw network addresses, contact messages, names and email addresses are not stored in Redis. The email provider and receiving mailbox will retain the submitted contact details according to their policies.

**Current implementation status:** `api/contact.mjs` uses the SES v2 SDK with temporary credentials from the Vercel OIDC provider. It requires `AWS_ROLE_ARN`, `AWS_REGION`, `CONTACT_FROM_EMAIL`, `CONTACT_TO_EMAIL` and the existing Redis credentials. The endpoint only sends in production. No permanent AWS access keys or Resend credentials are needed. The sender and recipient are fixed by configuration and restricted by IAM. End-to-end delivery was verified on December 1, 2026: the contact form submission was accepted by SES and received at the configured inbox.

## AWS SES through Vercel OIDC

The chosen approach is to keep hosting and application functions on Vercel and use the existing SES account for private contact email. No CloudFront migration is planned.

AWS inspection confirmed:

- AWS account: `732160176752`.
- SES region: `us-west-2`.
- Verified SES domain identity: `spoonfulofpoppinz.com`; sending is enabled, DKIM signing is successful, and custom MAIL FROM `mail.spoonfulofpoppinz.com` is successful. The identity is associated with configuration set `ses-config-set-basic-default`.
- SES production sending is enabled, with a 50,000-message daily quota and 14 messages/second at the time of inspection.
- Selected sender: `contact-request@spoonfulofpoppinz.com`.
- Vercel project OIDC token generation is enabled in Team issuer mode for the `ngarimu-llc` team.

CloudFormation template: [`infrastructure/cloudformation/spoonfulofpoppinz-vercel-ses.yaml`](infrastructure/cloudformation/spoonfulofpoppinz-vercel-ses.yaml).

Deployed stack: `spoonfulofpoppinz-vercel-ses` in `us-west-2`. It creates the team-specific Vercel OIDC provider and a production-only IAM role named `spoonfulofpoppinz-vercel-ses-production`. The role is restricted to the `spoonfulofpoppinz` production deployment, the verified `spoonfulofpoppinz.com` SES identity and its associated `ses-config-set-basic-default` configuration set, the configured sender and the operator's recipient address. The stack has reached `CREATE_COMPLETE`; the deployed IAM trust and SES permission policies were inspected.

The stack parameters are:
- `ContactFromAddress`: defaults to `contact-request@spoonfulofpoppinz.com`.
- `ContactRecipientEmail`: operator's private receiving address; marked `NoEcho` in CloudFormation.

Deploy with the `CAPABILITY_NAMED_IAM` capability. After stack creation, use its `VercelSesRoleArn` output and configure the production Vercel variables `AWS_ROLE_ARN`, `AWS_REGION=us-west-2`, `CONTACT_FROM_EMAIL` and `CONTACT_TO_EMAIL`. The four variables have been configured in production. The production deployment containing the SES/OIDC implementation is READY. A real form submission confirmed the OIDC credential exchange, SES acceptance and receipt at the configured inbox. See [the CloudFormation deployment guide](infrastructure/cloudformation/README.md).

Do not create long-lived AWS access keys for this integration. The deployed stack and sender/recipient restrictions have been reviewed; verify email delivery before launch.

## Verification status

Tested manually against the production site:

- Administrator authentication and Redis connectivity.
- Legacy shared invitation rejected while `INVITATIONS_REQUIRED=true`.
- Individual invitation redemption; same-tab refresh recovery and reauthentication.
- Second independent browser rejected for an already redeemed code.
- Interview and editorial usage counters.
- Pause/resume of new invitations while existing interviews continue.
- Invitation revocation blocks subsequent AI requests.
- Invitation fingerprint lookup and CSV export to a 1Password Secure Note.
- Sticky session reminder visible during interview scrolling.

Still to verify:
- [x] Offline discussion email delivery through SES/OIDC (accepted by SES and received at the configured inbox).
- Hard campaign/invitation quota exhaustion.
- Mobile usability and final visual review.
- Final removal of the legacy `SITE_CODE` fallback and obsolete Vercel deployments.
- Repository cleanup and YubiKey commit signing/rebase.

## Repository notes

- `index.html`: participant-facing site, interview, testimonial review, privacy disclosure and offline contact form.
- `admin.html`: invitation administration UI.
- `api/interview.mjs`: OpenAI Responses API orchestration and interview/editorial prompts.
- `api/invitations.mjs`: administrator actions and invitation redemption endpoint.
- `api/contact.mjs`: offline discussion email endpoint (SES v2 via Vercel OIDC).
- `lib/invitations.mjs`: Redis registry, invitation validation, quotas and authentication throttles.
- `infrastructure/cloudformation/`: AWS infrastructure templates and deployment instructions.
- `vercel.json`: Vercel routing/build configuration and function timeout.

Use fictional data when testing. Never put API keys, invitation codes, AWS credentials, contact addresses or participant stories in GitHub issues, logs or commits.
