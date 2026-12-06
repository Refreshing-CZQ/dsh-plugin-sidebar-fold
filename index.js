// 侧边栏收纳 · Host 半边
// 只做两件事：
// 1. 收下浏览器端报上来的实测状态（行数、折叠情况），用于确认页面到底加载了哪一版
// 2. 用 /sidebar-fold/diag 把这份状态吐出来
// 面板本身完全在 Client 半边实现。
const BASE = '/sidebar-fold'
const BUILD = '1.0.0'

function sendJson(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 64 * 1024) req.destroy()
    })
    req.on('end', () => resolve(raw))
    req.on('error', () => resolve(''))
  })
}

let lastReport = null

export const inject = ['webServer']

export function apply(ctx) {
  ctx.effect(() =>
    ctx.webServer.register({
      kind: 'exact',
      path: `${BASE}/report`,
      async handler(req, res) {
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
        const raw = await readBody(req)
        let body = null
        try {
          body = JSON.parse(raw)
        } catch {
          return sendJson(res, 400, { error: 'invalid json' })
        }
        lastReport = { ...body, receivedAt: new Date().toISOString() }
        return sendJson(res, 200, { ok: true, build: BUILD })
      },
    }),
  )

  ctx.effect(() =>
    ctx.webServer.register({
      kind: 'exact',
      path: `${BASE}/diag`,
      handler(_req, res) {
        return sendJson(res, 200, { ok: true, expects: BUILD, lastReport })
      },
    }),
  )
}
