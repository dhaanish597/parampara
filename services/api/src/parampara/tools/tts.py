"""Hindi TTS helper using the LLM gateway (BUILD_PLAN 14.8, T-027)."""

from __future__ import annotations

import logging
from typing import Any

from parampara.agents.llm import generate
from parampara.api.settings import Settings
from parampara.domain.generated import Scope4
from parampara.tools.storage import upload_bytes

logger = logging.getLogger(__name__)


async def synthesize_hindi_wav(
    text_hi: str,
    *,
    settings: Settings,
    agent: str = "tts",
    scope: Scope4 | None = None,
    client: Any = None,
) -> bytes | None:
    """Synthesize a Hindi WAV clip via MODEL_TTS, returning None on failure."""
    cleaned = text_hi.strip()
    if not cleaned:
        return None
    try:
        res = await generate(
            agent=agent,
            purpose="tts",
            contents=[cleaned],
            timeout_s=30.0,
            max_retries=1,
            scope=scope,
            client=client,
            settings=settings,
        )
        return res.audio_bytes if res.audio_bytes else None
    except Exception as exc:
        logger.warning("TTS synthesis failed for %r: %s", cleaned[:40], exc)
        return None


async def synthesize_and_upload_audio(
    text_hi: str,
    storage_path: str,
    *,
    settings: Settings,
    agent: str = "tts",
    scope: Scope4 | None = None,
    client: Any = None,
) -> str | None:
    """Synthesize Hindi WAV and upload to the Supabase `audio` bucket."""
    wav = await synthesize_hindi_wav(
        text_hi, settings=settings, agent=agent, scope=scope, client=client
    )
    if not wav:
        return None
    ok = await upload_bytes(
        supabase_url=settings.supabase_url,
        service_key=settings.supabase_service_role_key,
        bucket="audio",
        path=storage_path,
        data=wav,
        content_type="audio/wav",
    )
    return f"audio/{storage_path}" if ok else None


CONSENT_NOTICE_SPOKEN_HI = (
    "नमस्ते। आपका वीडियो शुरू में पूरी तरह निजी रहता है और आपका चेहरा फ़ोन पर ही धुंधला कर दिया जाता है। "
    "आप खुद चुन सकते हैं कि वीडियो अपने संस्थान, अन्य संस्थान, "
    "रोबोटिक्स शोध, या व्यावसायिक रोबोटिक्स के लिए इस्तेमाल हो। "
    "आप कभी भी अपनी सहमति वापस ले सकते हैं। "
    "ध्यान दें, जो मॉडल पहले ही ट्रेन हो चुके हैं वे सीखी हुई बात भुला नहीं सकते।"
)


async def synthesize_consent_notice_audio(*, settings: Settings, client: Any = None) -> str | None:
    """Generate and upload the Hindi consent notice audio clip (T-027 AC2, T-036)."""
    return await synthesize_and_upload_audio(
        CONSENT_NOTICE_SPOKEN_HI,
        "legal/consent-notice-v1.hi.wav",
        settings=settings,
        agent="tts_consent_notice",
        client=client,
    )
