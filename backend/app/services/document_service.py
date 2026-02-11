import hashlib
import aiofiles
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from fastapi import UploadFile

from app.models import Annotation, Document, GroupDocument, GroupMember
from app.config import settings


def count_pdf_pages(file_path: Path) -> int:
    """
    简单计算 PDF 页数
    通过解析 PDF 内部的页面计数来获取页数
    """
    try:
        with open(file_path, 'rb') as f:
            content = f.read()
            # PDF 页数通常在 /Type /Pages 对象中
            # 搜索 pattern: /Count X 其中 X 是数字
            matches = re.findall(rb'/Count\s+(\d+)', content)
            if matches:
                # 返回最大的计数（通常是最准确的）
                return max(int(m) for m in matches)
            return 0
    except Exception:
        return 0


class DocumentService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.storage_path = Path(settings.STORAGE_PATH) / "documents"
        self.storage_path.mkdir(parents=True, exist_ok=True)

    async def get_documents(
        self, user_id: int, skip: int = 0, limit: int = 100
    ) -> tuple[list[Document], int]:
        """获取用户个人文档列表"""
        # 获取总数
        count_result = await self.db.execute(
            select(Document).where(Document.owner_id == user_id)
        )
        total = len(count_result.scalars().all())

        # 获取分页数据
        result = await self.db.execute(
            select(Document)
            .where(Document.owner_id == user_id)
            .offset(skip)
            .limit(limit)
        )
        documents = result.scalars().all()

        return list(documents), total

    async def _is_group_member(self, group_id: int, user_id: int) -> bool:
        result = await self.db.execute(
            select(GroupMember).where(
                GroupMember.group_id == group_id,
                GroupMember.user_id == user_id,
            )
        )
        return result.scalar_one_or_none() is not None

    async def _is_group_manager(self, group_id: int, user_id: int) -> bool:
        result = await self.db.execute(
            select(GroupMember).where(
                GroupMember.group_id == group_id,
                GroupMember.user_id == user_id,
            )
        )
        member = result.scalar_one_or_none()
        return member is not None and member.role in {"owner", "admin"}

    async def _is_active_group_document(self, group_id: int, document_id: int) -> bool:
        result = await self.db.execute(
            select(GroupDocument).where(
                GroupDocument.group_id == group_id,
                GroupDocument.document_id == document_id,
                GroupDocument.status == "active",
            )
        )
        return result.scalar_one_or_none() is not None

    async def get_group_documents(
        self, group_id: int, user_id: int, skip: int = 0, limit: int = 100
    ) -> tuple[list[tuple[Document, GroupDocument]], int]:
        """获取小组文档列表"""
        if not await self._is_group_member(group_id, user_id):
            return [], 0

        count_result = await self.db.execute(
            select(GroupDocument).where(
                GroupDocument.group_id == group_id,
                GroupDocument.status == "active",
            )
        )
        total = len(count_result.scalars().all())

        result = await self.db.execute(
            select(Document, GroupDocument)
            .join(GroupDocument, GroupDocument.document_id == Document.id)
            .where(
                GroupDocument.group_id == group_id,
                GroupDocument.status == "active",
            )
            .offset(skip)
            .limit(limit)
        )
        return result.all(), total

    async def get_document(
        self, document_id: int, user_id: int, group_id: Optional[int] = None
    ) -> Optional[Document]:
        """获取单个文档（个人上下文或小组上下文）"""
        if group_id is None:
            result = await self.db.execute(
                select(Document).where(
                    Document.id == document_id,
                    Document.owner_id == user_id,
                )
            )
            return result.scalar_one_or_none()

        if not await self._is_group_member(group_id, user_id):
            return None
        if not await self._is_active_group_document(group_id, document_id):
            return None

        return await self.get_document_by_id(document_id)

    async def get_document_by_id(self, document_id: int) -> Optional[Document]:
        """获取文档（不验证所有者）"""
        result = await self.db.execute(
            select(Document).where(Document.id == document_id)
        )
        return result.scalar_one_or_none()

    async def get_document_by_hash(self, file_hash: str) -> Optional[Document]:
        """通过 Hash 检查重复"""
        result = await self.db.execute(
            select(Document).where(Document.file_hash == file_hash)
        )
        return result.scalar_one_or_none()

    async def compute_file_hash(self, file: UploadFile) -> str:
        """计算文件 SHA-256 Hash"""
        hasher = hashlib.sha256()
        # UploadFile 不支持 async for，使用同步读取
        content = await file.read()
        hasher.update(content)
        await file.seek(0)
        return hasher.hexdigest()

    async def upload_document(
        self, file: UploadFile, user_id: int
    ) -> Document:
        """上传文档"""
        # 计算 Hash
        file_hash = await self.compute_file_hash(file)

        # 检查重复
        existing = await self.get_document_by_hash(file_hash)
        if existing:
            return existing

        # 保存文件
        file_path = self.storage_path / f"{file_hash}.pdf"
        async with aiofiles.open(file_path, "wb") as f:
            await file.seek(0)
            while chunk := await file.read(1024 * 1024):  # 1MB chunks
                await f.write(chunk)

        # 获取 PDF 页数
        page_count = count_pdf_pages(file_path)

        # 创建记录
        document = Document(
            title=file.filename or "Untitled",
            file_path=str(file_path),
            file_hash=file_hash,
            file_size=file.size or 0,
            page_count=page_count,
            owner_id=user_id,
        )

        self.db.add(document)
        await self.db.commit()
        await self.db.refresh(document)

        return document

    async def share_document_to_group(
        self, document_id: int, group_id: int, user_id: int, copy_annotations: bool = False
    ) -> tuple[Optional[GroupDocument], int, int, bool]:
        """分享到小组（上传者 + 组管理者），可选复制个人标注"""
        document = await self.get_document_by_id(document_id)
        if not document or document.owner_id != user_id:
            return None, 0, 0, False

        if not await self._is_group_manager(group_id, user_id):
            return None, 0, 0, False

        existing_result = await self.db.execute(
            select(GroupDocument).where(
                GroupDocument.group_id == group_id,
                GroupDocument.document_id == document_id,
            )
        )
        rows = existing_result.scalars().all()
        active = next((row for row in rows if row.status == "active"), None)
        already_shared = active is not None
        if active:
            if copy_annotations:
                copied, skipped = await self.sync_personal_annotations_to_group(
                    document_id=document_id,
                    group_id=group_id,
                    user_id=user_id,
                )
                return active, copied, skipped, True
            return active, 0, 0, True

        archived = next((row for row in rows if row.status == "archived"), None)
        if archived:
            archived.status = "active"
            archived.unshared_at = None
            archived.shared_by_user_id = user_id
            archived.shared_at = datetime.now(timezone.utc)
            await self.db.commit()
            await self.db.refresh(archived)
            copied = skipped = 0
            if copy_annotations:
                copied, skipped = await self.sync_personal_annotations_to_group(
                    document_id=document_id,
                    group_id=group_id,
                    user_id=user_id,
                )
            return archived, copied, skipped, already_shared

        relation = GroupDocument(
            group_id=group_id,
            document_id=document_id,
            shared_by_user_id=user_id,
            status="active",
        )
        self.db.add(relation)
        await self.db.commit()
        await self.db.refresh(relation)
        copied = skipped = 0
        if copy_annotations:
            copied, skipped = await self.sync_personal_annotations_to_group(
                document_id=document_id,
                group_id=group_id,
                user_id=user_id,
            )
        return relation, copied, skipped, already_shared

    async def unshare_document_from_group(
        self, document_id: int, group_id: int, user_id: int
    ) -> bool:
        """取消分享并冻结该组标注"""
        if not await self._is_group_manager(group_id, user_id):
            return False

        result = await self.db.execute(
            select(GroupDocument).where(
                GroupDocument.group_id == group_id,
                GroupDocument.document_id == document_id,
                GroupDocument.status == "active",
            )
        )
        relation = result.scalar_one_or_none()
        if not relation:
            return False

        relation.status = "archived"
        relation.unshared_at = datetime.now(timezone.utc)

        ann_result = await self.db.execute(
            select(Annotation).where(
                Annotation.group_id == group_id,
                Annotation.document_id == document_id,
            )
        )
        for ann in ann_result.scalars().all():
            ann.is_locked = True

        await self.db.commit()
        return True

    async def sync_personal_annotations_to_group(
        self, document_id: int, group_id: int, user_id: int
    ) -> tuple[int, int]:
        """将当前用户个人标注增量同步到小组（仅新增）"""
        if not await self._is_group_manager(group_id, user_id):
            return 0, 0
        if not await self._is_active_group_document(group_id, document_id):
            return 0, 0

        personal_result = await self.db.execute(
            select(Annotation).where(
                Annotation.document_id == document_id,
                Annotation.user_id == user_id,
                Annotation.group_id.is_(None),
            )
        )
        personal_annotations = personal_result.scalars().all()
        if not personal_annotations:
            return 0, 0

        existing_result = await self.db.execute(
            select(Annotation.source_annotation_id).where(
                Annotation.document_id == document_id,
                Annotation.group_id == group_id,
                Annotation.user_id == user_id,
                Annotation.source_annotation_id.is_not(None),
            )
        )
        existing_source_ids = {
            source_id for source_id in existing_result.scalars().all() if source_id is not None
        }

        copied = 0
        skipped = 0
        for ann in personal_annotations:
            if ann.id in existing_source_ids:
                skipped += 1
                continue

            new_ann = Annotation(
                document_id=ann.document_id,
                user_id=user_id,
                group_id=group_id,
                source_annotation_id=ann.id,
                type=ann.type,
                page_number=ann.page_number,
                coordinates=ann.coordinates,
                color=ann.color,
                stroke_width=ann.stroke_width,
                content=ann.content,
                is_locked=False,
            )
            self.db.add(new_ann)
            copied += 1

        await self.db.commit()
        return copied, skipped

    async def delete_document(self, document_id: int, user_id: int) -> bool:
        """删除个人文档（若被组引用则禁止）"""
        document = await self.get_document(document_id, user_id)
        if not document:
            return False

        active_refs = await self.db.execute(
            select(GroupDocument).where(
                GroupDocument.document_id == document_id,
                GroupDocument.status == "active",
            )
        )
        if active_refs.scalars().first():
            return False

        # 删除文件
        file_path = Path(document.file_path)
        if file_path.exists():
            file_path.unlink()

        # 删除记录
        await self.db.delete(document)
        await self.db.commit()

        return True

    async def get_document_file_path(self, document_id: int) -> Optional[str]:
        """获取文档文件路径"""
        document = await self.get_document_by_id(document_id)
        if document:
            return document.file_path
        return None
