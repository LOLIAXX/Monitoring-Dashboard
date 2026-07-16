from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_user_permissions
from app.models.monitoring_access import UserMonitoringSiteAccess
from app.models.user import User
from app.schemas.monitoring_access import MonitoringSiteAccessCreate

SITE_SCOPED_PERMISSION = "monitoring.scope.site"
ADMIN_SCOPE_PERMISSION = "admin.access"


def list_user_monitoring_site_access(
    db: Session, user_id: int
) -> list[UserMonitoringSiteAccess]:
    return (
        db.query(UserMonitoringSiteAccess)
        .filter(UserMonitoringSiteAccess.user_id == user_id)
        .order_by(
            UserMonitoringSiteAccess.is_default.desc(),
            UserMonitoringSiteAccess.site_name.asc(),
        )
        .all()
    )


def assign_user_monitoring_site(
    db: Session,
    *,
    user_id: int,
    data: MonitoringSiteAccessCreate,
    granted_by_id: int | None,
) -> UserMonitoringSiteAccess:
    existing = (
        db.query(UserMonitoringSiteAccess)
        .filter_by(user_id=user_id, monitoring_site_id=data.monitoring_site_id)
        .first()
    )
    if data.is_default:
        (
            db.query(UserMonitoringSiteAccess)
            .filter(UserMonitoringSiteAccess.user_id == user_id)
            .update({UserMonitoringSiteAccess.is_default: False})
        )
    if existing is None:
        existing = UserMonitoringSiteAccess(
            user_id=user_id,
            monitoring_site_id=data.monitoring_site_id,
            site_name=data.site_name.strip(),
            access_level=data.access_level,
            is_default=data.is_default,
            granted_by_id=granted_by_id,
        )
        db.add(existing)
    else:
        existing.site_name = data.site_name.strip()
        existing.access_level = data.access_level
        existing.is_default = data.is_default
        existing.granted_by_id = granted_by_id
    db.commit()
    db.refresh(existing)
    return existing


def remove_user_monitoring_site(
    db: Session, *, user_id: int, monitoring_site_id: int
) -> bool:
    entry = (
        db.query(UserMonitoringSiteAccess)
        .filter_by(user_id=user_id, monitoring_site_id=monitoring_site_id)
        .first()
    )
    if entry is None:
        return False
    db.delete(entry)
    db.commit()
    return True


def get_allowed_monitoring_site_ids(
    db: Session, user: User
) -> set[int] | None:
    """Return None for unrestricted users, otherwise the authorized site ids.

    Administrative users are unrestricted. For everyone else, explicit site
    grants narrow access and a role carrying ``monitoring.scope.site`` fails
    closed when no site has been granted.
    """

    permissions = get_user_permissions(user)
    if user.is_superuser or ADMIN_SCOPE_PERMISSION in permissions:
        return None
    entries = list_user_monitoring_site_access(db, user.id)
    if entries:
        return {entry.monitoring_site_id for entry in entries}
    if SITE_SCOPED_PERMISSION in permissions:
        return set()
    return None


def require_monitoring_site_access(
    db: Session, user: User, monitoring_site_id: int
) -> None:
    allowed = get_allowed_monitoring_site_ids(db, user)
    if allowed is not None and monitoring_site_id not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Monitoring site access denied",
        )


def restrict_requested_site_ids(
    db: Session, user: User, requested: list[int]
) -> list[int]:
    allowed = get_allowed_monitoring_site_ids(db, user)
    requested_ids = sorted(set(requested))
    if allowed is None:
        return requested_ids
    if any(site_id not in allowed for site_id in requested_ids):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="One or more monitoring sites are outside your access scope",
        )
    return requested_ids or sorted(allowed)
