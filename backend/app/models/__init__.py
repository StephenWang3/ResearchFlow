from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    Float,
    Text,
    ForeignKey,
    JSON,
    Boolean,
    UniqueConstraint,
)
from sqlalchemy.sql import func
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    username = Column(String(100), unique=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Group(Base):
    __tablename__ = "groups"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    description = Column(Text)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class GroupMember(Base):
    __tablename__ = "group_members"
    __table_args__ = (UniqueConstraint("group_id", "user_id", name="uq_group_member"),)

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("groups.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    role = Column(String(20), nullable=False, default="member")  # owner/admin/member
    joined_at = Column(DateTime(timezone=True), server_default=func.now())


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(500), nullable=False)
    file_path = Column(String(1000), nullable=False)
    file_hash = Column(String(64), unique=True, index=True)
    file_size = Column(Integer, nullable=False)
    page_count = Column(Integer, default=0)

    # 元数据（预留）
    doi = Column(String(100))
    authors = Column(Text)  # JSON 存储
    journal = Column(String(200))
    publication_year = Column(Integer)
    abstract = Column(Text)

    owner_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class GroupDocument(Base):
    __tablename__ = "group_documents"
    __table_args__ = (
        UniqueConstraint("group_id", "document_id", "status", name="uq_group_document_status"),
    )

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("groups.id"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("documents.id"), nullable=False, index=True)
    shared_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="active")  # active/archived
    shared_at = Column(DateTime(timezone=True), server_default=func.now())
    unshared_at = Column(DateTime(timezone=True))


class Annotation(Base):
    __tablename__ = "annotations"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    group_id = Column(Integer, ForeignKey("groups.id"), nullable=True, index=True)
    source_annotation_id = Column(Integer, ForeignKey("annotations.id"), nullable=True, index=True)

    # 标注类型: highlight, underline, rectangle, text, ink, note
    type = Column(String(20), nullable=False)
    page_number = Column(Integer, nullable=False)

    # 归一化坐标 (JSON)
    coordinates = Column(JSON, nullable=False, default={})

    color = Column(String(20), default="#FFEB3B")
    stroke_width = Column(Float, default=2.0)
    content = Column(Text)
    is_locked = Column(Boolean, nullable=False, default=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class AnnotationConnection(Base):
    __tablename__ = "annotation_connections"

    id = Column(Integer, primary_key=True, index=True)
    source_annotation_id = Column(Integer, ForeignKey("annotations.id"))
    target_annotation_id = Column(Integer, ForeignKey("annotations.id"))
    relation_type = Column(String(50))

    created_at = Column(DateTime(timezone=True), server_default=func.now())


class KnowledgeGraph(Base):
    __tablename__ = "knowledge_graphs"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id"), unique=True)

    nodes = Column(JSON, default=[])
    edges = Column(JSON, default=[])
    layout_config = Column(JSON, default={})

    updated_at = Column(DateTime(timezone=True), server_default=func.now())
