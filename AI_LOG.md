# AI 编程（Vibe Coding）迭代记录

记录本项目借助 AI 编程工具的迭代过程，至少 3 轮 + 1 次翻车。

## 第 1 轮：最小上线链路

- 目标：先让一个静态页面能访问。
- 做法：让 AI 生成 Vite + React 骨架，配置 GitHub Actions 部署到 GitHub Pages。
- 结果：`npm run dev` 可启动，push 后 GitHub Pages 能打开首页。
- 反思：先打通链路再迭代，避免功能做完却上不了线。

## 第 2 轮：登录与看板核心功能

- 目标：补上登录页、三列看板、新建任务、状态流转。
- 做法：用自然语言描述所需组件与交互，由 AI 生成 `LoginPage`、`BoardPage`、`TaskColumn`、`TaskCard`、`NewTaskModal` 等文件，人工核对后合并。
- 结果：登录、新建任务、状态流转闭环可用。
- 反思：一次描述一个组件，生成后逐项验收，比一次性要整站更稳。

## 第 3 轮：从模拟数据升级为真实后端

- 目标：把前端内存 store 换成真实后端 API，补上注册登录、数据隔离、持久化、AI 亮点功能。
- 做法：让 AI 设计 Express 路由（`auth`/`tasks`/`ai`）、Token 鉴权、JSON 持久化与输入校验，再让 AI 改造前端 API 层接入真实接口。
- 结果：注册登录、任务 CRUD、按用户隔离、重启数据仍在；AI 智能建议可用。
- 反思：先定接口契约再让 AI 写前后端，联调成本低；数据隔离这类安全点必须写测试兜住。

## 翻车记录：构建命令拼写错误导致 CI 失败

- 触发：一次提交中把工作流里的 `npm run build` 误写为 `npm run buld`，push 后触发运行 #4。
- 现象：GitHub Actions 的 build 任务以 exit code 1 失败，deploy 任务被阻断未执行，运行记录标红叉。
- 定位：展开 build 日志，看到 `Missing script: buld`，确认是命令拼写错误而非代码问题。
- 修复：把命令改回 `npm run build`，重新提交 push 触发运行 #5，build 与 deploy 全部通过，状态恢复绿勾，线上页面正常。
- 耗时：约 6 分钟。
- 收获：CI 的失败阻断确实拦住了错误版本上线；命令这类低级错误靠人眼容易漏，靠流水线能兜住。
