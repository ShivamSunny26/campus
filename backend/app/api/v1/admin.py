from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.config import settings
from app.db.session import get_db
from app.models.marketplace import Listing
from app.models.safety import AuditEvent, Report
from app.models.user import User

router = APIRouter()
admin_user = require_roles("admin")


async def admin_creator(user: User = Depends(admin_user)) -> User:
    allowed_emails = set(settings.ADMIN_CREATOR_EMAILS)
    if not allowed_emails or user.email.lower() not in allowed_emails:
        raise HTTPException(status_code=403, detail="Only the configured admin creator can promote administrators")
    return user


class PromoteAdminRequest(BaseModel):
    email: EmailStr


class UserStatusUpdate(BaseModel):
    is_active: bool | None = None
    is_banned: bool | None = None


class ListingStatusUpdate(BaseModel):
    status: str = Field(pattern="^(active|deleted)$")


class ReportStatusUpdate(BaseModel):
    status: str = Field(pattern="^(open|reviewing|resolved|dismissed)$")


def record_audit(db, actor, request, action, entity_type=None, entity_id=None, metadata=None):
    db.add(AuditEvent(
        actor_user_id=actor.id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        ip_address=request.client.host if request.client else None,
        metadata_json=metadata,
    ))


@router.post("/admins", status_code=200)
async def promote_admin(
    data: PromoteAdminRequest,
    request: Request,
    creator: User = Depends(admin_creator),
    db: AsyncSession = Depends(get_db),
):
    target_email = str(data.email).strip().lower()
    target = await db.scalar(select(User).where(func.lower(User.email) == target_email))
    if target is None:
        raise HTTPException(status_code=404, detail="User account not found. The person must register first.")
    if target.role == "admin":
        raise HTTPException(status_code=409, detail="This user is already an administrator.")
    previous_role = target.role
    target.role = "admin"
    record_audit(
        db, creator, request, "admin.promoted", "user", target.id,
        {"email": target.email, "from_role": previous_role, "to_role": "admin"},
    )
    await db.commit()
    return {"message": "Administrator access granted.", "user_id": str(target.id), "email": target.email, "role": target.role}


