from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from app.models.base import Base


class UserMonitoringSiteAccess(Base):
    """App-DB grant for a site whose telemetry lives in the monitoring DB.

    Monitoring and app data intentionally use separate databases, so this
    table stores the immutable telemetry site id without a cross-database FK.
    The cached name is display-only; authorization always uses the id.
    """

    __tablename__ = "user_monitoring_site_access"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "monitoring_site_id", name="uq_user_monitoring_site"
        ),
    )

    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    monitoring_site_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    site_name: Mapped[str] = mapped_column(String(255), nullable=False)
    access_level: Mapped[str] = mapped_column(
        String(20), nullable=False, default="viewer"
    )
    is_default: Mapped[bool] = mapped_column(default=False, nullable=False)
    granted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    granted_by_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
