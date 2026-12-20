import { Router } from 'express';

const router = Router();

// 健康检查：供 Render / 负载均衡探活使用
router.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

export default router;
