import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlmodel import Session

from app.deps import get_db, get_cfg
from app.services.youtube import YouTubeService
from app.services.quota import QuotaGate
from app.services.research_pipeline import ResearchPipeline
from app.jobs.runner import create_job, dispatch
from app.schemas.research import SearchResponse, VideoSearchResult, DeepResearchResponse
from app.models import Video, Channel, Job
from app.config import Settings

router = APIRouter(prefix="/research", tags=["research"])

QUOTA_COST_SEARCH = 103  # Approximate: search.list + channels.list for filtering


@router.post("/search")
async def search_videos(
    keyword: str,
    pillar_id: Optional[int] = None,
    force_refresh: bool = False,
    db: Session = Depends(get_db),
    cfg: Settings = Depends(get_cfg),
):
    """
    Search for videos by keyword.
    Returns list of videos with 10k–500k subscriber filter.
    Cost: ~103 units on fresh search; 0 from cache (24h TTL).
    """
    youtube_service = YouTubeService(db)
    quota_gate = QuotaGate(db)

    # Check if search would exceed quota
    if not quota_gate.check_daily_limit(QUOTA_COST_SEARCH):
        quota_status = quota_gate.get_quota_status()
        raise HTTPException(
            status_code=429,
            detail=f"Daily YouTube quota exceeded. Remaining: {quota_status['remaining']} units. Limit: {quota_status['limit']} units.",
        )

    try:
        # Execute search
        search_result = youtube_service.search(
            keyword=keyword,
            pillar_id=pillar_id,
            force_refresh=force_refresh,
            max_results=50,
        )

        # If fresh search, we need to fetch channel data for subscriber filtering
        videos = search_result["videos"]
        if not search_result["from_cache"]:
            # Batch fetch channel info
            channel_ids = list(set(v["channel_id"] for v in videos))
            channels = youtube_service.fetch_channels(channel_ids)
            channel_map = {ch.channel_id: ch for ch in channels}
        else:
            # Load channels from DB cache
            channel_map = {}
            for v in videos:
                ch = db.get(Channel, v["channel_id"])
                if ch:
                    channel_map[v["channel_id"]] = ch

        # Filter by subscriber count (10k–500k) and save to database
        from datetime import datetime
        filtered_videos = []
        for v in videos:
            channel = channel_map.get(v["channel_id"])
            if channel and 10000 <= (channel.subscriber_count or 0) <= 500000:
                # Save or update video in database
                existing_video = db.get(Video, v["video_id"])
                if existing_video:
                    # Update existing video metadata, but preserve research status
                    existing_video.title = v["title"]
                    existing_video.channel_id = v["channel_id"]
                    existing_video.channel_title = channel.title
                    existing_video.thumbnail_url = v.get("thumbnail_url")
                    existing_video.published_at = v.get("published_at")
                    existing_video.view_count = v.get("view_count")
                    existing_video.comment_count = v.get("comment_count")
                    existing_video.fetched_at = datetime.utcnow().isoformat()
                    db.add(existing_video)
                else:
                    # Create new video record
                    new_video = Video(
                        video_id=v["video_id"],
                        title=v["title"],
                        channel_id=v["channel_id"],
                        channel_title=channel.title,
                        thumbnail_url=v.get("thumbnail_url"),
                        published_at=v.get("published_at"),
                        view_count=v.get("view_count"),
                        comment_count=v.get("comment_count"),
                        deep_research_status=None,
                        fetched_at=datetime.utcnow().isoformat(),
                    )
                    db.add(new_video)

                result = VideoSearchResult(
                    video_id=v["video_id"],
                    title=v["title"],
                    channel_id=v["channel_id"],
                    channel_title=channel.title,
                    thumbnail_url=v.get("thumbnail_url"),
                    published_at=v.get("published_at"),
                    view_count=channel.view_count,
                    subscriber_count=channel.subscriber_count,
                )
                filtered_videos.append(result)

        db.commit()

        quota_status = quota_gate.get_quota_status()
        quota_cost = 0 if search_result["from_cache"] else QUOTA_COST_SEARCH

        return SearchResponse(
            videos=filtered_videos,
            from_cache=search_result["from_cache"],
            quota_cost=quota_cost,
            quota_remaining=quota_status["remaining"],
        )

    except Exception as e:
        import traceback
        error_detail = f"{str(e)}\n{traceback.format_exc()}"
        raise HTTPException(status_code=500, detail=error_detail)


@router.post("/deep-research")
async def deep_research(
    video_id: str,
    db: Session = Depends(get_db),
    background_tasks: BackgroundTasks = None,
):
    """
    Trigger deep research for a video (background job).
    Returns job_id for polling status.
    """
    quota_gate = QuotaGate(db)

    # Check quota (comments cost ~1 unit, video metadata ~1 unit if fresh)
    if not quota_gate.check_daily_limit(2):
        quota_status = quota_gate.get_quota_status()
        raise HTTPException(
            status_code=429,
            detail=f"Daily quota exceeded. Remaining: {quota_status['remaining']} units.",
        )

    # Mark video as pending research
    from datetime import datetime
    video = db.get(Video, video_id)
    if video:
        video.deep_research_status = "pending"
        video.deep_research_started_at = datetime.utcnow().isoformat()
        video.deep_research_error = None
        db.add(video)
        db.commit()

    # Create job
    job_id = create_job("deep_research", {"video_id": video_id})

    # Dispatch as background task
    async def run_research():
        try:
            # Fetch fresh video metadata if missing engagement stats
            youtube_service = YouTubeService(db)
            video = db.get(Video, video_id)
            if video and (video.like_count is None or video.like_count == 0):
                youtube_service.fetch_videos([video_id])

            pipeline = ResearchPipeline(db)
            result = pipeline.deep_research(video_id)
            return result
        except Exception as e:
            raise e

    dispatch(job_id, run_research())

    return {"job_id": job_id}


@router.get("/history")
async def get_research_history(db: Session = Depends(get_db)):
    """
    Get all previously searched videos with their research status.
    Ordered by most recent first.
    """
    from sqlmodel import select, desc

    videos = db.exec(
        select(Video).order_by(desc(Video.fetched_at))
    ).all()

    return [
        {
            "video_id": v.video_id,
            "title": v.title,
            "channel_id": v.channel_id,
            "channel_title": v.channel_title,
            "thumbnail_url": v.thumbnail_url,
            "view_count": v.view_count,
            "published_at": v.published_at,
            "deep_research_status": v.deep_research_status,
            "deep_research_error": v.deep_research_error,
            "deep_research_started_at": v.deep_research_started_at,
            "deep_research_completed_at": v.deep_research_completed_at,
            "fetched_at": v.fetched_at,
        }
        for v in videos
    ]


@router.get("/quota/today")
async def get_quota_status(db: Session = Depends(get_db)):
    """
    Get daily YouTube quota status.
    """
    quota_gate = QuotaGate(db)
    status = quota_gate.get_quota_status()
    return status
