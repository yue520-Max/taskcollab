// 测试环境初始化：必须在导入 app 之前设置，使用独立临时数据文件。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'taskboard-test-'));
process.env.DATA_FILE = path.join(TMP_DIR, 'db.json');
process.env.JWT_SECRET = 'test-secret';
