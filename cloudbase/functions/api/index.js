// CloudBase 云函数 V2 入口：
// V2/CBRF 模式下 HTTP 请求信息在 context.httpContext，event 只是请求体。
// 把请求转成标准 Request，调用 worker.core.mjs 的 fetch 逻辑，再转成集成响应。

let corePromise;
async function getCore() {
  if (!corePromise) corePromise = import('./worker.core.mjs').then((m) => m.default);
  return corePromise;
}

exports.main = async (event = {}, context = {}) => {
  try {
    const httpCtx = context.httpContext || {};
    // 路径：优先从 httpContext.url 解析，兼容旧版 event.path
    let path = '/';
    let method = (httpCtx.httpMethod || event.httpMethod || 'GET').toUpperCase();
    let headers = httpCtx.headers || event.headers || {};
    let queryParams = event.queryStringParameters || {};

    if (httpCtx.url) {
      try {
        const u = new URL(httpCtx.url);
        path = u.pathname;
        // query 也一并带上
        u.searchParams.forEach((v, k) => { queryParams[k] = v; });
      } catch {
        path = httpCtx.url.split('?')[0] || '/';
      }
    } else if (event.path) {
      path = event.path;
    }

    // 剥掉 HTTP 网关的服务路径前缀 /taskcollab
    const GW_PREFIX = '/taskcollab';
    if (path.startsWith(GW_PREFIX)) path = path.slice(GW_PREFIX.length) || '/';

    const usp = new URLSearchParams();
    for (const [k, v] of Object.entries(queryParams)) {
      if (v !== undefined && v !== null) usp.append(k, String(v));
    }
    const qs = usp.toString();
    const url = `https://cloudbase.local${path}${qs ? '?' + qs : ''}`;

    // body：event 即请求体（对象或字符串）
    let body;
    if (typeof event === 'string') body = event;
    else if (event && typeof event === 'object' && Object.keys(event).length) body = JSON.stringify(event);
    else body = '';

    const init = { method, headers };
    if (!['GET', 'HEAD'].includes(method)) init.body = body;
    const request = new Request(url, init);

    const core = await getCore();
    const env = { JWT_SECRET: process.env.JWT_SECRET || 'dev-only-secret-change-me' };
    const response = await core.fetch(request, env);

    const respHeaders = {};
    response.headers.forEach((v, k) => { respHeaders[k] = v; });
    const text = await response.text();
    return {
      statusCode: response.status,
      headers: respHeaders,
      body: text,
    };
  } catch (err) {
    console.error('[api] 云函数执行失败:', err && err.stack ? err.stack : err);
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({ error: '服务器内部错误', detail: String(err && err.message ? err.message : err) }),
    };
  }
};
