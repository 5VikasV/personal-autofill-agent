# Install and verify

## Load the extension

1. Run `npm run build` from the repository root.
2. Open `chrome://extensions`, enable **Developer mode**, then choose **Load unpacked**.
3. Select `extension/dist`.
4. Open a Google Form, open the extension, scan, review the proposed fields, and choose **Auto Fill Selected Fields**.

Google Forms is the supported target. Standard HTML forms are best-effort beta support. Refresh a page after loading or reloading the extension so the content script is available.

## Privacy and safety

- The first-run profile is empty. Enter only data you want to reuse.
- Profile data stays in Chrome extension storage. It is not sent while scanning.
- Only values explicitly selected in the review screen are sent to the page for filling.
- Forms are never submitted by the extension; existing field values are preserved.
- Sensitive labels (passwords, bank/credit-card, government ID, passport, Aadhaar, and secrets) are blocked.
- Semantic matching is disabled by default. If enabled, the extension asks permission for the configured endpoint and sends only ambiguous field labels plus allowed profile-key descriptions—never profile values.

## Release smoke test

- Verify text, paragraph, dropdown, radio, checkbox, date, and number questions in a Google Form.
- Verify an unknown question, a missing profile value, an existing answer, and a sensitive question remain untouched.
- Correct a mapping, choose to remember it, refresh/scan again, and confirm the local mapping is reused.
- Export a profile, clear it, import the export, and confirm the values return.
