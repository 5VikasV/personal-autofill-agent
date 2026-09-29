from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes import semantic

app = FastAPI(
    title="Personal Autofill Agent Backend Gateway",
    version="0.1.0",
    description="Privacy-first backend gateway processing semantic form matching requests.",
)

# Configure CORS Middleware allowing browser extension requests
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Permits Chrome Extension requests
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(semantic.router)


@app.get("/")
@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "Personal Autofill Backend Gateway"}
