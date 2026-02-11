from app.router.auth import router as auth_router
from app.router.documents import router as documents_router
from app.router.annotations import router as annotations_router
from app.router.knowledge_graph import router as knowledge_graph_router
from app.router.groups import router as groups_router

__all__ = [
    "auth_router",
    "documents_router",
    "annotations_router",
    "knowledge_graph_router",
    "groups_router",
]
