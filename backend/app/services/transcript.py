import logging
from typing import Optional
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api._errors import TranscriptsDisabled, NoTranscriptFound

logger = logging.getLogger(__name__)


class TranscriptService:
    """Wrapper for youtube-transcript-api."""

    def __init__(self):
        pass

    def get_transcript(
        self,
        video_id: str,
        preferred_lang: str = "en",
    ) -> tuple[Optional[str], Optional[str], Optional[str]]:
        """
        Fetch transcript for a video.
        Returns: (transcript_text, source, quality)
        - source: 'captions' or 'auto-generated'
        - quality: 'manual' or 'auto'
        - transcript_text: concatenated transcript or None
        """
        try:
            transcripts = YouTubeTranscriptApi.get_transcript(
                video_id,
                languages=[preferred_lang, "en"],
            )

            # Extract text and metadata
            text_parts = [item["text"] for item in transcripts]
            transcript_text = " ".join(text_parts)

            # Determine if auto-generated or manual
            # youtube-transcript-api doesn't expose this directly,
            # so we assume manual if retrieved successfully
            source = "captions"
            quality = "manual"

            return transcript_text, source, quality

        except (TranscriptsDisabled, NoTranscriptFound):
            logger.info(f"No captions available for video {video_id}")
            return None, None, None
        except Exception as e:
            logger.error(f"Error fetching transcript for {video_id}: {e}")
            return None, None, None

    def get_transcript_with_timestamps(
        self,
        video_id: str,
        preferred_lang: str = "en",
    ) -> Optional[list[dict]]:
        """
        Fetch transcript with word-level timestamps.
        Returns list of dicts: {text, start_time, duration}
        or None if unavailable.
        """
        try:
            transcripts = YouTubeTranscriptApi.get_transcript(
                video_id,
                languages=[preferred_lang, "en"],
            )

            return transcripts

        except (TranscriptsDisabled, NoTranscriptFound):
            logger.info(f"No captions available for video {video_id}")
            return None
        except Exception as e:
            logger.error(f"Error fetching transcript with timestamps for {video_id}: {e}")
            return None
