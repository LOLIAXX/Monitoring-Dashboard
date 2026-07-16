import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.seed import run_seed
from app.models import Base
from app.models.monitoring_access import UserMonitoringSiteAccess
from app.models.role import Role, UserRole
from app.models.user import User
from app.services.monitoring_access import (
    get_allowed_monitoring_site_ids,
    require_monitoring_site_access,
)


@pytest.fixture
def db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    run_seed(session)
    yield session
    session.close()


def make_user(db, *, email: str, superuser: bool = False) -> User:
    user = User(
        email=email,
        full_name=email,
        hashed_password="unused",
        is_active=True,
        is_superuser=superuser,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def test_aris_role_has_least_privilege_permissions(db):
    role = db.query(Role).filter_by(name="Aris Team").one()
    permissions = {assignment.permission.name for assignment in role.role_permissions}
    assert permissions == {
        "factories.read",
        "monitoring.overview.read",
        "monitoring.trends.read",
        "monitoring.reports.read",
        "monitoring.alerts.read",
        "monitoring.export",
        "monitoring.scope.site",
    }
    assert "admin.access" not in permissions
    assert "energy:read" not in permissions


def test_site_scoped_role_without_assignment_fails_closed(db):
    user = make_user(db, email="scoped@example.com")
    role = db.query(Role).filter_by(name="Aris Team").one()
    db.add(UserRole(user_id=user.id, role_id=role.id))
    db.commit()
    db.refresh(user)
    assert get_allowed_monitoring_site_ids(db, user) == set()


def test_explicit_monitoring_site_assignment_restricts_user(db):
    user = make_user(db, email="aris@example.com")
    db.add(
        UserMonitoringSiteAccess(
            user_id=user.id,
            monitoring_site_id=47,
            site_name="Aris",
            access_level="viewer",
            is_default=True,
        )
    )
    db.commit()
    assert get_allowed_monitoring_site_ids(db, user) == {47}
    require_monitoring_site_access(db, user, 47)
    with pytest.raises(HTTPException) as exc:
        require_monitoring_site_access(db, user, 48)
    assert exc.value.status_code == 403


def test_admin_permission_ignores_stale_site_assignment(db):
    user = make_user(db, email="admin-scoped@example.com")
    role = db.query(Role).filter_by(name="Super Admin").one()
    db.add(UserRole(user_id=user.id, role_id=role.id))
    db.add(
        UserMonitoringSiteAccess(
            user_id=user.id,
            monitoring_site_id=47,
            site_name="Aris",
            access_level="admin",
            is_default=True,
        )
    )
    db.commit()
    db.refresh(user)

    assert get_allowed_monitoring_site_ids(db, user) is None
    require_monitoring_site_access(db, user, 48)


def test_unscoped_and_superusers_remain_unrestricted(db):
    regular = make_user(db, email="regular@example.com")
    superuser = make_user(db, email="admin@example.com", superuser=True)
    assert get_allowed_monitoring_site_ids(db, regular) is None
    assert get_allowed_monitoring_site_ids(db, superuser) is None
