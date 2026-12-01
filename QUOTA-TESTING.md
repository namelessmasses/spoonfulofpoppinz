# Quota exhaustion test branches

These are temporary Vercel Preview branches for testing hard campaign and per-invitation request ceilings. They are not production branches and must never be merged into `main`.

## Isolation and safety

- Each branch uses its own Upstash Redis registry and authentication-counter namespace, keyed by `VERCEL_GIT_COMMIT_REF`. The three test branches do not share invitation records or counters with one another, normal Preview/Development, or Production.
- The Production namespace remains `production`; ordinary Preview/Development remains `nonproduction`.
- Each Preview branch uses the existing Preview OpenAI and Upstash credentials. No AWS SES role is configured for Preview, and contact email delivery is not part of these tests.
- The test branches use the real OpenAI API. Use short, fictional prompts and stop as soon as the first expected 429 response is observed. Each successful upstream attempt consumes quota; a failed upstream request may also consume a reserved request.
- Generate invitations from the Preview admin dashboard for the matching branch. Never use a Production invitation code.
- Do not change the Production campaign limits or Production Redis data to run these tests.

## Branch matrix

| Branch | Campaign interview | Campaign editorial | Per-invitation interview | Per-stage editorial |
| --- | ---: | ---: | ---: | ---: |
| `quota-test-campaign-interview` | 3 | 100 | 45 | 5 |
| `quota-test-campaign-editorial` | 100 | 3 | 45 | 5 |
| `quota-test-invitation` | 100 | 100 | 3 | 2 |

The Preview environment variables are scoped to each exact Git branch. The admin dashboard displays the active per-invitation limits and campaign counters.

## Test A — campaign interview ceiling

1. Open the Preview deployment for `quota-test-campaign-interview`.
2. Sign in to its admin dashboard and issue one test invitation.
3. Open the interview in a fresh browser tab/session and redeem that Preview invitation.
4. Submit three short interview turns; each should complete.
5. Submit a fourth turn. Expect HTTP 429 and the campaign counter to remain at 3.
6. Confirm the existing letter/editorial workflow remains available and the Production dashboard is unchanged.

## Test B — campaign editorial ceiling

1. Open the Preview deployment for `quota-test-campaign-editorial`.
2. Issue and redeem one test invitation.
3. Generate three editorial-stage requests in total, using any mix of analysis, draft and verification. Each should complete.
4. Make a fourth editorial-stage request. Expect HTTP 429 and the campaign editorial counter to remain at 3.
5. Confirm interview requests remain available and Production counters are unchanged.

## Test C — per-invitation ceilings

1. Open the Preview deployment for `quota-test-invitation`.
2. Issue and redeem one test invitation.
3. Submit three interview turns. The fourth must be rejected with HTTP 429; the campaign counter should remain at 3.
4. For each editorial stage (analysis, draft and verification), make two requests. Each stage should accept two attempts independently.
5. The third request to the same stage must be rejected with HTTP 429. The other editorial stages should still be available until their own two-attempt limit is reached.
6. Confirm campaign counters remain below 100 and Production counters are unchanged.

## Expected behavior

- The server reserves a request before calling OpenAI. Therefore the counter increments for a request that passes authorization and quota checks, even if OpenAI subsequently fails.
- Once the relevant ceiling is reached, the registry rejects the request before any OpenAI call.
- The participant's existing browser-session content is not erased by a quota response.
- The admin dashboard shows campaign totals and per-invitation usage. Per-invitation limits are shown separately from campaign ceilings.

## Cleanup

After testing, these branches and their Preview-only environment-variable overrides can be deleted. Their Redis keys expire after 90 days of inactivity. Do not merge these test branches into `main`; they contain deliberately reduced quota limits and test-only Redis namespace handling.
