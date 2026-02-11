# ResearchFlow

科研协作 PDF 平台 - 从"文献阅读"到"知识构建"的一站式 Web 平台。

## 技术栈

### 前端
- React 18 + TypeScript + Vite
- Ant Design 5.x UI 组件库
- Zustand 状态管理
- @react-pdf-viewer PDF 渲染
- React Flow 知识图谱

### 后端
- Python 3.10 + FastAPI
- SQLAlchemy 2.0 + PyMySQL
- JWT 认证
- PyMuPDF PDF 处理

## 项目结构

```
ResearchFlow/
├── frontend/                 # React 前端项目
│   ├── src/
│   │   ├── components/      # 通用组件
│   │   ├── pages/           # 页面组件
│   │   ├── stores/          # Zustand 状态管理
│   │   ├── services/        # API 服务层
│   │   ├── types/           # TypeScript 类型
│   │   └── utils/           # 工具函数
│   └── package.json
│
├── backend/                  # FastAPI 后端项目
│   ├── app/
│   │   ├── models/          # SQLAlchemy 数据模型
│   │   ├── schemas/         # Pydantic 模式
│   │   ├── router/          # API 路由
│   │   ├── services/        # 业务逻辑
│   │   └── utils/           # 工具函数
│   ├── storage/             # 文件存储
│   └── requirements.txt
│
└── README.md
```

## 快速开始

### 1. 前端启动

```bash
cd frontend
npm install
npm run dev
```

前端将在 http://localhost:5173 启动

### 2. 后端启动

```bash
# 创建虚拟环境
python3 -m venv venv
source venv/bin/activate  # Linux/Mac
# 或 venv\Scripts\activate  # Windows

# 安装依赖
cd backend
pip install -r requirements.txt

# 创建数据库 (MySQL)
mysql -u root -p -e "CREATE DATABASE researchflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# 配置环境变量
cp backend/.env.example backend/.env
# 编辑 backend/.env 设置数据库连接

# 启动服务
uvicorn app.main:app --reload
```

后端将在 http://localhost:8000 启动

API 文档: http://localhost:8000/docs

## 功能特性

### 核心 MVP 功能

#### 已完成 ✓
- [x] 用户注册/登录 (JWT 认证)
- [x] PDF 文档上传 (Hash 校验避免重复)

#### 开发中
- [ ] PDF 查看器 - 从后端加载 PDF 文件并渲染
- [ ] 深度标注系统 - 高亮、下划线、矩形框选
- [ ] 自由涂鸦 (Canvas)
- [ ] 跨页关联
- [ ] 知识图谱生成 (React Flow)
- [ ] 双向联动 (PDF ↔ 脑图)

#### 暂未实现
- [ ] OCR 自动化
- [ ] 学术元数据自动增强
- [ ] 团队协作功能
- [ ] 讨论盖楼功能

## API 接口

### 认证
- `POST /api/v1/auth/register` - 用户注册
- `POST /api/v1/auth/login` - 用户登录
- `GET /api/v1/auth/me` - 获取当前用户

### 文档管理
- `POST /api/v1/documents/upload` - 上传文档
- `GET /api/v1/documents` - 我的文档列表（个人空间）
- `GET /api/v1/documents/{id}` - 文档详情（支持 `group_id` 查询上下文）
- `GET /api/v1/documents/{id}/file` - 文档文件（支持 `group_id` 查询上下文）
- `DELETE /api/v1/documents/{id}` - 删除个人文档（若仍被小组引用则禁止）

### 标注管理
- `GET /api/v1/annotations/doc/{docId}` - 获取标注（支持 `group_id` 区分个人/小组上下文）
- `POST /api/v1/annotations` - 创建标注（支持可选 `group_id`）
- `PUT /api/v1/annotations/{id}` - 更新标注
- `DELETE /api/v1/annotations/{id}` - 删除标注

### 知识图谱
- `GET /api/v1/knowledge-graph/{docId}` - 获取图谱
- `PUT /api/v1/knowledge-graph/{docId}` - 保存图谱
- `POST /api/v1/knowledge-graph/{docId}/generate` - 从标注生成

### 小组协作
- `GET /api/v1/groups` - 获取我加入的小组
- `POST /api/v1/groups` - 创建小组
- `POST /api/v1/groups/{groupId}/join` - 加入小组
- `PUT /api/v1/groups/{groupId}` - 编辑小组（创建者/管理员）
- `POST /api/v1/groups/{groupId}/transfer-ownership` - 转让组长（创建者/管理员）
- `PATCH /api/v1/groups/{groupId}/members/{memberUserId}/role` - 设置成员角色（admin/member）
- `DELETE /api/v1/groups/{groupId}/members/{memberUserId}` - 移除成员
- `GET /api/v1/groups/{groupId}/documents` - 小组文档列表
- `POST /api/v1/groups/{groupId}/documents/{documentId}/share` - 分享个人文档到小组（支持 `copy_annotations`）
- `POST /api/v1/groups/{groupId}/documents/{documentId}/sync-annotations` - 同步新增个人标注到小组
- `POST /api/v1/groups/{groupId}/documents/{documentId}/unshare` - 取消分享并冻结组标注
- `POST /api/v1/groups/{groupId}/leave` - 退出小组（组长需先转让；单人组长请解散）
- `DELETE /api/v1/groups/{groupId}` - 解散小组（仅单人成员，且操作者为创建者/管理员）
- `GET /api/v1/groups/{groupId}` - 小组详情（含成员）
- `GET /api/v1/groups/{groupId}/members` - 小组成员列表

## 开发计划

1. **Phase 1**: 基础设施 - 完成
2. **Phase 2**: 用户认证 - 完成
3. **Phase 3**: 文档管理 - 完成
4. **Phase 4**: 标注系统 - 完成
5. **Phase 5**: 知识图谱 - 完成
6. **后续**: OCR、元数据增强、协作功能
