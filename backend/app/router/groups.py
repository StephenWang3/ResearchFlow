from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Group, GroupMember, User
from app.schemas import (
    DocumentListResponse,
    AnnotationSyncResponse,
    GroupCreate,
    GroupDocumentResponse,
    GroupDocumentShareRequest,
    GroupDocumentShareResponse,
    GroupDetailResponse,
    GroupMemberInfo,
    GroupMemberRoleUpdate,
    OwnershipTransferRequest,
    GroupResponse,
    GroupUpdate,
)
from app.services.auth_service import get_current_user
from app.services.document_service import DocumentService

router = APIRouter(prefix="/groups", tags=["小组"])


async def _ensure_member(group_id: int, user_id: int, db: AsyncSession) -> GroupMember:
    membership_result = await db.execute(
        select(GroupMember).where(
            GroupMember.group_id == group_id,
            GroupMember.user_id == user_id,
        )
    )
    membership = membership_result.scalar_one_or_none()
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="你不是该小组成员",
        )
    return membership


def _is_manager_role(role: str) -> bool:
    return role in {"owner", "admin"}


async def _ensure_manager(group_id: int, user_id: int, db: AsyncSession) -> GroupMember:
    membership = await _ensure_member(group_id, user_id, db)
    if not _is_manager_role(membership.role):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="仅创建者或管理员可执行此操作",
        )
    return membership


async def _group_member_count(group_id: int, db: AsyncSession) -> int:
    count_result = await db.execute(
        select(func.count(GroupMember.id)).where(GroupMember.group_id == group_id)
    )
    return count_result.scalar_one()


async def _build_group_response(group_id: int, db: AsyncSession) -> GroupResponse:
    group = await db.get(Group, group_id)
    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="小组不存在",
        )
    member_count = await _group_member_count(group_id, db)
    return GroupResponse(
        id=group.id,
        name=group.name,
        description=group.description,
        owner_id=group.owner_id,
        created_at=group.created_at,
        updated_at=group.updated_at,
        member_count=member_count,
    )


@router.get("", response_model=List[GroupResponse])
async def list_groups(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    groups_result = await db.execute(
        select(Group)
        .join(GroupMember, GroupMember.group_id == Group.id)
        .where(GroupMember.user_id == current_user.id)
        .order_by(Group.created_at.desc())
    )
    groups = groups_result.scalars().all()
    if not groups:
        return []

    group_ids = [group.id for group in groups]
    count_result = await db.execute(
        select(GroupMember.group_id, func.count(GroupMember.id))
        .where(GroupMember.group_id.in_(group_ids))
        .group_by(GroupMember.group_id)
    )
    count_map = {group_id: count for group_id, count in count_result.all()}

    return [
        GroupResponse(
            id=group.id,
            name=group.name,
            description=group.description,
            owner_id=group.owner_id,
            created_at=group.created_at,
            updated_at=group.updated_at,
            member_count=count_map.get(group.id, 0),
        )
        for group in groups
    ]


@router.post("", response_model=GroupResponse)
async def create_group(
    data: GroupCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    group_name = data.name.strip()
    if not group_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="小组名称不能为空",
        )

    group = Group(
        name=group_name,
        description=data.description.strip() if data.description else None,
        owner_id=current_user.id,
    )
    db.add(group)
    await db.flush()

    db.add(
        GroupMember(
            group_id=group.id,
            user_id=current_user.id,
            role="owner",
        )
    )

    await db.commit()
    await db.refresh(group)

    return GroupResponse(
        id=group.id,
        name=group.name,
        description=group.description,
        owner_id=group.owner_id,
        created_at=group.created_at,
        updated_at=group.updated_at,
        member_count=1,
    )


@router.post("/{group_id}/join", response_model=GroupResponse)
async def join_group(
    group_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    group = await db.get(Group, group_id)
    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="小组不存在",
        )

    existing_result = await db.execute(
        select(GroupMember).where(
            GroupMember.group_id == group_id,
            GroupMember.user_id == current_user.id,
        )
    )
    existing = existing_result.scalar_one_or_none()
    if existing:
        return await _build_group_response(group_id, db)

    db.add(GroupMember(group_id=group_id, user_id=current_user.id, role="member"))
    await db.commit()
    await db.refresh(group)

    return await _build_group_response(group_id, db)


@router.put("/{group_id}", response_model=GroupResponse)
async def update_group(
    group_id: int,
    data: GroupUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _ensure_manager(group_id, current_user.id, db)

    group = await db.get(Group, group_id)
    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="小组不存在",
        )

    if data.name is not None:
        group_name = data.name.strip()
        if not group_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="小组名称不能为空",
            )
        group.name = group_name

    if data.description is not None:
        group.description = data.description.strip() if data.description else None

    await db.commit()
    await db.refresh(group)
    return await _build_group_response(group_id, db)


