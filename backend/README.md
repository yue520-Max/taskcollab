# 任务看板后端

最小 Express 服务，仅提供健康检查接口，可直接部署到 Render。

## 目录结构

```
backend/
├── package.json
└── src/
    ├── server.js        # 启动入口：读取 PORT 并监听
    ├── app.js           # 创建 Express 应用、挂载路由
    └── routes/
        └── health.js    # GET /health
```

## 接口

| 方法 | 路径 | 响应 |
| --- | --- | --- |
| GET | `/health` | `{"status":"ok"}` |

## 本地启动

```bash
cd backend
npm install
npm start
```

默认监听 `http://localhost:3000`，验证：

```bash
curl http://localhost:3000/health
# {"status":"ok"}
```

自定义端口：

```bash
# Windows PowerShell
$env:PORT=8080; npm start

# macOS / Linux
PORT=8080 npm start
```

## 部署到 Render

1. 新建 Web Service，仓库指向本项目，Root Directory 填 `backend`。
2. Build Command 留空（无构建步骤），Start Command 填 `npm start`。
3. 无需手动设置端口：Render 会注入 `PORT` 环境变量，服务已读取该变量。
4. 健康检查路径填 `/health`。
