# ResearchFlow 项目同步记录

本文件用于 Codex / Claude 间的开发交接。每次改动都记录：
- 新增功能
- API 变更
- 影响文件
- 验证结果

## 2026-02-11 Session A（Codex）

### 新增功能
- 修复侧边栏点击 `小组` / `设置` 报错（补路由与页面）。
- 新增小组基础能力（MVP）：
  - 小组列表
  - 创建小组
  - 按 ID 加入小组
  - 查看小组成员
- 新增设置页（账号信息/安全入口/阅读偏好本地保存）。

### API 变更
- 新增 `GET /api/v1/groups`
- 新增 `POST /api/v1/groups`
- 新增 `POST /api/v1/groups/{group_id}/join`
- 新增 `GET /api/v1/groups/{group_id}`
- 新增 `GET /api/v1/groups/{group_id}/members`

### 影响文件
- 后端
  - `/Users/steph/codes/ResearchFlow/backend/app/models/__init__.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/schemas/__init__.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/router/groups.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/router/__init__.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/main.py`
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/router.tsx`
  - `/Users/steph/codes/ResearchFlow/frontend/src/components/layout/AppLayout.tsx`
  - `/Users/steph/codes/ResearchFlow/frontend/src/types/index.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/services/groupService.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/Groups.tsx`
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/Settings.tsx`

### 验证结果
- `cd frontend && npm run build`：通过
- `python3 -m compileall backend/app`：通过

## 2026-02-11 Session B（Codex）

### 新增功能
- 小组页支持编辑小组信息（名称、描述）。
- 小组页支持退出小组。

### 权限与行为
- 仅组长（owner）可编辑小组信息。
- 组长暂不支持直接退出小组（后端返回提示：需先转让组长权限）。
- 普通成员可直接退出小组。

### API 变更
- 新增 `PUT /api/v1/groups/{group_id}`：编辑小组
- 新增 `POST /api/v1/groups/{group_id}/leave`：退出小组
- `POST /api/v1/groups` 增加名称非空校验

### 影响文件
- 后端
  - `/Users/steph/codes/ResearchFlow/backend/app/schemas/__init__.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/router/groups.py`
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/services/groupService.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/Groups.tsx`
- 文档
  - `/Users/steph/codes/ResearchFlow/README.md`
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd frontend && npm run build`：通过
- `python3 -m compileall backend/app`：通过

## 2026-02-11 Session C（Codex）

### 新增功能
- 实现“先转让再退出 + 单人可解散”完整机制：
  - 多人组长可转让组长权限给任意成员（排除自己）。
  - 多人组长点击退出会收到“请先转让组长权限”。
  - 单人组长显示“解散小组”，支持直接解散。
- 小组页新增“转让组长”弹窗，按角色和成员数动态显示操作按钮。
- 前端错误提示改为读取后端 `detail`，与后端语义一致。

### API 变更
- 新增 `POST /api/v1/groups/{group_id}/transfer-ownership`
- 新增 `DELETE /api/v1/groups/{group_id}`
- 调整 `POST /api/v1/groups/{group_id}/leave`：
  - owner 且成员数 > 1：返回“请先转让组长权限”
  - owner 且成员数 = 1：返回“请使用解散小组”
- 新增 schema：`OwnershipTransferRequest { new_owner_id: int }`

### 并发与事务
- 转让组长与解散小组均放在单事务内处理。
- 关键查询使用 `FOR UPDATE` 锁定 group/member 行，降低并发下 owner 竞争风险。

### 影响文件
- 后端
  - `/Users/steph/codes/ResearchFlow/backend/app/schemas/__init__.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/router/groups.py`
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/services/groupService.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/Groups.tsx`
- 文档
  - `/Users/steph/codes/ResearchFlow/README.md`
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd frontend && npm run build`：通过
- `python3 -m compileall backend/app`：通过

## 2026-02-11 Session D（Codex）

