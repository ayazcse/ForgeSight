"""Organization-scoped authentication and role-based access control."""
import re
from datetime import datetime, timezone
from dataclasses import dataclass
from uuid import uuid4

import jwt
from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .database import get_db
from .models import AuditLog, Membership, Organization, User
from .security import (
    SecurityConfigurationError,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
    get_jwt_secret,
)

router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])
organization_router = APIRouter(prefix="/api/v1/organization", tags=["organization"])
VALID_ROLES = {"owner", "admin", "engineer", "operator", "viewer"}
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


@dataclass(frozen=True)
class Actor:
    user_id: str
    email: str
    full_name: str
    organization_id: str
    organization_name: str
    role: str


class RegisterRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=254)
    organization_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=12, max_length=256)


class LoginRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=12, max_length=256)
    organization_id: str | None = None


class MemberCreateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    email: str = Field(min_length=5, max_length=254)
    role: str = Field(default="viewer", min_length=4, max_length=20)


class MemberRoleRequest(BaseModel):
    role: str = Field(min_length=4, max_length=20)


def utc_iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None or value.utcoffset() is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat()


def write_audit(
    db: Session,
    organization_id: str,
    actor_id: str | None,
    action: str,
    entity_type: str,
    entity_id: str | None = None,
    details: dict | None = None,
) -> None:
    db.add(AuditLog(
        organization_id=organization_id,
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details or {},
    ))


def _validate_email(email: str) -> str:
    normalized = email.strip().lower()
    if not EMAIL_RE.fullmatch(normalized):
        raise HTTPException(status_code=422, detail="Enter a valid email address.")
    return normalized


def _slugify(name: str) -> str:
    value = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:100]
    return value or "plant"


