from typing import Optional
from pydantic import BaseModel


class VideoSearchResult(BaseModel):
    video_id: str
    title: str
    channel_id: str
    channel_title: Optional[str] = None
    thumbnail_url: Optional[str] = None
    published_at: Optional[str] = None
    view_count: Optional[int] = None
    like_count: Optional[int] = None
    comment_count: Optional[int] = None
    subscriber_count: Optional[int] = None


class SearchResponse(BaseModel):
    videos: list[VideoSearchResult]
    from_cache: bool
    quota_cost: int
    quota_remaining: int


class DeepResearchRequest(BaseModel):
    video_id: str


class EngagementStats(BaseModel):
    avg_views: float
    like_ratio: float
    comment_ratio: float
    video_vs_avg_multiplier: float


class HotMoment(BaseModel):
    timestamp: str
    description: str
    comment_count: int


class TranscriptStructure(BaseModel):
    hook: Optional[str] = None
    hook_end_time: Optional[int] = None
    pivots: list[dict] = []
    payoff: Optional[str] = None
    cta: Optional[str] = None


class DeepResearchResponse(BaseModel):
    video_id: str
    title: str
    transcript_available: bool
    transcript_quality: Optional[str] = None
    structure: Optional[TranscriptStructure] = None
    hot_moments: list[HotMoment] = []
    engagement_stats: Optional[EngagementStats] = None
    top_comments: list[dict] = []
    job_id: str
