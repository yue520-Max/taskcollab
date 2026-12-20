/** 统一错误处理：404 与 500 都返回 JSON，前端可统一提示 */
export function notFound(_req, res) {
  res.status(404).json({ error: '资源不存在（404）' });
}

export function errorHandler(err, _req, res, _next) {
  const status = err.status || 500;
  if (status >= 500) {
    console.error('[error]', err);
  }
  res.status(status).json({
    error: status >= 500 ? '服务器内部错误（500）' : err.message,
  });
}