### 新增功能
- 引入 `admin` 角色，并将“创建者(owner) 与管理员(admin) 权限对齐”。
- 小组管理权限（owner/admin）新增：
  - 编辑小组信息
  - 转让组长
  - 管理成员角色（设为管理员/取消管理员）
  - 移除成员
- 小组成员列表支持管理操作菜单（设管理员、取消管理员、移除成员）。

### 权限与行为
- manager 定义：`owner` 或 `admin`。
- manager 可编辑小组、转让组长、管理成员。
- 禁止直接修改或移除 `owner` 成员（需先走转让组长）。
- 禁止“移除自己”，需使用“退出小组”。
- 普通 `member` 保持无管理权限。

### API 变更
- 新增 `PATCH /api/v1/groups/{group_id}/members/{member_user_id}/role`
  - body: `{ "role": "admin" | "member" }`
- 新增 `DELETE /api/v1/groups/{group_id}/members/{member_user_id}`
- 调整权限：
  - `PUT /api/v1/groups/{group_id}` 从 owner-only 改为 owner/admin
  - `POST /api/v1/groups/{group_id}/transfer-ownership` 从 owner-only 改为 owner/admin
  - `DELETE /api/v1/groups/{group_id}` 从 owner-only 改为 owner/admin（仍受“仅单人成员可解散”限制）

### 影响文件
- 后端
  - `/Users/steph/codes/ResearchFlow/backend/app/schemas/__init__.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/router/groups.py`
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/services/groupService.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/Groups.tsx`
- 文档
  - `/Users/steph/codes/ResearchFlow/README.md`
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd frontend && npm run build`：通过
- `python3 -m compileall backend/app`：通过

## 2026-02-11 Session E（Codex）

### 新增功能
- 全局启用 Ant Design 中文 locale（`zhCN`），避免默认组件文案出现英文。
- 小组页角色展示汉化：
  - `owner` -> `创建者`
  - `admin` -> `管理员`
  - `member` -> `成员`
- 小组页所有 `Modal` 显式补齐 `cancelText=\"取消\"`，确保按钮中文一致。

### API 变更
- 无（仅前端显示层与全局 UI locale 调整）

### 影响文件
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/App.tsx`
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/Groups.tsx`
- 文档
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd frontend && npm run build`：通过

## 2026-02-11 Session F（Codex）

### 阶段结论
- 小组页面功能阶段性完成，当前进入“可用稳定”状态。
- 本阶段能力包含：
  - 小组创建/加入/编辑
  - 组长转让、退出、单人解散
  - 管理员角色与成员管理（设管理员、取消管理员、移除成员）
  - 小组页面关键文案与组件中文化

### 交接说明
- 后续开发可从“小组与文档/标注共享绑定”继续推进。
- 本阶段不再追加小组页面新需求，除非出现阻断性缺陷。

## 2026-02-11 Session G（Codex）

### 新增功能
- 文档页升级为双空间：
  - `我的文档`（个人空间）
  - `小组文档`（按所选小组隔离）
- 文档支持“先上传到个人，再分享到小组”流程。
- 小组文档支持“取消分享”（取消后组上下文标注冻结）。
- DocumentViewer / 标注接口打通 `group_id` 上下文：
  - 个人上下文：仅本人标注
  - 小组上下文：组内共享标注

### 数据模型变更
- 新增 `group_documents` 表（group_id + document_id + shared_by_user_id + status + shared/unshared 时间）。
- `annotations` 新增：
  - `group_id`（可空，区分个人/小组上下文）
  - `is_locked`（取消分享后冻结）

### API 变更
- 新增 `GET /api/v1/groups/{group_id}/documents`
- 新增 `POST /api/v1/groups/{group_id}/documents/{document_id}/share`
- 新增 `POST /api/v1/groups/{group_id}/documents/{document_id}/unshare`
- 调整 `GET /api/v1/documents/{id}` 支持 `group_id` 查询参数
- 调整 `GET /api/v1/documents/{id}/file` 支持 `group_id` 查询参数
- 调整 `GET /api/v1/annotations/doc/{document_id}` 支持 `group_id` 查询参数
- 调整 `POST /api/v1/annotations` 支持可选 `group_id`

### 前端交互变更
- Dashboard 使用 Tabs 切换“我的文档 / 小组文档”。
- 小组文档 Tab 增加小组选择器（数据来源：我加入的小组）。
- 个人文档卡片增加“分享到小组”，小组文档卡片增加“取消分享”。
- 打开小组文档时路由附带 `?group_id=xxx`，阅读与标注按组上下文加载。

### 影响文件
- 后端
  - `/Users/steph/codes/ResearchFlow/backend/app/models/__init__.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/schemas/__init__.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/services/document_service.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/services/annotation_service.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/router/documents.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/router/groups.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/router/annotations.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/router/knowledge_graph.py`
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/Dashboard.tsx`
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/DocumentViewer.tsx`
  - `/Users/steph/codes/ResearchFlow/frontend/src/features/documents/PDFRenderer.tsx`
  - `/Users/steph/codes/ResearchFlow/frontend/src/services/documentService.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/services/groupService.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/services/annotationService.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/stores/documentStore.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/stores/annotationStore.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/types/index.ts`
- 文档
  - `/Users/steph/codes/ResearchFlow/README.md`
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd frontend && npm run build`：通过
- `python3 -m compileall backend/app`：通过

