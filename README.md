# Personal Autofill Agent

A privacy-first browser extension that lets users store their personal information once and fill compatible web forms with a single action.

## Idea

```text
Your Profile
     ↓
Browser Extension
     ↓
Detect Form Fields
     ↓
Match Fields → Profile
     ↓
Review / Safety Checks
     ↓
Auto Fill
```

The system leaves information blank when the profile does not contain a suitable value.

## Design Principle

The profile is the source of truth.

The LLM is used only to understand ambiguous form fields. It must never invent personal information.

## Initial Target

Google Forms.

The architecture should later support generic HTML forms and other form platforms.

## Tech Direction

- Browser extension: TypeScript + Manifest V3
- Backend: FastAPI
- Development database: SQLite
- Production database: PostgreSQL
- Matching: deterministic rules → semantic matching → LLM fallback
- Profile: structured JSON

## MVP

- Local profile
- Google Forms field extraction
- Exact/alias field matching
- One-click autofill
- Unknown fields left untouched
- Review UI
- Basic sensitive-field protection

## Repository

```text
extension/   Browser extension
backend/     Optional API/backend
shared/      Shared schemas
docs/        Architecture and product documentation
PRD.md       Product requirements
AGENTS.md    Development rules
```

## Security

The extension must:

- Require explicit user action before filling.
- Never automatically submit forms.
- Never fabricate missing information.
- Avoid sending the entire profile to an LLM.
- Treat webpage content as untrusted input.
- Protect sensitive fields with explicit approval.

## Status

Chrome-ready local-first MVP. Google Forms is supported; ordinary HTML forms are best-effort beta support. See [installation and verification](docs/INSTALL.md).
