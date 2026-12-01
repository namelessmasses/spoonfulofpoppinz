# A Spoonful of Poppinz
## Privacy, transparency & technical walkthrough

**Public transparency and technical walkthrough · December 1, 2026**  
Architecture: Vercel + Upstash Redis + OpenAI Responses API + AWS SES.  
Source baseline: [`ff01fc5`](https://github.com/namelessmasses/spoonfulofpoppinz/commit/ff01fc52f37166e507a01ffd19ddcab54e15397a), reported READY as a production deployment by Vercel. The participant has separately confirmed the landing-page reset-button fix. Do not reuse this guide unchanged after an AWS migration.

This is an evidence-based walkthrough, not an independent security audit, a legal compliance certification or a promise of absolute anonymity. This repository edition is suitable for sharing. The separate private operator guide contains the internal follow-up checklist and detailed administrative findings.

## 1. The short explanation

I've designed the site to collect as little information as possible. No account or legal name is required. There's no interview database or administrator dashboard for reading people's stories. The interview and draft are saved temporarily in your browser tab. The relevant conversation travels through the application server to OpenAI for processing, so I cannot honestly say it never leaves your device.

The application does not set or require cookies, implement advertising or add visitor analytics. I have disabled optional model-training data sharing and AI conversation logging in the previously reviewed provider settings, and the code requests `store:false` on every OpenAI call. Provider infrastructure and safety-related retention policies may still apply.

Invitation hashes and anonymous-looking but pseudonymous usage records are kept to prevent code reuse and manage the costs I'm personally covering. The contact form is separate: if you choose to send a note, the details are emailed to me. Your interview is not attached. Nothing automatically sends your testimonial. You decide what to share and whether to send the finished letter.

I'm happy to show the code and settings. Your stories belong to you.

## 2. Data flow and retention

### Interview and editorial processing

```mermaid
flowchart TD
    B["Participant's browser"] <-->|"Temporary tab-local storage"| S["sessionStorage<br/>Transcript, draft, signature fields"]
    B -->|"HTTPS: submitted conversation and access credentials"| V["Vercel application function"]
    V <-->|"Hashed identifiers, authorization and counters"| R[("Upstash Redis<br/>No interview archive")]
    V -->|"Conversation and editorial context; store: false"| O["OpenAI Responses API"]
    O -->|"AI-generated response"| V
    V -->|"HTTPS: response"| B
```

The registry receives access-control metadata, not the conversation. OpenAI processes submitted content under its applicable data policies.

### Optional private contact request

```mermaid
flowchart TD
    C["Participant's contact form"] -->|"HTTPS: voluntarily supplied contact details and note"| F["Vercel contact function"]
    F <-->|"Pseudonymous abuse-prevention counters"| R[("Upstash Redis")]
    F <-->|"OIDC exchange for temporary credentials"| T["AWS STS"]
    F -->|"Authorized email request"| E["Amazon SES"]
    E -->|"Contact email"| I["Operator's private inbox"]
    E -.->|"Applicable delivery-failure metadata"| N["Email event notifications"]
```

The contact form is independent of the interview. Interview content is not attached, and the contact request does not call OpenAI.

### Participant-controlled testimonial delivery

```mermaid
flowchart TD
    D["Draft in browser tab"] --> P["Participant edits, signs and reviews"]
    P --> Q{"Choose what to do"}
    Q -->|"Copy"| C["Clipboard"]
    Q -->|"Open email"| M["Participant's email application"]
    Q -->|"Do not share"| X["Keep or clear local draft"]
    C -->|"Participant chooses where to paste"| M
    M -->|"Only if participant sends"| R["Chosen recipient"]
```

The site does not automatically send testimonials. Once copied or sent, additional copies are outside the application's local deletion controls.

| Data | Location and lifecycle |
|---|---|
| Transcript, draft, unsent text, revision request and signature fields | Temporary tab-local browser `sessionStorage`; refresh preserves it. Tab closure usually clears it, but browser restore may preserve it. Manual reset removes the old application session records. |
| Submitted interview and editorial material | Processed transiently by Vercel and OpenAI. Earlier conversation turns are re-sent to provide context. Editorial calls can include the evidence brief, prior draft and revision instructions. No application interview database. OpenAI retention caveats apply. |
| Signature | Composed locally from participant-supplied fields. Signature fields are not included as separate fields in the AI request; if the person names themselves in a response or revises a draft to include a name, that submitted content can reach OpenAI. |
| Raw invitation code | Sent in a request header for authentication and held in browser JavaScript memory while active. Not saved in application sessionStorage or in the registry. The issuing operator may retain it in 1Password or an invitation message. Browser tooling/extensions may have their own access. |
| Random browser session token | Generated in the browser; stored in tab-local sessionStorage, sent in a request header. Only its hash is stored by the registry. It is not a device fingerprint. |
| Invitation registry | SHA-256 hashes, hashed session bindings, expiry, redemption/revocation status, pause state and request counts. Redeemed session lifetime: 48 hours. Record pruning occurs during later registry activity more than seven days after the later deadline; entire registry key expires after 90 days of inactivity. These are application rules, not guarantees about provider backups. |
| Network information | The function receives a Vercel-provided network-address header. Interview throttling temporarily keeps an IP-derived key in a process-local memory map. Redis rate-limit keys use rotating keyed hashes, not raw IPs. Infrastructure providers may retain request metadata. |
| Rate-limit records | Authentication counter TTL is twice its configured window (default 30 minutes per-network, two hours global); contact counters have two-hour and 48-hour TTLs. No contact message or transcript is written to these records. |
| Contact form | Optional name, required reply email and optional note processed by Vercel and emailed via SES. Reply-To is the submitted address. The receiving mailbox and email providers have separate retention. SES failure-related event publishing is enabled. |
| Operational logs | Application interview handler does not deliberately log transcript content. Contact delivery errors log stage, error classification, request ID and a best-effort redacted provider error message. Provider metadata and policies are separate. |
| Sent testimonial | The user approves and copies or opens an email draft; sending occurs outside the site. Clipboard, mail client, sent mail and recipient copies are outside our deletion controls. |

### What is request metadata?

Request metadata describes a request and its handling rather than the story or letter submitted in its body. Infrastructure providers may collect this information for security, abuse prevention, diagnostics, reliability and billing.

| Metadata | Illustrative example |
|---|---|
| Source IP address | Public internet address associated with a connection |
| Request timestamp | Date and time a request was received |
| HTTP method and endpoint | `POST /api/interview` |
| Response status | `200 OK` or `429 Too Many Requests` |
| User agent | Browser version and operating system |
| Approximate geographic location | Country, region or city inferred from an IP address |
| Network information | Internet service provider or network operator |
| Processing duration | Time taken to complete a request |
| Request and response sizes | Number of bytes transferred |
| Request identifier | Identifier assigned for diagnostics |
| AI resource usage | Model, input/output token counts and processing time |
| Infrastructure information | Processing region, deployment version and function invoked |

Examples by provider:

| Provider | Potential operational metadata |
|---|---|
| Vercel | Request paths, timestamps, network information, user agents, processing region, response status, execution duration and deployment identifiers |
| OpenAI | API project identifier, model usage, token counts, request identifiers and safety-related information |
| Upstash | Database operation statistics, connection information, request counts and execution metrics |
| Amazon SES (optional contact form only) | Email message identifiers, sender and recipient addresses, delivery status, timestamps and failure information |

These are illustrative categories, not a verified inventory of fields actually retained by each provider or a guarantee about their retention periods. See [Vercel runtime logs](https://vercel.com/docs/logs/runtime), [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data) and [Amazon SES event contents](https://docs.aws.amazon.com/ses/latest/dg/event-publishing-retrieving-sns-contents.html).

**Metadata is not necessarily anonymous.** IP addresses, timestamps and request patterns can potentially be correlated to identify a person or infer activity. Request headers can also contain sensitive credentials, and URLs may contain sensitive information. Never expose unredacted request headers or network traces during a screen share.

The application does not use operational metadata for advertising, behavioral profiling or visitor tracking. Network-derived information is used for abuse prevention. Provider safety-related retention is a separate issue: OpenAI's standard abuse-monitoring logs may include actual prompts and responses, not just metadata.

## 3. Community FAQ

**Do you use cookies?** No application cookies, including tracking or advertising cookies. We use `sessionStorage` instead. Vercel may issue functional security cookies on protected URLs. Inspect the custom-domain site in a clean browser to confirm what is actually set there.

**Can you, Poppinz or the organizers read my interview?** There is no stored interview archive or admin interface for reading it. The current code does not send your interview to any organizer. As infrastructure operator, I do control the application and could change it in the future; I cannot honestly claim technical impossibility of operator access. OpenAI and Vercel process submitted content, and their policies apply.

**Is OpenAI training on my stories?** API data is not used for model training by default. Optional data sharing was explicitly disabled in the organization's previously inspected settings. Reconfirm the project and organization controls before presenting.

**Does OpenAI retain conversations?** The application sends `store:false`, and optional API conversation logging was disabled in prior screenshots. OpenAI standard abuse-monitoring retention may still include prompts and responses, generally up to 30 days subject to exceptions. Model/feature-specific prompt caching may also apply. Formal Zero Data Retention or Modified Abuse Monitoring approval has not been established. See the current official data controls documentation.

**Is this end-to-end encrypted?** Traffic uses HTTPS. The application server and OpenAI must process readable content; this is not end-to-end encryption against the service operators. The browser's session storage is not an encrypted vault.

**Do I need my real name?** No. There is no account, legal-name check or identity verification. A chosen name or playa name is welcome. You decide what identifying information to share in your answers or letter.

**Can my code be linked to me?** Yes, potentially. The application registry has no name field, but an inviter may know who received a code. Anyone with the original code can compute its hash and match the registry entry. Pseudonymous is the accurate description; anonymous is not.

**Do you track my IP or device?** The application receives a network address for abuse prevention; Redis stores rotating keyed network fingerprints. A process-local throttle also uses network-address keys transiently. There is no advertising, browser/device fingerprinting for tracking, or visitor analytics implemented by our code. Provider logs may contain network metadata.

**What's in Redis?** Only access-control and cost-control metadata: invitation hashes, browser-session binding hashes, expiration, pause/revocation state and counters. There are no stories, names, emails or testimonial fields in the application registry. Provider backups and logging settings must be checked separately.

**What if I refresh?** The interview, draft and unsent answers are restored in the same tab; enter the invitation again to continue making AI requests.

**What if I close my tab?** Your browser normally clears tab-local session storage, but session restoration can preserve it. Use the explicit reset button on a shared device. Starting a new interview normally needs another invitation.

**Does reset delete all copies?** It deletes the old application records in the tab and reloads the landing page, creating a new random binding. It does not delete historical provider logs, revoke the old invitation, reset its counters, or erase copies already in email or clipboard. The code remains bound to its original session until expiry/revocation.

**Can the AI access my files, accounts or other ChatGPT conversations?** The app has no such integrations. It sends the text and editorial context you submit. Device keyboard dictation is separate: your operating system/keyboard may process your speech under its own privacy settings. There is no site microphone recorder in the current version.

**What if the AI gets something wrong?** It has a three-stage editorial process: analyze evidence and voice, compose a professionally refined letter in the participant's style, then check factual and voice fidelity. This reduces errors but does not guarantee them away. Review, edit or reject the result. Your signature is supplied by you.

**Does anything get emailed automatically?** No testimonial is automatically submitted or copied to the organizer. The site can copy the approved letter or populate a draft in your email application. You choose whether to send it. The optional contact form is different: it sends the details you explicitly consent to share to the operator.

**Can I contact you without an invitation or disclosing my usual email?** Yes. The contact form is public and requires a reply email, not a legal name. A separate email account or alias is welcome. That helps keep your usual identity private but is not guaranteed anonymity. Contact requests are sent to the operator's inbox and can be retained there; failure notifications may contain email metadata.

**What about backups and the end of the project?** The application has data-expiration rules, but provider backups, operator-held invite notes, email retention, and infrastructure shutdown need separate review. Do not claim full decommissioning or historical erasure before those steps have occurred.

## 4. Prepare the screen share (5 minutes)

Use a separate clean browser profile or a new private window. Do not share your full desktop. Share a specific window, disable notifications and clipboard previews, close unrelated tabs, and hide the password-manager extension. Prepare a fictional interview and a sacrificial invitation; never expose a real participant's story or unredeemed credential. Pause sharing while typing any secret or navigating a screen that reveals personal information. Revoke the demo invitation after the session.

Prepare only the tabs you need: public site, pinned GitHub files, Vercel project settings, OpenAI Data Controls, Upstash dashboard (only if the view is safe), AWS SES and CloudFormation. Prefer cropped/redacted screenshots or a synthetic registry example to displaying real database records. Do not reveal raw request headers in the Network inspector: they contain the invitation and session tokens. Do not display/export a full HAR file. Do not reveal administrator login, invitation CSV, secret environment values, OIDC tokens, raw Redis tokens, IAM policy recipient condition or CloudFormation masked recipient. The recipient is in the deployed IAM policy; `NoEcho` does not hide it from all authorized AWS administrators.

## 5. Guided screen-sharing walkthrough (20–30 minutes)

### Stop 1 — The website and cookies (3 minutes)

Open [the public site](https://www.spoonfulofpoppinz.com). Point out consent, the privacy section, invitation-only access and optional contact form. In Edge or Chrome on Windows, press F12 or Ctrl+Shift+I, open Application > Storage > Cookies and choose the custom-domain origin. Check both initial page load and subsequent actions. In Network, verify whether responses set cookies (inspect headers privately; show only a redacted result). Check Local Storage and Session Storage. If a host security cookie exists, explain its purpose; do not dismiss it or claim a completely cookie-free infrastructure. Repeat in a clean profile if necessary. This live cookie inspection has not been independently performed during preparation of this guide.

### Stop 2 — Browser storage and deletion (5 minutes)

Use the sacrificial invitation with screen sharing paused. Inspect Application > Session Storage. The random session-binding key may exist on the landing page before interview commencement; the interview autosave record appears after starting. Use a fictional answer such as: “For this demo, imagine a made-up art project where our friend helped organize a team.” Show that local session storage contains the fictional material, not the raw invite code. Refresh; show transcript restoration and code re-entry prompt (pause while re-entering). Create a fictional draft, edit it and enter a fictional chosen name. Show signature approval and copy/open-mail buttons. Do not send the letter to the real destination. Clear the session; verify the old transcript/draft key is removed and old binding replaced. The landing page can create a fresh random binding automatically. Optionally demonstrate rejection of the already redeemed demo code in a separate clean session, without sharing credentials. Revoke the demo code afterward.

### Stop 3 — The actual code (5 minutes)

Show the pinned source baseline. The following links point to the specific production commit, not a mutable branch.

| Privacy commitment | Evidence to show |
|---|---|
| Random browser session binding and redemption | [`index.html`, lines 88–92](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/index.html#L88-L92) |
| Temporary storage, restoration and reset | [`index.html`, lines 107–120](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/index.html#L107-L120), [lines 135–136](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/index.html#L135-L136) |
| Transcript transmission and three editorial calls | [`index.html`, lines 125–130](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/index.html#L125-L130) |
| OpenAI response storage disabled; direct API; no-store response | [`api/interview.mjs`, lines 12–55](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/api/interview.mjs#L12-L55) |
| Participant controls signature and email | [`index.html`, lines 118–120](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/index.html#L118-L120), [lines 133–134](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/index.html#L133-L134) |
| Registry data shape and cleanup | [`lib/invitations.mjs`, lines 5–35](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/lib/invitations.mjs#L5-L35) |
| Binding, expiry, revocation and quotas | [`lib/invitations.mjs`, lines 37–73](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/lib/invitations.mjs#L37-L73) |
| Hash-only registry calls; secure random invitations | [`lib/invitations.mjs`, lines 77–93](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/lib/invitations.mjs#L77-L93) |
| Rotating network rate-limit fingerprints | [`lib/invitations.mjs`, lines 142–159](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/lib/invitations.mjs#L142-L159), [`api/contact.mjs`, lines 16–29](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/api/contact.mjs#L16-L29) |
| Admin password and allowed actions (no content retrieval action) | [`api/invitations.mjs`, lines 14–38](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/api/invitations.mjs#L14-L38) |
| Contact email processing and consent; no interview attachment | [`api/contact.mjs`, lines 49–88](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/api/contact.mjs#L49-L88) |
| SES least-privilege role template | [`infrastructure/cloudformation/spoonfulofpoppinz-vercel-ses.yaml`, lines 40–77](https://github.com/namelessmasses/spoonfulofpoppinz/blob/ff01fc52f37166e507a01ffd19ddcab54e15397a/infrastructure/cloudformation/spoonfulofpoppinz-vercel-ses.yaml#L40-L77) |

Key demonstration: `store:false` is on line 35 of `api/interview.mjs`; `authorize(request,'consume',mode)` occurs before the direct OpenAI request. The registry receives hashes and operation details, not the conversation. Show code, not secret values. Point out that the entire conversation context is re-sent when needed; do not imply that only the newest answer travels to OpenAI.

### Stop 4 — Vercel hosting (4 minutes)

In the Vercel dashboard, the operator can demonstrate:

- Team data preferences: verify the optional model-improvement opt-out.
- Project analytics and Speed Insights settings: confirm whether visitor analytics or performance tracking is enabled.
- Log drains and runtime logs: explain operational metadata and inspect a synthetic request only. A runtime-log retention window is not a guarantee about every provider log.
- Deployment protection: explain the difference between hosting-provider security controls and the application's invitation gate. Protected deployments may use functional security cookies.
- Deployment history: identify the production source version and compare it with the pinned code references.

Use redacted screenshots or carefully selected views. Never display secret values, authentication headers, live participant records or unrelated projects. Previously inspected privacy settings should be reconfirmed before a live demonstration.

### Stop 5 — OpenAI (4 minutes)

Open [organization Data Controls](https://platform.openai.com/settings/organization/data-controls). Show Sharing: model feedback, evaluation/fine-tuning, and inputs/outputs all disabled in earlier screenshots. Reconfirm. Show the applicable project settings under [Projects](https://platform.openai.com/settings/organization/projects) and Data retention / API logging controls. Do not navigate to request traces, usage details with personal context, API Keys or raw logs during screen sharing. Demonstrate `store:false` in the source as an independent safeguard. Explain that OpenAI's abuse-monitoring and feature-specific retention are distinct. Do not claim ZDR or that model data is never retained. If asked, show [OpenAI's official data controls documentation](https://developers.openai.com/api/docs/guides/your-data).

### Stop 6 — Upstash (3 minutes)

Open [Upstash Console](https://console.upstash.com/) privately and select the dedicated database. Prefer the example below or a pre-redacted screenshot rather than a live data browser. Never display actual hashes, expiration/usage data for real individuals, raw tokens, backup contents or full REST credentials. Review Backups and provider data retention settings before stating what happens to historical records. This inspection did not verify the backup/logging configuration. Do not change or restore anything in the walkthrough.

Synthetic illustration (not a real database export):

```json
{
  "inv": {
    "DEMO_INVITATION_HASH": {
      "expiry": 1796200000,
      "binding": "DEMO_SESSION_HASH",
      "sessionExpiry": 1796300000,
      "interview": 3,
      "analyze": 1,
      "draft": 1,
      "verify": 1
    }
  },
  "paused": false,
  "interview": 3,
  "editorial": 3
}
```

These illustrative field names follow the Lua implementation, but the identifiers and timestamps are fictional. Explain that the dashboard can identify a known code by computing a hash in the admin's browser; it does not reveal the interview. Counter records and expiration are visible to the operator. The code stores the whole registry under one Redis key with a 90-day renewed TTL, not individual per-invitation TTLs. Review Upstash backups separately ([backup documentation](https://upstash.com/docs/redis/features/backup)).

### Stop 7 — AWS private contact delivery (4 minutes)

In Amazon SES, show that the application's sending domain is verified. In CloudFormation, show the reviewed template and explain how the application uses short-lived AWS credentials and a restricted sending role for the optional contact form. Do not expose the actual recipient address or live IAM policy values.

Email delivery and failure-related notifications may include operational email metadata and headers. Their retention and distribution are separate from the interview. See [AWS documentation on SNS event contents](https://docs.aws.amazon.com/ses/latest/dg/event-publishing-retrieving-sns-contents.html).

Demonstrate the contact form only with a fictional note and an email address you control, and pause screen sharing before opening the receiving inbox. No invitation is needed. The form sends a separate email, so deleting a browser interview session does not delete that email. A dedicated alias or separate reply address can help keep one's usual identity private, but cannot guarantee anonymity.

## 6. What the evidence supports — and what it doesn't

| Safe claim | Overstatement to avoid |
|---|---|
| No application interview database or admin interview retrieval interface | Nobody can ever read your interview, including service operators |
| No cookies or visitor analytics implemented by the application | No cookie, network metadata or provider log can ever exist |
| API training opt-out verified previously; `store:false` verified in code | OpenAI never retains or sees any submitted data |
| Application registry contains pseudonymous control records | Completely anonymous/unlinkable participation |
| Same-tab session recovery and explicit local reset | Closing a tab always destroys every copy; reset erases provider history |
| HTTPS and scoped IAM permissions | End-to-end encryption against the application/AI provider |
| Participant-controlled letter delivery | No email provider or recipient can retain a sent letter |
| No deliberately logged interview content in inspected handlers | All historical and future provider logs are guaranteed free of content |
| Source code and live configuration provide evidence of current design | Source inspection proves the service can never be changed or compromised |

## 7. Evidence and limitations

This walkthrough is a dated description of the current design, not a certification of security or privacy. Before presenting it live, reconfirm provider data-sharing, logging, retention, backup and deployment settings. A clean-browser cookie audit is still outstanding. Do not promise formal OpenAI Zero Data Retention, complete anonymity or historical deletion from every provider copy.

Use fictional data for demonstrations and protect all credentials, private contact addresses and real participant records. Revalidate these claims after any infrastructure or application change. The full internal operator follow-up checklist is maintained separately.

## 8. Official references and evidence status

- [Production source baseline](https://github.com/namelessmasses/spoonfulofpoppinz/tree/ff01fc52f37166e507a01ffd19ddcab54e15397a); production deployment history was inspected in the Vercel dashboard. Source files inspected, Vercel reports this commit READY, user confirmed the reset visibility change. The custom-domain alias was not independently resolved to its exact immutable deployment in this inspection.
- [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data): current provider documentation checked; prior screenshots establish the earlier configuration, not a fresh verification of the private account settings.
- [Vercel Runtime Logs](https://vercel.com/docs/logs/runtime), [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication), [Deployment Protection](https://vercel.com/docs/deployment-protection): current provider documentation checked. Vercel project metadata and drains checked through the integration; the complete live cookie audit remains pending.
- [Upstash backups](https://upstash.com/docs/redis/features/backup): provider documentation checked, not the project's actual backup settings.
- [Amazon SES event publishing contents](https://docs.aws.amazon.com/ses/latest/dg/event-publishing-retrieving-sns-contents.html): documentation checked. Live SES identity, email event configuration, IAM restrictions and CloudFormation stack status inspected through AWS. Actual delivery previously verified by the operator.

**Final principle:** describe what the design does, show the evidence, acknowledge what depends on other providers, and leave the decision to participate with the individual.
