from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from app.database import get_db
from app.models import User
from app.services.auth_service import get_current_user
from app.services.annotation_service import AnnotationService
from app.schemas import (
    AnnotationCreate,
    AnnotationUpdate,
    AnnotationResponse,
    ConnectionCreate,
    ConnectionResponse,
    KnowledgeGraphCreate,
    KnowledgeGraphResponse,
)

router = APIRouter(prefix="/annotations", tags=["标注管理"])


async def _attach_annotation_usernames(
    annotations: list,
    db: AsyncSession,
):
    user_ids = {annotation.user_id for annotation in annotations}
    if not user_ids:
        return annotations

    result = await db.execute(
        select(User.id, User.username).where(User.id.in_(user_ids))
    )
    username_map = {row.id: row.username for row in result}

    for annotation in annotations:
        annotation.username = username_map.get(annotation.user_id)
    return annotations


# ============ 标注 CRUD ============

@router.get("/doc/{document_id}", response_model=List[AnnotationResponse])
async def get_document_annotations(
    document_id: int,
    group_id: int | None = None,
    author_user_id: int | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """获取文档的所有标注"""
    service = AnnotationService(db)
    annotations = await service.get_annotations(
        document_id,
        current_user.id,
        group_id=group_id,
        author_user_id=author_user_id,
    )
    return await _attach_annotation_usernames(annotations, db)


@router.post("", response_model=AnnotationResponse)
async def create_annotation(
    data: AnnotationCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """创建标注"""
    service = AnnotationService(db)
    try:
        annotation = await service.create_annotation(data, current_user.id)
    except PermissionError:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="无权限在当前文档上下文创建标注",
        )
    annotation.username = current_user.username
    return annotation


@router.put("/{annotation_id}", response_model=AnnotationResponse)
async def update_annotation(
    annotation_id: int,
    data: AnnotationUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """更新标注"""
    service = AnnotationService(db)
    try:
        annotation = await service.update_annotation(annotation_id, data, current_user.id)
    except PermissionError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        )
    if not annotation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="标注不存在",
        )
    annotation.username = current_user.username
    return annotation


@router.delete("/{annotation_id}")
async def delete_annotation(
    annotation_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """删除标注"""
    service = AnnotationService(db)
    try:
        success = await service.delete_annotation(annotation_id, current_user.id)
    except PermissionError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        )
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="标注不存在",
        )
    return {"message": "删除成功"}


# ============ 关联管理 ============

@router.post("/connections", response_model=ConnectionResponse)
async def create_connection(
    data: ConnectionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """创建标注关联"""
    service = AnnotationService(db)
    connection = await service.create_connection(
        data.source_annotation_id,
        data.target_annotation_id,
        data.relation_type,
        current_user.id,
    )
    return connection


@router.get("/doc/{document_id}/connections", response_model=List[ConnectionResponse])
async def get_document_connections(
    document_id: int,
    group_id: int | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """获取文档的所有关联"""
    service = AnnotationService(db)
    connections = await service.get_connections(document_id, current_user.id, group_id=group_id)
    return connections


@router.delete("/connections/{connection_id}")
async def delete_connection(
    connection_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """删除关联"""
    service = AnnotationService(db)
    success = await service.delete_connection(connection_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="关联不存在",
        )
    return {"message": "删除成功"}
