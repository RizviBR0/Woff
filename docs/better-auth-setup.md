# Woff sign-in on Vercel

Better Auth handles guest sessions, email links, and Google sign-in. Supabase continues to enforce room, file, and billing permissions using the original user UUIDs. The migration copies identities into the private `woff_auth` schema and repoints Woff's foreign keys. Its transition code adopts an existing Supabase session when the browser still has that site's cookie.

Existing verified users can sign in by email and use **Connect Google** in **Account**. The Google account must use the same email address. Guest cookies from `woff.space` belong to that origin. To reclaim a room from the expired domain, use its recovery key at [Recover a room](https://woff-three.vercel.app/recover).

## Production settings

Add the following in [Woff’s Vercel environment settings](https://vercel.com/sabbir-hossain-rizvis-projects/woff/settings/environment-variables).

| Variable | Value |
| --- | --- |
| `BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL` | `https://woff-three.vercel.app` |
| `BETTER_AUTH_SECRET` | Generate at least 32 random bytes. Keep the value stable across deployments and mark it Sensitive. |
| `WOFF_AUTH_DATABASE_URL` | Supabase transaction-pooler connection string for the `woff_auth_app` database role. Set a generated password on that role and mark the URL Sensitive. Use the CA setting below to enable TLS and verify the pooler hostname. |
| `WOFF_AUTH_DATABASE_CA` | The PEM certificate from **Database → Settings → SSL configuration** in Supabase. With this setting, leave `sslmode` off the connection URL so the driver uses this CA. [Supabase TLS](https://supabase.com/docs/guides/platform/ssl-enforcement) |
| `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | Use the existing [Google web OAuth client](https://console.cloud.google.com/auth/clients). Mark the secret Sensitive. |
| `BREVO_SENDER_EMAIL` | The full email address verified under Senders in Brevo. [Sender setup](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email) |
| `BREVO_MCP_KEY` or `BREVO_API_KEY` | Use one Brevo key with permission to send transactional email. Save an MCP key as `BREVO_MCP_KEY` or a standard key as `BREVO_API_KEY`. Mark it Sensitive. [API key setup](https://help.brevo.com/hc/en-us/articles/40159485019794-Create-and-manage-your-API-keys) |

Register `https://woff-three.vercel.app/api/auth/callback/google` as an **Authorized redirect URI** for the Google web client. Woff requests the standard `openid`, `email`, and `profile` scopes. [Google setup](https://better-auth.com/docs/authentication/google)

Sign-in emails use the Brevo transactional API and link to Woff's Vercel domain. Brevo's free plan includes 300 sends per day. With a verified sender on a free email domain, Brevo temporarily uses its own transactional sending domain. Verify delivery from Vercel before cutover and request transactional activation from Brevo if the account requires it. [Free plan](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) · [Sender address rules](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders)

## Deployment verification

1. Apply the Better Auth migration to the Woff Supabase project and configure the restricted database role. Verify that imported user UUIDs and billing associations match the source records before promoting the app.
2. Stage the build and register `https://woff-three.vercel.app/api/auth` as a [Supabase custom OIDC issuer](https://supabase.com/docs/guides/auth/third-party/custom-oidc). Its discovery document lives under `/.well-known/openid-configuration` relative to the issuer and points to `/api/auth/jwks`. The [Management API](https://supabase.com/docs/reference/api/v1-create-project-tpa-integration) accepts `custom_jwks` from the staged deployment before the primary alias moves. Both deployments must use the same Better Auth database and secret.
3. Verify a guest room, cross-browser access, sign-in email delivery to a test inbox, and Google's callback. Confirm that an existing sender can sign in with their email, connect Google, and open the same rooms and billing account. Verify signed-out token requests return `401`.
4. After the legacy session transition, retire the `woff_auth_sync_legacy_user` trigger and the session adoption route code together with the old Supabase sign-up configuration.

The production database migration and OAuth test require hosted credentials. The local database and browser fixture exercise the same UUIDs, JWT claims, and row policies without connecting to production.