@router.post("/{group_id}/transfer-ownership", response_model=GroupResponse)
async def transfer_group_ownership(
    group_id: int,
    data: OwnershipTransferRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if data.new_owner_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="不能转让给自己",
        )

    async with db.begin():
        group_result = await db.execute(
            select(Group).where(Group.id == group_id).with_for_update()
        )
        group = group_result.scalar_one_or_none()
        if not group:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="小组不存在",
            )

        current_member_result = await db.execute(
            select(GroupMember)
            .where(
                GroupMember.group_id == group_id,
                GroupMember.user_id == current_user.id,
            )
            .with_for_update()
        )
        current_member = current_member_result.scalar_one_or_none()
        if not current_member:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="你不是该小组成员",
            )
        if not _is_manager_role(current_member.role):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="仅创建者或管理员可转让组长权限",
            )

        new_owner_member_result = await db.execute(
            select(GroupMember)
            .where(
                GroupMember.group_id == group_id,
                GroupMember.user_id == data.new_owner_id,
            )
            .with_for_update()
        )
        new_owner_member = new_owner_member_result.scalar_one_or_none()
        if not new_owner_member:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="新组长必须是小组成员",
            )

        group.owner_id = data.new_owner_id
        current_member.role = "member"
        new_owner_member.role = "owner"

    return await _build_group_response(group_id, db)


@router.post("/{group_id}/leave")
async def leave_group(
    group_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _ensure_member(group_id, current_user.id, db)
    if member.role == "owner":
        member_count = await _group_member_count(group_id, db)
        if member_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="请使用解散小组",
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="请先转让组长权限",
        )

    await db.delete(member)
    await db.commit()
    return {"message": "已退出小组"}


@router.delete("/{group_id}")
async def delete_group(
    group_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    async with db.begin():
        group_result = await db.execute(
            select(Group).where(Group.id == group_id).with_for_update()
        )
        group = group_result.scalar_one_or_none()
        if not group:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="小组不存在",
            )

        owner_member_result = await db.execute(
            select(GroupMember)
            .where(
                GroupMember.group_id == group_id,
                GroupMember.user_id == current_user.id,
            )
            .with_for_update()
        )
        owner_member = owner_member_result.scalar_one_or_none()
        if not owner_member:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="你不是该小组成员",
            )
        if not _is_manager_role(owner_member.role):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="仅创建者或管理员可解散小组",
            )

        members_result = await db.execute(
            select(GroupMember)
            .where(GroupMember.group_id == group_id)
            .with_for_update()
        )
        members = members_result.scalars().all()
        if len(members) != 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="仅当小组只剩组长时可解散",
            )

        await db.execute(delete(GroupMember).where(GroupMember.group_id == group_id))
        await db.delete(group)

    return {"message": "小组已解散"}


@router.patch("/{group_id}/members/{member_user_id}/role", response_model=GroupDetailResponse)
async def update_member_role(
    group_id: int,
    member_user_id: int,
    data: GroupMemberRoleUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    target_role = data.role.strip().lower()
    if target_role not in {"admin", "member"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="角色仅支持 admin 或 member",
        )

    await _ensure_manager(group_id, current_user.id, db)

    target_result = await db.execute(
        select(GroupMember).where(
            GroupMember.group_id == group_id,
            GroupMember.user_id == member_user_id,
        )
    )
    target_member = target_result.scalar_one_or_none()
    if not target_member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="成员不存在",
        )
    if target_member.role == "owner":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="不能直接修改创建者角色",
        )

    target_member.role = target_role
    await db.commit()

    return await get_group_detail(group_id, current_user, db)


@router.delete("/{group_id}/members/{member_user_id}")
async def remove_member(
    group_id: int,
    member_user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if member_user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="不能移除自己，请使用退出小组",
        )

    await _ensure_manager(group_id, current_user.id, db)

    target_result = await db.execute(
        select(GroupMember).where(
            GroupMember.group_id == group_id,
            GroupMember.user_id == member_user_id,
        )
    )
    target_member = target_result.scalar_one_or_none()
    if not target_member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="成员不存在",
        )
    if target_member.role == "owner":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="不能直接移除创建者，请先转让组长权限",
        )

    await db.delete(target_member)
    await db.commit()
    return {"message": "成员已移除"}


