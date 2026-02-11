from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List

from app.database import get_db
from app.models import User
from app.services.auth_service import get_current_user
from app.services.document_service import DocumentService
from app.schemas import DocumentResponse, DocumentListResponse

router = APIRouter(prefix="/documents", tags=["文档管理"])


@router.get("", response_model=DocumentListResponse)
async def get_documents(
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """获取文档列表"""
    service = DocumentService(db)
    documents, total = await service.get_documents(
        user_id=current_user.id, skip=skip, limit=limit
    )
    return {
        "documents": documents,
        "total": total,
    }


@router.get("/{document_id}", response_model=DocumentResponse)
async def get_document(
    document_id: int,
    group_id: int | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """获取单个文档"""
    service = DocumentService(db)
    document = await service.get_document(document_id, current_user.id, group_id=group_id)
    if not document:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="文档不存在",
        )
    return document


@router.post("/upload", response_model=DocumentResponse)
async def upload_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """上传文档"""
    if not file.content_type == "application/pdf":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="只支持 PDF 文件",
        )

    service = DocumentService(db)
    document = await service.upload_document(file, current_user.id)
    return document


@router.delete("/{document_id}")
async def delete_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """删除文档"""
    service = DocumentService(db)
    success = await service.delete_document(document_id, current_user.id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="文档不存在或仍被小组引用",
        )
    return {"message": "删除成功"}


@router.get("/{document_id}/file")
async def download_document(
    document_id: int,
    group_id: int | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """下载文档文件"""
    service = DocumentService(db)
    document = await service.get_document(document_id, current_user.id, group_id=group_id)
    if not document:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="文档不存在",
        )

    file_path = await service.get_document_file_path(document_id)
    if not file_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="文件不存在",
        )

    return FileResponse(
        path=file_path,
        filename=document.title,
        media_type="application/pdf",
    )
