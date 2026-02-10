import hashlib
import aiofiles
import re
from pathlib import Path
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from fastapi import UploadFile

from app.models import Document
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
        """获取用户文档列表"""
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

    async def get_document(self, document_id: int, user_id: int) -> Optional[Document]:
        """获取单个文档"""
        result = await self.db.execute(
            select(Document).where(
                Document.id == document_id,
                Document.owner_id == user_id,
            )
        )
        return result.scalar_one_or_none()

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

    async def delete_document(self, document_id: int, user_id: int) -> bool:
        """删除文档"""
        document = await self.get_document(document_id, user_id)
        if not document:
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
