# A Spoonful of Poppinz

Independent, invitation-only AI interview assistant for friends and colleagues of Nathan Altman (Mary A. Poppins). Text-first; device dictation works in the text field. No automatic email submission.

## Deploy a private pilot

1. Import `namelessmasses/spoonfulofpoppinz` into Vercel. Use the **Other** framework preset, repository root, no build command and default output directory.
2. Add server-only environment variables in Vercel:
   - `OPENAI_API_KEY`: project-scoped key from Ngarimu LLC / spoonfulofpoppinz.
   - `SITE_CODE`: long, random invitation code (at least 20 characters).
   - `INTERVIEW_MODEL` (optional, default `gpt-6.2-astra`).
   - `SYNTHESIS_MODEL` (optional, default `gpt-6.2-astra`).
3. Deploy. Confirm the OpenAI project has access to both models; change model variables if necessary.
4. Test an interview using fictional data, including skipped questions, corrections, revision, failed requests and phone dictation. Review email accuracy and check browser network requests for absence of secrets.
5. Configure Vercel Firewall rate limits for /api/interview, project rate limits and billing alerts before distributing the invitation. Project budget alerts are not a hard spending cap. This MVP has only best-effort per-instance rate limiting and request size/output limits; do not open unrestricted public access.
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

The participant enters their own name, optional title or affiliation, and closing independently of the AI-generated email body. The app requires a name and affirmative review before enabling copy or mailto; this is self-attestation, not identity verification. Approval resets after refresh or editing. Browser autosave is tab- and origin-specific; it does not synchronize between devices or domains. Test by refreshing mid-interview, with an unsent answer, and on the review screen. Check that Clear interview removes the session, failed requests preserve unsent text, and the invitation code is not persisted. If refreshed during an AI request, the last completed step is restored and the request may need retrying.

## Optional private contact requests

The homepage includes an invitation-gated form for requesting an offline discussion. It sends only the participant's optional name, email and optional note to the operator; it does not include interview data, does not call OpenAI and does not save contact requests in browser sessionStorage or an application database. Contact requests are sent through Resend and retained by the email provider and receiving mailbox according to their policies.

Create a Resend account, verify a sending domain (a subdomain such as mail.spoonfulofpoppinz.com works), and create a sending-only API key scoped to that domain. Add the following server-side Vercel environment variables:

| Variable | Type | Purpose |
| --- | --- | --- |
| RESEND_API_KEY | Secret | Resend sending credential |
| CONTACT_TO_EMAIL | Secret | Operator's private receiving email |
| CONTACT_FROM_EMAIL | Config | Sender on verified Resend domain, e.g. A Spoonful of Poppinz <notifications@mail.spoonfulofpoppinz.com> |

Redeploy after configuration. The existing SITE_CODE protects the endpoint. It accepts only a fixed recipient and subject, validates inputs, limits request size and has a best-effort in-memory per-IP limit of 3 requests per hour (not a distributed quota). Do not expose secrets in frontend code, logs or Git. If mail credentials are absent, the form reports that requests are unavailable and suggests contacting the inviter. Test a request with fictional contact details before sharing. For responses, use a dedicated alias or mailbox if the operator wishes to keep their personal address private. The provider accepting an email is not proof that it reached the inbox.
