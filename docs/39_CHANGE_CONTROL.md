# 39 — Change Control and Decision Governance

## Principle
This handoff records the agreed product requirements and assistant-selected engineering defaults. Do not silently alter a non-negotiable user requirement while implementing a technical solution.

## Requirement classes
- **User-confirmed:** directly agreed during planning (e.g., Electron foundation, free/open-source, GPL-3.0-only, RTL/LTR parity, screenshot workflow and exclusions).
- **Assistant-selected default:** selected to complete the engineering design where the user delegated the decision (e.g., 30-day history retention default, technology packages, default hotkeys).
- **Release gate:** must be proven or rechecked before release (e.g., Win+V interception, BasePic terms, native addon compatibility).

## Change request format
Every material change records:
- ID and date.
- Requirement affected.
- Reason and evidence.
- User-visible impact.
- Security/privacy impact.
- Migration/compatibility impact.
- Tests and acceptance criteria updated.
- Approval status.

## No silent scope creep
Do not add cloud sync, OCR, automatic blur, file/folder clipboard management, accounts, telemetry or monetization features. Multi-display screenshot selection is approved under U-045. New suggestions must be recorded separately and remain out of v1 until approved.

## Documentation synchronization
When a requirement changes, update all affected documents, config defaults, contracts, schema, locale strings, tests and acceptance criteria in the same pull request. Do not leave contradictory copies of the same rule.
