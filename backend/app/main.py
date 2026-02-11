from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from sqlalchemy import inspect

from app.config import settings
from app.database import engine, Base


def _ensure_schema_updates(sync_conn) -> None:
    """
    轻量兼容迁移：
    - 旧库没有 Alembic 时，补齐新增列，避免接口 500。
    """
    inspector = inspect(sync_conn)
    table_names = set(inspector.get_table_names())
    if "annotations" not in table_names:
        return

    columns = {col["name"] for col in inspector.get_columns("annotations")}
    dialect_name = sync_conn.dialect.name

    if "group_id" not in columns:
        sync_conn.exec_driver_sql("ALTER TABLE annotations ADD COLUMN group_id INTEGER NULL")

    if "is_locked" not in columns:
        if dialect_name == "mysql":
            sync_conn.exec_driver_sql(
                "ALTER TABLE annotations ADD COLUMN is_locked BOOLEAN NOT NULL DEFAULT 0"
            )
        else:
            sync_conn.exec_driver_sql(
                "ALTER TABLE annotations ADD COLUMN is_locked BOOLEAN NOT NULL DEFAULT FALSE"
            )

    if "source_annotation_id" not in columns:
        sync_conn.exec_driver_sql(
            "ALTER TABLE annotations ADD COLUMN source_annotation_id INTEGER NULL"
        )

    # 补齐 group_id 索引（存在则跳过）
    index_names = {idx["name"] for idx in inspector.get_indexes("annotations")}
    if "ix_annotations_group_id" not in index_names:
        sync_conn.exec_driver_sql(
            "CREATE INDEX ix_annotations_group_id ON annotations (group_id)"
        )
    if "ix_annotations_source_annotation_id" not in index_names:
        sync_conn.exec_driver_sql(
            "CREATE INDEX ix_annotations_source_annotation_id ON annotations (source_annotation_id)"
        )


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 启动时创建数据库表
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(_ensure_schema_updates)
    yield
    # 关闭时清理


app = FastAPI(
    title="ResearchFlow API",
    description="科研协作 PDF 平台后端 API",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS 配置
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 导入路由
from app.router import (
    auth_router,
    documents_router,
    annotations_router,
    knowledge_graph_router,
    groups_router,
)

# 注册路由
app.include_router(auth_router, prefix="/api/v1")
app.include_router(documents_router, prefix="/api/v1")
app.include_router(annotations_router, prefix="/api/v1")
app.include_router(knowledge_graph_router, prefix="/api/v1")
app.include_router(groups_router, prefix="/api/v1")


@app.get("/")
async def root():
    return {
        "message": "ResearchFlow API",
        "version": "1.0.0",
        "docs": "/docs",
    }


@app.get("/health")
async def health():
    return {"status": "ok"}