## 2026-02-11 Session H（Codex）

### 问题修复
- 修复标注接口 500（数据库结构未同步导致）。
- 根因：代码新增 `annotations.group_id` / `annotations.is_locked` 字段后，旧库仅执行 `create_all` 不会自动给已有表加列，查询标注时触发 SQL 报错。

### 修复方案
- 在后端启动阶段增加轻量幂等 schema 补丁：
  - 若 `annotations.group_id` 缺失则自动 `ALTER TABLE` 添加。
  - 若 `annotations.is_locked` 缺失则自动 `ALTER TABLE` 添加并设置默认值。
  - 自动补 `annotations.group_id` 索引（不存在时创建）。

### 影响文件
- `/Users/steph/codes/ResearchFlow/backend/app/main.py`
- `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `python3 -m compileall backend/app`：通过

## 2026-02-11 Session I（Codex）

### 新增功能
- 实现“分享文档”与“同步新增标注”分离：
  - `分享文档` 负责文档归属关系
  - `同步新增标注` 负责增量把个人新增标注拷贝到小组
- 分享弹窗新增可选项：`同时复制我的标注到小组`。
- 若文档已在当前小组共享，个人文档卡片按钮从“分享到小组”切换为“同步新增标注”。

### 数据模型变更
- `annotations` 新增 `source_annotation_id`（用于标注复制来源追踪与去重）。

### API 变更
- `POST /api/v1/groups/{group_id}/documents/{document_id}/share`
  - 新增请求字段：`copy_annotations`（默认 `false`）
  - 返回：`copied_annotation_count`、`skipped_annotation_count`、`already_shared`
- 新增 `POST /api/v1/groups/{group_id}/documents/{document_id}/sync-annotations`
  - 返回：`copied_annotation_count`、`skipped_annotation_count`、`message`

### 逻辑规则
- 同步范围仅“当前用户自己的个人标注”（`group_id is null`）。
- 增量去重基于 `source_annotation_id`，已同步过的不重复复制。
- 保持单向快照同步：个人与小组标注互不回写。

### 影响文件
- 后端
  - `/Users/steph/codes/ResearchFlow/backend/app/models/__init__.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/schemas/__init__.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/main.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/services/document_service.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/router/groups.py`
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/services/groupService.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/stores/documentStore.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/Dashboard.tsx`
- 文档
  - `/Users/steph/codes/ResearchFlow/README.md`
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd frontend && npm run build`：通过
- `python3 -m compileall backend/app`：通过

## 2026-02-11 Session J（Codex）

### 新增功能
- 小组文档标注支持“作者可识别 + 按成员筛选”：
  - 点击标注可查看作者与创建时间。
  - 小组文档阅读页顶部新增成员筛选器（全部成员 / 仅我 / 指定成员）。
- 评论标注弹层新增作者与时间信息。
- 非评论标注（高亮/下划线/矩形/涂鸦）选中后显示作者信息卡片。

### API 变更
- 调整 `GET /api/v1/annotations/doc/{document_id}`：
  - 新增可选查询参数 `author_user_id`
  - 返回字段补充 `username`
- `POST /api/v1/annotations` 与 `PUT /api/v1/annotations/{annotation_id}` 返回值补充 `username`

### 前端交互变更
- `DocumentViewer` 在小组上下文（`group_id` 存在）显示成员筛选下拉。
- 过滤规则：
  - `全部成员`：显示所有组内标注
  - `仅我`：仅显示当前用户标注
  - `指定成员`：仅显示目标成员标注
- 个人文档模式保持不变，不显示成员筛选器。

### 影响文件
- 后端
  - `/Users/steph/codes/ResearchFlow/backend/app/router/annotations.py`
  - `/Users/steph/codes/ResearchFlow/backend/app/services/annotation_service.py`
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/types/index.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/services/annotationService.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/stores/annotationStore.ts`
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/DocumentViewer.tsx`
  - `/Users/steph/codes/ResearchFlow/frontend/src/features/documents/PDFRenderer.tsx`
- 文档
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd frontend && npm run build`：通过
- `python3 -m compileall backend/app`：通过

