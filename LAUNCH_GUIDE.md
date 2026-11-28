# Voxa Production Readiness

Voxa uses FastAPI for authentication and API access. Firebase Realtime Database
is the production data store; web and mobile clients must continue to use the
API. The Firebase client SDK is not enabled, and `database.rules.json` remains
deny-all.

## Current migration status

With `FIREBASE_USER_STORE_ENABLED=true`, the API routes use Firebase for:

- Account registration/login, password changes, profiles, follows and rewards.
- Question submission, inbox status, blocking and moderation.
- Answers, feed cards, comments, likes/reactions, bookmarks, polls, pins and
  secret-answer unlocks.
- Creator analytics/export and the admin overview, user, moderation, approval
  and deletion routes.

The Firebase Admin SDK is server-only and bypasses RTDB rules. API ownership
checks and field allowlists are therefore mandatory. Production settings reject
an unset Firebase store or a missing service-account secret. Startup creates
only the reserved `@voxa_admin` account from `ADMIN_INITIAL_PASSWORD`; it does
not seed demo users. Changing that environment variable does not reset an
existing account password.

## Emulator verification

Use Java 21+ and the Firebase CLI. From the repository root in PowerShell:

```powershell
$env:PYTHONPATH = "$PWD\backend"
$env:FIREBASE_DATABASE_EMULATOR_HOST = "127.0.0.1:9000"
$env:FIREBASE_EMULATOR_REQUIRED = "1"
firebase emulators:exec --project demo-voxa-platform --only database "python -m pytest backend/tests/test_firebase_emulator_rules.py backend/tests/test_firebase_user_store_emulator.py -q"
```

The tests refuse non-local emulator hosts and check both denied direct-client
access and API journeys. Never point these tests at the live Firebase project.

## Deployment configuration

The Render Blueprint provisions the FastAPI service without a SQL database. Set
the `FIREBASE_SERVICE_ACCOUNT_JSON` secret in the Render dashboard before
deployment. Keep it out of source control, browser/mobile bundles, and
`.env.example`. The Blueprint also generates `SECRET_KEY` and
`ADMIN_INITIAL_PASSWORD`; store the generated initial admin password securely.

Create an R2 bucket and a bucket-scoped API token with object read/write access.
Configure public access through an R2 custom domain, then provide the account ID,
access key, secret, bucket name, and public base URL as the `R2_*` Render
environment values. Configure the bucket's CORS policy for the deployed web
origin so browsers can play uploaded media. The code uploads through the
server-side S3-compatible API; credentials never go to web or mobile clients.
R2's current free allowance is documented at
[Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/).

For Vercel, configure `NEXT_PUBLIC_API_URL` to the deployed API's
`/api/v1` endpoint. Set `CORS_ORIGINS` to the exact production web origins.
Configure the equivalent `EXPO_PUBLIC_API_URL` for native builds. Do not deploy
or switch user traffic until the following production gates are resolved:

1. **Media verification:** the R2 upload adapter is implemented, but the
   production bucket, public domain, CORS, credentials and playback must be
   configured and tested in staging. Local development continues to use
   `backend/uploads`.
2. **Multi-instance behavior:** anonymous rate limiting and live SSE events are
   process-local. Configure and test shared production implementations before
   scaling beyond one backend instance.
3. **Scale and recovery:** Firebase feed, admin, and profile paths currently
   read collections for filtering/hydration. Add bounded queries/pagination,
   load-test expected traffic, and establish backups and restore drills.
4. **Operations:** test secret rotation, account recovery, abuse/moderation
   response, error monitoring, quota alerts, and a rollback procedure in an
   isolated staging deployment.
5. **Release validation:** run the backend suite, emulator journeys, web
   production build, and platform-specific mobile checks against staging. Verify
   signup through feed/profile, moderation, uploads, logout/login, and admin
   provisioning before inviting real users.

These are launch gates, not optional post-launch polish. No production Firebase
credentials or live writes are included in this repository.
