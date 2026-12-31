# Small Poles production checks

From the repository root run `python3 scripts/check-production.py`. It checks the home page, security headers, privacy deletion link and availability of temporary relay credentials. It never prints credentials. Add `--report` only to write one labelled diagnostic. HTTP 204 means the endpoint returned after awaiting its private Blob write. It does not prove the cleanup schedule ran.

For the release check, the home page, privacy link and relay each returned HTTP 200 and the synthetic diagnostic returned HTTP 204. Local tests cover opt-out, duplicate suppression, redaction, private storage, expiry, room handling, relay fallback and the email hook with mocked dependencies.

## Requires operator access

- Match production variable names to `.env.example`. Never copy secret values into a release report. Confirm the private Blob store and look for the labelled release check in the crash folder.
- Verify the last successful 03:00 UTC cleanup in Vercel. Check reports older than 90 days and stale room records after a run.
- Verify Supabase redirect URLs, user-specific save access, deletion RPC and the signed email hook. Exercise confirmation and password reset with a test account. Check that cloud saves survive a device change.
- Confirm random matchmaking on separate networks. Issuing relay credentials alone does not test a call.