## 2026-02-11 Session K（Codex）

### 问题修复
- 修复评论标注信息显示混乱：
  - 评论弹层改为清晰分区（作者/时间头部 + 内容区）。
  - 调整宽度与换行策略，避免“又窄又长”文本框。
- 修复标注作者卡片定位偏移：
  - 新增统一卡片定位逻辑（带边界修正）。
  - 修复 `ink` 标注选中时作者卡片固定在左上角的问题，改为跟随笔画包围盒附近显示。

### 影响文件
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/features/documents/PDFRenderer.tsx`
- 文档
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd /Users/steph/codes/ResearchFlow/frontend && npm run build`：通过

## 2026-02-11 Session L（Codex）

### 问题修复
- 修复“涂鸦与矩形共存时点击矩形却选中涂鸦”的命中冲突。
- 根因：涂鸦标注使用整页覆盖层接收点击，抢占了其他标注事件。
- 修复：将涂鸦点击命中改为“仅 path 笔画命中”（`pointerEvents: stroke`），移除整页容器点击命中。

### 影响文件
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/features/documents/PDFRenderer.tsx`
- 文档
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd /Users/steph/codes/ResearchFlow/frontend && npm run build`：通过

## 2026-02-11 Session M（Codex）

### 交互优化
- 优化自由涂鸦（ink）选中命中区域：
  - 保留原始可见笔画。
  - 新增一层透明加粗 hit path（仅用于点击命中）。
- 效果：无需精确点在线段上，在线段周围区域也可选中涂鸦。

### 影响文件
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/features/documents/PDFRenderer.tsx`
- 文档
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd /Users/steph/codes/ResearchFlow/frontend && npm run build`：通过

## 2026-02-11 Session N（Codex）

### 新增功能
- Dashboard 增加“默认小组”能力：
  - 用户可在“当前小组”旁点击 `设为默认`。
  - 重新进入文档页时，优先选中该默认小组。
- 当前默认小组在下拉选项中显示 `（默认）` 标识。

### 实现细节
- 默认小组使用前端本地持久化（`localStorage`）。
- 存储 key 按用户隔离：`researchflow_default_group_{userId}`。
- 若默认小组已失效（如退组），自动回退到第一个可用小组并清理失效默认值。

### 影响文件
- 前端
  - `/Users/steph/codes/ResearchFlow/frontend/src/pages/Dashboard.tsx`
- 文档
  - `/Users/steph/codes/ResearchFlow/PROJECT_SYNC_LOG.md`

### 验证结果
- `cd /Users/steph/codes/ResearchFlow/frontend && npm run build`：通过
