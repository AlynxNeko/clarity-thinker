import json
from datetime import datetime, timedelta
from typing import Optional
from sqlmodel import Session, select
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
import logging

from app.config import get_settings
from app.models import Video, Channel, SearchCache, YouTubeQuotaLog

logger = logging.getLogger(__name__)


class YouTubeService:
    def __init__(self, session: Session):
        self.session = session
        self.settings = get_settings()
        self._youtube = None

    @property
    def youtube(self):
        if self._youtube is None:
            self._youtube = build("youtube", "v3", developerKey=self.settings.youtube_api_key)
        return self._youtube

    def _log_quota(self, endpoint: str, units: int, context: Optional[str] = None):
        """Log quota usage to database."""
        log_entry = YouTubeQuotaLog(
            endpoint=endpoint,
            units=units,
            context=context,
            called_at=datetime.utcnow().isoformat(),
        )
        self.session.add(log_entry)
        self.session.commit()

    def _normalize_keyword(self, keyword: str) -> str:
        """Normalize keyword for cache lookup."""
        return keyword.lower().strip()

    def _get_cache_key(self, keyword: str, pillar_id: Optional[int]) -> tuple:
        """Generate cache key for search."""
        return (self._normalize_keyword(keyword), pillar_id)

    def _is_cache_valid(self, cached_at: str, ttl_hours: int = 24) -> bool:
        """Check if cache entry is still valid."""
        cached_time = datetime.fromisoformat(cached_at)
        return datetime.utcnow() - cached_time < timedelta(hours=ttl_hours)

    def search(
        self,
        keyword: str,
        pillar_id: Optional[int] = None,
        force_refresh: bool = False,
        max_results: int = 50,
    ) -> dict:
        """
        Search for videos by keyword.
        Returns cached results if available (24h TTL), unless force_refresh=True.
        Cost: ~103 quota units on fresh search.
        """
        norm_keyword = self._normalize_keyword(keyword)

        # Check cache first
        if not force_refresh:
            cache_entry = self.session.exec(
                select(SearchCache)
                .where(SearchCache.keyword == norm_keyword)
                .where(SearchCache.pillar_id == pillar_id)
            ).first()

            if cache_entry and self._is_cache_valid(cache_entry.searched_at, ttl_hours=24):
                result = json.loads(cache_entry.result_json)
                result["from_cache"] = True
                return result

        # Fresh search
        try:
            request = self.youtube.search().list(
                q=keyword,
                type="video",
                maxResults=max_results,
                part="snippet",
                order="relevance",
            )
            response = request.execute()

            # Log quota (search.list costs 100 units base + 1 per result beyond 20)
            quota_cost = 100 + max(0, max_results - 20)
            self._log_quota("search.list", quota_cost, f"keyword={keyword}, results={max_results}")

            # Extract video IDs and minimal info
            videos = []
            for item in response.get("items", []):
                video_id = item.get("id", {}).get("videoId")
                if not video_id:
                    continue
                videos.append({
                    "video_id": video_id,
                    "title": item["snippet"]["title"],
                    "channel_id": item["snippet"]["channelId"],
                    "published_at": item["snippet"]["publishedAt"],
                    "thumbnail_url": item["snippet"]["thumbnails"].get("default", {}).get("url"),
                })

            result = {
                "videos": videos,
                "from_cache": False,
                "searched_at": datetime.utcnow().isoformat(),
            }

            # Cache result
            if not force_refresh:
                cache_entry = SearchCache(
                    keyword=norm_keyword,
                    pillar_id=pillar_id,
                    result_json=json.dumps(result),
                    quota_units=quota_cost,
                    searched_at=datetime.utcnow().isoformat(),
                )
                self.session.add(cache_entry)
                self.session.commit()

            return result

        except HttpError as e:
            logger.error(f"YouTube search error: {e}")
            raise

    def fetch_channels(self, channel_ids: list[str]) -> list[Channel]:
        """
        Fetch channel data for a list of channel IDs (batched up to 50).
        Cost: 1 quota unit per batch.
        """
        if not channel_ids:
            return []

        channels = []
        # Batch in chunks of 50 (YouTube API limit)
        for i in range(0, len(channel_ids), 50):
            batch = channel_ids[i : i + 50]

            try:
                request = self.youtube.channels().list(
                    id=",".join(batch),
                    part="snippet,statistics,contentDetails",
                )
                response = request.execute()

                self._log_quota(
                    "channels.list",
                    1,
                    f"ids={len(batch)}",
                )

                for item in response.get("items", []):
                    channel = Channel(
                        channel_id=item["id"],
                        title=item["snippet"]["title"],
                        subscriber_count=int(
                            item["statistics"].get("subscriberCount", 0)
                            if item["statistics"].get("hiddenSubscriberCount") is False
                            else 0
                        ),
                        view_count=int(item["statistics"].get("viewCount", 0)),
                        video_count=int(item["statistics"].get("videoCount", 0)),
                        uploads_playlist_id=item.get("contentDetails", {}).get("relatedPlaylists", {}).get(
                            "uploads"
                        ),
                        fetched_at=datetime.utcnow().isoformat(),
                    )

                    # Check if channel already exists
                    existing = self.session.exec(
                        select(Channel).where(Channel.channel_id == channel.channel_id)
                    ).first()
                    if existing:
                        existing.title = channel.title
                        existing.subscriber_count = channel.subscriber_count
                        existing.view_count = channel.view_count
                        existing.video_count = channel.video_count
                        existing.uploads_playlist_id = channel.uploads_playlist_id
                        existing.fetched_at = channel.fetched_at
                        self.session.add(existing)
                    else:
                        self.session.add(channel)

                    channels.append(channel)

                self.session.commit()

            except HttpError as e:
                logger.error(f"YouTube channels.list error: {e}")
                raise

        return channels

    def fetch_videos(self, video_ids: list[str]) -> list[Video]:
        """
        Fetch video details for a list of video IDs (batched up to 50).
        Cost: 1 quota unit per batch.
        """
        if not video_ids:
            return []

        videos = []
        # Batch in chunks of 50
        for i in range(0, len(video_ids), 50):
            batch = video_ids[i : i + 50]

            try:
                request = self.youtube.videos().list(
                    id=",".join(batch),
                    part="snippet,statistics,contentDetails",
                )
                response = request.execute()

                self._log_quota(
                    "videos.list",
                    1,
                    f"ids={len(batch)}",
                )

                for item in response.get("items", []):
                    # Parse duration (ISO 8601 format)
                    duration_str = item.get("contentDetails", {}).get("duration", "PT0S")
                    duration_seconds = self._parse_duration(duration_str)

                    video = Video(
                        video_id=item["id"],
                        channel_id=item["snippet"]["channelId"],
                        channel_title=item["snippet"]["channelTitle"],
                        title=item["snippet"]["title"],
                        description=item["snippet"]["description"],
                        thumbnail_url=item["snippet"]["thumbnails"].get("default", {}).get("url"),
                        published_at=item["snippet"]["publishedAt"],
                        duration_seconds=duration_seconds,
                        view_count=int(item["statistics"].get("viewCount", 0)),
                        like_count=int(item["statistics"].get("likeCount", 0)),
                        comment_count=int(item["statistics"].get("commentCount", 0)),
                        fetched_at=datetime.utcnow().isoformat(),
                    )

                    # Check if video already exists
                    existing = self.session.exec(
                        select(Video).where(Video.video_id == video.video_id)
                    ).first()
                    if existing:
                        existing.title = video.title
                        existing.description = video.description
                        existing.view_count = video.view_count
                        existing.like_count = video.like_count
                        existing.comment_count = video.comment_count
                        existing.fetched_at = video.fetched_at
                        self.session.add(existing)
                    else:
                        self.session.add(video)

                    videos.append(video)

                self.session.commit()

            except HttpError as e:
                logger.error(f"YouTube videos.list error: {e}")
                raise

        return videos

    def get_comments(self, video_id: str, max_results: int = 100) -> list[dict]:
        """
        Fetch top comments for a video.
        Cost: 1 quota unit per batch (100 comments max per call).
        """
        try:
            request = self.youtube.commentThreads().list(
                videoId=video_id,
                part="snippet",
                maxResults=max_results,
                textFormat="plainText",
                order="relevance",
            )
            response = request.execute()

            self._log_quota(
                "commentThreads.list",
                1,
                f"video_id={video_id}",
            )

            comments = []
            for item in response.get("items", []):
                comment = {
                    "author": item["snippet"]["topLevelComment"]["snippet"]["authorDisplayName"],
                    "text": item["snippet"]["topLevelComment"]["snippet"]["textDisplay"],
                    "likes": item["snippet"]["topLevelComment"]["snippet"]["likeCount"],
                    "published_at": item["snippet"]["topLevelComment"]["snippet"][
                        "publishedAt"
                    ],
                }
                comments.append(comment)

            return comments

        except HttpError as e:
            logger.error(f"YouTube commentThreads.list error: {e}")
            # Graceful degradation: comments not critical for research
            return []

    @staticmethod
    def _parse_duration(duration_str: str) -> int:
        """Parse ISO 8601 duration to seconds."""
        # Format: PT[n]H[n]M[n]S
        import re

        pattern = r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"
        match = re.match(pattern, duration_str)

        if not match:
            return 0

        hours = int(match.group(1) or 0)
        minutes = int(match.group(2) or 0)
        seconds = int(match.group(3) or 0)

        return hours * 3600 + minutes * 60 + seconds
