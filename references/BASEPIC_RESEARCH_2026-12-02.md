# BasePic Provider Research Snapshot — 2026-12-02

## Current official sources
- Developers/API: https://basepic.com/developers
- Terms: https://basepic.com/terms (last updated 2026-10-28 at time checked)
- Privacy: https://basepic.com/privacy (last updated 2026-11-30 at time checked)
- About: https://basepic.com/about

## Confirmed fit
- Free plan.
- No account or API key required for anonymous REST API upload.
- About page states no ads; privacy page states no advertising cookies or advertising trackers.
- API returns `page_url` (share/short page link), `image_url` (direct image link), and `delete_key` for deletion.
- Raw image request body supports up to 50 MB through `POST https://basepic.com/api/v1/images`; multipart form upload is limited to 16 MB.
- No `expires_in_days` parameter means the image stays until deleted or removed under the Terms.
- The provider states files are not listed and pages are hidden from search engines, but anyone with the link can open them.
- Terms say the service is free and provided as-is and do not guarantee availability or that files will never be lost.
- Current developer and terms pages state per-IP limits of 1,000 uploads/edits per hour, 10,000 per day and 20 GB per day. These limits can change.

## Privacy considerations
The privacy policy describes upload IP, filename/type/size/time, delete key and photo camera metadata, plus its own visit statistics, Google Analytics and server logs. It states no advertising cookies or advertising trackers are used, but analytics are still collected. GPS location is removed before a photo goes online; TAKWED should strip all image metadata locally before upload as an additional safeguard. The app must not claim that BasePic collects no data.

## Product decision
BasePic is the initial single provider adapter. The application uploads only on explicit user action and never sends an expiry parameter. A release gate must re-check the live API, Terms, Privacy and limits. If the provider no longer meets requirements, disable upload pending a replacement decision; do not silently switch hosts.
