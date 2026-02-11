from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, EmailStr


# ============ User Schemas ============

class UserBase(BaseModel):
    email: EmailStr
    username: str


class UserCreate(UserBase):
    password: str


class UserResponse(UserBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# ============ Auth Schemas ============

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class AuthResponse(Token):
    user: dict  # 包含用户信息


class TokenData(BaseModel):
    email: Optional[str] = None


# ============ Group Schemas ============

class GroupCreate(BaseModel):
    name: str
    description: Optional[str] = None


class GroupUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class OwnershipTransferRequest(BaseModel):
    new_owner_id: int


class GroupMemberRoleUpdate(BaseModel):
    role: str  # admin/member


class GroupMemberInfo(BaseModel):
    user_id: int
    username: str
    email: EmailStr
    role: str
    joined_at: datetime


class GroupResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    owner_id: int
    created_at: datetime
    updated_at: datetime
    member_count: int = 0

    class Config:
        from_attributes = True


class GroupDetailResponse(GroupResponse):
    members: List[GroupMemberInfo]


# ============ Document Schemas ============

class DocumentBase(BaseModel):
    title: str


class DocumentCreate(DocumentBase):
    pass


class DocumentResponse(DocumentBase):
    id: int
    file_path: str
    file_hash: str
    file_size: int
    page_count: int
    doi: Optional[str] = None
    authors: Optional[str] = None
    journal: Optional[str] = None
    publication_year: Optional[int] = None
    abstract: Optional[str] = None
    owner_id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class DocumentListResponse(BaseModel):
    documents: List[DocumentResponse]
    total: int


class GroupDocumentResponse(DocumentResponse):
    group_id: int
    shared_by_user_id: int
    shared_at: datetime
    status: str


class GroupDocumentShareRequest(BaseModel):
    copy_annotations: bool = False


class GroupDocumentShareResponse(BaseModel):
    document: GroupDocumentResponse
    copied_annotation_count: int = 0
    skipped_annotation_count: int = 0
    already_shared: bool = False


class AnnotationSyncResponse(BaseModel):
    copied_annotation_count: int = 0
    skipped_annotation_count: int = 0
    message: str


# ============ Annotation Schemas ============

class AnnotationType(str):
    HIGHLIGHT = "highlight"
    UNDERLINE = "underline"
    RECTANGLE = "rectangle"
    TEXT = "text"
    INK = "ink"
    NOTE = "note"


class CoordinatesBase(BaseModel):
    rects: Optional[List[dict]] = None
    x: Optional[float] = None
    y: Optional[float] = None
    width: Optional[float] = None
    height: Optional[float] = None
    paths: Optional[List[List[List[float]]]] = None


class AnnotationCreate(BaseModel):
    document_id: int
    group_id: Optional[int] = None
    type: str
    page_number: int
    coordinates: CoordinatesBase
    color: str = "#FFEB3B"
    stroke_width: float = 2.0
    content: Optional[str] = None


class AnnotationUpdate(BaseModel):
    type: Optional[str] = None
    coordinates: Optional[CoordinatesBase] = None
    color: Optional[str] = None
    stroke_width: Optional[float] = None
    content: Optional[str] = None


class AnnotationResponse(BaseModel):
    id: int
    document_id: int
    user_id: int
    username: Optional[str] = None
    group_id: Optional[int]
    source_annotation_id: Optional[int]
    type: str
    page_number: int
    coordinates: dict
    color: str
    stroke_width: float
    content: Optional[str]
    is_locked: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ============ Connection Schemas ============

class ConnectionCreate(BaseModel):
    source_annotation_id: int
    target_annotation_id: int
    relation_type: str = "related"


class ConnectionResponse(BaseModel):
    id: int
    source_annotation_id: int
    target_annotation_id: int
    relation_type: str
    created_at: datetime

    class Config:
        from_attributes = True


# ============ Knowledge Graph Schemas ============

class GraphNode(BaseModel):
    id: str
    type: str = "annotation"
    position: dict
    data: dict


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    relation_type: Optional[str] = None
    label: Optional[str] = None


class KnowledgeGraphCreate(BaseModel):
    nodes: List[GraphNode]
    edges: List[GraphEdge]
    layout_config: Optional[dict] = None


class KnowledgeGraphResponse(BaseModel):
    id: int
    document_id: int
    nodes: List[dict]
    edges: List[dict]
    layout_config: Optional[dict]
    updated_at: datetime

    class Config:
        from_attributes = True
