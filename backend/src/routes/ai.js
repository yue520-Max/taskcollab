import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { getState } from '../db.js';
import { parseChat } from '../parse.js';

const router = Router();
router.use(requireAuth);

// 亮点功能：任务智能摘要 + 优先级建议
// 纯本地规则实现，不依赖外部 API Key，离线可用、可测试。
// 若接入真实大模型，只需替换本函数的实现，接口契约不变。
export function summarize(title, description = '') {
  const text = `${title} ${description}`;
  const highWords = ['紧急', '上线', '故障', '阻塞', '截止', '今天', '立即', '事故', '安全', '验收'];
  const lowWords = ['优化', '建议', '后续', '有空', '可选', '美化', '调研', '梳理'];
  const hitHigh = highWords.filter((w) => text.includes(w));
  const hitLow = lowWords.filter((w) => text.includes(w));

  let priority = 'medium';
  if (hitHigh.length > 0) priority = 'high';
  else if (hitLow.length > 0 && hitHigh.length === 0) priority = 'low';

  const clean = String(description || '').trim();
  const summary = clean
    ? clean.length > 60 ? `${clean.slice(0, 60)}…` : clean
    : `任务「${title}」：${priority === 'high' ? '需优先处理' : priority === 'low' ? '可排期处理' : '按计划推进'}。`;

  const reasons = [];
  if (hitHigh.length) reasons.push(`命中紧急词：${hitHigh.join('、')}`);
  if (hitLow.length) reasons.push(`命中低优先词：${hitLow.join('、')}`);
  if (!reasons.length) reasons.push('未命中特殊关键词，按常规优先级处理');

  return { summary, priority, reason: reasons.join('；') };
}

router.post('/summarize', (req, res) => {
  const { title, description } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: '任务标题不能为空' });
  }
  res.json(summarize(String(title).trim(), String(description || '')));
});

// 亮点功能：粘贴群聊消息，自动抽取任务卡片（负责人/截止时间/优先级）
router.post('/parse', (req, res) => {
  const text = String(req.body?.text || '');
  if (!text.trim()) return res.status(400).json({ error: '请粘贴群聊消息' });
  const teamId = String(req.body?.teamId || '');
  const db = getState();
  const team = db.teams.find((t) => t.id === teamId && t.memberIds.includes(req.userId));
  const members = team
    ? team.memberIds.map((id) => db.users.find((u) => u.id === id)).filter(Boolean)
    : [{ id: req.userId, name: req.body?.userName || '我' }];
  const result = parseChat(text, members);
  res.json(result);
});

export default router;
