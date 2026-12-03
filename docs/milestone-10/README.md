# Milestone 10: web application

Status: built and tested (4 Dec 2026). All user flows pass automated browser tests. Payments, mock interviews and admin pages belong to milestones 11 to 13.

The web app is in [apps/web](../../apps/web): Next.js 16 (App Router) with React 19, using the milestone 3 design system and the self-hosted brand fonts.

## Pages

| Page | What it does |
| --- | --- |
| `/` | Marketing page, ported from the milestone 3 prototype: hero with the overlay example, how it works, privacy, pricing in rupees, FAQ |
| `/signup`, `/verify-email`, `/signin`, `/forgot-password`, `/reset-password` | Accounts. Email confirmation needs a button press, because email security scanners open links automatically and would otherwise use up the one-time token |
| `/desktop/authorize` | Approves a sign-in started by the desktop app (milestone 6). It shows the device and account, then hands a one-time code back to the app through the `interviewly://` link |
| `/app` | Dashboard: setup checklist (resume, job description, desktop app signed in, first session) and recent sessions |
| `/app/resumes` | Add a resume or job description by uploading a PDF, Word or text file, or by pasting text. Shows reading status; delete |
| `/app/sessions`, `/app/sessions/[id]` | History, and the transcript of one session with its suggested answers |
| `/app/settings` | Name, answer style, the candidate's own instructions, transcript retention, signed-in computers (sign out one), delete account |
| `/download`, `/terms`, `/privacy` | Placeholders: installers arrive with the beta (milestone 17); legal text is with the lawyer |

## How it is put together

- **Tokens never reach browser JavaScript.** The web server calls the API on the user's behalf and keeps the tokens in httpOnly, SameSite=Lax cookies. Forms are server actions, which Next.js protects against cross-site posts by checking the Origin header.
- **Token refresh in `proxy.ts`:** it refreshes the access token shortly before it expires (rotating the refresh token) and sends signed-out visitors of `/app` and `/desktop` to sign in, then back to the page they asked for. The `next` destination only accepts same-site paths.
- **Security headers on every page:** Content Security Policy with `frame-ancestors 'none'` and `form-action 'self'`, nosniff, a strict referrer policy, and a permissions policy that turns off camera and microphone.
- **Rate limits per person, not per web server.** The web server forwards the visitor's address in `X-Forwarded-For`, taking the entry the load balancer added, not one the client could forge. The API believes forwarded addresses only from `TRUST_PROXY` (loopback and private networks by default); before, it trusted every proxy.

## API changes made for the web app

- **`POST /v1/documents/upload`:** one file, up to 5 MB.
  - The type is decided from the file's first bytes, not its name.
  - PDF and Word files are parsed in a separate process with 256 MB of memory and a 15-second limit, so a hostile file cannot crash or stall the API.
  - PDFs over 20 pages are refused, and scanned PDFs get a clear message.
  - Original files are not stored, only the extracted text, encrypted.
- **Transcripts include answers:** `GET /v1/sessions/:id/transcript` now also returns the stored answers.
- **Development switches:** the development mailer can write messages to a file (`DEV_MAIL_DIR`) for browser tests. `THROTTLE_DISABLED=1` turns rate limits off for browser tests, where all traffic comes from one address; it is refused in production.

## Results

| Check | Result |
| --- | --- |
| Browser tests (`npm run test:e2e -w @interviewly/web`), production build, Chrome | 9 of 9 pass |
| API tests | 81 of 81 pass (adds upload tests: PDF, Word, text, renamed binary, blank and broken PDFs, oversize) |
| Desktop tests | 15 of 15 pass |
| Type checks, web, API and desktop | Clean |

The browser tests cover:
- the landing page
- sign-up with email confirmation
- sign-in and sign-out, with return to the page asked for
- sign-up and sign-in mistakes
- pasting a job description and uploading a PDF resume, both read, then deleting one
- desktop approval: the code is exchanged with the PKCE verifier, the device appears, and it can be signed out
- a live session run over the real-time API, then its transcript and suggested answer viewed in history
- another user getting 404 on that session
- settings saved
- password reset: the new password works and the old one does not
- account deletion with confirmation
- security headers, and cookies that page scripts cannot read

CI now builds the web app and runs the browser tests with the Chrome preinstalled on GitHub's runners.

## Choices made

- **No separate onboarding wizard.** The dashboard checklist is the onboarding: it links each missing step and ticks it off from real data (a ready resume and job description, a signed-in device, a first session). This is fewer screens than the prototype's three-step wizard, with the same outcome.
- **Content Security Policy allows inline scripts.** Next.js's bootstrap scripts need this unless nonces are added. Nonce-based CSP is on the milestone 16 hardening list.
- **No "Continue with Google" button.** The prototype showed one, but Google sign-in is not in the MVP scope, so it was left out rather than shown and disabled.

## Open items

| Item | Waiting on |
| --- | --- |
| Terms of use and privacy policy text | Lawyer review (milestone 16) |
| Download page with installers | Signed builds (milestone 17) |
| Hours left, plans and billing on the dashboard | Payments (milestone 11) |
