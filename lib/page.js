/**
 * 包工头 · 设置页。
 *
 * 这个页面由宿主半边自己吐纯 HTML，客户端半边只用 iframe 把它塞进
 * 「设置 → 包工头」。这样做的代价是不能用宿主的设计系统，好处是不需要打包、
 * 不需要 React、插件装上去就能用——与 dsh-cursor-dev 的面板同一套路子。
 *
 * 页面只做三件事：编名册（含 ACP 模型与外部 ACP 通道）、看实时工地、调策略与台账。
 * 看板正文在聊天里，不在这里。
 *
 * 所有字符串都是字面量拼接而不是内层模板字符串，避免和外面这层模板的
 * `${}` 互相干扰。
 *
 * @module dsh-agent-foreman/page
 */

/** 页面的静态部分：样式。 */
const STYLE = String.raw`
:root {
    color-scheme: light dark;
    --bg: #f6f8fb;
    --surface: #ffffff;
    --surface-2: #f1f4f9;
    --fg: #111827;
    --fg-2: #374151;
    --dim: #64748b;
    --line: #e2e8f0;
    --line-strong: #cbd5e1;
    --accent: #2563eb;
    --accent-hover: #1d4ed8;
    --accent-soft: rgba(37, 99, 235, 0.10);
    --accent-fg: #ffffff;
    --acp: #6366f1;
    --acp-soft: rgba(99, 102, 241, 0.12);
    --acp-line: rgba(99, 102, 241, 0.34);
    --ok: #15803d;
    --ok-soft: rgba(21, 128, 61, 0.11);
    --warn: #b45309;
    --warn-soft: rgba(217, 119, 6, 0.13);
    --bad: #b91c1c;
    --bad-soft: rgba(185, 28, 28, 0.11);
    --shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
    --radius-lg: 12px;
    --radius-md: 8px;
    --radius-sm: 6px;
}
@media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
        --bg: #0f1116;
        --surface: #161a22;
        --surface-2: #1d222d;
        --fg: #eef2f6;
        --fg-2: #cbd5e1;
        --dim: #8b95a7;
        --line: #262c39;
        --line-strong: #374052;
        --accent: #3b82f6;
        --accent-hover: #60a5fa;
        --accent-soft: rgba(59, 130, 246, 0.16);
        --accent-fg: #ffffff;
        --acp: #a78bfa;
        --acp-soft: rgba(167, 139, 250, 0.16);
        --acp-line: rgba(167, 139, 250, 0.36);
        --ok: #4ade80;
        --ok-soft: rgba(74, 222, 128, 0.14);
        --warn: #fbbf24;
        --warn-soft: rgba(251, 191, 36, 0.14);
        --bad: #f87171;
        --bad-soft: rgba(248, 113, 113, 0.14);
        --shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
    }
}
:root[data-theme="dark"] {
    color-scheme: dark;
    --bg: #0f1116;
    --surface: #161a22;
    --surface-2: #1d222d;
    --fg: #eef2f6;
    --fg-2: #cbd5e1;
    --dim: #8b95a7;
    --line: #262c39;
    --line-strong: #374052;
    --accent: #3b82f6;
    --accent-hover: #60a5fa;
    --accent-soft: rgba(59, 130, 246, 0.16);
    --accent-fg: #ffffff;
    --acp: #a78bfa;
    --acp-soft: rgba(167, 139, 250, 0.16);
    --acp-line: rgba(167, 139, 250, 0.36);
    --ok: #4ade80;
    --ok-soft: rgba(74, 222, 128, 0.14);
    --warn: #fbbf24;
    --warn-soft: rgba(251, 191, 36, 0.14);
    --bad: #f87171;
    --bad-soft: rgba(248, 113, 113, 0.14);
    --shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}
:root[data-theme="light"] { color-scheme: light; }

* { box-sizing: border-box; }
body {
    margin: 0;
    padding: 16px;
    font: 13px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    color: var(--fg);
    background: var(--bg);
    -webkit-font-smoothing: antialiased;
}
body.embedded { padding: 12px; }
body.embedded .page-hero { display: none; }

.page-shell { max-width: 1080px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
.page-hero { display: flex; flex-direction: column; gap: 4px; }
h1 { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; margin: 0; display: flex; align-items: center; gap: 8px; }
h1 .hat { font-size: 19px; line-height: 1; }
.sub { color: var(--dim); margin: 0; font-size: 12px; line-height: 1.55; }

.overview-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--surface);
    box-shadow: var(--shadow);
}
.chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: var(--surface-2);
    color: var(--fg-2);
    font-size: 11px;
    font-weight: 500;
    line-height: 1.4;
    max-width: 100%;
}
.chip.acp { border-color: var(--acp-line); background: var(--acp-soft); color: var(--acp); }
.chip.ok { border-color: transparent; background: var(--ok-soft); color: var(--ok); }
.chip.warn { border-color: transparent; background: var(--warn-soft); color: var(--warn); }
.chip.bad { border-color: transparent; background: var(--bad-soft); color: var(--bad); }
.chip-btn {
    padding: 2px 8px;
    font-size: 11px;
    line-height: 1.45;
    border-radius: 999px;
    min-height: 0;
}

section {
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    padding: 14px 16px;
    background: var(--surface);
    box-shadow: var(--shadow);
}
.sec-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 12px;
}
.sec-title-group { display: flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap; }
h2 { font-size: 14px; font-weight: 650; margin: 0; letter-spacing: -0.01em; }
.sec-sub { color: var(--dim); font-size: 11px; }

input[type="text"], input[type="number"], select {
    width: 100%;
    font: inherit;
    color: var(--fg);
    background: var(--surface-2);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    padding: 6px 9px;
    transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
}
input[type="text"]:hover, input[type="number"]:hover, select:hover { border-color: var(--line-strong); }
input:focus, select:focus, textarea:focus {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
}
select:disabled, input:disabled { opacity: 0.56; cursor: not-allowed; }
code {
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 11px;
    padding: 1px 5px;
    border-radius: 4px;
    background: var(--surface-2);
    border: 1px solid var(--line);
}

button {
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
    border-radius: var(--radius-md);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--fg);
    padding: 6px 12px;
    min-height: 32px;
    cursor: pointer;
    transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease, transform 0.08s ease;
}
button:hover:not(:disabled) { border-color: var(--line-strong); background: var(--surface-2); }
button:active:not(:disabled) { transform: translateY(0.5px); }
button.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-fg);
    font-weight: 600;
}
button.primary:hover:not(:disabled) { background: var(--accent-hover); border-color: var(--accent-hover); }
button.acp-btn {
    border-color: var(--acp-line);
    background: var(--acp-soft);
    color: var(--acp);
    font-weight: 600;
}
button.acp-btn:hover:not(:disabled) { border-color: var(--acp); background: var(--acp-soft); }
button.ghost { background: transparent; border-color: var(--line); color: var(--fg-2); }
button.danger:hover:not(:disabled) { border-color: var(--bad); color: var(--bad); background: var(--bad-soft); }
button:disabled { opacity: 0.5; cursor: not-allowed; }

.toolbar { display: flex; gap: 8px; align-items: center; margin-top: 12px; flex-wrap: wrap; }
.hint { color: var(--dim); font-size: 11px; line-height: 1.55; margin-top: 8px; }
.status { min-height: 18px; font-size: 12px; font-weight: 500; }
.status.ok { color: var(--ok); }
.status.bad { color: var(--bad); }
.empty {
    color: var(--dim);
    font-size: 12px;
    padding: 14px 12px;
    border-radius: var(--radius-md);
    border: 1px dashed var(--line-strong);
    background: var(--surface-2);
    text-align: center;
}

.roster-list { display: grid; gap: 10px; }
.contractor {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 10px 12px;
    border: 1px solid var(--line);
    border-left: 3px solid var(--accent);
    border-radius: 10px;
    padding: 12px;
    background: var(--surface);
    transition: border-color 0.15s ease, opacity 0.15s ease, box-shadow 0.15s ease;
}
.contractor:hover { border-color: var(--line-strong); border-left-color: var(--accent); box-shadow: var(--shadow); }
.contractor.contractor-acp { border-left-color: var(--acp); }
.contractor.contractor-acp:hover { border-left-color: var(--acp); }
.contractor.contractor-off { border-left-color: var(--line-strong); opacity: 0.68; }
.roster-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; margin: 0; }
.roster-label { font-size: 11px; color: var(--dim); font-weight: 600; }
.roster-field input:not([type="checkbox"]), .roster-field select { min-width: 0; min-height: 36px; background: var(--surface-2); }
.roster-name, .roster-provider, .roster-effort { grid-column: span 3; }
.roster-model { grid-column: span 6; }
.roster-parallel, .roster-enabled { grid-column: span 2; }
.roster-parallel input { text-align: center; min-width: 64px; }
.roster-enabled { align-items: flex-start; }
.roster-enabled input[type="checkbox"] {
    appearance: none;
    -webkit-appearance: none;
    display: inline-block;
    flex: 0 0 auto;
    width: 40px;
    height: 22px;
    min-width: 40px;
    min-height: 0;
    margin: 7px 0;
    padding: 0;
    border-radius: 999px;
    border: 1px solid var(--line-strong);
    background: var(--surface-2);
    position: relative;
    cursor: pointer;
    vertical-align: middle;
    transition: background-color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}
.roster-enabled input[type="checkbox"]::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--dim);
    transition: transform 0.16s ease, background-color 0.16s ease;
}
.roster-enabled input[type="checkbox"]:checked { background: var(--accent); border-color: var(--accent); }
.roster-enabled input[type="checkbox"]:checked::after { transform: translateX(18px); background: #ffffff; }

.contractor-actions {
    grid-column: span 5;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    justify-content: flex-end;
    align-items: flex-end;
}
.contractor-actions button { min-height: 36px; padding: 5px 10px; }
.contractor-actions button.has-prompt { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }

.contractor-route {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    color: var(--dim);
    font-size: 11px;
    line-height: 1.55;
    overflow-wrap: anywhere;
    border-top: 1px solid var(--line);
    padding-top: 8px;
}
.badge {
    display: inline-flex;
    align-items: center;
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.02em;
    border: 1px solid var(--line);
    background: var(--surface-2);
    color: var(--fg-2);
    white-space: nowrap;
}
.badge.acp { border-color: var(--acp-line); background: var(--acp-soft); color: var(--acp); }
.badge.warn { border-color: transparent; background: var(--warn-soft); color: var(--warn); }
.badge.off { color: var(--dim); }
#roster-status { margin-top: 0; }

.policy-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 14px;
    margin-bottom: 10px;
}
.field {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 110px;
    gap: 8px;
    align-items: center;
    margin-bottom: 0;
}
.field.full { grid-column: 1 / -1; grid-template-columns: 140px minmax(0, 1fr); }
.field label { color: var(--fg-2); font-size: 12px; }
.field input[type="number"] { text-align: right; }
.toggle-list { display: grid; gap: 8px; margin-top: 6px; }
.check-card {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px 10px;
    border-radius: var(--radius-md);
    border: 1px solid var(--line);
    background: var(--surface-2);
    font-size: 12px;
    color: var(--fg-2);
    cursor: pointer;
}
.check-card input[type="checkbox"] { width: 15px; height: 15px; margin: 2px 0 0; flex-shrink: 0; accent-color: var(--accent); }

details summary {
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    color: var(--fg);
    list-style: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
details summary::-webkit-details-marker { display: none; }
details summary::after { content: '▸'; color: var(--dim); font-size: 12px; transition: transform 0.15s ease; }
details[open] summary { margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid var(--line); }
details[open] summary::after { transform: rotate(90deg); }

.live-head {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    font-size: 12px;
    padding: 8px 10px;
    border-radius: var(--radius-md);
    background: var(--surface-2);
    border: 1px solid var(--line);
}
.live-head .who { font-weight: 650; }
.live-head .meta { color: var(--dim); }
.pill {
    display: inline-flex;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 1px 8px;
    font-size: 11px;
    font-weight: 500;
    line-height: 18px;
    background: var(--surface);
    color: var(--dim);
}
.pill.live { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.pill.wait { border-color: transparent; background: var(--warn-soft); color: var(--warn); }
.pill.done { border-color: transparent; background: var(--ok-soft); color: var(--ok); }
.pill.off { color: var(--dim); }

.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(225px, 1fr)); gap: 10px; margin-top: 10px; }
.card {
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 10px 12px;
    background: var(--surface-2);
    font-size: 12px;
    display: flex;
    flex-direction: column;
    gap: 5px;
}
.card.card-acp { border-color: var(--acp-line); }
.card .row { display: flex; gap: 8px; justify-content: space-between; align-items: baseline; }
.card .who { font-weight: 650; display: inline-flex; align-items: center; gap: 6px; }
.card .meta { color: var(--dim); font-size: 11px; flex-shrink: 0; }
.card .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 11px; overflow-wrap: anywhere; text-align: right; }
.card .warn {
    color: var(--bad);
    background: var(--bad-soft);
    border-radius: var(--radius-sm);
    padding: 3px 7px;
    font-size: 11px;
    font-weight: 600;
    margin-top: 2px;
}
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--line-strong); display: inline-block; flex-shrink: 0; }
.dot.on { background: var(--ok); box-shadow: 0 0 0 3px var(--ok-soft); }

.live-order {
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    padding: 8px 10px;
    margin-bottom: 6px;
    background: var(--surface-2);
    font-size: 12px;
}
.live-order:last-child { margin-bottom: 0; }
.live-order .mark { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; color: var(--accent); font-weight: 700; }
.live-order .id { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-weight: 600; }
.live-order .meta { color: var(--dim); font-size: 11px; }
.live-order .sub { color: var(--dim); margin: 4px 0 0 16px; font-size: 11px; overflow-wrap: anywhere; }
.live-order .sub.warn { color: var(--bad); }
.mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }

.run { padding: 4px 0; font-size: 12px; }
.run-head {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: baseline;
    padding-bottom: 8px;
    margin-bottom: 8px;
    border-bottom: 1px solid var(--line);
}
.run .id { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-weight: 650; color: var(--accent); }
.run .meta { color: var(--dim); }
.order {
    padding: 6px 8px;
    border-radius: var(--radius-sm);
    background: var(--surface-2);
    margin-bottom: 5px;
    color: var(--fg-2);
    overflow-wrap: anywhere;
}
.order-sub { margin: -2px 0 6px 14px; color: var(--dim); font-size: 11px; overflow-wrap: anywhere; }
.order-sub.warn { color: var(--bad); }

.modal[hidden] { display: none; }
.modal {
    position: fixed;
    inset: 0;
    z-index: 40;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(15, 23, 42, 0.56);
    backdrop-filter: blur(4px);
    padding: 12px;
}
.modal-card {
    width: min(640px, 94vw);
    max-height: calc(100dvh - 24px);
    overflow-y: auto;
    background: var(--surface);
    color: var(--fg);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-lg);
    padding: 16px 18px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
}
.modal-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.modal textarea {
    width: 100%;
    box-sizing: border-box;
    resize: vertical;
    font: inherit;
    line-height: 1.6;
    padding: 10px 12px;
    background: var(--surface-2);
    color: var(--fg);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
}

@media (max-width: 760px) {
    .roster-name, .roster-provider { grid-column: span 6; }
    .roster-model { grid-column: span 8; }
    .roster-effort { grid-column: span 4; }
    .roster-parallel, .roster-enabled { grid-column: span 2; }
    .contractor-actions { grid-column: span 8; }
    .policy-grid { grid-template-columns: 1fr; }
    .field.full { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 540px) {
    .roster-model { grid-column: 1 / -1; }
    .roster-effort { grid-column: span 6; }
    .roster-parallel, .roster-enabled { grid-column: span 3; }
    .contractor-actions { grid-column: 1 / -1; justify-content: flex-start; }
}
@media (max-width: 420px) {
    body { padding: 10px; }
    body.embedded { padding: 8px; }
    section { padding: 11px; }
    .contractor { padding: 10px; gap: 9px; }
    .roster-name, .roster-provider, .roster-model, .roster-effort, .contractor-actions { grid-column: 1 / -1; }
    .roster-parallel, .roster-enabled { grid-column: span 6; }
    .roster-parallel input { min-width: 0; }
    .contractor-actions button { padding: 5px 8px; }
    .field { grid-template-columns: minmax(0, 1fr) 88px; }
}
`;

