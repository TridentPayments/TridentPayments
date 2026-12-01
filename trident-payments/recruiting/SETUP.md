# Trident recruiting backend activation

This branch keeps the existing Astro application design. The browser posts to a same-origin Vercel function, which validates the application and forwards it to a Google Apps Script web app with a server-only secret. Google Sheets stores applicant records and email alerts go to the recruiting inbox. No Google login or Google Form is shown to candidates.

## Google (account owner)
1. Open https://script.google.com/home and create a new project, named Trident Recruiting.
2. Paste the entire code from `recruiting/Code.gs` into Code.gs, save, select `setupRecruiting`, and Run. Approve Sheets, Mail and trigger permissions. It creates a private spreadsheet, headers, recruiting stages and the retry trigger. The execution log gives the private spreadsheet URL.
3. In Project Settings > Script properties, locate RECRUITING_SCRIPT_SECRET (generated during setup). Copy it privately into Vercel, never into GitHub or chat. ALERT_EMAIL defaults to info@trident-payments.com. Verify that inbox is reachable; keep sheet access restricted to authorized recruiting staff.
4. Deploy > New deployment > Web app. Execute as Me; Who has access: Anyone. If your Workspace blocks anonymous web apps, stop and use a different approved integration. Copy the /exec URL. The secret authenticates writes; GET never returns application records.

## Vercel
Project: tridentpayments, not trident-hq. In Settings > Environment Variables set:
- RECRUITING_SCRIPT_URL = the Google /exec URL (server only)
- RECRUITING_SCRIPT_SECRET = exact generated secret (server only, sensitive)
- PUBLIC_APPLICATION_ENDPOINT = /api/application (public, build time)

Set for Preview first. Redeploy the branch preview after setting the values. The form retains the not-connected notice unless the public endpoint is configured. Do not promote a preview until the tests below pass. Then configure Production variables, merge the tested PR, redeploy, and repeat smoke tests on www.tridentpayments.info. Do not share applicant PII or script secrets in GitHub issues.

## Launch acceptance checklist
- Preview renders without changing layout; no not-connected banner.
- Submit a clearly labeled synthetic applicant using the actual form. Verify a single sheet row, New applicant stage, server timestamp, consent, source, and email alert.
- Submit invalid data and missing consent; verify no row. Test failed upstream; confirm the browser retains answers and does not show success. Repeat request ID; verify no extra row. Test mobile Safari and Instagram in-app browser.
- Confirm the Vercel deployment actually exposes /api/application (POST returns JSON, GET 405). If framework routing does not include the function, adapt deployment config before merging.
- Verify alert retry trigger, private sheet sharing, retention/privacy policy, and an approved spam/rate-limit policy. The built-in cap is 100 applications/day and 3 per email/day; add Vercel firewall or CAPTCHA for sustained abuse.
- Delete test rows after verification. Production launch only after Google deployment, Vercel configuration, and real end-to-end testing. No live applicant data is used in tests.

## Daily recruiting
Review New applicant rows; assign an owner and contact within one business day. Progress through screening, interview, approval, onboarding and field training. Record next follow-up and screening score. Track applications, qualified candidates, interviews, approvals, active reps and first live merchant. Keep access least privilege. Set a retention/deletion schedule before collecting real data.
