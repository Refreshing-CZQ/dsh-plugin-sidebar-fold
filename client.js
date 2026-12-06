// 侧边栏收纳 · 浏览器半边
// 在 sidebar.panellist 里插一行「插件面板」开关：收起时把同组的其他面板行
// 隐藏掉，只留这一行，把纵向空间还给下面的会话列表；再点一下原样展开。
// 状态写 localStorage，跨重启保留。
window.__ModuleLoader__.load({
  id: 'dsh-plugin-sidebar-fold',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const h = React.createElement

    const PANEL = 'sidebar-fold'
    const BUILD = '1.0.0'
    const STORAGE_KEY = 'dsh-plugin-sidebar-fold:collapsed'
    const HIDDEN_ATTR = 'data-sidebar-fold-hidden'
    const STYLE_ID = 'sidebar-fold-style'

    const DICT = {
      zh: {
        label: '插件面板',
        title: '侧边栏收纳',
        lead: '把所有插件面板折叠成侧边栏里的一行，把纵向空间还给下面的会话列表。',
        stateOn: '当前已收起',
        stateOff: '当前已展开',
        collapse: '一键收起',
        expand: '一键展开',
        where: '侧边栏第一行的「插件面板」就是开关：点一下收起，再点一下展开。收起状态会记住，下次打开还是收起。',
      },
      en: {
        label: 'Plugin panels',
        title: 'Sidebar Fold',
        lead: 'Fold every plugin panel into a single sidebar row so the session list gets its vertical space back.',
        stateOn: 'Collapsed',
        stateOff: 'Expanded',
        collapse: 'Collapse all',
        expand: 'Expand all',
        where: 'The first sidebar row, Plugin panels, is the switch: click once to collapse and again to expand. The choice is remembered.',
      },
    }

    let lang = 'zh'
    const tr = () => DICT[lang] || DICT.zh

    // ---------- 状态 ----------
    let lastDom = null

    // 报到：把页面里真实的行数和折叠情况发给 Host，用来对账「界面到底更新没」。
    function sendReport() {
      try {
        const body = JSON.stringify({
          build: BUILD,
          at: new Date().toISOString(),
          href: window.location.href,
          title: document.title,
          collapsed,
          lang,
          dom: lastDom,
        })
        window.fetch('/sidebar-fold/report', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body,
        }).catch(() => {})
      } catch {
        /* 报到失败不影响面板 */
      }
    }

    function readCollapsed() {
      try {
        return window.localStorage.getItem(STORAGE_KEY) === '1'
      } catch {
        return false
      }
    }

    let collapsed = readCollapsed()
    const listeners = new Set()
    function emit() {
      for (const fn of listeners) fn()
    }
    function setCollapsed(next) {
      collapsed = !!next
      try {
        window.localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0')
      } catch {
        /* 隐私模式下写不进去，只在本次会话生效 */
      }
      emit()
    }
    function useCollapsed() {
      const [value, setValue] = React.useState(collapsed)
      React.useEffect(() => {
        const fn = () => setValue(collapsed)
        listeners.add(fn)
        fn()
        return () => listeners.delete(fn)
      }, [])
      return value
    }

    // ---------- 侧栏 DOM 控制 ----------
    // 只在「自己所在的那个 nav」里操作兄弟面板行；不碰其他区域和其他插件的内容。
    function foldSiblings(el, isCollapsed) {
      const btn = el.closest ? el.closest('button') : null
      if (!btn) return null
      const nav = btn.closest('nav')
      if (!nav || !nav.contains(btn)) return null
      for (const child of Array.from(nav.children)) {
        if (child === btn || child.contains(btn)) continue
        if (isCollapsed) {
          child.setAttribute(HIDDEN_ATTR, '1')
          child.style.display = 'none'
        } else {
          child.removeAttribute(HIDDEN_ATTR)
          child.style.display = ''
        }
      }
      return { nav, btn }
    }

    // ---------- 侧栏图标 + 开关 ----------
    function Glyph(props) {
      const isCollapsed = useCollapsed()
      const size = (props && props.size) || 18
      const ref = React.useRef(null)

      React.useEffect(() => {
        const el = ref.current
        if (!el) return
        const scope = foldSiblings(el, isCollapsed)
        if (!scope) {
          lastDom = { navFound: false, rowCount: 0, rows: [] }
          sendReport()
          return
        }
        const { nav } = scope

        const snapshot = () => {
          lastDom = {
            navFound: true,
            rowCount: nav.children.length,
            rows: Array.from(nav.children).map((child) => ({
              text: (child.textContent || '').trim().slice(0, 24),
              hidden: child.style.display === 'none',
            })),
          }
        }
        snapshot()
        const reportTimer = window.setTimeout(() => {
          snapshot()
          sendReport()
        }, 150)

        // React 重渲染会换掉兄弟节点，重新折叠一次。
        const observer = new MutationObserver(() => foldSiblings(el, isCollapsed))
        observer.observe(nav, { childList: true })

        // 面板行自带的点击语义是「切换到该面板」，这里截下来改成折叠开关。
        // 放在 document 捕获阶段，先于 React 根节点的委托监听。
        const onClick = (event) => {
          const target = event.target
          const row = target && target.closest ? target.closest('button') : null
          if (row && row.contains(el)) {
            event.preventDefault()
            event.stopPropagation()
            setCollapsed(!isCollapsed)
            window.setTimeout(sendReport, 80)
          }
        }
        document.addEventListener('click', onClick, true)

        return () => {
          window.clearTimeout(reportTimer)
          observer.disconnect()
          document.removeEventListener('click', onClick, true)
          for (const child of Array.from(nav.children)) {
            child.removeAttribute(HIDDEN_ATTR)
            child.style.display = ''
          }
        }
      }, [isCollapsed])

      return h(
        'svg',
        {
          ref,
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          style: { display: 'block' },
        },
        h('path', { d: 'M4 6.5h8.5' }),
        h('path', { d: 'M4 12h12.5' }),
        h('path', { d: 'M4 17.5h8.5' }),
        isCollapsed
          ? h('path', { d: 'M17 9.5l3 3 3-3' })
          : h('path', { d: 'M17 14.5l3-3 3 3' }),
      )
    }

    // ---------- 兜底设置页 ----------
    const CSS = `
.sbf-page{height:100%;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13.5px;line-height:1.74;padding:32px}
.sbf-inner{max-width:720px;margin:0 auto}
.sbf-title{margin:0;font-size:20px;font-weight:650;letter-spacing:.2px;line-height:1.62}
.sbf-lead{margin:10px 0 0;color:var(--dsw-alias-label-secondary)}
.sbf-card{margin-top:22px;padding:22px 24px;border:1px solid var(--dsw-alias-border-l1);border-radius:16px;background:var(--dsw-alias-bg-layer-1)}
.sbf-state{display:flex;align-items:center;gap:10px;font-weight:650;font-variant-numeric:tabular-nums}
.sbf-dot{width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-brand-primary)}
.sbf-btn{margin-top:16px;padding:9px 20px;border-radius:10px;border:1px solid transparent;background:var(--dsw-alias-brand-primary);color:#fff;font-size:13px;font-weight:650;letter-spacing:.3px;cursor:pointer;transition:filter .15s ease}
.sbf-btn:hover{filter:brightness(1.06)}
.sbf-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.sbf-note{margin:14px 0 0;font-size:12px;color:var(--dsw-alias-label-secondary)}
`

    function Page() {
      const isCollapsed = useCollapsed()
      const c = tr()
      return h(
        'div',
        { className: 'sbf-page' },
        h(
          'div',
          { className: 'sbf-inner' },
          h('h1', { className: 'sbf-title' }, c.title),
          h('p', { className: 'sbf-lead' }, c.lead),
          h(
            'div',
            { className: 'sbf-card' },
            h(
              'div',
              { className: 'sbf-state' },
              h('span', { className: 'sbf-dot', 'aria-hidden': true }),
              h('span', null, isCollapsed ? c.stateOn : c.stateOff),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'sbf-btn',
                onClick: () => setCollapsed(!isCollapsed),
              },
              isCollapsed ? c.expand : c.collapse,
            ),
            h('p', { className: 'sbf-note' }, c.where),
          ),
        ),
      )
    }

    function injectStyle() {
      if (document.getElementById(STYLE_ID)) return
      const tag = document.createElement('style')
      tag.id = STYLE_ID
      tag.textContent = CSS
      document.head.appendChild(tag)
    }

    function apply(ctx) {
      ctx.effect(() => {
        injectStyle()
        return () => {
          const tag = document.getElementById(STYLE_ID)
          if (tag) tag.remove()
        }
      })

      ctx.effect(() => {
        const onLocale = (snap) => {
          lang = /^en/i.test((snap && snap.active) || '') ? 'en' : 'zh'
        }
        onLocale(ctx.locale && ctx.locale.getSnapshot ? ctx.locale.getSnapshot() : null)
        return ctx.on('locale/change', onLocale)
      })

      // 报到一次：/sidebar-fold/diag 能看到页面实际加载的版本、行数和折叠状态。
      sendReport()

      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          { name: 'sidebar.panellist', id: PANEL, order: -100, label: () => tr().label },
          Glyph,
        ),
      )

      const PageWithCtx = () => h(Page)
      ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL }, PageWithCtx))
    }

    exports.isPlugin = true
    exports.inject = ['slots', 'locale']
    exports.apply = apply
    return module.exports
  },
})