/**
 * 渲染设置页。
 * @returns 完整 HTML 文档。
 */
export function renderPage() {
    const body = String.raw`
<div class="page-shell">
  <div class="page-hero">
    <h1><span class="hat">👷</span>包工头</h1>
    <p class="sub">父智能体负责拆单与验收，力工在独立子会话干活并回传精简摘要——支持标准 LLM、ACP 模型（如 Antigravity ACP）以及外部 ACP 子智能体通道。</p>
  </div>

  <div class="overview-bar" id="overview-bar">
    <span class="chip" id="ov-members">名册加载中…</span>
    <span class="chip" id="ov-mode">模式 —</span>
    <span class="chip acp" id="ov-acp" hidden>ACP</span>
    <span class="chip" id="ov-whitelist" hidden>白名单</span>
    <button class="ghost chip-btn" id="ov-sync" hidden>同步白名单</button>
  </div>

  <section>
    <div class="sec-head">
      <div class="sec-title-group">
        <h2>承包商名册</h2>
        <span class="sec-sub">按人锁定模型、思考等级或外部 ACP 通道</span>
      </div>
      <span class="chip warn" id="dirty-pill" hidden>有未保存修改</span>
    </div>
    <div id="roster" class="roster-list" aria-label="承包商名册"></div>
    <div class="toolbar">
      <button id="add">＋ 添加承包商</button>
      <button class="acp-btn" id="add-acp" hidden>＋ 添加 ACP 力工</button>
      <button class="primary" id="save">保存名册</button>
      <button class="ghost" id="refresh">刷新模型目录</button>
      <span id="roster-status" class="status"></span>
    </div>
    <div class="hint">提供方下拉已分组列出 <strong>ACP 模型提供方</strong>、<strong>标准 LLM 提供方</strong>与<strong>外部 ACP 子智能体通道</strong>（如 <code>cursor</code> / <code>acp</code>）。派单省略 <code>contractor</code> 时按实时负载分配；聊天里用 <code>/foreman</code> 或 <code>foreman_dispatch</code> 派单、<code>foreman_review</code> 验收。</div>
  </section>

  <section>
    <div class="sec-head">
      <div class="sec-title-group">
        <h2>实时工地</h2>
        <span class="hint" id="live-tick" style="margin:0"></span>
      </div>
      <span class="sec-sub">每 2.5 秒同步 · 对比声明与真实路由</span>
    </div>
    <div class="live-head" id="live-lead"></div>
    <div class="grid" id="live-members"></div>
    <div style="margin-top:12px">
      <div class="hint" style="margin:0 0 6px;font-weight:600">本轮工单</div>
      <div id="live-orders"></div>
    </div>
  </section>

  <section>
    <div class="sec-head">
      <div class="sec-title-group">
        <h2>最近派单</h2>
        <span id="run-picker-hint" class="sec-sub"></span>
      </div>
    </div>
    <div class="toolbar" style="margin-top:0;margin-bottom:10px">
      <label for="run-picker" class="hint" style="margin:0">查看轮次</label>
      <select id="run-picker" style="width:min(100%, 460px);min-width:0;max-width:100%"></select>
    </div>
    <div id="runs"></div>
  </section>

  <section>
    <details>
      <summary>派单策略（并发 / 超时 / 返工 / 团队与白名单）</summary>
      <div class="policy-grid">
        <div class="field"><label for="concurrency">同时在场承包商</label><input type="number" id="concurrency" min="1" max="8" step="1"></div>
        <div class="field"><label for="timeoutSeconds">单张工单超时（秒）</label><input type="number" id="timeoutSeconds" min="10" max="3600" step="10"></div>
        <div class="field"><label for="maxRework">打回后返工次数</label><input type="number" id="maxRework" min="0" max="3" step="1"></div>
        <div class="field"><label for="maxDepth">子智能体再派深度</label><input type="number" id="maxDepth" min="0" max="2" step="1"></div>
        <div class="field full">
          <label for="provider">默认 subagents provider</label>
          <input type="text" id="provider" list="subagent-providers-list" placeholder="spawn">
          <datalist id="subagent-providers-list"></datalist>
        </div>
      </div>
      <div class="toggle-list">
        <label class="check-card"><input type="checkbox" id="teamMode"> <span><strong>原生团队模式</strong>：把本地力工建为 DSH「智能体团队」成员（按名册锁定不同模型，外部 ACP 通道自动直连）</span></label>
        <label class="check-card"><input type="checkbox" id="teamFallback"> <span><strong>团队兜底</strong>：宿主团队不可用或当前会话未启用时，自动退回普通子会话</span></label>
      </div>
      <div class="toolbar">
        <button class="primary" id="save-policy">保存策略</button>
        <button class="ghost" id="sync-whitelist">同步子智能体白名单</button>
        <span id="policy-status" class="status"></span>
      </div>
      <div class="hint" id="providers-hint"></div>
      <div class="hint" id="team-status-hint"></div>
    </details>
  </section>
</div>

<div class="modal" id="prompt-modal" hidden>
  <div class="modal-card">
    <div class="modal-head">
      <strong id="prompt-title">提示词</strong>
      <span class="badge" id="prompt-count">0 字</span>
    </div>
    <textarea id="prompt-text" rows="12" placeholder="写给它一个人的说明：擅长什么、按什么标准干、有哪些禁忌。派单时这段会塞进它的工单提示词里，派单任务本身优先。"></textarea>
    <div class="toolbar">
      <button class="primary" id="prompt-save">保存（Ctrl+Enter）</button>
      <button class="ghost" id="prompt-cancel">取消（Esc）</button>
      <span id="prompt-status" class="status"></span>
    </div>
  </div>
</div>
`;

    const script = String.raw`
(function () {
    var P = '/plugins/dsh-agent-foreman';
    var SUBAGENT_PREFIX = '__subagent__:';
    var ACP_RE = /(?:^|[-_.\s(\[/])acp(?:$|[-_.\s)\]/])/i;
    var state = { members: [], policy: {}, runs: [], providers: [], subagentProviders: [], subagentProviderDetails: [] };
    var draft = [];
    var savedSignature = '';
    var catalog = { providers: [], subagentProviders: [] };
    var seq = 0;

    // 嵌入设置页模式 + 主题同步（URL 参数与 postMessage 双通道）。
    (function initEnvironment() {
        try {
            var params = new URLSearchParams(window.location.search || '');
            if (params.get('embed') === '1') document.body.classList.add('embedded');
            var theme = (params.get('theme') || '').toLowerCase();
            if (theme === 'dark' || theme === 'light') document.documentElement.setAttribute('data-theme', theme);
        } catch (e) {}
        window.addEventListener('message', function (event) {
            if (!event || event.origin !== window.location.origin) return;
            var data = event.data;
            if (data && data.type === 'dsh-foreman-theme' && (data.theme === 'dark' || data.theme === 'light'))
                document.documentElement.setAttribute('data-theme', data.theme);
        });
    })();

    function el(id) { return document.getElementById(id); }
    function status(id, text, bad) {
        var node = el(id);
        node.textContent = text;
        node.className = 'status ' + (bad ? 'bad' : 'ok');
        if (text !== '') setTimeout(function () { if (node.textContent === text) { node.textContent = ''; node.className = 'status'; } }, 6000);
    }
    function request(path, options) {
        return fetch(P + path, Object.assign({ headers: { 'content-type': 'application/json' } }, options || {}))
            .then(function (res) { return res.json().then(function (body) { return { ok: res.ok, body: body }; }); });
    }
    function isAcpEntry(entry) {
        if (!entry) return false;
        if (entry.isAcp === true) return true;
        return ACP_RE.test(String(entry.id || '')) || ACP_RE.test(String(entry.name || ''));
    }
    function isExternalBackend(name) {
        var value = String(name || '').trim();
        return value !== '' && value !== 'spawn' && value !== 'fork';
    }
    function externalSubagentBackends() {
        var details = (state.subagentProviderDetails && state.subagentProviderDetails.length)
            ? state.subagentProviderDetails
            : (catalog.subagentProviders || []);
        var list = [];
        var seen = {};
        details.forEach(function (entry) {
            if (!entry || entry.isExternal !== true || !entry.name || seen[entry.name]) return;
            seen[entry.name] = true;
            list.push({ name: entry.name, label: entry.label || ('外部 ACP (' + entry.name + ')') });
        });
        if (list.length === 0) {
            (state.subagentProviders || []).forEach(function (name) {
                if (!isExternalBackend(name) || seen[name]) return;
                seen[name] = true;
                list.push({ name: name, label: name === 'cursor' ? 'Cursor ACP (cursor)' : '外部 ACP (' + name + ')' });
            });
        }
        return list;
    }
    function serializeDraft(list) {
        return JSON.stringify((list || []).map(function (member) {
            var item = {
                id: member.id,
                name: (member.name || '').trim(),
                prompt: member.prompt || '',
                provider: (member.provider || '').trim(),
                model: (member.model || '').trim(),
                reasoningEffort: (member.reasoningEffort || '').trim(),
                maxParallel: Number(member.maxParallel) || 1,
                enabled: member.enabled !== false,
            };
            var sub = (member.subagentProvider || '').trim();
            if (sub !== '') item.subagentProvider = sub;
            return item;
        }));
    }
    function updateDirty() {
        var pill = el('dirty-pill');
        if (!pill) return;
        pill.hidden = savedSignature === '' || serializeDraft(draft) === savedSignature;
    }

    var editing = null;
    function openPrompt(member) {
        editing = member;
        el('prompt-title').textContent = '提示词 · ' + ((member.name || '').trim() || '未命名');
        el('prompt-text').value = member.prompt || '';
        el('prompt-count').textContent = [...(member.prompt || '')].length + ' 字';
        el('prompt-status').textContent = '';
        el('prompt-modal').hidden = false;
        el('prompt-text').focus();
    }
    function closePrompt() { el('prompt-modal').hidden = true; editing = null; }
    el('prompt-text').oninput = function () {
        el('prompt-count').textContent = [...el('prompt-text').value].length + ' 字';
    };
    function savePromptModal() {
        if (!editing) { closePrompt(); return; }
        editing.prompt = el('prompt-text').value;
        var title = (editing.name || '').trim() || '未命名';
        closePrompt();
        renderRoster();
        updateDirty();
        status('roster-status', '已改「' + title + '」的提示词，点「保存名册」生效');
    }
    el('prompt-save').onclick = savePromptModal;
    el('prompt-cancel').onclick = closePrompt;
    el('prompt-modal').onclick = function (event) {
        if (event.target === el('prompt-modal')) closePrompt();
    };
    document.addEventListener('keydown', function (event) {
        if (el('prompt-modal').hidden) return;
        if (event.key === 'Escape') { event.preventDefault(); closePrompt(); }
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); savePromptModal(); }
    });

    function option(value, label, selected) {
        var node = document.createElement('option');
        node.value = value;
        node.textContent = label;
        if (selected) node.selected = true;
        return node;
    }

    function renderOverview() {
        var enabledCount = draft.filter(function (m) { return m.enabled !== false; }).length;
        el('ov-members').textContent = '承包商 ' + enabledCount + ' / ' + draft.length + ' 启用';
        var policy = state.policy || {};
        el('ov-mode').textContent = policy.teamMode === true ? '原生团队模式' : '普通子会话';

        var acpLlms = (catalog.providers || []).filter(isAcpEntry);
        var extAcps = externalSubagentBackends();
        var acpNames = acpLlms.map(function (p) { return p.name || p.id; })
            .concat(extAcps.map(function (p) { return p.name; }));
        var ovAcp = el('ov-acp');
        var addAcpBtn = el('add-acp');
        if (acpNames.length > 0) {
            ovAcp.hidden = false;
            ovAcp.textContent = 'ACP 就绪：' + acpNames.join(' · ');
            addAcpBtn.hidden = false;
        } else {
            ovAcp.hidden = true;
            addAcpBtn.hidden = true;
        }

        var wl = state.whitelist;
        var ovWl = el('ov-whitelist');
        var ovSync = el('ov-sync');
        if (wl && Array.isArray(wl.rosterRoutes) && wl.rosterRoutes.length > 0) {
            ovWl.hidden = false;
            if (wl.synced === true) {
                ovWl.className = 'chip ok';
                ovWl.textContent = '白名单已同步 (' + wl.rosterRoutes.length + ')';
                ovSync.hidden = true;
            } else {
                ovWl.className = 'chip warn';
                ovWl.textContent = '白名单未同步';
                ovSync.hidden = false;
            }
        } else {
            ovWl.hidden = true;
            ovSync.hidden = true;
        }
    }

    function syncWhitelistAction(targetStatusId) {
        return request('/api/whitelist/sync', { method: 'POST', body: '{}' })
            .then(function (result) {
                var body = result.body || {};
                if (!result.ok || body.ok === false) {
                    status(targetStatusId, body.reason || body.error || '白名单同步失败', true);
                    return;
                }
                status(targetStatusId, '已同步 ' + ((body.routes || []).length) + ' 条路由进子智能体白名单');
                return loadState();
            })
            .catch(function (error) { status(targetStatusId, String(error.message || error), true); });
    }
    el('ov-sync').onclick = function () { syncWhitelistAction('roster-status'); };
    el('sync-whitelist').onclick = function () { syncWhitelistAction('policy-status'); };

    function renderRoster() {
        var host = el('roster');
        host.innerHTML = '';
        renderOverview();
        if (draft.length === 0) {
            var empty = document.createElement('div');
            empty.className = 'empty';
            empty.textContent = '还没有承包商。点「添加承包商」或「添加 ACP 力工」，起个名字并选模型即可开始派单。';
            host.appendChild(empty);
            return;
        }
        var providers = catalog.providers || [];
        var acpProviders = providers.filter(isAcpEntry);
        var stdProviders = providers.filter(function (entry) { return !isAcpEntry(entry); });
        var extBackends = externalSubagentBackends();

        draft.forEach(function (member, index) {
            var row = document.createElement('div');
            row.className = 'contractor';
            row.dataset.memberId = member.id || '';

            function refreshCardState() {
                var sub = (member.subagentProvider || '').trim();
                var acp = isExternalBackend(sub) || isAcpEntry({ id: member.provider, name: '' })
                    || acpProviders.some(function (p) { return p.id === member.provider; });
                row.classList.toggle('contractor-acp', acp);
                row.classList.toggle('contractor-off', member.enabled === false);
            }

            function field(label, kind, control) {
                var wrap = document.createElement('label');
                wrap.className = 'roster-field roster-' + kind;
                var caption = document.createElement('span');
                caption.className = 'roster-label';
                caption.textContent = label;
                control.setAttribute('aria-label', label);
                wrap.appendChild(caption);
                wrap.appendChild(control);
                row.appendChild(wrap);
                return control;
            }

            var name = document.createElement('input');
            name.type = 'text';
            name.value = member.name || '';
            name.placeholder = '例如 力工-ACP';
            name.oninput = function () { member.name = name.value; updateDirty(); };
            field('名字', 'name', name);

            var provider = document.createElement('select');
            var currentSub = (member.subagentProvider || '').trim();
            var selectedExt = isExternalBackend(currentSub);
            var selectedVal = selectedExt ? (SUBAGENT_PREFIX + currentSub) : (member.provider || '');

            provider.appendChild(option('', '跟随当前会话', selectedVal === ''));
            var knownChoice = selectedVal === '';

            if (acpProviders.length > 0) {
                var acpGroup = document.createElement('optgroup');
                acpGroup.label = 'ACP 模型提供方';
                acpProviders.forEach(function (entry) {
                    var count = (entry.models || []).length;
                    var textLabel = count > 0 ? entry.name : (entry.name + '（暂无模型）');
                    if (entry.id === selectedVal) knownChoice = true;
                    acpGroup.appendChild(option(entry.id, textLabel, selectedVal === entry.id));
                });
                provider.appendChild(acpGroup);
            }

            if (stdProviders.length > 0) {
                var stdGroup = document.createElement('optgroup');
                stdGroup.label = '标准 LLM 提供方';
                var addedStd = 0;
                stdProviders.forEach(function (entry) {
                    var count = (entry.models || []).length;
                    if (count === 0 && entry.id !== selectedVal) return;
                    if (entry.id === selectedVal) knownChoice = true;
                    stdGroup.appendChild(option(entry.id, entry.name, selectedVal === entry.id));
                    addedStd += 1;
                });
                if (addedStd > 0) provider.appendChild(stdGroup);
            }

            if (extBackends.length > 0) {
                var extGroup = document.createElement('optgroup');
                extGroup.label = '外部 ACP 子智能体通道';
                extBackends.forEach(function (entry) {
                    var val = SUBAGENT_PREFIX + entry.name;
                    if (val === selectedVal) knownChoice = true;
                    extGroup.appendChild(option(val, entry.label, selectedVal === val));
                });
                provider.appendChild(extGroup);
            }

            if (!knownChoice) {
                var missingLabel = selectedExt
                    ? ('外部 ACP: ' + currentSub + '（当前未注册）')
                    : (member.provider + '（目录里已找不到）');
                provider.appendChild(option(selectedVal, missingLabel, true));
            }
            field('提供方 / provider', 'provider', provider);

            var model = field('模型', 'model', document.createElement('select'));
            var effort = field('思考等级', 'effort', document.createElement('select'));

            var parallel = document.createElement('input');
            parallel.type = 'number';
            parallel.min = '1';
            parallel.max = '8';
            parallel.step = '1';
            parallel.value = String(member.maxParallel || 1);
            parallel.title = '普通模式并发；团队模式下同一个成员始终串行';
            parallel.oninput = function () { member.maxParallel = Number(parallel.value) || 1; updateDirty(); };
            field('并发', 'parallel', parallel);

            var enabled = document.createElement('input');
            enabled.type = 'checkbox';
            enabled.checked = member.enabled !== false;
            enabled.onchange = function () {
                member.enabled = enabled.checked;
                refreshCardState();
                renderOverview();
                updateSummary();
                updateDirty();
            };
            field('启用', 'enabled', enabled);

            var actions = document.createElement('div');
            actions.className = 'contractor-actions';
            var eye = document.createElement('button');
            var hasPrompt = (member.prompt || '').trim() !== '';
            eye.className = hasPrompt ? 'ghost has-prompt' : 'ghost';
            eye.textContent = hasPrompt ? '编辑提示词 · 已设' : '编辑提示词';
            eye.title = '编辑这个承包商的提示词';
            eye.onclick = function () { openPrompt(member); };
            actions.appendChild(eye);

            var cloneBtn = document.createElement('button');
            cloneBtn.className = 'ghost';
            cloneBtn.textContent = '复制';
            cloneBtn.title = '复制这个承包商配置';
            cloneBtn.onclick = function () {
                var copy = Object.assign({}, member, {
                    id: 'member-' + (++seq) + '-' + Date.now().toString(36),
                    name: ((member.name || '力工').trim() || '力工') + '-2',
                });
                draft.splice(index + 1, 0, copy);
                renderRoster();
                updateDirty();
            };
            actions.appendChild(cloneBtn);

            var remove = document.createElement('button');
            remove.className = 'danger';
            remove.textContent = '移除';
            remove.title = '从名册移除（保存后生效）';
            remove.onclick = function () { draft.splice(index, 1); renderRoster(); updateDirty(); };
            actions.appendChild(remove);
            row.appendChild(actions);

            var route = document.createElement('div');
            route.className = 'contractor-route';
            row.appendChild(route);

            function badgeNode(label, cls) {
                var span = document.createElement('span');
                span.className = 'badge' + (cls ? ' ' + cls : '');
                span.textContent = label;
                return span;
            }

            function updateSummary() {
                refreshCardState();
                var sub = (member.subagentProvider || '').trim();
                var ext = isExternalBackend(sub);
                var acpLlm = !ext && (isAcpEntry({ id: member.provider, name: '' })
                    || acpProviders.some(function (p) { return p.id === member.provider; }));
                var providerLabel = provider.selectedOptions[0] ? provider.selectedOptions[0].textContent : (member.provider || sub);
                var modelLabel = model.selectedOptions[0] ? model.selectedOptions[0].textContent : member.model;
                provider.title = providerLabel || '跟随当前会话';
                model.title = ext ? '由外部 ACP 通道管理' : (modelLabel || '跟父会话一致');
                effort.title = ext ? '由后端决定' : (effort.selectedOptions[0] ? effort.selectedOptions[0].textContent : '默认');

                route.innerHTML = '';
                if (ext) route.appendChild(badgeNode('外部 ACP', 'acp'));
                else if (acpLlm) route.appendChild(badgeNode('ACP 模型', 'acp'));
                if (member.enabled === false) route.appendChild(badgeNode('已停用', 'off'));

                var summaryText = document.createElement('span');
                if (ext) {
                    summaryText.textContent = '配置：外部 ACP 通道 · ' + sub + '（独立进程执行，自动跳过本地原生团队模式）';
                } else if (!member.provider) {
                    summaryText.textContent = '配置：跟随父会话的模型与思考等级';
                } else {
                    summaryText.textContent = '配置：' + providerLabel + ' · ' + modelLabel + ' ｜ ' + member.provider + '/' + (member.model || '默认模型')
                        + (member.reasoningEffort ? ' @' + member.reasoningEffort : ' · 默认思考等级');
                }
                route.appendChild(summaryText);
            }

            function fillModels() {
                model.innerHTML = '';
                var sub = (member.subagentProvider || '').trim();
                if (isExternalBackend(sub)) {
                    model.appendChild(option('', '由外部 ACP 通道管理', true));
                    model.disabled = true;
                    updateSummary();
                    return;
                }
                if (!member.provider) {
                    model.appendChild(option('', '跟父会话一致', true));
                    model.disabled = true;
                    updateSummary();
                    return;
                }
                model.disabled = false;
                var list = [];
                providers.forEach(function (entry) { if (entry.id === member.provider) list = entry.models || []; });
                model.appendChild(option('', list.length === 0 ? '暂无目录（点刷新重试）' : '默认', !member.model));
                var found = !member.model;
                list.forEach(function (entry) {
                    if (entry.id === member.model) found = true;
                    model.appendChild(option(entry.id, entry.name, member.model === entry.id));
                });
                if (!found) model.appendChild(option(member.model, member.model + '（已不在目录里）', true));
                updateSummary();
            }

            function fillEfforts(efforts, defaultEffort) {
                effort.innerHTML = '';
                var sub = (member.subagentProvider || '').trim();
                if (isExternalBackend(sub)) {
                    effort.appendChild(option('', '由后端决定', true));
                    effort.disabled = true;
                    updateSummary();
                    return;
                }
                effort.appendChild(option('', defaultEffort ? '默认（' + defaultEffort + '）' : '默认', !member.reasoningEffort));
                var found = !member.reasoningEffort;
                (efforts || []).forEach(function (entry) {
                    if (entry.id === member.reasoningEffort) found = true;
                    effort.appendChild(option(entry.id, entry.name, member.reasoningEffort === entry.id));
                });
                if (!found) effort.appendChild(option(member.reasoningEffort, member.reasoningEffort + '（已保存）', true));
                effort.disabled = !member.provider;
                updateSummary();
            }

            var effortRequest = 0;
            function loadEfforts() {
                var generation = ++effortRequest;
                if (isExternalBackend(member.subagentProvider) || !member.provider || !member.model) {
                    fillEfforts([], '');
                    return;
                }
                request('/api/efforts?provider=' + encodeURIComponent(member.provider) + '&model=' + encodeURIComponent(member.model))
                    .then(function (result) {
                        if (generation !== effortRequest) return;
                        var body = result.body || {};
                        fillEfforts(body.efforts || [], body.defaultEffort);
                    })
                    .catch(function () { if (generation === effortRequest) fillEfforts([], ''); });
            }

            provider.onchange = function () {
                var value = provider.value || '';
                if (value.indexOf(SUBAGENT_PREFIX) === 0) {
                    member.subagentProvider = value.slice(SUBAGENT_PREFIX.length);
                    member.provider = '';
                    member.model = '';
                    member.reasoningEffort = '';
                } else {
                    delete member.subagentProvider;
                    member.provider = value;
                    member.model = '';
                    member.reasoningEffort = '';
                    if (value !== '') {
                        var match = null;
                        providers.forEach(function (entry) { if (entry.id === value) match = entry; });
                        if (match && Array.isArray(match.models) && match.models.length > 0)
                            member.model = match.models[0].id;
                    }
                }
                fillModels();
                fillEfforts([], '');
                loadEfforts();
                updateDirty();
            };
            model.onchange = function () {
                member.model = model.value;
                member.reasoningEffort = '';
                fillEfforts([], '');
                loadEfforts();
                updateSummary();
                updateDirty();
            };
            effort.onchange = function () {
                member.reasoningEffort = effort.value;
                updateSummary();
                updateDirty();
            };

            fillModels();
            fillEfforts([], '');
            loadEfforts();
            host.appendChild(row);
        });
    }

    function renderPolicy() {
        var policy = state.policy || {};
        el('concurrency').value = policy.concurrency;
        el('timeoutSeconds').value = policy.timeoutSeconds;
        el('maxRework').value = policy.maxRework;
        el('maxDepth').value = policy.maxDepth;
        el('provider').value = policy.provider || '';
        el('teamMode').checked = policy.teamMode === true;
        el('teamFallback').checked = policy.teamFallback === true;

        var dataList = el('subagent-providers-list');
        if (dataList) {
            dataList.innerHTML = '';
            (state.subagentProviders || []).forEach(function (name) {
                var opt = document.createElement('option');
                opt.value = name;
                dataList.appendChild(opt);
            });
        }

        var teamHint = el('team-status-hint');
        var probe = state.teamProbe || {};
        var probeSource = probe.ctx && probe.ctx !== 'missing' ? probe.ctx : probe.root;
        if (probeSource && typeof probeSource === 'object')
            teamHint.textContent = probeSource.switch === 'session-gated'
                ? '已发现宿主原生团队接口；还需在 DSH 当前会话打开「启用智能体团队协作」。'
                : '已发现宿主团队接口；当前宿主不提供会话开关状态。';
        else
            teamHint.textContent = '未发现可用的宿主原生团队接口；可开启“团队兜底”继续使用普通子会话。';

        var hint = el('providers-hint');
        hint.textContent = state.subagentProviders && state.subagentProviders.length
            ? '当前宿主注册的 subagents provider：' + state.subagentProviders.join('、')
            : '读不到 subagents provider 列表（未启动或不可用）。';
        renderOverview();
    }

    var selectedRunId = '';

    function statusText(status) {
        var zh = {
            running: '干活中', rework: '返工中', 'waiting-review': '待验收',
            accepted: '已验收', closed: '已结案',
        };
        return zh[status] || status || '';
    }

    function renderPickers() {
        var runs = state.runs || [];
        var picker = el('run-picker');
        var hint = el('run-picker-hint');
        picker.innerHTML = '';
        if (runs.length === 0) {
            picker.disabled = true;
            picker.appendChild(option('', '（还没有派过单）', true));
            if (hint) hint.textContent = '';
            selectedRunId = '';
            return;
        }
        picker.disabled = false;
        if (!runs.some(function (run) { return run.id === selectedRunId; }))
            selectedRunId = runs[0].id;
        runs.forEach(function (run, index) {
            var when = run.at ? new Date(run.at).toLocaleString() : '';
            var goal = (run.goal || '（无目标）');
            if (goal.length > 24) goal = goal.slice(0, 24) + '…';
            var orderCount = (run.orders || []).length;
            var label = run.id + ' · ' + goal + ' · ' + statusText(run.status)
                + ' · ' + orderCount + ' 单' + (when ? ' · ' + when : '');
            if (index === 0) label = '【最近】' + label;
            picker.appendChild(option(run.id, label, run.id === selectedRunId));
        });
        if (hint)
            hint.textContent = '共 ' + runs.length + ' 轮';
        picker.onchange = function () {
            selectedRunId = picker.value;
            renderRuns();
        };
    }

    function renderRuns() {
        var host = el('runs');
        host.innerHTML = '';
        var runs = state.runs || [];
        if (runs.length === 0) {
            host.innerHTML = '<div class="empty">还没有派过单。在聊天里让父智能体派一轮之后，每轮都会记在这里。</div>';
            return;
        }
        var run = null;
        for (var i = 0; i < runs.length; i += 1) {
            if (runs[i].id === selectedRunId) { run = runs[i]; break; }
        }
        if (run === null) run = runs[0];

        var div = document.createElement('div');
        div.className = 'run';
        var head = document.createElement('div');
        head.className = 'run-head';
        head.innerHTML = '<span class="id"></span> <span class="meta"></span>';
        head.querySelector('.id').textContent = run.id;
        var when = run.at ? new Date(run.at).toLocaleString() : '';
        head.querySelector('.meta').textContent = ' · ' + (run.goal || '（无目标）')
            + ' · ' + when + ' · ' + statusText(run.status);
        div.appendChild(head);

        var orders = run.orders || [];
        if (orders.length === 0) {
            var empty = document.createElement('div');
            empty.className = 'empty';
            empty.textContent = '这一轮没有工单记录。';
            div.appendChild(empty);
        }
        orders.forEach(function (order) {
            var line = document.createElement('div');
            line.className = 'order';
            var verdict = order.verdict === 'pass' ? ' ✔已验收' : order.verdict === 'fail' ? ' ✖打回' : '';
            var mark = order.status === 'done' ? '✔'
                : order.status === 'skipped' ? '⊘'
                : (order.status === 'failed' || order.status === 'timeout') ? '✖'
                : order.status === 'running' ? '…' : '·';
            var route = order.actualRoute || order.route || '';
            var label = (order.actualRoute ? '真实 ' : '声明 ') + route;
            line.textContent = mark + ' ' + order.id + ' ' + order.title
                + ' · ' + (order.contractor || '未分配')
                + (route ? ' / ' + label : '')
                + ' · ' + Math.round((order.durationMs || 0) / 100) / 10 + 's'
                + ' · token ' + formatTokens(order.usage)
                + verdict;
            div.appendChild(line);
            var extra = [];
            if (order.routeMismatch === true) extra.push('⚠ 真实模型与名册不一致');
            if (order.qaRequired === true) extra.push('逐项验收');
            var historyBudget = budgetLabel(order.budget);
            if (historyBudget !== '') extra.push(historyBudget);
            var historyChecks = checkResultsText(order.checkResults);
            if (historyChecks !== '') extra.push(historyChecks);
            if (order.error) extra.push(order.error);
            if (extra.length > 0) {
                var sub = document.createElement('div');
                sub.className = 'order-sub' + (order.routeMismatch === true ? ' warn' : '');
                sub.textContent = extra.join(' · ');
                div.appendChild(sub);
            }
        });
        host.appendChild(div);
    }

    function loadCatalog() {
        return request('/api/catalog').then(function (result) {
            if (result.ok && result.body && result.body.providers) catalog = result.body;
        });
    }

    function loadState() {
        return request('/api/state').then(function (result) {
            if (!result.ok) throw new Error((result.body && result.body.error) || '读取状态失败');
            state = result.body;
            draft = (state.members || []).map(function (member) { return Object.assign({}, member); });
            savedSignature = serializeDraft(draft);
            renderRoster();
            renderPolicy();
            renderPickers();
            renderRuns();
            updateDirty();
        });
    }

    function nextUniqueName(base) {
        var existing = {};
        draft.forEach(function (m) { existing[(m.name || '').trim().toLowerCase()] = true; });
        if (!existing[base.toLowerCase()]) return base;
        for (var i = 2; i < 50; i += 1) {
            var candidate = base + '-' + i;
            if (!existing[candidate.toLowerCase()]) return candidate;
        }
        return base + '-' + (draft.length + 1);
    }

    el('add').onclick = function () {
        draft.push({ id: 'member-' + (++seq) + '-' + Date.now().toString(36), name: '', prompt: '', provider: '', model: '', reasoningEffort: '', maxParallel: 1, enabled: true });
        renderRoster();
        updateDirty();
    };

    el('add-acp').onclick = function () {
        var acpLlms = (catalog.providers || []).filter(isAcpEntry);
        var extAcps = externalSubagentBackends();
        var item = {
            id: 'member-' + (++seq) + '-' + Date.now().toString(36),
            name: nextUniqueName('力工-ACP'),
            prompt: '',
            provider: '',
            model: '',
            reasoningEffort: '',
            maxParallel: 1,
            enabled: true,
        };
        if (acpLlms.length > 0) {
            item.provider = acpLlms[0].id;
            item.model = (acpLlms[0].models && acpLlms[0].models.length > 0) ? acpLlms[0].models[0].id : '';
        } else if (extAcps.length > 0) {
            item.subagentProvider = extAcps[0].name;
        }
        draft.push(item);
        renderRoster();
        updateDirty();
        status('roster-status', '已添加 ACP 力工「' + item.name + '」，确认模型后点「保存名册」生效');
    };

    el('save').onclick = function () {
        var rows = draft.map(function (member) {
            var row = {
                id: member.id,
                name: (member.name || '').trim(),
                prompt: member.prompt || '',
                provider: (member.provider || '').trim(),
                model: (member.model || '').trim(),
                reasoningEffort: (member.reasoningEffort || '').trim(),
                maxParallel: Number(member.maxParallel) || 1,
                enabled: member.enabled !== false,
            };
            var sub = (member.subagentProvider || '').trim();
            if (sub !== '') row.subagentProvider = sub;
            return row;
        }).filter(function (member) { return member.name !== ''; });
        request('/api/members', { method: 'POST', body: JSON.stringify({ members: rows }) })
            .then(function (result) {
                if (!result.ok) { status('roster-status', (result.body && result.body.error) || '保存失败', true); return; }
                draft = (result.body.members || []).map(function (member) { return Object.assign({}, member); });
                savedSignature = serializeDraft(draft);
                renderRoster();
                updateDirty();
                status('roster-status', '已保存 ' + draft.length + ' 个承包商');
                return loadState();
            })
            .catch(function (error) { status('roster-status', String(error.message || error), true); });
    };

    el('refresh').onclick = function () {
        loadCatalog().then(function () { renderRoster(); status('roster-status', '模型目录已刷新'); });
    };

    el('save-policy').onclick = function () {
        var patch = {
            concurrency: Number(el('concurrency').value),
            timeoutSeconds: Number(el('timeoutSeconds').value),
            maxRework: Number(el('maxRework').value),
            maxDepth: Number(el('maxDepth').value),
            provider: el('provider').value,
            teamMode: el('teamMode').checked,
            teamFallback: el('teamFallback').checked,
        };
        request('/api/policy', { method: 'POST', body: JSON.stringify(patch) })
            .then(function (result) {
                if (!result.ok) { status('policy-status', (result.body && result.body.error) || '保存失败', true); return; }
                state.policy = result.body.policy;
                renderPolicy();
                status('policy-status', '策略已保存');
            })
            .catch(function (error) { status('policy-status', String(error.message || error), true); });
    };

    /** 实时工地：轮询 /api/live，页面隐藏时停表。 */
    var liveTimer = null;
    var liveFailures = 0;

    var RUN_LABEL = { running: '干活中', rework: '返工中', 'waiting-review': '待验收', accepted: '已验收', closed: '已结案' };
    var RUN_CLASS = { running: 'live', rework: 'live', 'waiting-review': 'wait', accepted: 'done', closed: 'done' };
    var ORDER_MARK = { queued: '·', running: '…', done: '✔', failed: '✖', timeout: '✖', skipped: '⊘' };

    function text(value) { return value === undefined || value === null ? '' : String(value); }

    function formatTokens(usage) {
        var total = usage && usage.totalTokens;
        if (typeof total !== 'number' || !isFinite(total) || total < 0) return '—';
        return total >= 1000 ? (Math.round(total / 100) / 10) + 'k' : String(total);
    }

    function budgetLabel(budget) {
        if (!budget || typeof budget !== 'object') return '';
        var parts = [];
        if (typeof budget.maxToolCalls === 'number' && isFinite(budget.maxToolCalls)) parts.push(budget.maxToolCalls + ' 次调用');
        if (typeof budget.maxRetries === 'number' && isFinite(budget.maxRetries)) parts.push('重试≤' + budget.maxRetries);
        return parts.length === 0 ? '' : '预算 ' + parts.join('/');
    }

    function checkResultsText(checkResults) {
        var list = checkResults || [];
        var parts = [];
        list.forEach(function (check) {
            if (!check) return;
            var note = text(check.note);
            parts.push((check.passed === true ? '✔ ' : '✖ ') + text(check.item) + (note === '' ? '' : '（' + note + '）'));
        });
        return parts.join(' / ');
    }

    function pill(label, cls) {
        var node = document.createElement('span');
        node.className = 'pill' + (cls ? ' ' + cls : '');
        node.textContent = label;
        return node;
    }

    function renderLead(run) {
        var host = el('live-lead');
        host.innerHTML = '';
        if (!run) {
            host.appendChild(pill('待命', 'off'));
            var empty = document.createElement('span');
            empty.className = 'meta';
            empty.textContent = '还没有派过单';
            host.appendChild(empty);
            return;
        }
        var who = document.createElement('span');
        who.className = 'who';
        who.textContent = '包工头';
        host.appendChild(who);
        host.appendChild(pill(RUN_LABEL[run.status] || text(run.status) || '未知', RUN_CLASS[run.status] || ''));
        var id = document.createElement('span');
        id.className = 'meta mono';
        id.textContent = '轮次 ' + (text(run.id) || '—');
        host.appendChild(id);
        var goal = document.createElement('span');
        goal.className = 'meta';
        goal.textContent = '目标：' + (text(run.goal) || '（无目标）');
        host.appendChild(goal);
        if (run.matched === false) host.appendChild(pill('不是本会话', 'off'));
        if (run.recovered === true) host.appendChild(pill('已恢复', 'off'));
        if (run.interrupted === true) host.appendChild(pill('中断过', 'wait'));
        if (text(run.updatedAt) !== '') {
            var when = document.createElement('span');
            when.className = 'meta';
            when.textContent = '更新于 ' + new Date(run.updatedAt).toLocaleTimeString();
            host.appendChild(when);
        }
    }

    function renderLiveMembers(members) {
        var host = el('live-members');
        host.innerHTML = '';
        var list = members || [];
        if (list.length === 0) {
            host.innerHTML = '<div class="empty">名册还是空的，先去上面「承包商名册」雇人。</div>';
            return;
        }
        list.forEach(function (member) {
            var card = document.createElement('div');
            var isAcp = member.isAcp === true || ACP_RE.test(text(member.model));
            card.className = 'card' + (isAcp ? ' card-acp' : '');

            var head = document.createElement('div');
            head.className = 'row';
            var who = document.createElement('span');
            who.className = 'who';
            who.textContent = text(member.name) || '未命名';
            if (isAcp) {
                var tag = document.createElement('span');
                tag.className = 'badge acp';
                tag.textContent = 'ACP';
                who.appendChild(tag);
            }
            head.appendChild(who);
            var dot = document.createElement('span');
            dot.className = 'dot' + (member.status === 'running' ? ' on' : '');
            dot.title = member.status === 'running' ? '在跑' : '空闲';
            head.appendChild(dot);
            card.appendChild(head);

            var busyRow = document.createElement('div');
            busyRow.className = 'row';
            var busy = document.createElement('span');
            busy.className = 'meta';
            busy.textContent = '在跑 ' + (Number(member.orders) || 0) + ' 单';
            busyRow.appendChild(busy);
            var usageValue = document.createElement('span');
            usageValue.className = 'mono';
            usageValue.textContent = formatTokens(member.usage) === '—' ? '用量 —' : formatTokens(member.usage) + ' tok';
            busyRow.appendChild(usageValue);
            card.appendChild(busyRow);

            var declared = document.createElement('div');
            declared.className = 'row';
            var declaredLabel = document.createElement('span');
            declaredLabel.className = 'meta';
            declaredLabel.textContent = '声明 provider/model';
            declared.appendChild(declaredLabel);
            var declaredValue = document.createElement('span');
            declaredValue.className = 'mono';
            declaredValue.textContent = text(member.model) || '跟随当前会话';
            declared.appendChild(declaredValue);
            card.appendChild(declared);

            var actual = document.createElement('div');
            actual.className = 'row';
            var actualLabel = document.createElement('span');
            actualLabel.className = 'meta';
            actualLabel.textContent = '真实 provider/model';
            actual.appendChild(actualLabel);
            var actualValue = document.createElement('span');
            actualValue.className = 'mono';
            actualValue.textContent = text(member.actualModel) || '还没跑过';
            actual.appendChild(actualValue);
            card.appendChild(actual);

            if (text(member.actualModel) !== '' && text(member.model) !== '' && text(member.actualModel) !== text(member.model)) {
                var warn = document.createElement('div');
                warn.className = 'warn';
                warn.textContent = '真实模型与名册不一致';
                card.appendChild(warn);
            }
            if (member.enabled === false) {
                var off = document.createElement('div');
                off.className = 'meta';
                off.textContent = '（已停用）';
                card.appendChild(off);
            }
            host.appendChild(card);
        });
    }

    function renderLiveOrders(run) {
        var host = el('live-orders');
        host.innerHTML = '';
        var orders = (run && run.orders) || [];
        if (!run) {
            host.innerHTML = '<div class="empty">还没有派过单。父智能体一开派，工单会实时出现在这里。</div>';
            return;
        }
        if (orders.length === 0) {
            host.innerHTML = '<div class="empty">本轮没有工单。</div>';
            return;
        }
        orders.forEach(function (order) {
            var line = document.createElement('div');
            line.className = 'live-order';

            var head = document.createElement('div');
            var mark = document.createElement('span');
            mark.className = 'mark';
            mark.textContent = ORDER_MARK[order.status] || '?';
            head.appendChild(mark);
            head.appendChild(document.createTextNode(' '));
            var id = document.createElement('span');
            id.className = 'id';
            id.textContent = text(order.id);
            head.appendChild(id);
            head.appendChild(document.createTextNode(' '));
            var title = document.createElement('span');
            title.textContent = text(order.title);
            head.appendChild(title);
            var meta = document.createElement('span');
            meta.className = 'meta';
            var seconds = order.durationMs === undefined ? '' : ' · ' + (Math.round((Number(order.durationMs) || 0) / 100) / 10) + 's';
            var depends = (order.dependsOn || []).length ? ' · 依赖 ' + order.dependsOn.join('、') : '';
            var scopes = (order.writeScopes || []).length ? ' · 范围 ' + order.writeScopes.join('、') : '';
            var verdict = order.verdict === 'pass' ? ' · 已验收' : order.verdict === 'fail' ? ' · 打回' : '';
            var reviewer = order.reviewedBy === 'foreman' ? ' · 父智能体签收' : '';
            var qa = order.qaRequired === true ? ' · 逐项验收' : '';
            var budgetText = budgetLabel(order.budget);
            var budget = budgetText === '' ? '' : ' · ' + budgetText;
            var tokens = ' · token ' + formatTokens(order.usage);
            meta.textContent = ' · ' + (text(order.contractor) || '未分配') + seconds + depends + scopes + verdict + reviewer + qa + budget + tokens;
            head.appendChild(meta);
            line.appendChild(head);

            var extra = '';
            if (order.status === 'skipped' || order.status === 'failed' || order.status === 'timeout')
                extra = text(order.error);
            if ((order.checklist || []).length)
                extra = (extra === '' ? '' : extra + ' · ') + '验收清单 ' + order.checklist.join(' / ');
            if ((order.scopeConflicts || []).length)
                extra = (extra === '' ? '' : extra + ' · ') + '写入范围重叠（仅提示）：' + order.scopeConflicts.join('、');
            if (text(order.routeNote) !== '')
                extra = extra === '' ? text(order.routeNote) : extra + ' · ' + text(order.routeNote);
            if (order.routeMismatch === true && text(order.actualRoute) !== '')
                extra = extra === '' ? '真实路由 ' + text(order.actualRoute) : extra + ' · 真实路由 ' + text(order.actualRoute);
            if (extra !== '') {
                var err = document.createElement('div');
                err.className = 'sub' + (order.routeMismatch === true ? ' warn' : '');
                err.textContent = (order.status === 'skipped' ? '⊘ ' : '') + extra;
                line.appendChild(err);
            }
            (order.checkResults || []).forEach(function (check) {
                if (!check) return;
                var result = document.createElement('div');
                result.className = 'sub mono' + (check.passed === true ? '' : ' warn');
                var note = text(check.note);
                result.textContent = (check.passed === true ? '✔ ' : '✖ ') + text(check.item) + (note === '' ? '' : ' · ' + note);
                line.appendChild(result);
            });
            if (text(order.artifactPath) !== '') {
                var artifact = document.createElement('div');
                artifact.className = 'sub mono';
                artifact.textContent = '产物 ' + text(order.artifactPath);
                line.appendChild(artifact);
            }
            host.appendChild(line);
        });
    }

    function renderLive(body) {
        var live = body || {};
        renderLead(live.run || null);
        renderLiveMembers(live.members || []);
        renderLiveOrders(live.run || null);
    }

    function liveTick() {
        if (document.hidden) return;
        fetch(P + '/api/live')
            .then(function (res) { return res.json(); })
            .then(function (body) {
                if (!body || body.ok !== true) throw new Error('live 读取失败');
                liveFailures = 0;
                el('live-tick').textContent = '';
                el('live-tick').className = 'hint';
                renderLive(body);
            })
            .catch(function () {
                liveFailures += 1;
                el('live-tick').textContent = '连接中断，重试中（第 ' + liveFailures + ' 次）';
                el('live-tick').className = 'hint warn';
            });
    }

    function startLive() {
        if (liveTimer !== null) return;
        liveTick();
        liveTimer = setInterval(liveTick, 2500);
    }

    function stopLive() {
        if (liveTimer === null) return;
        clearInterval(liveTimer);
        liveTimer = null;
    }

    document.addEventListener('visibilitychange', function () {
        if (document.hidden) stopLive();
        else startLive();
    });

    loadCatalog().then(loadState).then(startLive).catch(function (error) {
        el('roster').textContent = '加载失败：' + String(error.message || error);
    });
})();
`;

    return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>包工头</title>
<style>${STYLE}</style>
</head>
<body>
${body}
<script>${script}</script>
</body>
</html>
`;
}
