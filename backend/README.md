# Personal Autofill Agent - FastAPI Backend Gateway

Privacy-first backend gateway service that processes semantic form matching requests from the Personal Autofill browser extension.

## Architecture

```text
Extension (BackendLLMProvider)
           ↓
POST /api/match/semantic
           ↓
FastAPI Gateway App (backend/app/main.py)
           ↓
Pydantic Schema Validation (No profile values permitted)
           ↓
LLM Provider Service Abstraction (MockLLMProviderService / Production Provider)
           ↓
Response Validation (profileKey must exist in allowed_keys & 0.0 <= confidence <= 1.0)
```

## Running Locally

1. Create a Python virtual environment:
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   ```

2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

3. Copy environment configuration:
   ```bash
   cp .env.example .env
   ```

4. Start the FastAPI backend server:
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```

5. Run test suite:
   ```bash
   pytest
   ```