def get_current_actor(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> Actor:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")
    token = authorization[7:].strip()
    try:
        claims = decode_access_token(token)
    except SecurityConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired access token.") from exc

    user = db.get(User, claims["sub"])
    organization = db.get(Organization, claims["org"])
    if not user or not user.is_active or not organization:
        raise HTTPException(status_code=401, detail="Account or organization is inactive.")
    membership = db.scalar(select(Membership).where(
        Membership.user_id == user.id,
        Membership.organization_id == organization.id,
    ))
    if not membership:
        raise HTTPException(status_code=403, detail="Organization membership is no longer active.")
    return Actor(
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        organization_id=organization.id,
        organization_name=organization.name,
        role=membership.role,
    )


def require_roles(*roles: str):
    def dependency(actor: Actor = Depends(get_current_actor)) -> Actor:
        if actor.role not in roles:
            raise HTTPException(status_code=403, detail="Your role does not allow this action.")
        return actor
    return dependency



def ensure_auth_ready() -> None:
    try:
        get_jwt_secret()
    except SecurityConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


def _token_response(user: User, organization: Organization, membership: Membership) -> dict:
    try:
        token = create_access_token(
            user_id=user.id,
            email=user.email,
            organization_id=organization.id,
            role=membership.role,
        )
    except SecurityConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": 1800,
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name},
        "organization": {"id": organization.id, "name": organization.name},
        "role": membership.role,
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    ensure_auth_ready()
    email = _validate_email(payload.email)
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    try:
        password_hash = hash_password(payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    organization_name = payload.organization_name.strip()
    slug = f"{_slugify(organization_name)}-{uuid4().hex[:6]}"
    organization = Organization(name=organization_name, slug=slug)
    user = User(email=email, full_name=payload.full_name, password_hash=password_hash)
    try:
        db.add_all([organization, user])
        db.flush()
        membership = Membership(
            organization_id=organization.id,
            user_id=user.id,
            role="owner",
        )
        db.add(membership)
        write_audit(db, organization.id, user.id, "organization.registered", "organization", organization.id)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Account registration conflicted with an existing record.") from exc
    db.refresh(user)
    db.refresh(organization)
    db.refresh(membership)
    return _token_response(user, organization, membership)


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    ensure_auth_ready()
    email = _validate_email(payload.email)
    user = db.scalar(select(User).where(User.email == email))
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")

    query = select(Membership, Organization).join(
        Organization, Membership.organization_id == Organization.id
    ).where(Membership.user_id == user.id)
    if payload.organization_id:
        query = query.where(Membership.organization_id == payload.organization_id)
    result = db.execute(query.order_by(Organization.created_at.asc())).first()
    if not result:
        raise HTTPException(status_code=403, detail="No active organization membership was found.")
    membership, organization = result
    write_audit(db, organization.id, user.id, "user.login", "user", user.id)
    db.commit()
    return _token_response(user, organization, membership)


@router.get("/me")
def me(actor: Actor = Depends(get_current_actor)):
    return {
        "user": {"id": actor.user_id, "email": actor.email, "full_name": actor.full_name},
        "organization": {"id": actor.organization_id, "name": actor.organization_name},
        "role": actor.role,
    }


@organization_router.get("/members")
def list_members(
    actor: Actor = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(Membership, User)
        .join(User, Membership.user_id == User.id)
        .where(Membership.organization_id == actor.organization_id)
        .order_by(User.email.asc())
    ).all()
    return {
        "items": [
            {
                "membership_id": member.id,
                "user_id": user.id,
                "email": user.email,
                "full_name": user.full_name,
                "role": member.role,
                "is_active": user.is_active,
                "created_at": utc_iso(member.created_at),
            }
            for member, user in rows
        ]
    }


@organization_router.post("/members", status_code=status.HTTP_201_CREATED)
def add_member(
    payload: MemberCreateRequest,
    actor: Actor = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
):
    email = _validate_email(payload.email)
    if payload.role not in VALID_ROLES - {"owner"}:
        raise HTTPException(status_code=422, detail="Only an owner can assign the owner role.")
    if actor.role == "admin" and payload.role == "admin":
        raise HTTPException(status_code=403, detail="Only an owner can appoint another administrator.")
    user = db.scalar(select(User).where(User.email == email))
    if not user:
        raise HTTPException(status_code=404, detail="User must create an account before being added.")
    existing = db.scalar(select(Membership).where(
        Membership.organization_id == actor.organization_id,
        Membership.user_id == user.id,
    ))
    if existing:
        raise HTTPException(status_code=409, detail="User is already a member of this organization.")
    member = Membership(
        organization_id=actor.organization_id,
        user_id=user.id,
        role=payload.role,
    )
    db.add(member)
    write_audit(db, actor.organization_id, actor.user_id, "membership.created", "membership", member.id, {"email": email, "role": payload.role})
    db.commit()
    db.refresh(member)
    return {"membership_id": member.id, "user_id": user.id, "email": user.email, "role": member.role}


@organization_router.patch("/members/{membership_id}")
def update_member_role(
    membership_id: str,
    payload: MemberRoleRequest,
    actor: Actor = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
):
    if payload.role not in VALID_ROLES - {"owner"}:
        raise HTTPException(status_code=422, detail="The owner role cannot be assigned through this endpoint.")
    member = db.scalar(select(Membership).where(
        Membership.id == membership_id,
        Membership.organization_id == actor.organization_id,
    ))
    if not member:
        raise HTTPException(status_code=404, detail="Membership was not found.")
    if member.role == "owner":
        raise HTTPException(status_code=403, detail="The organization owner role cannot be changed here.")
    if actor.role == "admin" and payload.role in {"admin"}:
        raise HTTPException(status_code=403, detail="Only an owner can appoint another administrator.")
    old_role = member.role
    member.role = payload.role
    write_audit(db, actor.organization_id, actor.user_id, "membership.role_changed", "membership", member.id, {"from": old_role, "to": payload.role})
    db.commit()
    return {"membership_id": member.id, "role": member.role}


@organization_router.delete("/members/{membership_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    membership_id: str,
    actor: Actor = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
):
    member = db.scalar(select(Membership).where(
        Membership.id == membership_id,
        Membership.organization_id == actor.organization_id,
    ))
    if not member:
        raise HTTPException(status_code=404, detail="Membership was not found.")
    if member.role == "owner":
        raise HTTPException(status_code=403, detail="The organization owner cannot be removed.")
    if actor.role == "admin" and member.role == "admin":
        raise HTTPException(status_code=403, detail="Only an owner can remove an administrator.")
    write_audit(db, actor.organization_id, actor.user_id, "membership.removed", "membership", member.id)
    db.delete(member)
    db.commit()
