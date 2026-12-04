# 18 — Image Upload Provider: BasePic

## Provider decision
BasePic is the initial provider adapter selected for implementation because its public developer documentation describes a free REST API with no API key or account required, direct image URL and share-page URL, and default retention until the uploader deletes the image. This is a conditional product dependency: re-check current terms, privacy, quotas and API behavior before each release.

Official references:
- API: https://basepic.com/developers
- Terms: https://basepic.com/terms
- Privacy: https://basepic.com/privacy
- About: https://basepic.com/about

## API behavior
The current API documentation describes POST `https://basepic.com/api/v1/images`. A raw image request body with its image MIME type supports up to 50 MB for the image API. The multipart form route has a lower 16 MB limit. Use raw-body upload for the 50 MB image path.

Expected response fields include:
- `id`: remote identifier.
- `page_url`: share page / short link.
- `image_url`: direct image URL.
- `download_url`: optional download URL.
- `delete_key`: secret used for remote deletion.

Do not send `expires_in_days`. BasePic says uploads do not expire by default unless an expiry is explicitly requested. The app must not promise permanent or 100-year availability; the provider can remove files under its terms or change service availability.

## Current quota and limits
The current developer page and current Terms page both state per-IP limits of 1,000 uploads or edits/hour, 10,000/day and 20 GB/day; uploads from a URL have a lower separate limit. Limits can change. Do not hard-code quota values; treat server responses as authoritative and re-check before release. The image REST API limit is 50 MB per raw-body image request (the multipart form path is limited to 16 MB), even though the general file-hosting service advertises larger files.

## Privacy disclosure
- No account or API key is required for anonymous API upload.
- BasePic states that it has no ads and no advertising trackers/cookies, but it does use its own visit statistics and Google Analytics (subject to its privacy policy).
- Uploads are not listed and are hidden from search engines, but anyone with the link can open them.
- Provider privacy policy describes collection of upload IP address, filename/type/size/time, delete key and photo camera metadata, plus visit statistics and server logs. The app itself must not claim that external hosting has zero data collection.
- The app must strip metadata locally before upload.
- Do not upload passwords, confidential screenshots or content the user has no right to share.

## App integration
- Upload only when the user clicks Upload.
- Send the flattened screenshot only.
- Perform HTTP request from the main process, not renderer.
- Use HTTPS and strict timeouts.
- Enforce max image payload 50 MB for the documented image API; reject larger files with a clear message. Do not silently downscale or re-encode; offer an explicit local compression/format choice if later implemented.
- Support cancel where the transport permits; report if a request is already committed.
- Show actual progress if content length is measurable; otherwise use indeterminate progress.
- Parse response with Zod; reject malformed responses.
- Store page URL, direct URL, remote ID, upload date, original filename, MIME, byte size and encrypted delete key.
- Store a small local thumbnail for upload history; do not duplicate full-resolution image by default.
- Delete action sends DELETE to the provider using remote ID and `X-Delete-Key`; never log the key.

## User experience
Each upload requires an explicit confirmation with the privacy notice. After saving a successful upload, copy the verified share-page URL to the Windows clipboard and read it back. The editor displays the selectable URL, the copy result, Copy Link, Open Link, Capture Another and Return to Editor. A failed clipboard write allows a copy-only retry. The upload history also offers the direct link and provider-supported deletion. Remote deletion depends on provider availability and the stored delete key.

## Provider abstraction
Implement an `ImageHostingProvider` interface so the provider can be replaced without changing editor code. Do not implement multiple user-selectable providers in v1. BasePic is the single configured provider unless a release gate fails; if it fails, disable upload with a clear reason until a compliant replacement is approved. Do not silently fall back to another host.

## Release gate
Before each public release verify: API availability, no-ad policy, no-account/no-key behavior, current quotas, 50 MB raw API limit, no-expiry default, deletion behavior, privacy disclosure, terms allowing this integration and no unexpected commercial-use restriction. Keep a dated verification record in `docs/28_RISKS_AND_OPEN_GATES.md`.

## Cancellation and response handling follow-up

Rejected POST and DELETE response bodies are released. If the provider has already returned a valid delete key and a later cancellation or local persistence failure occurs, the app attempts a bounded remote delete. A connection failure before a validated response can make the outcome unknown. Automatic POST replay remains disabled. [Performance audit](PERFORMANCE_DEEP_AUDIT.md)

The December 3, 2026 document review confirmed that BasePic documents raw image uploads up to 50 MB, separate page and image URLs, an authenticated delete operation and per-IP quotas. The product lets the provider apply its default retention policy. BasePic's terms allow removal and give no availability or retention guarantee. [BasePic API](https://basepic.com/developers) · [Terms](https://basepic.com/terms) · [Privacy policy](https://basepic.com/privacy)