@router.get("/overview")
async def overview(admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    total_users = await db.scalar(select(func.count(User.id)))
    active_users = await db.scalar(select(func.count(User.id)).where(User.is_active.is_(True), User.is_banned.is_(False)))
    total_listings = await db.scalar(select(func.count(Listing.id)))
    active_listings = await db.scalar(select(func.count(Listing.id)).where(Listing.status == "active"))
    open_reports = await db.scalar(select(func.count(Report.id)).where(Report.status.in_(["open", "reviewing"])))
    total_reports = await db.scalar(select(func.count(Report.id)))
    return {
        "total_users": total_users or 0,
        "active_users": active_users or 0,
        "total_listings": total_listings or 0,
        "active_listings": active_listings or 0,
        "open_reports": open_reports or 0,
        "total_reports": total_reports or 0,
    }


@router.get("/users")
async def list_users(
    search: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(admin_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(User)
    if search:
        term = f"%{search.strip()}%"
        query = query.where(or_(User.full_name.ilike(term), User.email.ilike(term), User.campus_name.ilike(term)))
    total = await db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    users = list((await db.scalars(query.order_by(User.created_at.desc()).offset(offset).limit(limit))).all())
    return {
        "items": [{
            "id": str(user.id), "full_name": user.full_name, "email": user.email,
            "campus_name": user.campus_name, "role": user.role,
            "campus_verified": user.campus_verified, "is_active": user.is_active,
            "is_banned": user.is_banned, "created_at": user.created_at.isoformat(),
        } for user in users],
        "total": total or 0, "limit": limit, "offset": offset,
    }


@router.patch("/users/{user_id}/status")
async def update_user_status(
    user_id: UUID,
    data: UserStatusUpdate,
    request: Request,
    admin: User = Depends(admin_user),
    db: AsyncSession = Depends(get_db),
):
    if data.is_active is None and data.is_banned is None:
        raise HTTPException(422, "Provide is_active or is_banned")
    if user_id == admin.id:
        raise HTTPException(400, "You cannot change your own account status")
    target = await db.get(User, user_id)
    if not target:
        raise HTTPException(404, "User not found")
    changes = {}
    if data.is_active is not None:
        target.is_active = data.is_active
        changes["is_active"] = data.is_active
    if data.is_banned is not None:
        target.is_banned = data.is_banned
        changes["is_banned"] = data.is_banned
    record_audit(db, admin, request, "user.status.updated", "user", target.id, changes)
    await db.commit()
    return {"id": str(target.id), "is_active": target.is_active, "is_banned": target.is_banned}


@router.get("/listings")
async def list_all_listings(
    status: str | None = Query(default=None, max_length=20),
    search: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(admin_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(Listing, User.full_name, User.email).join(User, User.id == Listing.seller_id)
    if status:
        query = query.where(Listing.status == status)
    if search:
        term = f"%{search.strip()}%"
        query = query.where(or_(Listing.title.ilike(term), Listing.description.ilike(term), User.email.ilike(term)))
    total = await db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    rows = (await db.execute(query.order_by(Listing.created_at.desc()).offset(offset).limit(limit))).all()
    return {
        "items": [{
            "id": str(item.id), "seller_id": str(item.seller_id), "seller_name": seller_name,
            "seller_email": seller_email, "title": item.title, "description": item.description,
            "category": item.category, "price": str(item.price), "status": item.status,
            "quantity": item.quantity, "created_at": item.created_at.isoformat(),
        } for item, seller_name, seller_email in rows],
        "total": total or 0, "limit": limit, "offset": offset,
    }


@router.patch("/listings/{listing_id}/status")
async def update_listing_status(
    listing_id: UUID,
    data: ListingStatusUpdate,
    request: Request,
    admin: User = Depends(admin_user),
    db: AsyncSession = Depends(get_db),
):
    item = await db.get(Listing, listing_id)
    if not item:
        raise HTTPException(404, "Listing not found")
    previous = item.status
    item.status = data.status
    record_audit(db, admin, request, "listing.status.updated", "listing", item.id, {"from": previous, "to": data.status})
    await db.commit()
    return {"id": str(item.id), "status": item.status}


@router.get("/reports")
async def list_reports(
    status: str | None = Query(default=None, max_length=20),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(admin_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(Report, User.full_name, User.email).join(User, User.id == Report.reporter_id)
    if status:
        query = query.where(Report.status == status)
    total = await db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    rows = (await db.execute(query.order_by(Report.created_at.desc()).offset(offset).limit(limit))).all()
    return {
        "items": [{
            "id": str(item.id), "reporter_name": reporter_name, "reporter_email": reporter_email,
            "reported_user_id": str(item.reported_user_id) if item.reported_user_id else None,
            "listing_id": str(item.listing_id) if item.listing_id else None,
            "reason": item.reason, "details": item.details, "status": item.status,
            "created_at": item.created_at.isoformat(),
        } for item, reporter_name, reporter_email in rows],
        "total": total or 0, "limit": limit, "offset": offset,
    }


@router.patch("/reports/{report_id}/status")
async def update_report_status(
    report_id: UUID,
    data: ReportStatusUpdate,
    request: Request,
    admin: User = Depends(admin_user),
    db: AsyncSession = Depends(get_db),
):
    report = await db.get(Report, report_id)
    if not report:
        raise HTTPException(404, "Report not found")
    previous = report.status
    report.status = data.status
    record_audit(db, admin, request, "report.status.updated", "report", report.id, {"from": previous, "to": data.status})
    await db.commit()
    return {"id": str(report.id), "status": report.status}


@router.get("/audit-logs")
async def list_audit_logs(
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(admin_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(AuditEvent, User.full_name).outerjoin(User, User.id == AuditEvent.actor_user_id)
    total = await db.scalar(select(func.count(AuditEvent.id)))
    rows = (await db.execute(query.order_by(AuditEvent.created_at.desc()).offset(offset).limit(limit))).all()
    return {
        "items": [{
            "id": str(event.id), "actor_name": actor_name or "Deleted account",
            "action": event.action, "entity_type": event.entity_type,
            "entity_id": str(event.entity_id) if event.entity_id else None,
            "ip_address": event.ip_address, "metadata": event.metadata_json,
            "created_at": event.created_at.isoformat(),
        } for event, actor_name in rows],
        "total": total or 0, "limit": limit, "offset": offset,
    }