@router.get("/{group_id}/documents", response_model=DocumentListResponse)
async def get_group_documents(
    group_id: int,
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _ensure_member(group_id, current_user.id, db)
    service = DocumentService(db)
    rows, total = await service.get_group_documents(group_id, current_user.id, skip=skip, limit=limit)
    documents = [
        GroupDocumentResponse(
            id=document.id,
            title=document.title,
            file_path=document.file_path,
            file_hash=document.file_hash,
            file_size=document.file_size,
            page_count=document.page_count,
            doi=document.doi,
            authors=document.authors,
            journal=document.journal,
            publication_year=document.publication_year,
            abstract=document.abstract,
            owner_id=document.owner_id,
            created_at=document.created_at,
            updated_at=document.updated_at,
            group_id=group_doc.group_id,
            shared_by_user_id=group_doc.shared_by_user_id,
            shared_at=group_doc.shared_at,
            status=group_doc.status,
        )
        for document, group_doc in rows
    ]
    return {"documents": documents, "total": total}


@router.post("/{group_id}/documents/{document_id}/share", response_model=GroupDocumentShareResponse)
async def share_group_document(
    group_id: int,
    document_id: int,
    data: GroupDocumentShareRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _ensure_manager(group_id, current_user.id, db)
    service = DocumentService(db)
    relation, copied_count, skipped_count, already_shared = await service.share_document_to_group(
        document_id,
        group_id,
        current_user.id,
        copy_annotations=data.copy_annotations,
    )
    if not relation:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="仅文档上传者且具备小组管理权限时可分享",
        )
    document = await service.get_document_by_id(document_id)
    return GroupDocumentShareResponse(
        document=GroupDocumentResponse(
            id=document.id,
            title=document.title,
            file_path=document.file_path,
            file_hash=document.file_hash,
            file_size=document.file_size,
            page_count=document.page_count,
            doi=document.doi,
            authors=document.authors,
            journal=document.journal,
            publication_year=document.publication_year,
            abstract=document.abstract,
            owner_id=document.owner_id,
            created_at=document.created_at,
            updated_at=document.updated_at,
            group_id=relation.group_id,
            shared_by_user_id=relation.shared_by_user_id,
            shared_at=relation.shared_at,
            status=relation.status,
        ),
        copied_annotation_count=copied_count,
        skipped_annotation_count=skipped_count,
        already_shared=already_shared,
    )


@router.post("/{group_id}/documents/{document_id}/unshare")
async def unshare_group_document(
    group_id: int,
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _ensure_manager(group_id, current_user.id, db)
    service = DocumentService(db)
    success = await service.unshare_document_from_group(document_id, group_id, current_user.id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="该文档不在小组共享列表中",
        )
    return {"message": "已取消分享，相关组标注已冻结"}


@router.post("/{group_id}/documents/{document_id}/sync-annotations", response_model=AnnotationSyncResponse)
async def sync_document_annotations(
    group_id: int,
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _ensure_manager(group_id, current_user.id, db)
    service = DocumentService(db)
    copied_count, skipped_count = await service.sync_personal_annotations_to_group(
        document_id=document_id,
        group_id=group_id,
        user_id=current_user.id,
    )

    if copied_count == 0:
        return AnnotationSyncResponse(
            copied_annotation_count=0,
            skipped_annotation_count=skipped_count,
            message="没有新增标注可同步",
        )

    return AnnotationSyncResponse(
        copied_annotation_count=copied_count,
        skipped_annotation_count=skipped_count,
        message="同步新增标注成功",
    )


@router.get("/{group_id}", response_model=GroupDetailResponse)
async def get_group_detail(
    group_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _ensure_member(group_id, current_user.id, db)

    group = await db.get(Group, group_id)
    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="小组不存在",
        )

    members_result = await db.execute(
        select(GroupMember, User)
        .join(User, User.id == GroupMember.user_id)
        .where(GroupMember.group_id == group_id)
        .order_by(GroupMember.joined_at.asc())
    )
    rows = members_result.all()

    members = [
        GroupMemberInfo(
            user_id=user.id,
            username=user.username,
            email=user.email,
            role=member.role,
            joined_at=member.joined_at,
        )
        for member, user in rows
    ]

    return GroupDetailResponse(
        id=group.id,
        name=group.name,
        description=group.description,
        owner_id=group.owner_id,
        created_at=group.created_at,
        updated_at=group.updated_at,
        member_count=len(members),
        members=members,
    )


@router.get("/{group_id}/members", response_model=List[GroupMemberInfo])
async def list_group_members(
    group_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _ensure_member(group_id, current_user.id, db)

    members_result = await db.execute(
        select(GroupMember, User)
        .join(User, User.id == GroupMember.user_id)
        .where(GroupMember.group_id == group_id)
        .order_by(GroupMember.joined_at.asc())
    )
    rows = members_result.all()

    return [
        GroupMemberInfo(
            user_id=user.id,
            username=user.username,
            email=user.email,
            role=member.role,
            joined_at=member.joined_at,
        )
        for member, user in rows
    ]
