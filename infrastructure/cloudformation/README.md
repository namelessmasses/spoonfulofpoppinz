# AWS SES integration — CloudFormation deployment

This stack grants the production Vercel deployment permission to send the site's offline-discussion notification through the existing Amazon SES account. Hosting remains on Vercel. This is not a CloudFront migration.

**Status:** The stack reached `CREATE_COMPLETE` in `us-west-2` on December 1, 2026. The deployed role and policy were inspected, production variables configured, and the SES/OIDC backend committed. End-to-end email delivery was verified on December 1, 2026: a production contact-form submission was accepted by SES and received at the configured inbox.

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
| Identity configuration set | `ses-config-set-basic-default` |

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
   | `ConfigurationSetName` | Keep the default `ses-config-set-basic-default`; it is already associated with the verified sender identity. |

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

The role trust is limited to the production Vercel project. SES automatically associates the verified `spoonfulofpoppinz.com` identity with `ses-config-set-basic-default`; SES v2 authorizes both the sending identity and this configuration-set resource. The role's `ses:SendEmail` permission therefore names only those two resources and is constrained to the configured From address and recipient address. It does not grant access to other identities, configuration sets, SES administration, or other AWS services.

## Vercel production configuration

The application uses the Vercel OIDC credentials provider and AWS SES v2 SDK. These **Production-only** Vercel environment variables are configured:

| Variable | Value | Vercel type |
| --- | --- | --- |
| `AWS_ROLE_ARN` | `VercelSesRoleArn` stack output | Config |
| `AWS_REGION` | `us-west-2` | Config |
| `CONTACT_FROM_EMAIL` | `contact-request@spoonfulofpoppinz.com` (must match the CloudFormation parameter) | Config |
| `CONTACT_TO_EMAIL` | Same recipient entered as `ContactRecipientEmail` | Secret |

Do not create `AWS_ACCESS_KEY_ID` or `AWS_SECRET_ACCESS_KEY`. The production deployment uses short-lived credentials obtained through Vercel OIDC. The contact backend no longer calls Resend.

The IAM trust policy is production-only. Do not expect preview or development deployments to send via this role. Use a separate, deliberately scoped test role/stack if non-production email testing is required.

## Verification checklist

- [x] Stack status is `CREATE_COMPLETE`.
- [x] OIDC provider URL and client ID match the Vercel team issuer and audience.
- [x] Role trust subject is restricted to the intended production project.
- [x] IAM policy has only `ses:SendEmail` and the intended identity/from/recipient conditions.
- [x] Vercel Production environment variables match the stack outputs and parameters.
- [x] SES/OIDC application code is deployed to Vercel production (deployment READY).\n- [x] Confirm the contact function obtains temporary AWS credentials via OIDC (no long-lived AWS keys).
- [x] A test offline-discussion request is accepted and the message arrives at the intended inbox.
- [x] The email contains only the participant's optional name, reply address and optional note; no interview or testimonial content (verified against the implementation).
- [x] Redis spam quotas still apply on the successful production request; failure-closed behavior remains implemented (outage simulation not performed).
- [ ] SES sending metrics and any delivery/bounce notifications are reviewed.

## Operations and rollback

Manage the OIDC provider and role through this CloudFormation stack; do not edit the stack-owned resources manually. If SES delivery needs to be disabled, first revert the application contact endpoint to a non-sending state or the previous provider, then update/delete this stack. Deleting the stack removes the OIDC provider and IAM role; it does not delete the existing SES identity or affect Vercel hosting, OpenAI, Upstash, or the website's DNS.

The existing CloudFront distribution in this AWS account belongs to a separate API Gateway URL-shortener project. Do not change or reuse it for A Spoonful of Poppinz.
