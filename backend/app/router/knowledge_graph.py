from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional

from app.database import get_db
from app.models import User
from app.services.auth_service import get_current_user
from app.services.annotation_service import AnnotationService
from app.schemas import KnowledgeGraphCreate, KnowledgeGraphResponse

router = APIRouter(prefix="/knowledge-graph", tags=["知识图谱"])


@router.get("/{document_id}", response_model=KnowledgeGraphResponse)
async def get_knowledge_graph(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """获取知识图谱"""
    service = AnnotationService(db)
    graph = await service.get_knowledge_graph(document_id)
    if not graph:
        # 如果不存在，返回空图谱
        return {
            "id": 0,
            "document_id": document_id,
            "nodes": [],
            "edges": [],
            "layout_config": {},
            "updated_at": None,
        }
    return graph


@router.put("/{document_id}", response_model=KnowledgeGraphResponse)
async def save_knowledge_graph(
    document_id: int,
    data: KnowledgeGraphCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """保存知识图谱"""
    service = AnnotationService(db)
    graph = await service.save_knowledge_graph(
        document_id=document_id,
        nodes=[n.model_dump() for n in data.nodes],
        edges=[e.model_dump() for e in data.edges],
        layout_config=data.layout_config,
    )
    return graph


@router.post("/{document_id}/generate")
async def generate_knowledge_graph(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """从标注生成知识图谱"""
    service = AnnotationService(db)
    nodes, edges = await service.generate_graph_from_annotations(document_id, current_user.id)

    # 保存生成的图谱
    graph = await service.save_knowledge_graph(
        document_id=document_id,
        nodes=nodes,
        edges=edges,
    )

    return graph
