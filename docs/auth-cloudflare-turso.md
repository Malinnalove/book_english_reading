# Auth.js + Cloudflare + Turso 落地方案

本文是当前项目（Vite React 阅读器）的最小可用登录与云同步方案。

## 目标

1. 增加账号系统（登录/登出/会话）。
2. 所有收藏数据（单词、句子、高亮）按用户隔离并可跨设备同步。
3. 首次登录时，把本地 IndexedDB 数据迁移到云端。
4. DeepSeek 调用迁移到服务端，前端不再暴露密钥。

## 推荐架构

1. 前端：当前 `Vite + React`（不变）。
2. API：Cloudflare Workers（新增 `api` 服务）。
3. 认证：Auth.js（运行在 Worker）。
4. 数据库：Turso（libSQL）。

## 数据流

1. 前端发起登录请求到 Worker。
2. Worker 用 Auth.js 处理会话，返回安全 Cookie。
3. 前端访问业务 API（`/api/words`、`/api/sentences` 等）时自动带 Cookie。
4. Worker 校验会话后，按 `user_id` 读写 Turso。

## 数据库设计

执行 `docs/sql/auth_and_app_schema.sql` 中的 SQL，包含：

1. Auth.js 相关：`users`、`accounts`、`sessions`、`verification_tokens`
2. 业务相关：`books`、`saved_words`、`saved_sentences`、`highlights`

## 环境变量

### 前端（Vite）

只保留公开变量（不要放 Turso token / DeepSeek key）：

```env
VITE_API_BASE_URL=https://<your-worker-domain>
```

### Cloudflare Worker

建议使用 Cloudflare Secret/Vars：

```env
AUTH_SECRET=<strong-random-secret>
AUTH_TRUST_HOST=true

TURSO_DATABASE_URL=libsql://<db-name>-<org>.turso.io
TURSO_AUTH_TOKEN=<turso-token>

DEEPSEEK_API_KEY=<deepseek-key>
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
```

## API 约定（最小集）

1. `POST /api/auth/*`：Auth.js 路由（登录/登出/会话）。
2. `GET /api/me`：返回当前登录用户。
3. `GET /api/words` / `POST /api/words` / `DELETE /api/words/:id`
4. `GET /api/sentences` / `POST /api/sentences` / `DELETE /api/sentences/:id`
5. `GET /api/highlights` / `POST /api/highlights` / `DELETE /api/highlights/:id`
6. `POST /api/migration/bootstrap`：首次登录批量导入本地数据。
7. `POST /api/translate/sentence`：服务端代理 DeepSeek 句子翻译。

## 首次迁移策略

触发时机：用户首次登录成功后。

步骤：

1. 前端读取本地 IndexedDB 中的 words/sentences/highlights/books。
2. 调用 `POST /api/migration/bootstrap` 一次性上传。
3. Worker 端按 `(user_id, client_id)` 幂等写入，避免重复导入。
4. 返回导入统计（成功数量/跳过数量）。
5. 前端记录 `migration_done=true`，后续不再重复迁移。

## 前端改造顺序（建议）

1. 新增 `AuthProvider` 和 `useAuth`（读取 `/api/me`）。
2. 新增 `ProtectedRoute`，阅读页和收藏页需要登录。
3. `src/utils/db.ts` 改为“本地仓库 + 远端仓库”双层：
   - 登录后读写远端为主。
   - 网络失败回退本地缓存。
4. `src/utils/translate.ts` 改为调用 `/api/translate/sentence`。

## 安全要求

1. 不允许在前端存 Turso token / DeepSeek key。
2. 会话必须走 httpOnly Cookie。
3. 业务查询全部带 `WHERE user_id = ?`。
4. 迁移接口仅允许已登录用户调用，并限制单次 payload 大小。

## 你现在需要先完成的事项

1. 创建 Turso 数据库并执行 SQL。
2. 创建 Cloudflare Worker 项目并配置上述 Secrets。
3. 提供 Worker 域名（用于 `VITE_API_BASE_URL`）。

完成后，我可以直接按这份文档进入下一步代码接入（Auth + API + 前端迁移调用）。
