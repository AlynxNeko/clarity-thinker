from datetime import datetime, timedelta
from sqlmodel import Session, select, func
from app.models import YouTubeQuotaLog

DAILY_QUOTA_LIMIT = 9500  # Safety margin below 10k


class QuotaGate:
    """
    YouTube quota management for daily limit enforcement.
    Tracks usage and prevents operations that would exceed daily limit.
    """

    def __init__(self, session: Session):
        self.session = session

    def get_today_usage(self) -> int:
        """Get total quota units used today (UTC)."""
        today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)

        result = self.session.exec(
            select(func.sum(YouTubeQuotaLog.units)).where(
                YouTubeQuotaLog.called_at >= today_start.isoformat()
            )
        ).first()

        return result or 0

    def get_remaining_today(self) -> int:
        """Get remaining quota units for today."""
        used = self.get_today_usage()
        return max(0, DAILY_QUOTA_LIMIT - used)

    def check_daily_limit(self, additional_units: int) -> bool:
        """
        Check if operation would exceed daily limit.
        Returns True if operation is allowed, False if it would exceed limit.
        """
        used = self.get_today_usage()
        projected = used + additional_units

        return projected <= DAILY_QUOTA_LIMIT

    def get_quota_status(self) -> dict:
        """Get current quota status for today."""
        used = self.get_today_usage()
        remaining = self.get_remaining_today()

        return {
            "used": used,
            "remaining": remaining,
            "limit": DAILY_QUOTA_LIMIT,
            "percentage_used": round((used / DAILY_QUOTA_LIMIT) * 100, 1) if DAILY_QUOTA_LIMIT > 0 else 0,
        }
