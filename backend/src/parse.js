// 群聊自然语言 → 任务卡片：纯规则解析，离线可用、可测试。
// 接口契约：parseChat(text, members) -> { tasks: [{ title, description, assigneeName, dueDate, priority, status }] }
// 若接入真实大模型，只需替换本函数实现，接口不变。

const HIGH = ['紧急', '上线', '故障', '阻塞', '今天', '立即', '事故', '安全', '验收', '尽快', '马上'];
const LOW = ['优化', '建议', '后续', '有空', '可选', '美化', '调研', '梳理'];

function detectPriority(text) {
  if (HIGH.some((w) => text.includes(w))) return 'high';
  if (LOW.some((w) => text.includes(w))) return 'low';
  return 'medium';
}

// 解析日期：今天/明天/后天/N天后/MM-DD/MM月DD日，返回 ISO 或 null
// 统一按北京时间（UTC+8）解析，保证本地 Node 与线上 UTC 环境的 Worker 结果一致。
function detectDueDate(text, now = Date.now()) {
  const SHIFT = 8 * 3600000;
  const toISO = (d) => new Date(d.getTime() - SHIFT).toISOString();
  const base = new Date(now + SHIFT);
  base.setUTCHours(18, 0, 0, 0);
  const day = (n) => {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + n);
    return toISO(d);
  };
  const colonTime = text.match(/(\d{1,2})[:：](\d{2})/);
  const chineseTime = text.match(/(上午|下午|中午|晚上)?\s*(\d{1,2})\s*点(半|\s*(\d{1,2})\s*分?)?/);
  const applyTime = (d) => {
    if (colonTime) {
      d.setUTCHours(Math.min(23, +colonTime[1]), Math.min(59, +colonTime[2]), 0, 0);
    } else if (chineseTime) {
      let hh = +chineseTime[2];
      const period = chineseTime[1];
      if ((period === '下午' || period === '晚上') && hh < 12) hh += 12;
      if (period === '中午' && hh < 11) hh += 12;
      const mm = chineseTime[4] ? +chineseTime[4] : chineseTime[3] === '半' ? 30 : 0;
      d.setUTCHours(Math.min(23, hh), Math.min(59, mm), 0, 0);
    }
    return toISO(d);
  };
  if (/今天/.test(text)) return applyTime(new Date(base));
  if (/明天/.test(text)) return applyTime(new Date(base.getTime() + 86400000));
  if (/后天/.test(text)) return applyTime(new Date(base.getTime() + 2 * 86400000));
  const after = text.match(/(\d+)\s*天后/);
  if (after) return day(parseInt(after[1], 10));
  const md = text.match(/(\d{1,2})\s*月?[-\/]\s*(\d{1,2})\s*日?/);
  if (md) {
    const d = new Date(base);
    d.setUTCMonth(parseInt(md[1], 10) - 1, parseInt(md[2], 10));
    return applyTime(d);
  }
  return null;
}

// 从成员中找出文本里被 @ 或直接点名的人
function detectAssignee(text, members = []) {
  const at = text.match(/@([\u4e00-\u9fa5A-Za-z0-9_]{1,20})/);
  if (at) {
    const name = at[1];
    const hit = members.find((m) => m.name === name || m.name.includes(name) || name.includes(m.name));
    if (hit) return hit;
  }
  for (const m of members) {
    if (m.name && m.name.length >= 2 && text.includes(m.name)) return m;
  }
  return null;
}

// 动词：用于从句子里抽取任务标题
const ACTIONS = ['做', '完成', '搞定', '负责', '处理', '写', '设计', '开发', '梳理', '整理', '对接', '修复', '上线', '优化', '准备', '提交', '验收', '调研', '搭建', '部署'];

export function parseChat(text, members = []) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*\[?\d{1,2}[:：]\d{2}\]?\s*/, '').trim())
    .filter(Boolean);

  const tasks = [];
  for (const line of lines) {
    // 过滤纯寒暄
    if (/^(好的|收到|ok|okay|嗯|哈哈|谢谢|辛苦了|在吗|稍等)[,，。!！~\s]*$/i.test(line)) continue;
    // 优先级/日期按整行判断：一句话里"紧急"可能落在逗号后的短片段里
    const linePriority = detectPriority(line);
    const lineDue = detectDueDate(line);
    // 一行可能含多个任务，用逗号/分号/顿号切
    const parts = line.split(/[,，;；、]+/).map((s) => s.trim()).filter((s) => s.length >= 4);
    for (const part of parts) {
      if (!ACTIONS.some((a) => part.includes(a))) continue;
      const assignee = detectAssignee(part, members) || detectAssignee(line, members);
      let title = part
        .replace(/@[\u4e00-\u9fa5A-Za-z0-9_]{1,20}/g, '')
        .replace(/^(麻烦|请|帮忙|帮我|记得|需要|要|先|尽快|马上|今天|明天|后天|紧急|优先)+/g, '')
        .replace(/(今天|明天|后天|\d+\s*天后|\d{1,2}月\d{1,2}日?)/g, '')
        .replace(/(上午|下午|中午|晚上)?\s*\d{1,2}\s*[点:：]\s*\d{0,2}\s*分?\s*(前|之前|左右)?/g, '')
        .trim();
      title = title.slice(0, 60);
      if (!title) continue;
      const partPriority = detectPriority(part);
      tasks.push({
        title,
        description: part.slice(0, 200),
        assigneeName: assignee ? assignee.name : '',
        dueDate: detectDueDate(part) || lineDue,
        priority: partPriority !== 'medium' ? partPriority : linePriority,
        status: 'todo',
      });
    }
  }
  return { tasks: tasks.slice(0, 20) };
}
