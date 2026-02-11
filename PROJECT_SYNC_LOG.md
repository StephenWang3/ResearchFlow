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
