from typing import Optional, List
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models import (
    Annotation,
    AnnotationConnection,
    Document,
    GroupDocument,
    GroupMember,
    KnowledgeGraph,
)
from app.schemas import AnnotationCreate, AnnotationUpdate, GraphNode, GraphEdge


class AnnotationService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def _can_access_document(
        self,
        document_id: int,
        user_id: int,
        group_id: Optional[int] = None,
    ) -> bool:
        if group_id is None:
            result = await self.db.execute(
                select(Document).where(
                    Document.id == document_id,
                    Document.owner_id == user_id,
                )
            )
            return result.scalar_one_or_none() is not None

        member_result = await self.db.execute(
            select(GroupMember).where(
                GroupMember.group_id == group_id,
                GroupMember.user_id == user_id,
            )
        )
        if member_result.scalar_one_or_none() is None:
            return False

        share_result = await self.db.execute(
            select(GroupDocument).where(
                GroupDocument.group_id == group_id,
                GroupDocument.document_id == document_id,
                GroupDocument.status == "active",
            )
        )
        return share_result.scalar_one_or_none() is not None

    async def get_annotations(
        self,
        document_id: int,
        user_id: int,
        group_id: Optional[int] = None,
        author_user_id: Optional[int] = None,
    ) -> List[Annotation]:
        """获取文档标注（个人或小组上下文）"""
        if not await self._can_access_document(document_id, user_id, group_id=group_id):
            return []

        query = select(Annotation).where(Annotation.document_id == document_id)
        if group_id is None:
            query = query.where(
                Annotation.user_id == user_id,
                Annotation.group_id.is_(None),
            )
        else:
            query = query.where(Annotation.group_id == group_id)

        if author_user_id is not None:
            query = query.where(Annotation.user_id == author_user_id)

        result = await self.db.execute(query)
        return list(result.scalars().all())

    async def get_annotation(self, annotation_id: int) -> Optional[Annotation]:
        """获取单个标注"""
        result = await self.db.execute(
            select(Annotation).where(Annotation.id == annotation_id)
        )
        return result.scalar_one_or_none()

    async def create_annotation(
        self, data: AnnotationCreate, user_id: int
    ) -> Annotation:
        """创建标注（个人或小组上下文）"""
        if not await self._can_access_document(data.document_id, user_id, group_id=data.group_id):
            raise PermissionError("无权限访问该文档上下文")

        annotation = Annotation(
            document_id=data.document_id,
            user_id=user_id,
            group_id=data.group_id,
            type=data.type,
            page_number=data.page_number,
            coordinates=data.coordinates.model_dump(),
            color=data.color,
            stroke_width=data.stroke_width,
            content=data.content,
            is_locked=False,
        )

        self.db.add(annotation)
        await self.db.commit()
        await self.db.refresh(annotation)

        return annotation

    async def update_annotation(
        self, annotation_id: int, data: AnnotationUpdate, user_id: int
    ) -> Optional[Annotation]:
        """更新标注"""
        annotation = await self.get_annotation(annotation_id)
        if not annotation:
            return None
        if annotation.user_id != user_id:
            return None
        if annotation.is_locked:
            raise PermissionError("该标注已冻结，无法修改")

        update_data = data.model_dump(exclude_unset=True)
        if "coordinates" in update_data:
            update_data["coordinates"] = update_data["coordinates"].model_dump()

        for field, value in update_data.items():
            setattr(annotation, field, value)

        await self.db.commit()
        await self.db.refresh(annotation)

        return annotation

    async def delete_annotation(self, annotation_id: int, user_id: int) -> bool:
        """删除标注"""
        annotation = await self.get_annotation(annotation_id)
        if not annotation:
            return False
        if annotation.user_id != user_id:
            return False
        if annotation.is_locked:
            raise PermissionError("该标注已冻结，无法删除")

        await self.db.delete(annotation)
        await self.db.commit()

        return True

    async def get_annotations_by_page(
        self, document_id: int, page_number: int, user_id: int, group_id: Optional[int] = None
    ) -> List[Annotation]:
        """获取指定页面的标注"""
        if not await self._can_access_document(document_id, user_id, group_id=group_id):
            return []
        result = await self.db.execute(
            select(Annotation)
            .where(
                Annotation.document_id == document_id,
                Annotation.page_number == page_number,
                Annotation.group_id == group_id if group_id is not None else Annotation.group_id.is_(None),
            )
            .order_by(Annotation.created_at)
        )
        return list(result.scalars().all())

    # ============ 关联操作 ============

    async def create_connection(
        self,
        source_annotation_id: int,
        target_annotation_id: int,
        relation_type: str,
        user_id: int,
    ) -> AnnotationConnection:
        """创建标注关联"""
        connection = AnnotationConnection(
            source_annotation_id=source_annotation_id,
            target_annotation_id=target_annotation_id,
            relation_type=relation_type,
        )

        self.db.add(connection)
        await self.db.commit()
        await self.db.refresh(connection)

        return connection

    async def get_connections(
        self, document_id: int, user_id: int, group_id: Optional[int] = None
    ) -> List[AnnotationConnection]:
        """获取文档的所有关联"""
        annotations = await self.get_annotations(document_id, user_id=user_id, group_id=group_id)
        annotation_ids = [a.id for a in annotations]

        if not annotation_ids:
            return []

        result = await self.db.execute(
            select(AnnotationConnection).where(
                AnnotationConnection.source_annotation_id.in_(annotation_ids)
            )
        )
        return list(result.scalars().all())

    async def delete_connection(self, connection_id: int) -> bool:
        """删除关联"""
        result = await self.db.execute(
            select(AnnotationConnection).where(
                AnnotationConnection.id == connection_id
            )
        )
        connection = result.scalar_one_or_none()
        if not connection:
            return False

        await self.db.delete(connection)
        await self.db.commit()

        return True

    # ============ 知识图谱操作 ============

    async def get_knowledge_graph(self, document_id: int) -> Optional[KnowledgeGraph]:
        """获取知识图谱"""
        result = await self.db.execute(
            select(KnowledgeGraph).where(
                KnowledgeGraph.document_id == document_id
            )
        )
        return result.scalar_one_or_none()

    async def save_knowledge_graph(
        self,
        document_id: int,
        nodes: List[dict],
        edges: List[dict],
        layout_config: Optional[dict] = None,
    ) -> KnowledgeGraph:
        """保存知识图谱"""
        # 查找是否已存在
        graph = await self.get_knowledge_graph(document_id)

        if graph:
            graph.nodes = nodes
            graph.edges = edges
            graph.layout_config = layout_config or {}
        else:
            graph = KnowledgeGraph(
                document_id=document_id,
                nodes=nodes,
                edges=edges,
                layout_config=layout_config or {},
            )
            self.db.add(graph)

        await self.db.commit()
        await self.db.refresh(graph)

        return graph

    async def generate_graph_from_annotations(
        self, document_id: int, user_id: int
    ) -> tuple[List[dict], List[dict]]:
        """从标注生成图谱数据"""
        annotations = await self.get_annotations(document_id, user_id=user_id, group_id=None)

        nodes: List[dict] = []
        edges: List[dict] = []

        for i, ann in enumerate(annotations):
            nodes.append({
                "id": f"ann_{ann.id}",
                "type": "annotation",
                "position": {
                    "x": (i % 5) * 150,
                    "y": (i // 5) * 100,
                },
                "data": {
                    "label": ann.content[:50] if ann.content else ann.type,
                    "annotationType": ann.type,
                    "pageNumber": ann.page_number,
                    "color": ann.color,
                },
            })

        # 添加所有关联为边
        connections = await self.get_connections(document_id, user_id=user_id, group_id=None)
        for conn in connections:
            edges.append({
                "id": f"edge_{conn.id}",
                "source": f"ann_{conn.source_annotation_id}",
                "target": f"ann_{conn.target_annotation_id}",
                "relationType": conn.relation_type,
            })

        return nodes, edges
