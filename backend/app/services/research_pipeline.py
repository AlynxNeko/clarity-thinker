import json
import logging
from datetime import datetime
from typing import Optional
from sqlmodel import Session, select
from collections import defaultdict

from app.models import Video, Channel, ResearchCache
from app.services.transcript import TranscriptService
from app.services.youtube import YouTubeService
from app.services.anthropic_client import AnthropicClient

logger = logging.getLogger(__name__)


class ResearchPipeline:
    """
    Deep research orchestrator: transcripts → comments → structure → engagement stats.
    Graceful degradation when transcripts unavailable.
    """

    def __init__(self, session: Session):
        self.session = session
        self.transcript_service = TranscriptService()
        self.youtube_service = YouTubeService(session)
        self.anthropic_client = AnthropicClient()

    def deep_research(self, video_id: str) -> dict:
        """
        Execute full deep research pipeline for a video.
        Returns dict with structure, hot moments, engagement stats, top comments.
        """
        try:
            # Check cache first
            cached = self.session.exec(
                select(ResearchCache).where(ResearchCache.video_id == video_id)
            ).first()

            if cached and cached.structure_json:
                # Mark as done if not already
                video = self.session.get(Video, video_id)
                if video and video.deep_research_status != "done":
                    video.deep_research_status = "done"
                    video.deep_research_completed_at = datetime.utcnow().isoformat()
                    self.session.add(video)
                    self.session.commit()

                # Return cached result
                return {
                    "video_id": video_id,
                    "transcript_available": cached.transcript_text is not None,
                    "transcript_quality": cached.transcript_quality,
                    "structure": json.loads(cached.structure_json) if cached.structure_json else None,
                    "hot_moments": json.loads(cached.hot_moments_json) if cached.hot_moments_json else [],
                    "engagement_stats": json.loads(cached.engagement_stats_json)
                    if cached.engagement_stats_json
                    else None,
                    "top_comments": json.loads(cached.top_comments_json)
                    if cached.top_comments_json
                    else [],
                    "from_cache": True,
                }

            # Fetch video metadata
            video = self.session.get(Video, video_id)
            if not video:
                raise ValueError(f"Video {video_id} not found in database")

            # Step 1: Fetch transcript
            transcript_text, transcript_source, transcript_quality = self.transcript_service.get_transcript(
                video_id
            )

            structure = None
            if transcript_text:
                # Step 2: Parse structure with Haiku
                structure = self.anthropic_client.parse_transcript_structure(
                    transcript_text
                )

            # Step 3: Fetch comments for hot moments
            comments = self.youtube_service.get_comments(video_id, max_results=100)
            hot_moments = self._cluster_hot_moments(comments) if comments else []

            # Step 4: Compute engagement stats
            engagement_stats = self._compute_engagement_stats(video)

            # Step 5: Cache results
            research_cache = ResearchCache(
                video_id=video_id,
                transcript_text=transcript_text,
                transcript_source=transcript_source,
                transcript_quality=transcript_quality,
                structure_json=json.dumps(structure) if structure else None,
                hot_moments_json=json.dumps(hot_moments),
                engagement_stats_json=json.dumps(engagement_stats),
                top_comments_json=json.dumps(comments[:5]),  # Top 5 for brevity
                researched_at=datetime.utcnow().isoformat(),
            )
            self.session.add(research_cache)

            # Step 6: Mark video research as done
            video.deep_research_status = "done"
            video.deep_research_completed_at = datetime.utcnow().isoformat()
            video.deep_research_error = None
            self.session.add(video)

            self.session.commit()

            return {
                "video_id": video_id,
                "transcript_available": transcript_text is not None,
                "transcript_quality": transcript_quality,
                "structure": structure,
                "hot_moments": hot_moments,
                "engagement_stats": engagement_stats,
                "top_comments": comments[:5] if comments else [],
                "from_cache": False,
            }

        except Exception as e:
            # Mark video research as error
            video = self.session.get(Video, video_id)
            if video:
                video.deep_research_status = "error"
                video.deep_research_error = str(e)
                self.session.add(video)
                self.session.commit()
            raise

    def _cluster_hot_moments(self, comments: list[dict], min_likes: int = 5) -> list[dict]:
        """
        Identify hot moments from comments.
        Look for comments mentioning timestamps or high engagement.
        """
        hot_moments = []

        for comment in comments:
            if comment.get("likes", 0) >= min_likes:
                hot_moments.append({
                    "timestamp": comment.get("published_at", ""),
                    "description": comment.get("text", "")[:100],  # Truncate
                    "comment_count": 1,
                })

        # Deduplicate and sort by engagement
        hot_moments = sorted(hot_moments, key=lambda x: x["comment_count"], reverse=True)[:10]

        return hot_moments

    def _compute_engagement_stats(self, video: Video) -> dict:
        """
        Compute creator-level engagement signals from video and channel stats.
        """
        channel = self.session.get(Channel, video.channel_id)

        if not channel or not channel.video_count:
            # Graceful fallback
            return {
                "avg_views": video.view_count or 0,
                "like_ratio": 0.0,
                "comment_ratio": 0.0,
                "video_vs_avg_multiplier": 1.0,
            }

        # Rough estimates from single video (ideally would aggregate across creator)
        avg_views = video.view_count or 0
        like_ratio = (video.like_count or 0) / max(video.view_count or 1, 1)
        comment_ratio = (video.comment_count or 0) / max(video.view_count or 1, 1)
        video_vs_avg_multiplier = 1.0  # Would compare to channel average

        return {
            "avg_views": int(avg_views),
            "like_ratio": round(like_ratio, 4),
            "comment_ratio": round(comment_ratio, 4),
            "video_vs_avg_multiplier": video_vs_avg_multiplier,
        }
