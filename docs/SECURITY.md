# Security notes

## Email codes (password reset and verifying an email)
- A code is 6 digits from a cryptographically secure source, stored only as a bcrypt hash.
- It expires after 10 minutes, works once, and is burned after 5 wrong tries. Asking for a new code replaces the old one.
- At most 3 codes an hour per email address, and 10 requests per 15 minutes per IP.
- The request endpoint answers the same whether or not the email has an account, so it can't be used to discover who is registered.
- Resetting with a code also cancels any saved recovery code.
- Email needs SMTP settings in `apps/api/.env` (see `.env.example`). Without them, outside production, codes are printed in the server console; in production nothing is sent and the API says email isn't set up. Never commit `.env`.
- The Android app runs without a server, so it has no email codes. It uses the PIN, fingerprint and the saved recovery code.

## Other protections
- Passwords: bcrypt (cost 12). Sessions: signed cookie, `httpOnly`, `secure` in production.
- App lock: a PIN hashed with PBKDF2 (150,000 rounds) plus the phone's own fingerprint prompt. It protects against someone picking up an unlocked device; it is not encryption.
- The eye icon hides amounts; showing them again asks for the fingerprint or PIN when an app lock is set.
