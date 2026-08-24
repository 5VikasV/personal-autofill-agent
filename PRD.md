# PRD: Personal Autofill Agent

## 1. Product Overview

Personal Autofill Agent is a privacy-first browser extension that stores a user's structured personal information and lets them fill web forms with one click.

The system detects form fields, determines what each field represents, maps fields to the user's profile, and fills only information that is available and permitted.

The product should work first with Google Forms and be architected to support other websites later.

## 2. Problem

Users repeatedly enter the same information into forms:

- Name
- Age / date of birth
- Email
- Phone
- Address
- College
- Degree
- Work information
- Social links
- Other reusable profile information

Existing browser autofill is primarily designed for common browser fields such as addresses and passwords. It does not reliably understand arbitrary semantic questions in forms.

The goal is to provide a single action that understands the form and fills relevant known information while leaving unknown fields untouched.

## 3. Goals

### Primary goals

1. Store personal information in a structured profile.
2. Detect fields from a webpage.
3. Map detected fields to profile fields.
4. Fill matching fields with one click.
5. Leave unknown or unsupported fields empty.
6. Avoid hallucinating or inventing user data.
7. Require explicit user action before filling.
8. Protect sensitive information.
9. Learn user-approved mappings for future forms.

### Secondary goals

- Support Google Forms first.
- Support generic HTML forms where practical.
- Provide confidence scores for mappings.
- Allow users to review proposed mappings.
- Support local-first operation.
- Provide import/export of profile data.

### Non-goals for MVP

- Automatically submitting forms.
- Automatically filling highly sensitive fields without explicit approval.
- Replacing password managers.
- Building a general-purpose autonomous browser agent.
- Training a custom LLM.
- Supporting every website on day one.

## 4. Core User Flow

1. User installs browser extension.
2. User creates/imports their profile.
3. User opens a Google Form.
4. User clicks the extension's AutoFill action.
5. Extension scans visible form fields.
6. Field extraction identifies labels, types, options, and required state.
7. Deterministic matcher attempts to map fields.
8. Low-confidence fields are passed to the semantic/LLM matcher.
9. System produces proposed mappings.
10. User reviews mappings if necessary.
11. Approved fields are populated.
12. Unknown fields remain unchanged.
13. User can correct a mapping.
14. Corrected mappings are stored as reusable aliases.

## 5. Example

Profile:

```json
{
  "personal": {
    "full_name": "Vikas V",
    "first_name": "Vikas",
    "last_name": "V",
    "age": 20
  },
  "contact": {
    "email": "vikas@example.com",
    "phone": "+91XXXXXXXXXX"
  },
  "education": {
    "college": "New Horizon College of Engineering",
    "degree": "B.Tech",
    "branch": "Artificial Intelligence and Machine Learning"
  }
}
```

Form:

- Full Name
- Email Address
- Age
- College Name
- LinkedIn URL
- Father's Name

Result:

- Full Name -> filled
- Email Address -> filled
- Age -> filled
- College Name -> filled
- LinkedIn URL -> left empty
- Father's Name -> left empty

## 6. Architecture

```text
                    ┌───────────────────┐
                    │   Profile Store   │
                    │   Structured JSON │
                    └─────────┬─────────┘
                              │
                              ▼
┌───────────────┐     ┌───────────────────┐
│ Web Form      │ --> │ Browser Extension │
│ Google Forms  │     │                   │
└───────────────┘     │ DOM/Form Scanner  │
                      │        ↓          │
                      │ Field Normalizer  │
                      │        ↓          │
                      │ Rule Matcher      │
                      │        ↓          │
                      │ Semantic Matcher  │
                      │        ↓          │
                      │ Safety Validator  │
                      │        ↓          │
                      │ Form Filler       │
                      └─────────┬─────────┘
                                │
                                ▼
                         Filled Form
```

## 7. Key Components

### 7.1 Browser Extension

Recommended:

- TypeScript
- Chrome/Chromium Manifest V3
- Content scripts
- Extension popup
- Optional side panel

Responsibilities:

- Detect supported forms.
- Extract field information.
- Request mapping decisions.
- Fill fields.
- Display confidence and review UI.
- Never submit forms automatically.

### 7.2 Profile Service

MVP can use local extension storage.

Later architecture:

- FastAPI backend
- SQLite for development
- PostgreSQL for production
- Optional encrypted cloud sync

Example API:

```text
GET    /api/profile
PUT    /api/profile
POST   /api/match
POST   /api/mappings/learn
GET    /api/mappings
DELETE /api/mappings/:id
```

### 7.3 Profile Schema

Use stable semantic keys rather than relying on natural-language labels.

Example:

