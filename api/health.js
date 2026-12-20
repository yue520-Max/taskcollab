/**
 * Vercel Serverless Function：GET /api/health
 * 返回 { "status": "ok" }，用于部署探活。
 */
export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  res.status(200).json({ status: 'ok' });
}
