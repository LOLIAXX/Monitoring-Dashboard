from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_any_permission, require_permission
from app.db.database import get_db
from app.models.user import User
from app.models.factory import UserFactoryAccess
from app.models.role import Role, UserRole
from app.schemas.factory import UserFactoryAccessRead
from app.schemas.monitoring_access import MonitoringSiteAccessCreate, MonitoringSiteAccessRead
from app.schemas.role import RoleRead
from app.schemas.user import UserRoleAssign
from app.schemas.user import UserCreate, UserRead, UserUpdate
from app.services.auth_service import get_user_by_email
from app.services.user_service import (
    create_user,
    delete_user,
    get_user_by_id,
    list_users,
    update_user,
)
from app.services.monitoring_access import (
    assign_user_monitoring_site,
    list_user_monitoring_site_access,
    remove_user_monitoring_site,
)

router = APIRouter(prefix="/users", tags=["users"])


def _role_read(role: Role) -> RoleRead:
    return RoleRead(
        id=role.id,
        name=role.name,
        description=role.description,
        is_system=role.is_system,
        created_at=role.created_at,
        permissions=[assignment.permission for assignment in role.role_permissions],
    )


@router.post("", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def create_new_user(
    data: UserCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("users:write")),
) -> User:
    if get_user_by_email(db, data.email):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")
    return create_user(db, data)


@router.get("", response_model=list[UserRead])
def read_users(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    is_active: bool | None = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("users:read")),
) -> list[User]:
    return list_users(db, skip=skip, limit=limit, is_active=is_active)


@router.get("/{user_id}", response_model=UserRead)
def read_user(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("users:read")),
) -> User:
    user = get_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


@router.put("/{user_id}", response_model=UserRead)
def update_existing_user(
    user_id: int,
    data: UserUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("users:write")),
) -> User:
    user = get_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if data.email and data.email != user.email:
        if get_user_by_email(db, data.email):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")
    return update_user(db, user, data)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_existing_user(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("users:write")),
) -> None:
    user = get_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    delete_user(db, user)


@router.get("/{user_id}/roles", response_model=list[RoleRead])
def read_user_roles(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_any_permission("users:read", "users.read")),
) -> list[RoleRead]:
    user = get_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return [_role_read(assignment.role) for assignment in user.user_roles]


@router.post("/{user_id}/roles", response_model=RoleRead)
def assign_user_role(
    user_id: int,
    body: UserRoleAssign,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("users:write", "users.update")
    ),
) -> RoleRead:
    user = get_user_by_id(db, user_id)
    role = db.query(Role).filter(Role.id == body.role_id).first()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if role is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found")
    existing = db.query(UserRole).filter_by(user_id=user_id, role_id=role.id).first()
    if existing is None:
        db.add(UserRole(user_id=user_id, role_id=role.id, granted_by_id=current_user.id))
        db.commit()
    return _role_read(role)


@router.delete("/{user_id}/roles/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_user_role(
    user_id: int,
    role_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_any_permission("users:write", "users.update")),
) -> None:
    assignment = db.query(UserRole).filter_by(user_id=user_id, role_id=role_id).first()
    if assignment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role assignment not found")
    db.delete(assignment)
    db.commit()


@router.get("/{user_id}/factories", response_model=list[UserFactoryAccessRead])
def read_user_factories(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(
        require_any_permission("factories.assign_users", "access:read")
    ),
) -> list[UserFactoryAccessRead]:
    if get_user_by_id(db, user_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return db.query(UserFactoryAccess).filter_by(user_id=user_id).all()


@router.get(
    "/{user_id}/monitoring-sites", response_model=list[MonitoringSiteAccessRead]
)
def read_user_monitoring_sites(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(
        require_any_permission("factories.assign_users", "access:read")
    ),
) -> list[MonitoringSiteAccessRead]:
    if get_user_by_id(db, user_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return list_user_monitoring_site_access(db, user_id)


@router.post(
    "/{user_id}/monitoring-sites",
    response_model=MonitoringSiteAccessRead,
    status_code=status.HTTP_201_CREATED,
)
def assign_user_monitoring_site_access(
    user_id: int,
    body: MonitoringSiteAccessCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_any_permission("factories.assign_users", "access:assign")
    ),
) -> MonitoringSiteAccessRead:
    if get_user_by_id(db, user_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return assign_user_monitoring_site(
        db,
        user_id=user_id,
        data=body,
        granted_by_id=current_user.id,
    )


@router.delete(
    "/{user_id}/monitoring-sites/{monitoring_site_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_user_monitoring_site_access(
    user_id: int,
    monitoring_site_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(
        require_any_permission("factories.assign_users", "access:assign")
    ),
) -> None:
    if not remove_user_monitoring_site(
        db, user_id=user_id, monitoring_site_id=monitoring_site_id
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Monitoring-site assignment not found",
        )
