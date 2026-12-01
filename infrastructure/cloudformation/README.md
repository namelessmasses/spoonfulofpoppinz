# AWS SES integration — CloudFormation deployment

This stack grants the production Vercel deployment permission to send the site's offline-discussion notification through the existing Amazon SES account. Hosting remains on Vercel. This is not a CloudFront migration.

**Status:** The template has passed AWS CloudFormation `ValidateTemplate` in `us-west-2`; it has not been deployed. Do not treat SES delivery as operational until the stack is created, the Vercel function is migrated from Resend to SES/OIDC, and an end-to-end email test succeeds.

## Confirmed account configuration

| Item | Value |
| --- | --- |
| AWS account | `732160176752` |
| Region | `us-west-2` |
| Existing SES identity | `spoonfulofpoppinz.com` |
| Identity verification | Successful |
| DKIM signing | Enabled; status successful |
| SES production sending | Enabled |
| Daily quota at inspection | 50,000 |
| Maximum send rate at inspection | 14 messages/second |
| Proposed sender | `contact-request@spoonfulofpoppinz.com` |

The existing verified domain identity is sufficient for the proposed sender. SES reports DKIM signing as enabled and successful, and the custom MAIL FROM domain mail.spoonfulofpoppinz.com is successful. No new SES domain identity or DKIM setup is required.

## Prerequisite: Vercel OIDC

The Vercel project has OIDC token generation enabled in Team issuer mode.

Expected claims for the production deployment:

| Claim | Expected value |
| --- | --- |
| Issuer | `https://oidc.vercel.com/ngarimu-llc` |
| Audience | `https://vercel.com/ngarimu-llc` |
| Subject | `owner:ngarimu-llc:project:spoonfulofpoppinz:environment:production` |

The IAM trust policy in the template matches the exact production subject. Preview and development deployments are intentionally not trusted by this role.

## Deploy the stack

1. Open the [CloudFormation console in us-west-2](https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks/create).
2. Choose **Create stack → With new resources (standard)**.
3. Upload `spoonfulofpoppinz-vercel-ses.yaml` from this directory.
4. Set the stack name to `spoonfulofpoppinz-vercel-ses`.
5. Enter the parameters:

   | Parameter | Value |
   | --- | --- |
   | `ContactFromAddress` | Keep the default `contact-request@spoonfulofpoppinz.com`, unless a different sender under the verified `spoonfulofpoppinz.com` identity is intended. |
   | `ContactRecipientEmail` | The operator's private receiving address. Enter it directly in the AWS console; do not commit it to Git or paste it into chat. |

   `ContactRecipientEmail` is marked `NoEcho`, but it is still a CloudFormation stack parameter. Limit access to stack details and IAM permissions to trusted administrators.
6. On Configure stack options, keep the project tags and other defaults unless there is a specific account policy to apply.
7. On Review, acknowledge the IAM resource creation capability **CAPABILITY_NAMED_IAM**.
8. Review the resources and policies, then create the stack.
9. Wait for `CREATE_COMPLETE`. If it fails, inspect Stack events and stop; do not create IAM resources manually alongside a partially created stack.
10. Open the stack's **Outputs** tab and copy `VercelSesRoleArn`.

## Resources created

| Resource | Name |
| --- | --- |
| CloudFormation stack | `spoonfulofpoppinz-vercel-ses` |
| IAM OIDC provider tag | `spoonfulofpoppinz-vercel-oidc` |
| IAM role | `spoonfulofpoppinz-vercel-ses-production` |
| Inline IAM policy | `spoonfulofpoppinz-ses-contact-send` |

Resources are tagged with `Project=spoonfulofpoppinz` and `ManagedBy=CloudFormation`.

The role trust is limited to the production Vercel project. Its SES permission is limited to `ses:SendEmail`, the `spoonfulofpoppinz.com` identity, the configured From address, and the configured recipient address. It does not grant general SES administration or access to other AWS services.

## Vercel configuration after the application code is migrated

The SES backend change is not yet implemented. Once the application uses the Vercel OIDC credentials provider and AWS SDK for SES, configure these **Production-only** Vercel environment variables:

| Variable | Value | Vercel type |
| --- | --- | --- |
| `AWS_ROLE_ARN` | `VercelSesRoleArn` stack output | Config |
| `AWS_REGION` | `us-west-2` | Config |
| `CONTACT_FROM_EMAIL` | `contact-request@spoonfulofpoppinz.com` (must match the CloudFormation parameter) | Config |
| `CONTACT_TO_EMAIL` | Same recipient entered as `ContactRecipientEmail` | Secret |

Do not create `AWS_ACCESS_KEY_ID` or `AWS_SECRET_ACCESS_KEY`. The intended integration uses short-lived credentials obtained through Vercel OIDC. Do not remove or replace the existing Resend code/variables until the SES implementation has been deployed and verified. The current `api/contact.mjs` still calls Resend.

The IAM trust policy is production-only. Do not expect preview or development deployments to send via this role. Use a separate, deliberately scoped test role/stack if non-production email testing is required.

## Verification checklist

- [ ] Stack status is `CREATE_COMPLETE`.
- [ ] OIDC provider URL and client ID match the Vercel team issuer and audience.
- [ ] Role trust subject is restricted to the intended production project.
- [ ] IAM policy has only `ses:SendEmail` and the intended identity/from/recipient conditions.
- [ ] Vercel Production environment variables match the stack outputs and parameters.
- [ ] The contact function obtains temporary AWS credentials via OIDC (no long-lived AWS keys).
- [ ] A test offline-discussion request is accepted and the message arrives at the intended inbox.
- [ ] The email contains only the participant's optional name, reply address and optional note; no interview or testimonial content.
- [ ] Redis spam quotas still apply and fail closed if Redis is unavailable.
- [ ] SES sending metrics and any delivery/bounce notifications are reviewed.

## Operations and rollback

Manage the OIDC provider and role through this CloudFormation stack; do not edit the stack-owned resources manually. If SES delivery needs to be disabled, first revert the application contact endpoint to a non-sending state or the previous provider, then update/delete this stack. Deleting the stack removes the OIDC provider and IAM role; it does not delete the existing SES identity or affect Vercel hosting, OpenAI, Upstash, or the website's DNS.

The existing CloudFront distribution in this AWS account belongs to a separate API Gateway URL-shortener project. Do not change or reuse it for A Spoonful of Poppinz.
