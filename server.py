import html
import json
import os
import time
import unicodedata
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

LANGUAGES = {
    "English": "en",
    "Hausa": "ha",
    "Yorùbá": "yo",
    "Igbo": "ig",
}
CONTEXTS = ("Formal", "Colloquial", "Slang")
MAX_CHARS = 2000
GOOGLE_API_KEY = os.environ.get("GOOGLE_TRANSLATE_API_KEY")
STATIC_DIR = Path(__file__).resolve().parent / "static"


class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_CHARS)
    source: str
    target: str
    context: str | None = None


app = FastAPI(title="Naija AI Translator API", version="2.0.0")

origins = [origin.strip() for origin in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def fetch_json(url):
    request = Request(url, headers={"User-Agent": "NaijaAITranslator/2.0"})
    with urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def translate_with_google(text, source_code, target_code):
    if GOOGLE_API_KEY:
        params = urlencode({
            "key": GOOGLE_API_KEY,
            "q": text,
            "source": source_code,
            "target": target_code,
            "format": "text",
        })
        data = fetch_json(f"https://translation.googleapis.com/language/translate/v2?{params}")
        try:
            return html.unescape(data["data"]["translations"][0]["translatedText"])
        except (KeyError, IndexError, TypeError):
            raise RuntimeError("Unexpected response from translation API.")
    params = urlencode({
        "client": "gtx",
        "sl": source_code,
        "tl": target_code,
        "dt": "t",
        "q": text,
    })
    data = fetch_json(f"https://translate.googleapis.com/translate_a/single?{params}")
    try:
        return "".join(segment[0] for segment in data[0] if segment and segment[0])
    except (KeyError, IndexError, TypeError):
        raise RuntimeError("Unexpected response from translation API.")


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "provider": "Google Translate",
        "mode": "official API key" if GOOGLE_API_KEY else "public endpoint",
        "max_chars": MAX_CHARS,
    }


@app.get("/api/languages")
def languages():
    return {
        "languages": list(LANGUAGES),
        "contexts": list(CONTEXTS),
        "max_chars": MAX_CHARS,
    }


@app.post("/api/translate")
def translate(payload: TranslateRequest):
    if payload.source not in LANGUAGES or payload.target not in LANGUAGES:
        raise HTTPException(status_code=400, detail="Unsupported language selection.")
    if payload.context is not None and payload.context not in CONTEXTS:
        raise HTTPException(status_code=400, detail="Unsupported context selection.")

    text = unicodedata.normalize("NFC", payload.text.strip())
    if not text:
        raise HTTPException(status_code=400, detail="Enter some text to translate.")
    if len(text) > MAX_CHARS:
        raise HTTPException(status_code=400, detail=f"Text must be {MAX_CHARS} characters or fewer.")

    result = {
        "translation": text,
        "source": payload.source,
        "target": payload.target,
        "elapsed": 0.0,
        "same_language": True,
        "provider": "Google Translate",
    }
    if payload.source == payload.target:
        return result

    start = time.perf_counter()
    try:
        translation = translate_with_google(text, LANGUAGES[payload.source], LANGUAGES[payload.target])
    except (HTTPError, URLError, TimeoutError, OSError, RuntimeError, ValueError) as exc:
        print("Translation provider error:", type(exc).__name__, str(exc)[:200])
        raise HTTPException(status_code=502, detail="Translation service is unavailable right now. Please try again.")

    result["translation"] = translation
    result["elapsed"] = round(time.perf_counter() - start, 2)
    result["same_language"] = False
    return result


app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