```json
{
  "personal": {
    "first_name": "...",
    "last_name": "...",
    "full_name": "...",
    "date_of_birth": "...",
    "age": null
  },
  "contact": {
    "email": "...",
    "phone": "..."
  },
  "address": {
    "street": "...",
    "city": "...",
    "state": "...",
    "country": "...",
    "postal_code": "..."
  },
  "education": {
    "college": "...",
    "degree": "...",
    "branch": "...",
    "graduation_year": null
  },
  "social": {
    "linkedin": null,
    "github": null,
    "portfolio": null
  }
}
```

## 8. Field Matching Strategy

The matching pipeline should be layered.

### Layer 1: Exact matching

Examples:

```text
email -> contact.email
phone -> contact.phone
full name -> personal.full_name
college -> education.college
```

### Layer 2: Alias matching

Example:

```text
mobile number -> contact.phone
contact number -> contact.phone
name of applicant -> personal.full_name
institution -> education.college
```

### Layer 3: Normalized token matching

Normalize:

- casing
- punctuation
- whitespace
- common abbreviations

### Layer 4: Semantic matching

Use embeddings or another semantic similarity mechanism.

### Layer 5: LLM fallback

Only ambiguous fields should reach the LLM.

The LLM must return a structured mapping, not a value generated from memory.

Example:

```json
{
  "field_text": "Name as it appears on official documents",
  "profile_key": "personal.full_name",
  "confidence": 0.94,
  "reason": "The field requests the user's legal/full name."
}
```

The LLM must never invent a missing profile value.

## 9. Confidence Policy

Suggested thresholds:

- >= 0.90: safe automatic mapping
- 0.70-0.89: ask user for confirmation
- < 0.70: leave unmapped

Thresholds should be configurable and tested against real forms.

## 10. Sensitive Data

Profile values should have metadata:

```json
{
  "passport_number": {
    "value": "...",
    "sensitivity": "high",
    "allow_autofill": false
  }
}
```

Sensitive fields should require explicit approval.

Potential sensitive categories:

- Government IDs
- Passport numbers
- Financial information
- Banking information
- Authentication secrets
- Highly private contact information

## 11. Learning System

When a user corrects:

```text
"Candidate's preferred contact address"
       ↓
address.full
```

the system should optionally store the mapping:

```json
{
  "label": "candidate's preferred contact address",
  "profile_key": "address.full"
}
```

Future forms can reuse this mapping.

Learning must store mappings, not personal values.

## 12. UX

Primary interaction:

```text
┌─────────────────────────────┐
│ Personal Autofill           │
│                             │
│ 12 fields detected          │
│ 9 fields matched            │
│ 2 need confirmation         │
│ 1 unavailable               │
│                             │
│      [ Auto Fill ]          │
└─────────────────────────────┘
```

After scanning:

```text
✓ Full Name       personal.full_name
✓ Email           contact.email
✓ Age             personal.age
? Contact Address address.full
○ LinkedIn        unavailable
```

Users must be able to:

- Accept
- Reject
- Change mapping
- Skip a field
- Save a mapping

## 13. Security Requirements

- Never expose profile data to third-party websites except when the user explicitly fills a field.
- Do not send the entire profile to an LLM for every request.
- Send only the minimum required field context to semantic services.
- Never log raw personal data.
- Avoid storing form contents unnecessarily.
- Encrypt sensitive local/cloud storage where appropriate.
- Never automatically submit a form.
- Require explicit user action to fill.

## 14. MVP Scope

### Phase 1

- Chrome extension
- Local JSON profile
- Google Forms support
- Field extraction
- Exact/alias matching
- One-click fill
- Unknown fields remain empty
- Basic review UI

### Phase 2

- Semantic matching
- LLM fallback
- Confidence scoring
- Mapping corrections
- Learned aliases

### Phase 3

- FastAPI backend
- Authentication
- Encrypted profile sync
- PostgreSQL
- Multi-device sync

### Phase 4

- Generic website support
- Advanced field types
- Side panel
- Form history
- Mapping analytics
- Additional browser support

## 15. Success Criteria

MVP is successful when:

1. A user can create a profile.
2. The extension detects fields in a Google Form.
3. Common fields are mapped correctly.
4. One click fills available information.
5. Missing information stays empty.
6. No values are hallucinated.
7. The user can correct incorrect mappings.
8. Corrected mappings can be reused.
9. Sensitive information is protected by default.
10. Forms are never submitted automatically.

## 16. Future Features

- Multiple profiles, e.g. personal/professional.
- Context-aware profiles.
- "Fill only required fields."
- "Fill only safe fields."
- Preview before filling.
- Form-specific mapping memory.
- Offline semantic model.
- Browser side panel.
- Mobile companion app.
- Encrypted cloud sync.
- Audit history showing what was filled and where.
