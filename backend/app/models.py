from typing import Optional
from sqlmodel import SQLModel, Field


class Setting(SQLModel, table=True):
    __tablename__ = "settings"

    key: str = Field(primary_key=True)
    value: str
    updated_at: str = ""


class Pillar(SQLModel, table=True):
    __tablename__ = "pillars"

    id: Optional[int] = Field(default=None, primary_key=True)
    name: str = Field(unique=True)
    description: Optional[str] = None
    is_archived: bool = False
    created_at: str = ""


class BrandVoiceRule(SQLModel, table=True):
    __tablename__ = "brand_voice_rules"

    id: int = Field(default=1, primary_key=True)
    rules_md: str = ""
    updated_at: str = ""


class BrandVoiceSample(SQLModel, table=True):
    __tablename__ = "brand_voice_samples"

    id: Optional[int] = Field(default=None, primary_key=True)
    title: Optional[str] = None
    body: str
    source: str = "manual_paste"
    source_video_id: Optional[str] = None
    created_at: str = ""


class BrandVoiceExtracted(SQLModel, table=True):
    __tablename__ = "brand_voice_extracted"

    id: int = Field(default=1, primary_key=True)
    derived_rules_md: str = ""
    representative_passages_json: str = "[]"
    source_video_ids_json: str = "[]"
    model_used: str = ""
    extracted_at: str = ""


class SearchCache(SQLModel, table=True):
    __tablename__ = "search_cache"

    id: Optional[int] = Field(default=None, primary_key=True)
    keyword: str
    pillar_id: Optional[int] = None
    result_json: str
    quota_units: int = 0
    searched_at: str = ""


class Video(SQLModel, table=True):
    __tablename__ = "videos"

    video_id: str = Field(primary_key=True)
    channel_id: str
    channel_title: Optional[str] = None
    title: str
    description: Optional[str] = None
    thumbnail_url: Optional[str] = None
    published_at: Optional[str] = None
    duration_seconds: Optional[int] = None
    view_count: Optional[int] = None
    like_count: Optional[int] = None
    comment_count: Optional[int] = None
    deep_research_status: Optional[str] = None  # null, pending, done, error
    deep_research_error: Optional[str] = None
    deep_research_started_at: Optional[str] = None
    deep_research_completed_at: Optional[str] = None
    fetched_at: str = ""


class Channel(SQLModel, table=True):
    __tablename__ = "channels"

    channel_id: str = Field(primary_key=True)
    title: Optional[str] = None
    subscriber_count: Optional[int] = None
    view_count: Optional[int] = None
    video_count: Optional[int] = None
    uploads_playlist_id: Optional[str] = None
    fetched_at: str = ""


class ResearchCache(SQLModel, table=True):
    __tablename__ = "research_cache"

    video_id: str = Field(primary_key=True)
    transcript_text: Optional[str] = None
    transcript_source: Optional[str] = None
    transcript_quality: Optional[str] = None
    structure_json: Optional[str] = None
    hot_moments_json: Optional[str] = None
    engagement_stats_json: Optional[str] = None
    top_comments_json: Optional[str] = None
    haiku_token_usage: Optional[int] = None
    researched_at: str = ""


class YouTubeQuotaLog(SQLModel, table=True):
    __tablename__ = "youtube_quota_log"

    id: Optional[int] = Field(default=None, primary_key=True)
    endpoint: str
    units: int
    context: Optional[str] = None
    called_at: str = ""


class Idea(SQLModel, table=True):
    __tablename__ = "ideas"

    id: Optional[int] = Field(default=None, primary_key=True)
    pillar_id: Optional[int] = None
    title: str
    hook_variants_json: str = "[]"
    angle: Optional[str] = None
    reference_video_ids_json: str = "[]"
    status: str = "draft"
    notion_page_id: Optional[str] = None
    generated_with_model: Optional[str] = None
    created_at: str = ""
    updated_at: str = ""


class Script(SQLModel, table=True):
    __tablename__ = "scripts"

    id: Optional[int] = Field(default=None, primary_key=True)
    idea_id: Optional[int] = None
    mode: str = "full"
    body_md: str = ""
    notion_page_id: Optional[str] = None
    generated_with_model: Optional[str] = None
    reference_video_ids_json: str = "[]"
    created_at: str = ""
    updated_at: str = ""


class RepurposingOutput(SQLModel, table=True):
    __tablename__ = "repurposing_outputs"

    id: Optional[int] = Field(default=None, primary_key=True)
    source_video_id: str
    output_type: str
    payload_json: str = "{}"
    edl_path: Optional[str] = None
    notion_page_id: Optional[str] = None
    created_at: str = ""


class Job(SQLModel, table=True):
    __tablename__ = "jobs"

    id: str = Field(primary_key=True)
    type: str
    status: str = "queued"
    input_json: str = "{}"
    result_json: Optional[str] = None
    error: Optional[str] = None
    progress_pct: int = 0
    progress_msg: Optional[str] = None
    created_at: str = ""
    started_at: Optional[str] = None
    finished_at: Optional[str] = None
