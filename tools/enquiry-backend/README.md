# Bella Casa Co enquiry delivery — staging only

**Do not merge this draft until the deployed endpoint is configured and the integration checks below pass.** The empty ENDPOINT in assets/js/lead-delivery.js intentionally fails closed.

## Why this change

Both existing quizzes post to FormSubmit. A controlled test received a 503 and no email was received. The existing thank-you page unconditionally fires GA4 generate_lead on every visit and can overcount conversions.

## Proposed flow

The same five-step website quiz sends validated details and optional photos to a Google Apps Script web app. The backend records lead details in a dedicated private spreadsheet before requesting a fixed-recipient email alert. An explicit stored:true receipt is required before displaying success and firing conversion events. A retry with unchanged details has the same receipt. Photos are optional email attachments, not stored in the sheet; if an alert fails, the spreadsheet retains contact details and the customer can text photos.

- Keep the existing GA4 property and generate_lead event name. quiz_submit_attempt and quiz_submit_error are diagnostic events only.
- Only generate_lead after confirmed save; never on a direct visit or reload. Keep the existing Meta HOT/WARM Lead vs LATER LaterLead behaviour.
- Client-side confirmation is not a security boundary for a determined actor spoofing analytics. The private sheet is the authoritative record for received leads.
- Formula-like input is stored as literal text in the sheet. File types, size, allowed fields, and project answers are validated. The honeypot and coarse burst rate limit are basic anti-spam controls, not a full CAPTCHA/WAF.
- No customer records, credentials, spreadsheet IDs, or mail tokens belong in this public repository.

## Setup (business account, not personal)

1. Create a private Google spreadsheet (restricted sharing) for website enquiries.
2. Create a Google Apps Script project under the business account. Copy Code.gs, and add private Script Properties LEADS_SHEET_ID and LEADS_EMAIL (the business inbox).
3. Run initialiseLeadSheet and review the exact permissions requested. This script needs spreadsheet access and email sending; it requests no Gmail inbox-reading or Drive file-management permissions. The spreadsheet ID is only in Script Properties.
4. Deploy the script as a web app executing as the deploying business account, accessible to anonymous website visitors. Only the POST handler writes records; the GET endpoint exposes no lead data. Never make the spreadsheet public. If the account's policy does not permit anonymous web apps, select a managed form service instead.
5. Confirm a genuine anonymous request can read the JSON acknowledgement over CORS from the Bella Casa website origin. Apps Script deployment and browser redirects must be verified; a mocked response is not proof of a working live endpoint.
6. Configure ENDPOINT in assets/js/lead-delivery.js with the verified HTTPS /exec URL. Do not publish until validated. Review the revised privacy notice against actual provider use.
7. Run an explicitly labelled TEST - Bella Casa Co tracking check enquiry. Verify the sheet contains exactly one row, the inbox receives the email, photos work, and the user's existing SMS/lead alert automations are not broken. In QA mode the precisely labelled test does not fire generate_lead or Meta Lead. Also test actual conversion events in a controlled debug environment without polluting live marketing optimisation.
8. Verify both contact and advertising landing pages on mobile and desktop, backend unavailable/retry behaviour, and direct/reloaded thank-you visits. Only then merge to main and verify the published site again.

## Tests

Run node tools/enquiry-backend/tests/unit.cjs with Node 18+ (mocked client and Apps Script services).
These tests cover saved receipt versus HTTP failure, unchanged retry IDs, duplicate conversion suppression, labelled QA exclusion, server persistence before email, fixed alert destination, formula injection, email failure and rejected invalid input. A live browser integration test was not performed in the staging environment because a Chromium executable was unavailable. The production deployment, cross-origin response, notification delivery, and third-party alert workflow remain outstanding.
