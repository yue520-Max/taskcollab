# 任务看板 · 全栈上线与 CI/CD 实训项目

一个完整的三列任务看板（待办 / 进行中 / 已完成），包含真实后端 API、账号注册登录、数据隔离持久化、AI 智能建议，以及从测试到 CI/CD 自动部署的全流程。

## 线上地址

- 前端看板：https://yue520-max.github.io/taskcollab/
- 后端 API：https://taskcollab-api.linyongqi2023.workers.dev
- 健康检查：https://taskcollab-api.linyongqi2023.workers.dev/health → `{"status":"ok"}`
- 源码仓库：https://github.com/yue520-Max/taskcollab

## 演示账号

- 邮箱：`demo@example.com`
- 密码：`demo1234`

也可在登录页自行注册新账号，每个账号拥有独立的任务空间。

## 功能

- **注册 / 登录**：邮箱密码，后端签发 Token，密码 scrypt 加盐存储
- **任务 CRUD**：新建、推进 / 回退状态、修改优先级、删除
- **数据隔离**：每个账号只能看到和操作自己的任务（后端按 userId 过滤）
- **持久化**：线上存于 Cloudflare KV，本地存于 `backend/data/db.json`，服务重启后数据仍在
- **AI 亮点功能**：新建任务时点「AI 智能建议」，自动生成摘要并推荐优先级
- **错误处理**：统一 404 / 500 JSON 响应，前端有 404 页面
- **输入校验**：邮箱格式、密码长度、任务标题非空、状态 / 优先级枚举校验

## 技术栈

| 层次 | 技术 |
| --- | --- |
| 前端 | React 18 + Vite + TypeScript + react-router-dom |
| 后端 | 双实现：本地 Express（`/api/*`、`/health`）+ 线上 Cloudflare Worker（`worker/worker.js`，接口一致） |
| 存储 | 本地 JSON 文件（`backend/data/db.json`）+ 线上 Cloudflare KV |
| 鉴权 | HMAC 签名 Token + PBKDF2 加盐密码哈希 |
| 部署 | 前端 GitHub Pages，后端 Cloudflare Workers |
| CI/CD | GitHub Actions（install → test → build → deploy） |

## 本地运行

```bash
# 1. 后端（终端 1）
cd backend
npm install
npm start
# 健康检查：http://localhost:3000/health → {"status":"ok"}

# 2. 前端（终端 2）
cd ..
npm install
npm run dev
# 打开 http://localhost:5173/
# 前端默认连线上后端；本地联调可在根目录建 .env 写 VITE_API_BASE=http://localhost:3000
```

## 测试

```bash
npm test        # 根目录，等价于 npm --prefix backend test
```

6 条自动化测试覆盖：健康检查、注册登录、错误密码拒绝、任务 CRUD、数据隔离、AI 建议、404。CI 每次 push 自动运行，失败则阻断部署。

## 部署

1. **后端**：Cloudflare Workers，`worker/worker.js` 用 Web Crypto + KV，无需绑卡。`wrangler deploy` 一键部署，地址见上方。
2. **前端**：默认已指向线上 Worker 地址（见 `src/api/client.ts`），无需额外配置 Secrets。
3. push 到 master 触发 GitHub Actions：安装依赖 → 测试 → 构建 → 部署到 GitHub Pages。
4. 验证线上首页、登录、任务操作与 `/health`。

> 本地 Express 与线上 Worker 接口契约一致，方便本地开发、线上无缝切换。

## 目录结构

```
.
├─ src/                      前端源码
│  ├─ api/client.ts          统一 API 客户端（带 Token）
│  ├─ api/auth.ts            登录 / 注册
│  ├─ api/tasks.ts           任务 CRUD + AI 建议
│  ├─ pages/                 登录 / 看板 / 404 页
│  └─ components/            看板列、任务卡片、新建弹窗
├─ backend/                  Express 后端
│  ├─ src/routes/auth.js     注册 / 登录 / 当前用户
│  ├─ src/routes/tasks.js    任务 CRUD（按用户隔离）
│  ├─ src/routes/ai.js       AI 智能摘要与优先级建议
│  ├─ src/db.js              JSON 持久化 + 种子数据
│  ├─ src/auth.js            Token 签发与校验
│  └─ api.test.js            6 条自动化测试
├─ api/health.js             Serverless 形式健康检查（备用）
├─ .github/workflows/deploy.yml   CI/CD 工作流
├─ .env.example              环境变量示例
├─ spec.md                   任务规格（7 个小任务）
├─ AI_LOG.md                 Vibe Coding 迭代记录
└─ README.md
```

## 说明

- 存储采用 JSON 文件，适合演示规模；生产环境可替换为 PostgreSQL 等数据库，只需改 `backend/src/db.js`。
- 源码不含任何真实密钥；`.env.example` 中的值均为占位符。
