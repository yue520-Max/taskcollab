import express from 'express';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import tasksRouter from './routes/tasks.js';
import teamsRouter from './routes/teams.js';
import aiRouter from './routes/ai.js';
import { notFound, errorHandler } from './errors.js';

export function createApp() {
  const app = express();

  // 允许前端（GitHub Pages / 本地 Vite）跨域调用
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(express.json());
  app.use(healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/teams', teamsRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/ai', aiRouter);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
