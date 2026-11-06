window.__ModuleLoader__.load({ id: '@parable/dsh-workbench', factory: (require) => {
var module = { exports: {} }; var exports = module.exports;

const React = require('react')
const h = React.createElement
const { useCallback, useEffect, useMemo, useRef, useState } = React

/** 必须与 package.json / lib/index.js 的 VERSION 一致；tools/package.ps1 会在打包前校验。 */
const CLIENT_VERSION = '0.0.66'

/* ------------------------------------------------------------------ *
 * 设计令牌
 * ------------------------------------------------------------------ */

const T = {
  paper: '#F7F3EA',
  paperDeep: '#F1EBDE',
  card: '#FFFDF8',
  ink: '#1B2432',
  inkSoft: '#3A4658',
  muted: '#6E7683',
  faint: '#9AA1AB',
  line: '#E6DFD1',
  lineSoft: '#EFE9DD',
  gold: '#A8824C',
  goldSoft: '#F3E7D2',
  navy: '#1E2E48',
  green: '#3E7A5E',
  red: '#A34D3C',
  serif: '"Noto Serif SC", "Songti SC", "Source Han Serif SC", "STSong", Georgia, serif',
  sans: '"Inter", "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
}

/* ------------------------------------------------------------------ *
 * 样式：只在首次加载时注入一次
 * ------------------------------------------------------------------ */

const CSS = `
.pw-root { --pw-rad: 16px; }
.pw-root * { box-sizing: border-box; }
.pw-scroll::-webkit-scrollbar { width: 10px; height: 10px; }
.pw-scroll::-webkit-scrollbar-thumb { background: #DCD4C4; border-radius: 8px; border: 3px solid transparent; background-clip: content-box; }
.pw-scroll::-webkit-scrollbar-thumb:hover { background: #C9BEA8; background-clip: content-box; }
@keyframes pwFade { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes pwPulse { 0%,100% { opacity: .35; } 50% { opacity: 1; } }
@keyframes pwSpin { to { transform: rotate(360deg); } }
.pw-fade { animation: pwFade .42s cubic-bezier(.22,1,.36,1) both; }
@keyframes pwFadeSoft { from { opacity: 0; } to { opacity: 1; } }
.pw-fade-soft { animation: pwFadeSoft .22s ease both; }
.pw-reveal {
  display: grid; grid-template-rows: 0fr; opacity: 0;
  transition: grid-template-rows .36s cubic-bezier(.22, 1, .36, 1), opacity .24s ease;
}
.pw-reveal.is-open { grid-template-rows: 1fr; opacity: 1; }
.pw-reveal > * { overflow: hidden; min-height: 0; }
.pw-reveal:not(.is-open) > * { pointer-events: none; }
.pw-card { transition: box-shadow .28s ease, border-color .28s ease, background .28s ease, transform .25s ease; }
.pw-card:hover { border-color: #D9CBAF; box-shadow: 0 10px 30px -18px rgba(27,36,50,.45); }
.pw-row { transition: background .18s ease, border-color .18s ease, box-shadow .18s ease; }
.pw-row:hover { background: #FBF7EE; border-color: #DDD2BC; box-shadow: inset 3px 0 0 #C2A678; }
.pw-btn { transition: background .18s ease, border-color .18s ease, color .18s ease, transform .12s ease, box-shadow .18s ease; }
.pw-btn:hover:not(:disabled) { transform: translateY(-1px); }
.pw-btn:active:not(:disabled) { transform: translateY(0); }
.pw-btn:disabled { opacity: .5; cursor: not-allowed; }
.pw-link { text-decoration: none; }
.pw-link:hover { color: #8C6A3A !important; }
.pw-textarea { resize: vertical; }
.pw-textarea:focus, .pw-input:focus { outline: none; border-color: #C6A472; box-shadow: 0 0 0 3px rgba(168,130,76,.13); }
.pw-dot { animation: pwPulse 1.6s ease-in-out infinite; }
.pw-spin { animation: pwSpin .9s linear infinite; }
.pw-end-chip {
  display: inline-grid; grid-template-areas: "label"; align-items: center; justify-items: center;
  cursor: pointer;
  font-family: "Inter", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  font-size: 11.5px; letter-spacing: .02em; padding: 4px 10px; border-radius: 999px;
  border: 1px solid #CFDFD4; background: #F1F7F3; color: #3E7A5E;
  transition: background .24s ease, border-color .24s ease, color .24s ease;
}
.pw-end-chip > span {
  grid-area: label; line-height: 1.4; white-space: nowrap;
  transition: opacity .18s ease;
}
.pw-end-chip .pw-end-chip-hover { opacity: 0; }
.pw-end-chip:hover { background: #FBEEEA; border-color: #E2BBAF; color: #8A3B29; }
.pw-end-chip:hover .pw-end-chip-idle { opacity: 0; }
.pw-end-chip:hover .pw-end-chip-hover { opacity: 1; }
.pw-overlay {
  position: fixed; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center;
  background: rgba(27, 36, 50, .32); backdrop-filter: blur(2px);
  animation: pwOverlayIn .2s ease both;
}
.pw-dialog {
  width: min(420px, calc(100vw - 48px)); background: #FFFDF8; border: 1px solid #E6DFD1;
  border-radius: 16px; padding: 24px 24px 20px; box-shadow: 0 30px 60px -30px rgba(27, 36, 50, .5);
  animation: pwDialogIn .26s cubic-bezier(.22, 1, .36, 1) both;
}
@keyframes pwOverlayIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes pwDialogIn { from { opacity: 0; transform: translateY(8px) scale(.985); } to { opacity: 1; transform: none; } }

/* ---- 装饰层 ---- */
.pw-root {
  position: relative;
  background-color: #F7F3EA;
  background-image:
    radial-gradient(1100px 520px at 50% -18%, rgba(168, 130, 76, .11), transparent 62%),
    radial-gradient(700px 420px at 88% 108%, rgba(30, 46, 72, .05), transparent 60%),
    repeating-linear-gradient(0deg, rgba(122, 104, 74, .026) 0 1px, transparent 1px 5px);
}
.pw-topline {
  height: 3px; width: 100%;
  background: linear-gradient(90deg, transparent, #D8C39C 18%, #A8824C 50%, #D8C39C 82%, transparent);
  opacity: .55;
}
.pw-wall {
  position: absolute; left: 0; right: 0; top: 0; height: 420px; overflow: hidden; pointer-events: none; z-index: 0;
  opacity: 1; transition: opacity .25s ease;
}
.pw-wall.is-off { opacity: 0; }
.pw-wall-img {
  position: absolute; inset: -16px;
  background: url('/parable-api/assets/mural.jpg') 46% 38% / cover no-repeat;
  filter: blur(1.2px) saturate(.98) brightness(1.01);
  opacity: .46;
}
.pw-wall-fade {
  position: absolute; inset: 0;
  background: linear-gradient(180deg,
    rgba(247, 243, 234, 0) 0px,
    rgba(247, 243, 234, 0) 100px,
    rgba(247, 243, 234, .12) 132px,
    rgba(247, 243, 234, .34) 162px,
    rgba(247, 243, 234, .62) 196px,
    rgba(247, 243, 234, .80) 226px,
    rgba(247, 243, 234, .90) 262px,
    rgba(247, 243, 234, .955) 300px,
    rgba(247, 243, 234, .99) 340px,
    #F7F3EA 364px);
}
.pw-root > header { position: relative; z-index: 3; }
.pw-root > nav, .pw-root > .pw-topline { position: relative; z-index: 1; }
/* ---- 封面图说明 ---- */
.pw-note { position: relative; display: inline-flex; }
.pw-note-btn {
  width: 24px; height: 24px; padding: 0; border-radius: 50%; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  background: rgba(251, 245, 232, .26); border: 1px solid rgba(255, 253, 246, .48); color: #4A3A2A;
  font-family: Georgia, "Times New Roman", serif; font-size: 12.5px; line-height: 1;
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 2px 10px -6px rgba(40, 20, 12, .4);
  transition: opacity .3s ease .1s, background .2s ease, border-color .2s ease, color .2s ease;
}
.pw-note-btn:hover, .pw-note-btn:focus-visible {
  background: rgba(251, 245, 232, .5); border-color: rgba(255, 253, 246, .8); color: #221A12; outline: none;
}
.pw-note.is-open .pw-note-btn {
  opacity: 0; pointer-events: none;
  transition: opacity .12s ease, background .2s ease, border-color .2s ease, color .2s ease;
}
.pw-note-card {
  position: absolute; top: -26px; right: -10px; z-index: 20;
  width: min(430px, calc(100vw - 96px));
  padding: 18px 26px 16px;
  isolation: isolate;
  background: none;
  border: none; border-radius: 0; box-shadow: none;
  transform-origin: top right;
  will-change: opacity, transform;
  opacity: 0; visibility: hidden; transform: scale(.965) translate3d(0, -8px, 0); pointer-events: none;
  transition:
    opacity .18s ease,
    transform .22s cubic-bezier(.32, 0, .67, 0),
    visibility 0s linear .22s;
}
.pw-note-card::before {
  content: ''; position: absolute; inset: -80px; z-index: -1; pointer-events: none;
  background: radial-gradient(52% 58% at 62% 40%,
    rgba(247, 243, 234, .58) 0%,
    rgba(247, 243, 234, .34) 42%,
    rgba(247, 243, 234, .12) 66%,
    rgba(247, 243, 234, 0) 86%);
}
.pw-note.is-open .pw-note-card {
  opacity: 1; visibility: visible; transform: none; pointer-events: auto;
  transition:
    opacity .28s cubic-bezier(.22, 1, .36, 1),
    transform .44s cubic-bezier(.16, 1, .3, 1),
    visibility 0s linear;
}
.pw-note-card > * {
  opacity: 0; transform: translate3d(0, 7px, 0);
  transition: opacity .14s ease, transform .16s cubic-bezier(.32, 0, .67, 0);
}
.pw-note.is-open .pw-note-card > * {
  opacity: 1; transform: none;
  transition: opacity .32s cubic-bezier(.22, 1, .36, 1), transform .44s cubic-bezier(.16, 1, .3, 1);
}
.pw-note.is-open .pw-note-card > *:nth-child(1) { transition-delay: .04s; }
.pw-note.is-open .pw-note-card > *:nth-child(2) { transition-delay: .07s; }
.pw-note.is-open .pw-note-card > *:nth-child(3) { transition-delay: .1s; }
.pw-note.is-open .pw-note-card > *:nth-child(4) { transition-delay: .13s; }
.pw-note-title {
  font-family: "Noto Serif SC", "Songti SC", "Source Han Serif SC", Georgia, serif;
  font-size: 13px; font-weight: 600; letter-spacing: .14em; color: #221C15; margin-bottom: 10px;
  text-shadow: 0 0 2px rgba(247, 243, 234, .95), 0 0 9px rgba(247, 243, 234, .8);
}
.pw-note-body {
  font-family: "Noto Serif SC", "Songti SC", "Source Han Serif SC", Georgia, serif;
  font-size: 12.2px; font-weight: 400; line-height: 1.95; color: #2A241C; margin: 0 0 8px;
  letter-spacing: .01em;
  text-shadow: 0 0 2px rgba(247, 243, 234, .95), 0 0 9px rgba(247, 243, 234, .78);
}
.pw-note-foot {
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 9px; letter-spacing: .14em; color: rgba(58, 48, 37, .8);
  margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(247, 243, 234, .45);
  text-shadow: 0 0 2px rgba(247, 243, 234, .95), 0 0 9px rgba(247, 243, 234, .75);
}
.pw-rule { display: flex; align-items: center; gap: 12px; }
.pw-rule::before, .pw-rule::after {
  content: ''; flex: 1; height: 1px;
  background: linear-gradient(90deg, transparent, #DFD3BC, transparent);
}
.pw-rule-mark { color: #C2A678; font-size: 9px; letter-spacing: .3em; transform: translateY(-1px); }
.pw-frame {
  box-shadow: inset 0 0 0 4px #FFFDF8, inset 0 0 0 5px #EDE3CF;
}
.pw-seal {
  width: 76px; height: 76px; border-radius: 50%;
  border: 1px solid rgba(168, 130, 76, .45);
  box-shadow: inset 0 0 0 3px #F9F4E9, inset 0 0 0 4px rgba(168, 130, 76, .35);
  display: flex; align-items: center; justify-content: center;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  color: rgba(150, 108, 52, .62); font-size: 26px; letter-spacing: .08em;
  transform: rotate(-6deg); user-select: none;
}
.pw-thread { position: absolute; left: 16px; top: 10px; bottom: 0; width: 1px;
  background: linear-gradient(180deg, #E0D5BE, #E0D5BE 70%, transparent); }
.pw-thread-top { position: absolute; left: 12px; top: 2px; width: 9px; height: 9px;
  border: 1px solid #D8C39C; transform: rotate(45deg); background: #F7F3EA; }
.pw-node { position: absolute; left: 13px; width: 7px; height: 7px; transform: rotate(45deg);
  border: 1px solid #CDBB97; background: #FBF7EE; }
.pw-nav-dot { width: 5px; height: 5px; transform: rotate(45deg); background: #C2A678; display: inline-block; }
.pw-colophon { display: flex; align-items: center; justify-content: center; gap: 12px;
  padding: 20px 44px 22px; color: #A79C88; font-family: "Inter", "PingFang SC", system-ui, sans-serif;
  font-size: 10.5px; letter-spacing: .22em; text-transform: uppercase; }
.pw-main { position: relative; isolation: isolate; }
@media (max-width: 1100px) { .pw-trace-cell, .pw-vision-slot { display: none !important; } }
.pw-landing-grid { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 56px; align-items: stretch; }
.pw-settings-grid { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 32px; align-items: start; }
.pw-records-grid { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 24px; align-items: start; }
.pw-folder-row { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; padding: 8px 10px;
  border: none; border-radius: 9px; background: transparent; cursor: pointer; text-align: left;
  font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 12.5px; color: #3A4658; }
.pw-folder-row:hover { background: #F6F1E6; }
.pw-folder-row.is-active { background: #F3E7D2; color: #7A5A2E; font-weight: 600; }
.pw-folder-del { border: none; background: transparent; color: #A79C88; cursor: pointer;
  font-size: 12px; line-height: 1; padding: 2px 4px; border-radius: 5px; opacity: 0; }
.pw-folder-item:hover .pw-folder-del, .pw-folder-del:focus-visible { opacity: 1; }
.pw-folder-del:hover { color: #A34D3C; background: #FBEEEA; }
.pw-summary-modes { display: flex; gap: 6px; flex-wrap: wrap; }
.pw-summary-tab { border: 1px solid #E6DFD1; background: #FFFDF8; color: #6E7683;
  border-radius: 999px; padding: 5px 11px; cursor: pointer;
  font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 11.5px; }
.pw-summary-tab.is-active { border-color: #D8BE93; background: #F3E7D2; color: #7A5A2E; font-weight: 600; }
.pw-summary-body { word-break: break-word; max-height: 380px; overflow-y: auto;
  font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 13.5px;
  line-height: 2; color: #3A4658; }
@media (max-width: 980px) { .pw-records-grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 620px) { .pw-import-grid { grid-template-columns: minmax(0, 1fr) !important; } }
@media (max-width: 1000px) {
  .pw-landing-grid, .pw-settings-grid { grid-template-columns: minmax(0, 1fr); gap: 28px; }
}
.pw-main::before {
  content: '一生有所悟　故事传后人';
  position: absolute; right: 10px; top: 26px; z-index: -1;
  writing-mode: vertical-rl; text-orientation: upright; white-space: nowrap;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 15px; letter-spacing: .46em;
  color: rgba(30, 46, 72, .06);
  pointer-events: none; user-select: none;
}
.pw-card-deco { position: relative; overflow: hidden; }
.pw-card-deco::before {
  content: ''; position: absolute; inset: 0; pointer-events: none;
  background:
    linear-gradient(135deg, rgba(168, 130, 76, .07), transparent 38%),
    radial-gradient(240px 120px at 100% 0%, rgba(168, 130, 76, .07), transparent 70%);
}
@media (prefers-reduced-motion: reduce) {
  .pw-fade, .pw-dot, .pw-spin { animation: none !important; }
  .pw-card, .pw-btn, .pw-row { transition: none !important; }
}
`

let styleInjected = false
function ensureStyle() {
  if (styleInjected || typeof document === 'undefined') return
  styleInjected = true
  const tag = document.createElement('style')
  tag.dataset.plugin = '@parable/dsh-workbench'
  tag.textContent = CSS
  document.head.appendChild(tag)
}

/* ------------------------------------------------------------------ *
 * 基础组件
 * ------------------------------------------------------------------ */

function Button({ children, variant = 'ghost', size = 'md', disabled, onClick, title, style }) {
  const base = {
    display: 'inline-flex', alignItems: 'center', gap: 8,
    fontFamily: T.sans, fontWeight: 500, cursor: disabled ? 'not-allowed' : 'pointer',
    borderRadius: 10, border: '1px solid transparent', whiteSpace: 'nowrap',
    fontSize: size === 'sm' ? 12.5 : 13.5, padding: size === 'sm' ? '7px 12px' : '10px 18px',
  }
  const variants = {
    primary: { background: T.navy, color: '#F9F5EC', borderColor: T.navy },
    gold: { background: T.goldSoft, color: '#7A5A2E', borderColor: '#E4D2B4' },
    ghost: { background: 'transparent', color: T.inkSoft, borderColor: T.line },
    quiet: { background: 'transparent', color: T.muted, borderColor: 'transparent' },
    danger: { background: 'transparent', color: T.red, borderColor: '#E7CFC8' },
  }
  return h('button', {
    type: 'button', className: 'pw-btn', disabled, title, onClick,
    style: { ...base, ...variants[variant], ...style },
  }, children)
}

function Pill({ children, tone = 'neutral', style }) {
  const tones = {
    neutral: { color: T.muted, borderColor: T.line, background: '#FBF8F1' },
    gold: { color: '#7A5A2E', borderColor: '#E3D0AF', background: T.goldSoft },
    green: { color: T.green, borderColor: '#CFDFD4', background: '#F1F7F3' },
    navy: { color: '#3D5375', borderColor: '#D5DCE8', background: '#F2F5FA' },
  }
  return h('span', {
    style: {
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: T.sans,
      fontSize: 12.5, letterSpacing: '.02em', padding: '5px 12px', lineHeight: 1.4,
      borderRadius: 999, border: '1px solid', ...tones[tone], ...style,
    },
  }, children)
}

function OrnamentRule({ width, style }) {
  return h('div', { className: 'pw-rule', style: { width: width ?? '100%', margin: '18px 0', ...style } },
    h('span', { className: 'pw-rule-mark' }, '❖'),
  )
}

function Seal({ children = '传', size = 76 }) {
  return h('div', {
    className: 'pw-seal',
    style: { width: size, height: size, fontSize: Math.round(size * 0.34) },
    'aria-hidden': true,
  }, children)
}

function Label({ children, hint }) {
  return h('div', {
    style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 },
  },
    h('span', { style: { fontFamily: T.sans, fontSize: 13.5, fontWeight: 600, color: T.inkSoft, letterSpacing: '.02em' } }, children),
    hint ? h('span', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.faint } }, hint) : null,
  )
}

function Toast({ error, notice, onClose, action }) {
  if (!error && !notice) return null
  const tone = error
    ? { bg: '#FBEEEA', border: '#E2BBAF', color: '#8A3B29', accent: '#B5533B' }
    : { bg: '#F0F7F2', border: '#C6DCCD', color: '#2F6A4F', accent: '#3E7A5E' }
  return h('div', {
    className: 'pw-fade',
    role: 'alert',
    'aria-live': 'assertive',
    style: {
      position: 'sticky', top: 0, zIndex: 6,
      display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 20,
      background: tone.bg, border: `1px solid ${tone.border}`, borderLeft: `3px solid ${tone.accent}`,
      color: tone.color, borderRadius: 12, padding: '13px 15px',
      fontFamily: T.sans, fontSize: 13.5, lineHeight: 1.65,
      boxShadow: '0 12px 28px -22px rgba(27,36,50,.55)',
    },
  },
    h('span', { style: { marginTop: 1, fontWeight: 700 } }, error ? '!' : '✓'),
    h('div', { style: { flex: 1, minWidth: 0 } },
      h('div', { style: { fontWeight: 600, letterSpacing: '.01em', marginBottom: 2 } },
        error ? '这一步没有完成' : '已完成'),
      h('div', { style: { fontWeight: 400 } }, error || notice),
    ),
    action
      ? h('button', {
        type: 'button', onClick: action.onClick, className: 'pw-btn',
        style: {
          background: 'transparent', border: `1px solid ${tone.border}`, color: tone.color,
          borderRadius: 8, padding: '5px 10px', fontFamily: T.sans, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap',
        },
      }, action.label)
      : null,
    h('button', {
      type: 'button', onClick: onClose, 'aria-label': '关闭提示',
      style: { background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', opacity: .55, fontSize: 16, lineHeight: 1 },
    }, '×'),
  )
}

/* ------------------------------------------------------------------ *
 * 数据请求
 * ------------------------------------------------------------------ */

async function api(path, init) {
  const response = await fetch(`/parable-api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', accept: 'application/json', ...(init?.headers ?? {}) },
  })
  const text = await response.text()
  let data
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    throw Object.assign(new Error(`服务返回了无法解析的内容（HTTP ${response.status}）`), { status: response.status })
  }
  if (!response.ok) {
    throw Object.assign(new Error(data.error || `请求失败（HTTP ${response.status}）`), {
      status: response.status,
      code: data.code,
    })
  }
  return data
}

const fmtTime = (iso) => {
  if (!iso) return ''
  const date = new Date(iso)
  const now = new Date()
  const sameDay = date.toDateString() === now.toDateString()
  return sameDay
    ? date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
    : date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
}

/* ------------------------------------------------------------------ *
 * 访谈空间
 * ------------------------------------------------------------------ */

function InterviewLanding({ onStart, busy, modelLabel, respondents, onOpenImport }) {
  const [title, setTitle] = useState('')
  const [mode, setMode] = useState('human')
  const [respondentId, setRespondentId] = useState(respondents[0]?.id ?? '')
  const respondentLabel = respondents.find((item) => item.id === respondentId)?.name ?? ''

  const modeCard = (value, index, name, desc, disabled) => {
    const active = mode === value
    return h('button', {
      type: 'button', disabled,
      onClick: () => !disabled && setMode(value),
      className: 'pw-card',
      style: {
        flex: 1, textAlign: 'left', cursor: disabled ? 'not-allowed' : 'pointer',
        background: active ? T.goldSoft : T.card,
        border: `1px solid ${active ? '#D8BE93' : T.line}`,
        borderRadius: 14, padding: '26px 24px 24px',
        display: 'flex', flexDirection: 'column', gap: 12, opacity: disabled ? .55 : 1,
        boxShadow: active
          ? 'inset 0 0 0 4px ' + T.goldSoft + ', inset 0 0 0 5px #E6D3B1'
          : 'inset 0 0 0 4px #FFFDF8, inset 0 0 0 5px #F0E7D6',
      },
    },
      h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 26 } },
        h('span', { style: { fontFamily: T.serif, fontSize: 12, color: T.gold, letterSpacing: '.18em' } }, index),
        h('div', {
          style: {
            display: 'flex', alignItems: 'center',
            opacity: active || disabled ? 1 : 0,
            transform: active || disabled ? 'translateX(0)' : 'translateX(8px)',
            transition: 'opacity .26s ease, transform .3s cubic-bezier(.22,1,.36,1)',
          },
        }, h(Pill, { tone: active ? 'gold' : 'neutral', children: disabled ? '下一版' : '已选择' })),
      ),
      h('div', { style: { fontFamily: T.serif, fontSize: 19, fontWeight: 600, color: T.ink, letterSpacing: '.01em' } }, name),
      h('div', { style: { fontFamily: T.sans, fontSize: 14, color: T.muted, lineHeight: 1.8 } }, desc),
    )
  }

  const card = (children, padding = '30px 26px') => h('div', {
    style: { background: T.card, border: `1px solid ${T.line}`, borderRadius: 16, padding },
  }, children)

  const eyebrow = (text) => h('div', {
    style: { fontFamily: T.sans, fontSize: 11, letterSpacing: '.24em', color: T.gold, marginBottom: 14 },
  }, text)

  const belief = (index, title, text) => h('div', {
    key: index,
    style: { padding: '16px 0', borderTop: `1px solid ${T.lineSoft}` },
  },
    h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 12 } },
      h('span', { style: { fontFamily: T.serif, fontSize: 12.5, color: T.gold, letterSpacing: '.1em' } }, index),
      h('span', { style: { fontFamily: T.sans, fontSize: 14, fontWeight: 600, color: T.inkSoft } }, title),
    ),
    h('div', { style: { fontFamily: T.sans, fontSize: 12.5, lineHeight: 1.9, color: T.muted, margin: '6px 0 0 26px' } }, text),
  )

  const guide = h('aside', { style: { display: 'flex', flexDirection: 'column', gap: 20 } },
    h('div', {
      style: {
        background: T.navy, color: '#F4EEE1', borderRadius: 16, padding: '32px 28px',
        boxShadow: '0 24px 48px -34px rgba(30,46,72,.8)',
        border: '1px solid rgba(168,130,76,.35)',
      },
    },
      h('div', {
        style: { fontFamily: T.sans, fontSize: 11, letterSpacing: '.24em', color: '#D3B27F', marginBottom: 16 },
      }, '什么是 PARABLE'),
      h('div', { style: { fontFamily: T.serif, fontSize: 19, lineHeight: 1.95, letterSpacing: '.03em', marginBottom: 14 } },
        h('strong', { style: { fontWeight: 600 } }, 'Parable，家族寓言'),
        h('br'),
        '通过经历传承智慧。'),
      h('div', { style: { fontFamily: T.sans, fontSize: 13.5, lineHeight: 1.95, color: 'rgba(244,238,225,.72)' } },
        '企业可以继承，财富可以安排；塑造一位创始人的经历与判断，只有被讲述，才能传下去。'),
    ),
    card([
      eyebrow('我们期待'),
      belief('01', '重新发现创始人的智慧', '从具体经历里，发现传承愿景的本质。'),
      belief('02', '让故事承担教化', '保留困境、犹豫与教训，不把故事标签化。'),
      belief('03', '走向家族共同的未来', '让「为什么珍视这些原则」成为家族对话与治理的起点。'),
    ], '26px 26px 22px'),
  )

  return h('div', {
    className: 'pw-fade',
    style: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px 0' },
  },
    h('div', { style: { width: '100%', maxWidth: 1160, marginTop: 'auto', marginBottom: 'auto' } },
    h('div', { className: 'pw-landing-grid' },
      h('div', { style: { minWidth: 0, display: 'flex', flexDirection: 'column' } },
        h('div', { style: { fontFamily: T.sans, fontSize: 11.5, letterSpacing: '.28em', color: T.gold, textTransform: 'uppercase', marginBottom: 14 } }, 'Pre-Interview'),
        h('h2', { style: { fontFamily: T.serif, fontSize: 33, fontWeight: 600, margin: '0 0 16px', color: T.ink, letterSpacing: '.02em' } }, '开始一场预访谈'),
        h('p', { style: { fontFamily: T.sans, fontSize: 15.5, color: T.muted, lineHeight: 2, margin: 0, maxWidth: 560 } },
          '陪家族企业创始人回望走过的路，把一生积累的经验、判断与精神，留给下一代。'),
        h(OrnamentRule, { style: { margin: '32px 0 36px' } }),
        h('div', { style: { display: 'flex', gap: 18, marginBottom: 36 } },
          modeCard('human', '01', '真人访谈', '由采访者提问，您本人作答。'),
          modeCard('simulation', '02', '模拟访谈', '由本地人物或 Jobs 语料扮演受访者，用来检验采访者。'),
        ),
        h('div', {
          className: 'pw-reveal' + (mode === 'simulation' ? ' is-open' : ''),
          'aria-hidden': mode !== 'simulation',
        },
          h('div', null,
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 14, paddingBottom: 24 } },
              h('span', {
                style: { fontFamily: T.sans, fontSize: 13, color: T.muted, whiteSpace: 'nowrap' },
                title: '模拟回答由模型生成，不代表本人观点',
              }, '模拟受访者'),
              h('select', {
                className: 'pw-input', value: respondentId,
                onChange: (event) => setRespondentId(event.target.value),
                style: {
                  flex: 1, minWidth: 0, fontFamily: T.sans, fontSize: 15, color: T.ink,
                  background: T.card, border: `1px solid ${T.line}`, borderRadius: 10,
                  padding: '11px 14px', transition: 'border-color .18s ease, box-shadow .18s ease',
                },
              }, respondents.map((item) => h('option', { key: item.id, value: item.id }, item.name))),
            ),
            h('div', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.faint, paddingBottom: 24 } },
              `记录里记为「${respondentLabel || '受访者'}」，可在记录页改名。`),
          ),
        ),
        h('div', { style: { marginBottom: 28 } },
          h(Label, { hint: '可留空' }, '访谈名称'),
          h('input', {
            className: 'pw-input', value: title, maxLength: 120,
            onChange: (event) => setTitle(event.target.value),
            placeholder: '例如：我的创业经历与传承期待',
            style: {
              width: '100%', fontFamily: T.sans, fontSize: 16, color: T.ink,
              background: T.card, border: `1px solid ${T.line}`, borderRadius: 12,
              padding: '14px 16px', transition: 'border-color .18s ease, box-shadow .18s ease',
            },
          }),
        ),
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginTop: 'auto', paddingTop: 24 } },
          h('span', { style: { fontFamily: T.sans, fontSize: 12.5, color: T.faint } }, `模型路由：${modelLabel}`),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
            h(Button, { variant: 'ghost', disabled: busy, onClick: () => onOpenImport?.() }, '导入纪要'),
            h(Button, {
              variant: 'primary', disabled: busy,
              onClick: () => onStart({
                title, mode, respondentId, folder: '',
                respondentName: mode === 'simulation' ? respondentLabel : '',
              }),
            },
              busy ? '正在创建…' : '开始访谈', h('span', { 'aria-hidden': true }, '↗'))),
        ),
      ),
      guide,
    ),
    ),
  )
}

function MessageBubble({ message, index, questionNo, respondentName }) {
  const isInterviewer = message.actor === 'interviewer'
  return h('article', {
    id: `msg-${message.id}`,
    className: 'pw-fade',
    style: { display: 'flex', gap: 14, alignItems: 'flex-start', marginBottom: 26, scrollMarginTop: 12 },
  },
    h('div', {
      style: {
        flex: '0 0 auto', width: 34, height: 34, borderRadius: 12,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: T.serif, fontSize: 14, fontWeight: 600,
        background: isInterviewer ? T.navy : T.goldSoft,
        color: isInterviewer ? '#F7F2E7' : '#7A5A2E',
        border: `1px solid ${isInterviewer ? T.navy : '#E4D2B4'}`,
      },
    }, isInterviewer ? '问' : '答'),
    h('div', { style: { flex: 1, minWidth: 0 } },
      h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 7 } },
        h('span', { style: { fontFamily: T.sans, fontSize: 12.5, fontWeight: 600, color: T.inkSoft } },
          isInterviewer ? `采访者 · 第 ${questionNo} 轮` : (respondentName || '受访者')),
        h('span', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.faint } }, fmtTime(message.at)),
      ),
      h('div', {
        style: {
          background: isInterviewer ? T.card : '#FBF7EE',
          border: `1px solid ${isInterviewer ? T.line : T.lineSoft}`,
          borderRadius: 14, padding: '18px 20px',
          fontFamily: T.sans, fontSize: 14.5, lineHeight: 1.95, color: T.ink,
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        },
      }, message.content),
    ),
  )
}

const STAGE_TONE = { 陈述: 'neutral', 张力: 'gold', 实践: 'green' }
const SKILL_LABEL = {
  core_vision_sensing: '愿景察觉',
  experience_probing: '经历追问',
  contradiction_testing: '张力检验',
  rule_formulation: '规则探索',
  switch: '收束转向',
  clarify: '澄清',
  pause: '暂停',
  end: '结束',
}

const STATUS_LABEL = { pending: '待谈', discussing: '在谈', clear: '清晰', paused: '暂停', withdrawn: '撤回' }
const IMPACT_LABEL = {
  adds: '补充', changes: '修正', clarifies: '澄清', no_change: '无变化', new_vision: '新主线', pause: '暂停',
}

/* ------------------------------------------------------------------ *
 * 纪要总结
 * ------------------------------------------------------------------ */

/** 总结口径：与 lib/interview.js 的 SUMMARY_MODES 一一对应。 */
const SUMMARY_MODES = [
  { id: 'whole', label: '整体梳理', hint: '按主题整理整场访谈' },
  { id: 'respondent', label: '受访者要点', hint: '他重视什么、依据与边界' },
  { id: 'interviewer', label: '采访者复盘', hint: '提问脉络与可改进处' },
]

const summaryModeLabel = (id) => SUMMARY_MODES.find((item) => item.id === id)?.label ?? id

/**
 * 极简 Markdown：标题、列表、加粗、分隔线。总结只需要读得顺，不引第三方渲染。
 * @param {string} text
 */
function SummaryBody({ text }) {
  const inline = (value, prefix) => String(value)
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part, index) => (part.startsWith('**') && part.endsWith('**')
      ? h('strong', { key: `${prefix}-${index}`, style: { fontWeight: 600, color: T.ink } }, part.slice(2, -2))
      : h('span', { key: `${prefix}-${index}` }, part)))

  const nodes = []
  let bullets = []
  const flush = () => {
    if (!bullets.length) return
    const items = bullets
    bullets = []
    nodes.push(h('ul', {
      key: `ul-${nodes.length}`,
      style: { margin: '4px 0 10px', paddingLeft: 20, lineHeight: 1.95 },
    }, items.map((item, index) => h('li', { key: index, style: { margin: '3px 0' } }, inline(item, `li-${nodes.length}-${index}`)))))
  }

  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trimEnd()
    if (!line.trim()) {
      flush()
      continue
    }
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      flush()
      nodes.push(h('div', { key: `hr-${nodes.length}`, style: { borderTop: `1px solid ${T.lineSoft}`, margin: '12px 0' } }))
      continue
    }
    const heading = /^(#{1,4})\s+(.+)$/.exec(line)
    if (heading) {
      flush()
      nodes.push(h('div', {
        key: `h-${nodes.length}`,
        style: {
          fontFamily: T.serif, fontWeight: 600, color: T.ink,
          fontSize: heading[1].length <= 2 ? 15 : 13.5,
          margin: nodes.length === 0 ? '0 0 6px' : '14px 0 6px',
        },
      }, heading[2]))
      continue
    }
    const bullet = /^\s*[-*•]\s+(.+)$/.exec(line)
    if (bullet) {
      bullets.push(bullet[1])
      continue
    }
    flush()
    nodes.push(h('p', {
      key: `p-${nodes.length}`,
      style: { margin: '0 0 8px' },
    }, inline(line, `p-${nodes.length}`)))
  }
  flush()

  return h('div', { className: 'pw-summary-body pw-scroll' }, nodes)
}

/** 纪要页顶部的总结块：口径切换、生成/重生成、复制。 */
function SummaryPanel({ interview, busy, onGenerate }) {
  const summary = interview.summary
  const [open, setOpen] = useState(Boolean(summary?.text))
  const [mode, setMode] = useState(summary?.mode ?? 'whole')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!summary?.text) return
    setOpen(true)
    if (summary.mode) setMode(summary.mode)
  }, [summary?.at])

  const copy = async () => {
    if (!summary?.text) return
    try {
      await navigator.clipboard.writeText(summary.text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return h('div', {
    style: { border: `1px solid ${T.line}`, borderRadius: 14, background: '#FBF8F1', marginBottom: 14 },
  },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '10px 14px' } },
      h('span', { style: { fontFamily: T.sans, fontSize: 10, letterSpacing: '.22em', color: T.gold, textTransform: 'uppercase', whiteSpace: 'nowrap' } }, 'Summary'),
      h('span', { style: { fontFamily: T.serif, fontSize: 14, fontWeight: 600, color: T.ink, whiteSpace: 'nowrap' } }, '纪要总结'),
      h('div', { className: 'pw-summary-modes' },
        SUMMARY_MODES.map((item) => h('button', {
          key: item.id,
          type: 'button',
          title: item.hint,
          disabled: busy,
          className: `pw-summary-tab${mode === item.id ? ' is-active' : ''}`,
          onClick: () => setMode(item.id),
        }, item.label))),
      h('div', { style: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 } },
        summary?.text
          ? h('button', {
            type: 'button',
            onClick: () => setOpen(!open),
            className: 'pw-link',
            style: { background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.sans, fontSize: 11.5, color: T.faint, padding: 0 },
          }, open ? '收起' : '展开')
          : null,
        h(Button, { size: 'sm', variant: 'gold', disabled: busy, onClick: () => onGenerate(mode) },
          busy ? '整理中…' : summary?.text ? '重新生成' : '生成总结')),
    ),
    open
      ? h('div', { style: { borderTop: `1px solid ${T.lineSoft}`, padding: '12px 16px 14px' } },
        summary?.text
          ? h('div', null,
            h(SummaryBody, { text: summary.text }),
            h('div', {
              style: {
                display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                marginTop: 10, fontFamily: T.sans, fontSize: 11.5, color: T.faint,
              },
            },
              h('span', null, `${summaryModeLabel(summary.mode)} · ${fmtTime(summary.at)}${summary.messages ? ` · 基于 ${summary.messages} 条发言` : ''}`),
              h('button', {
                type: 'button',
                onClick: copy,
                className: 'pw-link',
                style: { background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.sans, fontSize: 11.5, color: T.gold, padding: 0 },
              }, copied ? '已复制' : '复制全文')))
          : h('div', { style: { fontFamily: T.sans, fontSize: 12.5, color: T.muted, lineHeight: 1.9 } },
            `还没有总结。点「生成总结」，会按「${summaryModeLabel(mode)}」的口径读完整份记录再整理；生成后可以换口径重做。`))
      : null,
  )
}

/* ------------------------------------------------------------------ *
 * 导入纪要
 * ------------------------------------------------------------------ */

/** 文件读成 base64（去掉 data URL 前缀）。 */
function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.readAsDataURL(file)
  })
}

function formatSelectStyle() {
  return {
    width: '100%', fontFamily: T.sans, fontSize: 13.5, color: T.ink,
    background: T.card, border: `1px solid ${T.line}`, borderRadius: 10, padding: '9px 11px',
  }
}

/**
 * 导入对话框：选文件 → 解析预览 → 补标题/受访者/文件夹 → 落成一份纪要。
 */
function ImportDialog({ open, folders, onClose, onImported }) {
  const [preview, setPreview] = useState(null)
  const [fileName, setFileName] = useState('')
  const [title, setTitle] = useState('')
  const [respondentName, setRespondentName] = useState('')
  const [folderId, setFolderId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    if (open) return
    setPreview(null); setFileName(''); setTitle(''); setRespondentName('')
    setFolderId(''); setBusy(false); setError(''); setDragging(false)
  }, [open])

  if (!open) return null

  const pick = async (file) => {
    if (!file || busy) return
    setError('')
    setBusy(true)
    try {
      const dataBase64 = await readFileAsBase64(file)
      const result = await api('/import/document', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, dataBase64 }),
      })
      const parsed = result.preview ?? {}
      setPreview(parsed)
      setFileName(file.name)
      setTitle(parsed.title ?? '')
    } catch (err) {
      setError(err?.status === 404
        ? '服务端还是旧版本，没有导入接口。完全退出 DSH 再打开一次，然后刷新页面。'
        : err.message)
      setPreview(null)
    } finally {
      setBusy(false)
    }
  }

  const confirm = async () => {
    if (!preview || busy) return
    setError('')
    setBusy(true)
    try {
      const interview = await api('/interviews', {
        method: 'POST',
        body: JSON.stringify({
          title,
          mode: 'human',
          source: 'import',
          folder: folderId,
          respondentName,
          importMessages: preview.messages,
        }),
      })
      onImported(interview)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const dialogue = preview?.format === 'dialogue'
  const speakers = Array.isArray(preview?.speakers) ? preview.speakers.filter((item) => item.role) : []

  return h('div', {
    className: 'pw-overlay',
    onClick: (event) => { if (event.target === event.currentTarget && !busy) onClose() },
  },
    h('div', {
      className: 'pw-dialog',
      role: 'dialog',
      'aria-modal': 'true',
      style: { width: 'min(580px, calc(100vw - 48px))', maxHeight: 'calc(100vh - 64px)', overflowY: 'auto' },
    },
      h('div', { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 } },
        h('div', { style: { fontFamily: T.serif, fontSize: 19, fontWeight: 600, color: T.ink } }, '导入纪要'),
        h('button', {
          type: 'button', onClick: () => { if (!busy) onClose() }, 'aria-label': '关闭',
          style: { background: 'none', border: 'none', color: T.faint, fontSize: 18, cursor: 'pointer', lineHeight: 1 },
        }, '×')),
      h('p', { style: { fontFamily: T.sans, fontSize: 12.5, color: T.muted, lineHeight: 1.9, margin: '8px 0 16px' } },
        '支持 Word（.docx）与纯文本（.txt / .md）。会按「问：/答：」「采访者：/受访者：」「Q:/A:」这类说话人标记拆成逐轮；认不出说话人时，整篇作为一份原始纪要导入。'),

      preview
        ? h('div', null,
          h('div', {
            style: {
              border: `1px solid ${T.line}`, borderRadius: 12, background: '#FBF8F1',
              padding: '12px 14px', marginBottom: 16,
            },
          },
            h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.muted, marginBottom: 8, lineHeight: 1.8 } },
              `${fileName} · ${preview.format === 'docx' ? 'Word' : '文本'} · ${dialogue
                ? `识别为对话体，${preview.messages.length} 轮`
                : '没有识别出说话人，按整篇导入'} · 约 ${preview.chars} 字`),
            speakers.length
              ? h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 } },
                speakers.map((item) => h(Pill, {
                  key: item.label,
                  tone: item.role === 'interviewer' ? 'navy' : 'gold',
                  children: `${item.label} · ${item.role === 'interviewer' ? '采访者' : '受访者'} ${item.count} 次`,
                })))
              : null,
            h('div', {
              style: {
                fontFamily: T.sans, fontSize: 12, color: T.inkSoft, lineHeight: 1.85,
                maxHeight: 136, overflow: 'hidden', borderTop: `1px dashed ${T.lineSoft}`, paddingTop: 8,
              },
            },
              (preview.messages ?? []).slice(0, 3).map((message, index) => h('div', {
                key: index,
                style: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', opacity: index === 0 ? 1 : 0.72 },
              }, `${message.actor === 'interviewer' ? '问' : '答'}：${message.content.replace(/\s+/g, ' ').slice(0, 48)}`))),
          ),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
            h('div', null,
              h(Label, { hint: '可改' }, '纪要名称'),
              h('input', {
                className: 'pw-input', value: title, maxLength: 120,
                onChange: (event) => setTitle(event.target.value),
                style: { width: '100%', fontFamily: T.sans, fontSize: 14, color: T.ink, background: T.card, border: `1px solid ${T.line}`, borderRadius: 10, padding: '10px 12px' },
              })),
            h('div', { className: 'pw-import-grid', style: { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 12 } },
              h('div', null,
                h(Label, { hint: '用于筛选' }, '受访者'),
                h('input', {
                  className: 'pw-input', value: respondentName, maxLength: 40,
                  placeholder: '例如：林先生',
                  onChange: (event) => setRespondentName(event.target.value),
                  style: { width: '100%', fontFamily: T.sans, fontSize: 14, color: T.ink, background: T.card, border: `1px solid ${T.line}`, borderRadius: 10, padding: '10px 12px' },
                })),
              h('div', null,
                h(Label, null, '文件夹'),
                h('select', {
                  className: 'pw-input', value: folderId, style: formatSelectStyle(),
                  onChange: (event) => setFolderId(event.target.value),
                },
                  h('option', { value: '' }, '未分类'),
                  folders.map((folder) => h('option', { key: folder.id, value: folder.id }, folder.name)))))),
        )
        : h('div', {
          onClick: () => inputRef.current?.click(),
          onDragOver: (event) => { event.preventDefault(); setDragging(true) },
          onDragLeave: () => setDragging(false),
          onDrop: (event) => {
            event.preventDefault()
            setDragging(false)
            pick(event.dataTransfer?.files?.[0])
          },
          style: {
            border: `1px dashed ${dragging ? '#C6A472' : T.line}`,
            background: dragging ? '#FBF3E3' : '#FFFDF8',
            borderRadius: 12, padding: '34px 20px', textAlign: 'center', cursor: busy ? 'progress' : 'pointer',
          },
        },
          h('div', { style: { fontFamily: T.serif, fontSize: 16, color: T.ink, marginBottom: 6 } },
            busy ? '正在解析…' : '选择或拖入文件'),
          h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.muted, lineHeight: 1.9 } },
            'Word 请用 .docx（旧版 .doc 先在 Word 里另存为 .docx）；单个文件上限 15MB。')),

      h('input', {
        ref: inputRef, type: 'file', accept: '.docx,.txt,.md', style: { display: 'none' },
        onChange: (event) => { pick(event.target.files?.[0]); event.target.value = '' },
      }),

      error
        ? h('div', { style: { marginTop: 14, fontFamily: T.sans, fontSize: 12.5, color: T.red, lineHeight: 1.8 } }, error)
        : null,

      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 20 } },
        preview
          ? h('button', {
            type: 'button',
            onClick: () => { setPreview(null); setError('') },
            className: 'pw-link',
            style: { background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.sans, fontSize: 12, color: T.faint, padding: 0 },
          }, '换一个文件')
          : h('span'),
        h('div', { style: { display: 'flex', gap: 10 } },
          h(Button, { size: 'sm', disabled: busy, onClick: onClose }, '取消'),
          h(Button, { size: 'sm', variant: 'primary', disabled: busy || !preview, onClick: confirm },
            busy ? '处理中…' : '导入'))),
    ),
  )
}

/** 右侧固定的采访者状态：默认一条窄栏，点开才展开愿景清单。 */
function VisionPanel({ state, stage }) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(null)

  const visions = Array.isArray(state?.visions) ? state.visions.filter((item) => item.status !== 'withdrawn') : []
  const active = visions.find((item) => item.id === state?.activeVisionId)
  const dot = (status) => ({
    display: 'inline-block', width: 6, height: 6, borderRadius: 999, marginTop: 8, flex: '0 0 auto',
    background: status === 'clear' ? T.green : status === 'discussing' ? T.gold : '#93A3B7',
  })

  return h('div', { style: { width: 292, position: 'relative' } },
    h('div', {
      style: {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
        border: `1px solid ${T.line}`, borderRadius: 12, background: '#FBF8F0', padding: '10px 14px',
      },
    },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 } },
        h('span', { style: { fontFamily: T.sans, fontSize: 10, letterSpacing: '.22em', color: T.gold, textTransform: 'uppercase', whiteSpace: 'nowrap' } }, '采访者'),
        stage ? h(Pill, { tone: STAGE_TONE[stage] ?? 'neutral', children: stage }) : null,
        h('span', {
          style: {
            fontFamily: T.sans, fontSize: 11.5, color: T.muted, minWidth: 0,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          },
        }, active ? `当前聚焦：${active.keyword}` : '当前聚焦：未定'),
      ),
      h('button', {
        type: 'button',
        onClick: () => setOpen(!open),
        style: {
          background: 'transparent', border: 'none', padding: 0, cursor: 'pointer',
          fontFamily: T.sans, fontSize: 11, color: open ? T.faint : T.gold, whiteSpace: 'nowrap',
        },
      }, open ? '收起' : `愿景 ${visions.length}`),
    ),
    open
      ? h('div', {
        style: {
          position: 'absolute', zIndex: 6, left: 0, right: 0, top: '100%', marginTop: 8,
          border: `1px solid ${T.line}`, borderRadius: 12, background: '#FBF8F0',
          padding: '12px 14px', boxShadow: '0 22px 44px -28px rgba(27,36,50,.45)',
          maxHeight: 420, overflowY: 'auto',
        },
      },
        h('div', { style: { fontFamily: T.sans, fontSize: 10, letterSpacing: '.24em', color: T.muted, marginBottom: 6 } }, '传承愿景'),
        visions.length
          ? visions.map((vision) => {
            const isOpen = expanded === vision.id
            const count = (vision.understanding ?? []).length
            const edits = (vision.history ?? []).length
            return h('div', {
              key: vision.id,
              style: {
                borderTop: `1px solid ${T.lineSoft}`,
                ...(vision.id === state?.activeVisionId ? { boxShadow: `inset 2px 0 0 ${T.gold}`, paddingLeft: 8 } : {}),
              },
            },
              h('button', {
                type: 'button',
                onClick: () => setExpanded(isOpen ? null : vision.id),
                style: {
                  display: 'flex', alignItems: 'baseline', gap: 8, width: '100%',
                  background: 'transparent', border: 'none', padding: '8px 0', cursor: 'pointer', textAlign: 'left',
                },
              },
                h('span', { style: dot(vision.status) }),
                h('span', { style: { fontFamily: T.serif, fontSize: 13.5, color: T.ink } }, vision.keyword),
                h('span', { style: { fontFamily: T.sans, fontSize: 10.5, color: T.faint } }, STATUS_LABEL[vision.status] ?? vision.status),
                h('span', { style: { fontFamily: T.sans, fontSize: 10.5, color: T.faint, marginLeft: 'auto' } },
                  `${count} 理解 · 改 ${edits}`),
                h('span', { style: { fontFamily: T.sans, fontSize: 11, color: T.gold } }, isOpen ? '−' : '+'),
              ),
              isOpen
                ? h('div', { style: { padding: '0 0 10px 14px' } },
                  vision.tension
                    ? h('div', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.muted, lineHeight: 1.7, marginBottom: 8 } }, `张力：${vision.tension}`)
                    : null,
                  count
                    ? (vision.understanding ?? []).map((entry) => h('div', { key: entry.id, style: { marginBottom: 8 } },
                      h('div', { style: { fontFamily: T.sans, fontSize: 11.5, lineHeight: 1.75, color: T.inkSoft } }, entry.text),
                      h('div', { style: { fontFamily: T.sans, fontSize: 10, color: T.faint, marginTop: 3 } },
                        `来源 ${(entry.sources ?? []).length} 条 · ${entry.kind === 'explicit' ? '他明确说过' : '采访者推断'}`),
                    ))
                    : h('div', { style: { fontFamily: T.sans, fontSize: 11, color: T.faint } }, '还没有成形理解。'),
                )
                : null,
            )
          })
          : h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.faint, lineHeight: 1.7 } }, '还没有识别出传承愿景。'),
      )
      : null,
  )
}

/** 与某一轮采访者发言同高的思考卡片，随对话一起滚动。 */
function TraceCard({ item }) {
  const [open, setOpen] = useState(false)
  const trace = item.trace

  if (!trace) {
    return h('div', {
      style: {
        border: `1px dashed ${T.lineSoft}`, borderRadius: 10, padding: '10px 12px',
        fontFamily: T.sans, fontSize: 11.5, color: T.faint, lineHeight: 1.7,
      },
    }, '这一轮没有收到内部标记。')
  }

  const relation = trace.relation
  const state = item.message?.visionState
  const keywordOf = (id) => (state?.visions ?? []).find((vision) => vision.id === id)?.keyword ?? ''
  const focus = keywordOf(state?.activeVisionId)
  const offFocus = (trace.changed ?? [])
    .filter((id) => id !== state?.activeVisionId)
    .map(keywordOf)
    .filter(Boolean)

  return h('div', {
    style: { border: `1px solid ${T.line}`, borderRadius: 10, background: T.card, padding: '10px 12px' },
  },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 6 } },
      h('span', { style: { fontFamily: T.sans, fontSize: 11, color: T.faint } }, `第 ${item.round} 轮`),
      trace.stage ? h(Pill, { tone: STAGE_TONE[trace.stage] ?? 'neutral', children: trace.stage }) : null,
      trace.skill && trace.skill !== 'core_vision_sensing'
        ? h('span', { style: { fontFamily: T.sans, fontSize: 11, color: T.muted } }, SKILL_LABEL[trace.skill] ?? trace.skill)
        : null,
      trace.coreVisionSensing
        ? h('span', {
          style: {
            fontFamily: T.sans, fontSize: 10.5, letterSpacing: '.04em',
            color: trace.visionAdded ? T.gold : '#B9AF9C',
          },
        }, trace.visionAdded ? '◈ 愿景察觉' : '◇ 愿景察觉')
        : null,
      trace.stale
        ? h('span', { style: { fontFamily: T.sans, fontSize: 10.5, color: T.faint, marginLeft: 'auto' } }, '待更新')
        : null,
    ),
    focus
      ? h('div', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.muted, lineHeight: 1.6, marginBottom: 4 } },
        `聚焦：${focus}`)
      : null,
    offFocus.length
      ? h('div', { style: { fontFamily: T.sans, fontSize: 11, color: '#A9925F', lineHeight: 1.6, marginBottom: 4 } },
        `顺带更新：${offFocus.join('、')}`)
      : null,
    relation?.summary
      ? h('div', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.muted, lineHeight: 1.6, marginBottom: 6 } },
        `${IMPACT_LABEL[relation.impact] ?? '变化'}：${relation.summary}`)
      : null,
    trace.thinking
      ? h('div', null,
        h('button', {
          type: 'button',
          onClick: () => setOpen(!open),
          style: {
            background: 'transparent', border: 'none', padding: 0, cursor: 'pointer',
            fontFamily: T.sans, fontSize: 11, color: open ? T.faint : T.gold,
          },
        }, open ? '收起思考' : '展开思考'),
        open
          ? h('div', {
            style: {
              fontFamily: T.sans, fontSize: 12, lineHeight: 1.85, color: T.muted,
              marginTop: 6, whiteSpace: 'pre-wrap', borderTop: `1px dashed ${T.lineSoft}`, paddingTop: 8,
            },
          }, trace.thinking)
          : null,
      )
      : null,
  )
}

function Conversation({
  interview, busy, running, summaryBusy, folders = [],
  onAnswer, onSimulate, onStop, onFinish, onExport, onBack, onGenerateSummary, onMoveFolder, onRenameRespondent,
}) {
  const draftKey = `parable-draft:${interview.id}`
  const [draft, setDraft] = useState(() => {
    try { return localStorage.getItem(draftKey) ?? '' } catch { return '' }
  })
  const [limit, setLimit] = useState(3)
  const boxRef = useRef(null)
  const ended = interview.status === 'ended'
  const simulation = interview.mode === 'simulation'
  const imported = interview.source === 'import'
  const respondentName = interview.respondentName ?? interview.snapshot?.respondent?.name ?? ''
  const last = interview.messages.at(-1)
  const waiting = !ended && last?.actor === 'interviewer'

  useEffect(() => {
    const box = boxRef.current
    if (box) box.scrollTop = box.scrollHeight
  }, [interview.messages.length, busy])

  const questionNumbers = useMemo(() => {
    let n = 0
    return interview.messages.map((message) => (message.actor === 'interviewer' ? ++n : n))
  }, [interview.messages])

  const visionState = useMemo(() => {
    for (let index = interview.messages.length - 1; index >= 0; index -= 1) {
      const state = interview.messages[index]?.visionState
      if (state && Array.isArray(state.visions)) return state
    }
    return null
  }, [interview.messages])

  const stage = useMemo(() => {
    for (let index = interview.messages.length - 1; index >= 0; index -= 1) {
      const value = interview.messages[index]?.trace?.stage
      if (value) return value
    }
    return ''
  }, [interview.messages])

  const submit = async () => {
    const content = draft.trim()
    if (!content || busy) return
    setDraft('')
    setInterim('')
    setVoiceNote('')
    setPolished(false)
    rawSnapshot.current = ''
    await onAnswer(content)
  }

  // 草稿按场次存在本地，刷新或误关页面都不会丢。
  useEffect(() => {
    try {
      if (draft) localStorage.setItem(draftKey, draft)
      else localStorage.removeItem(draftKey)
    } catch {
      // 隐私模式下 localStorage 不可用，忽略即可。
    }
  }, [draft, draftKey])

  /* ---------------- 语音输入与润色 ---------------- */

  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [voiceNote, setVoiceNote] = useState('')
  const [polishing, setPolishing] = useState(false)
  const [polished, setPolished] = useState(false)
  const recorder = useRef(null)
  const rawSnapshot = useRef('')
  const draftRef = useRef('')

  useEffect(() => { draftRef.current = draft }, [draft])

  const speechSupported = typeof window !== 'undefined'
    && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)

  useEffect(() => {
    if (!speechSupported) setVoiceNote('当前浏览器不提供语音识别，仍可键盘输入或直接润色。')
  }, [speechSupported])

  const stopListening = () => {
    try { recorder.current?.stop() } catch { /* 已经停止 */ }
    setListening(false)
  }

  const startListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setVoiceNote('当前浏览器不支持语音输入，可改用键盘输入。')
      return
    }
    setVoiceNote('')
    setPolished(false)
    const recognition = new SpeechRecognition()
    recognition.lang = 'zh-CN'
    recognition.continuous = true
    recognition.interimResults = true

    recognition.onresult = (event) => {
      let finals = ''
      let pending = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        if (result.isFinal) finals += result[0].transcript
        else pending += result[0].transcript
      }
      setInterim(pending)
      if (finals) {
        rawSnapshot.current = `${rawSnapshot.current}${finals.trim()}`.replace(/\s+/g, ' ').trim()
        setDraft((prev) => (prev ? `${prev} ${finals.trim()}` : finals.trim()))
      }
    }
    recognition.onerror = (event) => {
      setListening(false)
      const reason = event?.error === 'not-allowed'
        ? '麦克风权限被拒绝，请在浏览器地址栏允许后重试。'
        : event?.error === 'network'
          ? '语音识别服务不可用（网络或区域限制），可改用键盘输入。'
          : '语音识别没有启动成功，可改用键盘输入。'
      setVoiceNote(reason)
    }
    recognition.onend = () => {
      setListening(false)
      setInterim('')
      const captured = rawSnapshot.current
      if (captured && !polishing) void polishDraft(true)
    }

    rawSnapshot.current = ''
    recognition.start()
    recorder.current = recognition
    setListening(true)
  }

  const polishDraft = async (auto) => {
    const text = (draftRef.current || '').trim()
    if (!text) {
      if (!auto) setVoiceNote('先输入或说点什么，再润色。')
      return
    }
    if (!auto) rawSnapshot.current = text
    setPolishing(true)
    setVoiceNote(auto ? '语音转写完成后自动润色…' : '')
    try {
      const result = await api('/polish', { method: 'POST', body: JSON.stringify({ text }) })
      if (result?.text) {
        setDraft(result.text)
        setPolished(true)
        setVoiceNote(auto ? '语音已转写并润色，可直接发送或继续修改。' : '已润色，可继续修改。')
      }
    } catch (error) {
      setVoiceNote(`润色失败：${error.message}`)
    } finally {
      setPolishing(false)
    }
  }

  useEffect(() => () => {
    try { recorder.current?.abort() } catch { /* 页面已离开 */ }
  }, [])

  return h('div', { className: 'pw-fade', style: { display: 'flex', flexDirection: 'column', flex: 1, height: '100%', minHeight: 480 } },
    h('div', {
      style: {
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        gap: 16, paddingBottom: 16, borderBottom: `1px solid ${T.line}`,
      },
    },
      h('div', null,
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7, flexWrap: 'wrap' } },
          h(Pill, { tone: ended ? 'neutral' : 'green', children: ended ? '已结束' : '进行中' }),
          h(Pill, { children: interview.mode === 'human' ? '真人访谈' : '模拟访谈' }),
          imported ? h(Pill, { tone: 'gold', children: '导入纪要' }) : null,
          h(Pill, { tone: 'gold', children: `v${interview.snapshot?.interviewer?.version ?? ''}` }),
        ),
        h('h2', { style: { fontFamily: T.serif, fontSize: 21, fontWeight: 600, margin: 0, color: T.ink } }, interview.title),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 9, flexWrap: 'wrap' } },
          h('span', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.faint } }, '文件夹'),
          h('select', {
            value: interview.folder ?? '',
            title: '移动到文件夹',
            onChange: (event) => onMoveFolder?.(interview.id, event.target.value),
            style: {
              fontFamily: T.sans, fontSize: 11.5, color: T.muted, maxWidth: 150,
              background: '#FBF8F1', border: `1px solid ${T.line}`, borderRadius: 999, padding: '4px 8px',
            },
          },
            h('option', { value: '' }, '未分类'),
            folders.map((folder) => h('option', { key: folder.id, value: folder.id }, folder.name))),
          h('span', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.faint } }, '受访者'),
          h('input', {
            key: interview.id,
            defaultValue: respondentName,
            placeholder: '未填写',
            maxLength: 40,
            title: '改完按回车或点到别处保存（只影响记录里的称呼）',
            onKeyDown: (event) => { if (event.key === 'Enter') event.currentTarget.blur() },
            onBlur: (event) => {
              const next = event.currentTarget.value.replace(/\s+/g, ' ').trim()
              if (next !== respondentName) onRenameRespondent?.(interview.id, next)
            },
            style: {
              fontFamily: T.sans, fontSize: 11.5, color: T.muted, width: 96,
              background: '#FBF8F1', border: `1px solid ${T.line}`, borderRadius: 999,
              padding: '4px 8px', transition: 'border-color .18s ease',
            },
          }),
        ),
      ),
      h('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
        h(Button, { size: 'sm', onClick: () => onExport('md') }, '导出'),
        h(Button, {
          size: 'sm',
          onClick: () => {
            const link = document.createElement('a')
            link.href = `/parable-api/interviews/${interview.id}/debug`
            link.download = `parable-${interview.id}.debug.jsonl`
            document.body.appendChild(link)
            link.click()
            link.remove()
          },
        }, '调试记录'),
        h(Button, {
          size: 'sm',
          onClick: onBack,
          title: '回到新建页，开一场新访谈',
          style: { background: '#FAF2E3', borderColor: '#E0CBA6', color: '#7B5B2E' },
        }, '新建访谈'),
      ),
    ),
    h(SummaryPanel, {
      key: interview.id,
      interview,
      busy: summaryBusy,
      onGenerate: onGenerateSummary,
    }),
    simulation
      ? h('div', { className: 'pw-vision-slot', style: { display: 'flex', justifyContent: 'flex-end', padding: '0 6px 10px', position: 'relative', zIndex: 6 } },
        h(VisionPanel, { state: visionState, stage }))
      : null,
    h('div', {
      ref: boxRef, className: 'pw-scroll',
      style: { flex: 1, minHeight: 0, overflowY: 'auto', padding: '10px 6px 12px' },
    },
      h('div', { style: { position: 'relative', minHeight: '100%' } },
        h('div', { className: 'pw-thread' }),
        h('div', { className: 'pw-thread-top' }),
        interview.messages.map((message, index) => h('div', {
          key: message.id,
          style: { display: 'flex', gap: 28, alignItems: 'flex-start' },
        },
          h('div', { style: { flex: 1, minWidth: 0 } },
            h(MessageBubble, {
              message,
              index,
              questionNo: questionNumbers[index],
              respondentName,
            })),
          simulation
            ? h('div', { className: 'pw-trace-cell', style: { width: 292, flex: '0 0 292px', paddingTop: 26 } },
              message.actor === 'interviewer' && questionNumbers[index] > 1
                ? h(TraceCard, { item: { message, round: questionNumbers[index], trace: message.trace } })
                : null)
            : null,
        )),
        busy ? h('div', {
          style: { display: 'flex', alignItems: 'center', gap: 10, color: T.muted, fontFamily: T.sans, fontSize: 12.5, paddingLeft: 48 },
        },
          h('span', { className: 'pw-dot' }, '●'),
          h('span', null, simulation && waiting
            ? `${respondentName || '受访者'}正在作答…`
            : '采访者正在想下一个问题…'),
        ) : null,
      ),
    ),
    imported
      ? h('div', {
        style: {
          marginTop: 12, padding: '13px 16px', borderRadius: 12,
          background: '#FBF8F1', border: `1px solid ${T.line}`,
          fontFamily: T.sans, fontSize: 12.5, color: T.muted, lineHeight: 1.9,
        },
      }, '这是一份导入的纪要：可以生成总结、移动文件夹或导出，但不会再生成新的问答。')
      : ended
      ? h('div', {
        style: {
          marginTop: 12, padding: '13px 16px', borderRadius: 12,
          background: '#FBF8F1', border: `1px solid ${T.line}`,
          fontFamily: T.sans, fontSize: 12.5, color: T.muted,
        },
      }, '这场访谈已经结束。你可以在「访谈记录」里回看或导出。')
      : h('div', { style: { borderTop: `1px solid ${T.line}`, paddingTop: 16, marginTop: 8 } },
        simulation && waiting
          ? h('div', null,
            h(Label, { hint: `模拟受访者：${respondentName || '未指定'}` }, '模拟运行'),
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' } },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
                h(Button, { variant: 'primary', disabled: busy || running, onClick: () => onSimulate(1) }, busy || running ? '生成中…' : '模拟回答', h('span', { 'aria-hidden': true }, '↗')),
                h('div', {
                  style: { display: 'flex', alignItems: 'center', gap: 8, fontFamily: T.sans, fontSize: 12.5, color: T.muted },
                },
                  '连续',
                  h('input', {
                    type: 'number', min: 1, max: 20, value: limit,
                    onChange: (event) => setLimit(Math.max(1, Math.min(20, Number(event.target.value) || 1))),
                    style: {
                      width: 56, fontFamily: T.sans, fontSize: 13, color: T.ink, textAlign: 'center',
                      background: T.card, border: `1px solid ${T.line}`, borderRadius: 9, padding: '7px 8px',
                    },
                  }),
                  '轮',
                ),
                h(Button, { variant: 'gold', disabled: busy || running, onClick: () => onSimulate(limit) }, running ? '模拟进行中…' : '连续模拟'),
                running ? h(Button, { variant: 'danger', size: 'sm', onClick: onStop }, '暂停') : null,
              ),
              h(Button, { variant: 'danger', size: 'sm', disabled: busy, onClick: onFinish }, '结束访谈'),
            ),
          )
          : waiting
            ? h('div', null,
              h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 } },
                h(Label, { hint: '语音输入 · Ctrl + Enter 发送' }, '您的回答'),
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                  h('button', {
                    type: 'button', className: 'pw-btn',
                    title: listening ? '停止录音' : '语音输入',
                    onClick: listening ? stopListening : startListening,
                    disabled: busy,
                    style: {
                      display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer',
                      fontFamily: T.sans, fontSize: 12.5, padding: '7px 12px', borderRadius: 999,
                      border: `1px solid ${listening ? '#D9B4A8' : T.line}`,
                      background: listening ? '#FAEDE9' : T.card,
                      color: listening ? T.red : T.inkSoft,
                    },
                  },
                    h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' },
                      h('rect', { x: 9, y: 3, width: 6, height: 11, rx: 3 }),
                      h('path', { d: 'M5 11a7 7 0 0 0 14 0M12 18v3' }),
                    ),
                    listening ? h('span', { className: 'pw-dot' }, '录音中…') : '语音输入',
                  ),
                  h(Button, {
                    size: 'sm', variant: 'gold', disabled: busy || polishing || !draft.trim(), onClick: () => polishDraft(false),
                  }, polishing ? '润色中…' : '润色'),
                  polished
                    ? h('button', {
                      type: 'button',
                      onClick: () => { setDraft(rawSnapshot.current || draft); setPolished(false); setVoiceNote('已还原为原始转写。') },
                      className: 'pw-link',
                      style: { background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.sans, fontSize: 12, color: T.faint, padding: 0 },
                    }, '还原')
                    : null,
                ),
              ),
              h('textarea', {
                className: 'pw-textarea pw-input', value: draft, rows: 4,
                onChange: (event) => { setDraft(event.target.value); setPolished(false) },
                onKeyDown: (event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') submit()
                },
                placeholder: '想说就说，也可以直接写；不确定的地方之后还能改。',
                style: {
                  width: '100%', fontFamily: T.sans, fontSize: 14, lineHeight: 1.9, color: T.ink,
                  background: T.card, border: `1px solid ${listening ? '#D9B4A8' : T.line}`, borderRadius: 12,
                  padding: '13px 15px', transition: 'border-color .18s ease, box-shadow .18s ease',
                },
              }),
              interim
                ? h('div', { style: { fontFamily: T.sans, fontSize: 12.5, color: T.faint, fontStyle: 'italic', marginTop: 6 } }, `识别中：${interim}`)
                : null,
              voiceNote
                ? h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.muted, marginTop: 8 } }, voiceNote)
                : null,
              h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 } },
                h(Button, { variant: 'danger', size: 'sm', disabled: busy, onClick: onFinish }, '结束访谈'),
                h(Button, { variant: 'primary', disabled: busy || !draft.trim(), onClick: submit }, busy ? '正在生成…' : '发送回答', h('span', { 'aria-hidden': true }, '↗')),
              ),
            )
            : h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
              h(Button, { variant: 'danger', size: 'sm', disabled: busy, onClick: onFinish }, '结束访谈'),
              h(Button, { variant: 'primary', disabled: busy, onClick: () => onAnswer('') }, busy ? '正在生成…' : '让采访者继续', h('span', { 'aria-hidden': true }, '↗')),
            ),
      ),
  )
}

/* ------------------------------------------------------------------ *
 * 访谈记录
 * ------------------------------------------------------------------ */

function ConfirmDialog({ open, title, body, confirmLabel = '确认', busy, onCancel, onConfirm }) {
  if (!open) return null
  return h('div', { className: 'pw-overlay', onClick: (event) => { if (event.target === event.currentTarget) onCancel() } },
    h('div', { className: 'pw-dialog', role: 'dialog', 'aria-modal': 'true' },
      h('div', { style: { fontFamily: T.serif, fontSize: 18, fontWeight: 600, color: T.ink, marginBottom: 10 } }, title),
      h('div', { style: { fontFamily: T.sans, fontSize: 13, color: T.muted, lineHeight: 1.8 } }, body),
      h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22 } },
        h(Button, { size: 'sm', disabled: busy, onClick: onCancel }, '取消'),
        h(Button, { size: 'sm', variant: 'danger', disabled: busy, onClick: onConfirm }, busy ? '正在结束…' : confirmLabel),
      ),
    ),
  )
}

function Records({ interviews, folders, onOpen, onExport, onEnd, onMove, onCreateFolder, onDeleteFolder }) {
  const [folderFilter, setFolderFilter] = useState('all')
  const [respondentFilter, setRespondentFilter] = useState('')
  const [draftName, setDraftName] = useState('')
  const [folderBusy, setFolderBusy] = useState(false)

  const counts = useMemo(() => {
    const map = new Map()
    for (const item of interviews) {
      const key = item.folder || ''
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }, [interviews])

  const respondents = useMemo(() => {
    const set = new Set()
    for (const item of interviews) if (item.respondentName) set.add(item.respondentName)
    return [...set].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [interviews])

  const visible = interviews.filter((item) => {
    const inFolder = folderFilter === 'all'
      || (folderFilter === 'none' ? !item.folder : item.folder === folderFilter)
    if (!inFolder) return false
    if (respondentFilter && item.respondentName !== respondentFilter) return false
    return true
  })

  const submitFolder = async () => {
    const name = draftName.trim()
    if (!name || folderBusy) return
    setFolderBusy(true)
    try {
      await onCreateFolder(name)
      setDraftName('')
    } finally {
      setFolderBusy(false)
    }
  }

  const folderRow = (key, label, count, options = {}) => h('div', {
    key, className: 'pw-folder-item', style: { display: 'flex', alignItems: 'center', gap: 2 },
  },
    h('button', {
      type: 'button',
      className: `pw-folder-row${folderFilter === key ? ' is-active' : ''}`,
      onClick: () => setFolderFilter(key),
    },
      h('span', {
        style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      }, label),
      h('span', {
        style: { fontFamily: T.sans, fontSize: 11, color: folderFilter === key ? '#8C6A3A' : T.faint },
      }, String(count))),
    options.onDelete
      ? h('button', {
        type: 'button', className: 'pw-folder-del', title: '删除文件夹（里面的纪要会移到未分类）',
        onClick: options.onDelete,
      }, '×')
      : null)

  if (interviews.length === 0) {
    return h('div', { className: 'pw-fade', style: { textAlign: 'center', padding: '72px 0', color: T.muted } },
      h('div', { style: { display: 'flex', justifyContent: 'center' } }, h(Seal, { children: '藏', size: 92 })),
      h('div', { style: { fontFamily: T.serif, fontSize: 17, color: T.inkSoft, marginTop: 22 } }, '还没有访谈记录'),
      h('div', { style: { fontFamily: T.sans, fontSize: 12.5, color: T.faint, marginTop: 8 } }, '从「访谈」开始第一场对话，或导入一份已有的纪要。'),
      h(OrnamentRule, { style: { width: 220, margin: '26px auto 0' } }),
    )
  }

  const rail = h('aside', {
    style: { background: T.card, border: `1px solid ${T.line}`, borderRadius: 14, padding: '14px 10px' },
  },
    h('div', {
      style: { fontFamily: T.sans, fontSize: 10, letterSpacing: '.22em', color: T.gold, textTransform: 'uppercase', padding: '0 10px', marginBottom: 8 },
    }, 'Folders'),
    folderRow('all', '全部', interviews.length),
    folderRow('none', '未分类', counts.get('') ?? 0),
    folders.map((folder) => folderRow(
      folder.id,
      folder.name,
      counts.get(folder.id) ?? 0,
      { onDelete: () => onDeleteFolder(folder) },
    )),
    h('div', { style: { borderTop: `1px solid ${T.lineSoft}`, margin: '10px 0 8px' } }),
    h('div', { style: { display: 'flex', gap: 6, padding: '0 4px' } },
      h('input', {
        className: 'pw-input', value: draftName, maxLength: 24, placeholder: '新建文件夹',
        onChange: (event) => setDraftName(event.target.value),
        onKeyDown: (event) => { if (event.key === 'Enter') submitFolder() },
        style: {
          flex: 1, minWidth: 0, fontFamily: T.sans, fontSize: 12, color: T.ink,
          background: '#FFFDF8', border: `1px solid ${T.line}`, borderRadius: 8, padding: '7px 9px',
        },
      }),
      h('button', {
        type: 'button',
        disabled: folderBusy || !draftName.trim(),
        onClick: submitFolder,
        title: '新建文件夹',
        style: {
          border: `1px solid ${T.line}`, background: '#FFFDF8', borderRadius: 8,
          cursor: draftName.trim() ? 'pointer' : 'default', color: T.gold,
          fontFamily: T.sans, fontSize: 13, padding: '0 10px',
        },
      }, '＋')),
  )

  const toolbar = h('div', {
    style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 },
  },
    h('span', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.muted } }, '受访者'),
    h('select', {
      className: 'pw-input', value: respondentFilter,
      onChange: (event) => setRespondentFilter(event.target.value),
      style: {
        width: 190, fontFamily: T.sans, fontSize: 12.5, color: T.ink,
        background: T.card, border: `1px solid ${T.line}`, borderRadius: 9, padding: '6px 9px',
      },
    },
      h('option', { value: '' }, '全部受访者'),
      respondents.map((name) => h('option', { key: name, value: name }, name))),
    h('span', { style: { marginLeft: 'auto', fontFamily: T.sans, fontSize: 11.5, color: T.faint } },
      `显示 ${visible.length} / ${interviews.length} 场`))

  const folderSelect = (item) => h('select', {
    value: item.folder ?? '',
    title: '移动到文件夹',
    onChange: (event) => onMove(item.id, event.target.value),
    style: {
      maxWidth: 118, fontFamily: T.sans, fontSize: 11.5, color: T.muted,
      background: '#FBF8F1', border: `1px solid ${T.line}`, borderRadius: 999, padding: '5px 8px',
    },
  },
    h('option', { value: '' }, '未分类'),
    folders.map((folder) => h('option', { key: folder.id, value: folder.id }, folder.name)))

  return h('div', { className: 'pw-fade' },
    h('div', { style: { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 6 } },
      h('div', null,
        h('div', { style: { fontFamily: T.sans, fontSize: 10, letterSpacing: '.3em', color: T.gold, textTransform: 'uppercase', marginBottom: 8 } }, 'Archive'),
        h('h2', { style: { fontFamily: T.serif, fontSize: 26, fontWeight: 600, margin: 0, color: T.ink, letterSpacing: '.02em' } }, '访谈记录'),
      ),
      h('span', { style: { fontFamily: T.sans, fontSize: 12, color: T.faint, letterSpacing: '.06em' } }, `共 ${interviews.length} 场`),
    ),
    h(OrnamentRule, { style: { margin: '16px 0 20px' } }),
    h('div', { className: 'pw-records-grid' },
      rail,
      h('div', { style: { minWidth: 0 } },
        toolbar,
        visible.length === 0
          ? h('div', {
            style: {
              border: `1px dashed ${T.line}`, borderRadius: 14, padding: '44px 20px',
              textAlign: 'center', fontFamily: T.sans, fontSize: 12.5, color: T.faint, lineHeight: 1.9,
            },
          }, '这个范围里还没有记录。换个文件夹或受访者看看。')
          : h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
            visible.map((item) => h('div', {
              key: item.id, className: 'pw-row',
              style: {
                display: 'flex', alignItems: 'center', gap: 14,
                background: T.card, border: `1px solid ${T.line}`, borderRadius: 14, padding: '16px 18px',
              },
            },
              h('div', {
                style: {
                  width: 38, height: 38, flex: '0 0 auto', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: item.source === 'import' ? '#F3EFE4' : item.mode === 'human' ? '#F1F5FA' : T.goldSoft,
                  color: item.source === 'import' ? '#8C6A3A' : item.mode === 'human' ? '#3D5375' : '#7A5A2E',
                  fontFamily: T.serif, fontSize: 15,
                },
              }, item.source === 'import' ? '导' : item.mode === 'human' ? '◌' : '⟡'),
              h('div', { style: { flex: 1, minWidth: 0 } },
                h('div', {
                  style: {
                    fontFamily: T.serif, fontSize: 16, fontWeight: 600, color: T.ink, marginBottom: 5,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  },
                }, item.title),
                h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.muted, lineHeight: 1.8 } },
                  [
                    fmtTime(item.createdAt),
                    `${item.questions} 问 / ${item.answers} 答`,
                    `v${item.interviewerVersion}`,
                    item.respondentName || '',
                    item.hasSummary ? '已总结' : '',
                  ].filter(Boolean).join(' · '))),
              folderSelect(item),
              item.status === 'ended'
                ? h(Pill, { tone: 'neutral', children: '已结束' })
                : h('button', {
                  type: 'button',
                  className: 'pw-end-chip',
                  title: '结束这场访谈',
                  onClick: () => onEnd(item),
                },
                  h('span', { className: 'pw-end-chip-idle' }, '进行中'),
                  h('span', { className: 'pw-end-chip-hover' }, '结束'),
                ),
              h(Button, { size: 'sm', onClick: () => onExport(item.id) }, '导出'),
              h(Button, { size: 'sm', variant: 'gold', onClick: () => onOpen(item.id) }, '打开 ↗'),
            ))),
      ),
    ),
  )
}

/* ------------------------------------------------------------------ *
 * Agent 设置
 * ------------------------------------------------------------------ */

function Settings({ config }) {
  const interviewer = config?.interviewer ?? { name: '', persona: '', skills: '', version: '' }
  const respondents = config?.respondents ?? []

  const block = (label, hint, text, maxHeight) => h('div', { style: { marginBottom: 30 } },
    h(Label, { hint }, label),
    h('div', {
      className: 'pw-scroll',
      style: {
        maxHeight, overflowY: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        fontFamily: T.sans, fontSize: 13.5, lineHeight: 2, color: T.inkSoft,
        background: T.card, border: `1px solid ${T.line}`, borderRadius: 12, padding: '18px 20px',
      },
    }, text || '（未填写）'),
  )

  return h('div', { className: 'pw-fade', style: { padding: '0 0 30px' } },
    h('div', { style: { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 } },
      h('div', null,
        h('div', { style: { fontFamily: T.sans, fontSize: 10, letterSpacing: '.3em', color: T.gold, textTransform: 'uppercase', marginBottom: 8 } }, 'Interviewer'),
        h('h2', { style: { fontFamily: T.serif, fontSize: 26, fontWeight: 600, margin: 0, color: T.ink, letterSpacing: '.02em' } }, '采访者设置'),
      ),
      h('div', { style: { display: 'flex', gap: 8 } },
        h(Pill, { tone: 'gold', children: `采访者 v${interviewer.version ?? ''}` }),
        h(Pill, { children: '只读' }),
      ),
    ),
    h(OrnamentRule, { style: { margin: '16px 0 20px' } }),
    h('p', { style: { fontFamily: T.sans, fontSize: 12.5, color: T.muted, lineHeight: 1.9, margin: '0 0 26px' } },
      '当前版本的人设与方法由产品方维护，界面仅供查看。已经开始的访谈会保留开始时的配置快照。'),
    h('div', { className: 'pw-settings-grid' },
      h('div', { style: { minWidth: 0 } },
        block('人设 / Persona', `${(interviewer.persona ?? '').length} 字`, interviewer.persona, 520),
      ),
      h('div', { style: { minWidth: 0 } },
        block('访谈方法 / Skills', `${(interviewer.skills ?? '').length} 字`, interviewer.skills, 520),
      ),
    ),
    h('div', { style: { marginTop: 36, paddingTop: 26, borderTop: `1px solid ${T.line}` } },
      h('div', { style: { fontFamily: T.sans, fontSize: 10, letterSpacing: '.3em', color: T.gold, textTransform: 'uppercase', marginBottom: 10 } }, 'Respondents'),
      h('h3', { style: { fontFamily: T.serif, fontSize: 22, fontWeight: 600, color: T.ink, margin: '0 0 18px', letterSpacing: '.02em' } }, '模拟受访者'),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 14 } },
        respondents.map((item) => h('div', {
          key: item.id,
          style: {
            display: 'flex', alignItems: 'center', gap: 14, padding: '16px 20px',
            background: T.card, border: `1px solid ${T.line}`, borderRadius: 12,
          },
        },
          h('span', { style: { fontFamily: T.serif, fontSize: 16.5, color: T.ink, letterSpacing: '.01em' } }, item.name),
          h(Pill, { tone: item.corpus ? 'navy' : 'neutral', children: item.corpus ? '本地语料' : '虚构人物' }),
        )),
      ),
      h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.faint, marginTop: 14, lineHeight: 1.85 } },
        '带本地语料的受访者按资料作答；模拟回答由模型生成，不代表本人观点。'),
    ),
  )
}

/* ------------------------------------------------------------------ *
 * 页面外壳
 * ------------------------------------------------------------------ */

const TABS = [
  { id: 'interview', label: '访谈', index: '01' },
  { id: 'records', label: '记录', index: '02' },
  { id: 'settings', label: '设置', index: '03' },
]

/**
 * 封面图说明：悬停时问号收进卡片，卡片右上角落在问号原来的位置。
 * 点击钉住，Esc 或点击别处收起；只在有壁画的页面渲染。
 */
function CoverNote() {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [pinned, setPinned] = useState(false)
  const boxRef = useRef(null)
  const open = hovered || focused || pinned

  useEffect(() => {
    if (!pinned) return undefined
    const onKey = (event) => { if (event.key === 'Escape') setPinned(false) }
    const onDown = (event) => { if (boxRef.current && !boxRef.current.contains(event.target)) setPinned(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [pinned])

  return h('div', {
    className: open ? 'pw-note is-open' : 'pw-note',
    ref: boxRef,
    onMouseEnter: () => setHovered(true),
    onMouseLeave: () => setHovered(false),
  },
    h('button', {
      type: 'button',
      className: 'pw-note-btn',
      'aria-label': '关于封面图',
      'aria-expanded': open ? 'true' : 'false',
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
      onClick: () => setPinned((value) => !value),
    }, '?'),
    h('div', { className: 'pw-note-card' },
      h('div', { className: 'pw-note-title' }, '鹿王本生图 · 北魏'),
      h('p', { className: 'pw-note-body' }, '佛教的本生故事，讲述佛陀前世的修行与善行。慈悲、信义与人生的智慧，被寄托在一个个故事之中，供世人领悟，代代传述。'),
      h('p', { className: 'pw-note-body' }, '九色鹿救人，却遭背弃。它在国王面前陈情，令其醒悟。古人将这段故事绘于敦煌石壁，使其中的教诲穿越千年，至今仍能启迪观者。'),
      h('div', { className: 'pw-note-foot' }, '敦煌莫高窟第257窟 · 北魏 · 画面为局部'),
    ),
  )
}

function Shell({ children, tab, onTab, status, version, wall = false }) {
  const walled = wall
  return h('div', {
    className: walled ? 'pw-root pw-walled' : 'pw-root',
    style: {
      display: 'flex', flexDirection: 'column', height: '100%', minHeight: 560,
      color: T.ink, fontFamily: T.sans,
    },
  },
    h('div', { className: walled ? 'pw-wall' : 'pw-wall is-off' },
      h('div', { className: 'pw-wall-img' }),
      h('div', { className: 'pw-wall-fade' }),
    ),
    h('div', { className: 'pw-topline' }),
    h('header', {
      style: {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: 20, padding: '26px 44px 0',
      },
    },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 18 } },
        h('div', {
          style: {
            width: 44, height: 44, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: T.navy, color: '#F7F1E4', fontFamily: T.serif, fontSize: 19, fontWeight: 600,
            letterSpacing: '.02em',
            boxShadow: '0 0 0 1px rgba(168,130,76,.55), 0 0 0 5px #F9F4E9, 0 0 0 6px rgba(168,130,76,.3), 0 12px 26px -18px rgba(30,46,72,.9)',
          },
        }, 'P'),
        h('div', null,
          h('div', { style: { fontFamily: T.serif, fontSize: 19, fontWeight: 600, letterSpacing: '.22em' } }, 'PARABLE'),
          h('div', { style: { fontFamily: T.sans, fontSize: 10.5, color: walled ? '#3D4756' : T.muted, letterSpacing: '.2em', marginTop: 3 } }, '一生的故事 · 世代的智慧'),
        ),
      ),
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
        walled ? h(CoverNote) : null,
        h(Pill, { tone: status === 'ok' ? 'green' : 'neutral', children: status === 'ok' ? '服务端已连接' : status === 'error' ? '服务端未响应' : '连接中' }),
        h(Pill, { children: `插件 v${version}` }),
      ),
    ),
    h('nav', {
      style: {
        display: 'flex', gap: 4, padding: '22px 44px 0', borderBottom: `1px solid ${walled ? 'rgba(210,199,178,.85)' : T.line}`, marginTop: 18,
      },
    },
      TABS.map((item) => h('button', {
        key: item.id, type: 'button', onClick: () => onTab(item.id),
        className: 'pw-btn',
        style: {
          display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer',
          background: 'transparent', border: 'none', borderBottom: `2px solid ${tab === item.id ? T.gold : 'transparent'}`,
          padding: '0 18px 14px', fontFamily: T.sans, fontSize: 13.5,
          fontWeight: tab === item.id ? 600 : 500, color: tab === item.id ? (walled ? '#16202E' : T.ink) : (walled ? '#2F3947' : T.muted),
          marginBottom: -1,
        },
      },
        tab === item.id ? h('span', { className: 'pw-nav-dot' }) : null,
        h('span', { style: { fontFamily: T.serif, fontSize: 10.5, color: tab === item.id ? T.gold : (walled ? '#5A6572' : T.faint), letterSpacing: '.1em' } }, item.index),
        item.label,
      )),
    ),
    h('main', {
      className: 'pw-scroll pw-main',
      style: { flex: 1, minHeight: 0, overflowY: 'auto', padding: '34px 44px 14px', display: 'flex', flexDirection: 'column' },
    }, children),
    h('div', { className: 'pw-colophon' },
      h('span', null, 'Parable'),
      h('span', { style: { color: '#C9B993' } }, '·'),
      h('span', null, '一生的故事，世代的智慧'),
      h('span', { style: { color: '#C9B993' } }, '·'),
      h('span', null, `v${version}`),
    ),
  )
}

/* ------------------------------------------------------------------ *
 * 主页面
 * ------------------------------------------------------------------ */

function WorkbenchPage() {
  ensureStyle()
  const [tab, setTab] = useState('interview')
  const [status, setStatus] = useState('checking')
  const [version, setVersion] = useState(CLIENT_VERSION)
  const [config, setConfig] = useState(null)
  const [interviews, setInterviews] = useState([])
  const [folders, setFolders] = useState([])
  const [current, setCurrent] = useState(null)
  const [busy, setBusy] = useState(false)
  const [running, setRunning] = useState(false)
  const [summarizing, setSummarizing] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const stopRef = useRef(false)
  const epochRef = useRef(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingEnd, setPendingEnd] = useState(null)

  const currentRef = useRef(null)
  useEffect(() => { currentRef.current = current }, [current])
  const warnedVersionRef = useRef('')

  // 服务端（进程内加载）与界面（每次刷新从磁盘读）版本不一致时，只能靠重启 DSH 对齐。
  // 两种方向要分开说，否则会把"界面是旧包"误报成"服务端是旧包"。
  const compareVersion = (a, b) => {
    const left = String(a).split('.').map((n) => Number(n) || 0)
    const right = String(b).split('.').map((n) => Number(n) || 0)
    for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
      const diff = (left[i] ?? 0) - (right[i] ?? 0)
      if (diff) return diff
    }
    return 0
  }
  const warnVersionMismatch = (serverVersion) => {
    if (!serverVersion || serverVersion === CLIENT_VERSION) return
    if (warnedVersionRef.current === serverVersion) return
    warnedVersionRef.current = serverVersion
    if (compareVersion(serverVersion, CLIENT_VERSION) > 0) {
      setError(`服务端已经是 v${serverVersion}，界面还是 v${CLIENT_VERSION}：请完全退出 DSH 再打开一次（刷新页面不够）。`)
    } else {
      setError(`服务端还在 v${serverVersion}，界面已经是 v${CLIENT_VERSION}：请完全退出 DSH 再打开一次。`)
    }
  }

  const refresh = useCallback(async () => {
    try {
      const data = await api('/state')
      const list = data.interviews ?? []
      setConfig(data.config)
      setInterviews(list)
      setFolders(data.folders ?? [])
      setVersion(data.version ?? version)
      setStatus('ok')
      warnVersionMismatch(data.version)
      // 记录被删除或清理后，浏览器里可能还留着上一场的状态。
      if (currentRef.current && !list.some((item) => item.id === currentRef.current.id)) {
        setCurrent(null)
        setError('这场访谈的记录已不存在，可能已被删除。已为你返回新建页。')
      }
    } catch (err) {
      setStatus('error')
      setError(err.message)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  // 同步锁：同一 tick 内的重复点击不会各自发起请求（setBusy 是异步的，拦不住连点）。
  const inFlightRef = useRef(false)
  const guard = async (fn) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    setError(''); setNotice('')
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      if (err?.status === 404) {
        // 当前访谈的记录已经不在了（被删除或清理）：退回新建页，而不是停在一个空壳上。
        setCurrent(null)
        setError('这场访谈的记录已不存在，可能已被删除。已为你返回新建页，可以重新开始一场。')
        await refresh()
      } else {
        setError(String(err.message || err))
      }
    } finally {
      inFlightRef.current = false
      setBusy(false)
    }
  }

  const leave = () => {
    epochRef.current += 1
    setCurrent(null)
    setError('')
    setNotice('')
  }

  const start = (input) => guard(async () => {
    epochRef.current += 1
    const interview = await api('/interviews', { method: 'POST', body: JSON.stringify(input) })
    setCurrent(interview)
    setTab('interview')
    await refresh()
  })

  const answer = (content) => guard(async () => {
    if (!current) return
    const epoch = epochRef.current
    const id = current.id
    let updated = current
    if (content) updated = await api(`/interviews/${id}/answer`, { method: 'POST', body: JSON.stringify({ content }) })
    if (epoch !== epochRef.current) return
    setCurrent(updated)
    const stepped = await api(`/interviews/${id}/step`, { method: 'POST', body: '{}' })
    if (epoch !== epochRef.current) return
    setCurrent(stepped)
    await refresh()
  })

  const simulate = (count) => guard(async () => {
    if (!current) return
    const epoch = epochRef.current
    const id = current.id
    setRunning(true)
    stopRef.current = false
    try {
      for (let i = 0; i < count; i += 1) {
        if (stopRef.current || epoch !== epochRef.current) break
        const answered = await api(`/interviews/${id}/simulate`, { method: 'POST', body: '{}' })
        if (epoch !== epochRef.current) break
        setCurrent(answered)
        if (stopRef.current) break
        const stepped = await api(`/interviews/${id}/step`, { method: 'POST', body: '{}' })
        if (epoch !== epochRef.current) break
        setCurrent(stepped)
        if (stepped.status === 'ended') break
      }
    } finally {
      setRunning(false)
      stopRef.current = false
    }
    await refresh()
  })

  const finish = () => guard(async () => {
    if (!current) return
    const epoch = epochRef.current
    await api(`/interviews/${current.id}/finish`, { method: 'POST', body: '{}' })
    const latest = await api(`/interviews/${current.id}`)
    if (epoch !== epochRef.current) return
    setCurrent(latest)
    await refresh()
  })

  const openRecord = (id) => guard(async () => {
    epochRef.current += 1
    const interview = await api(`/interviews/${id}`)
    setCurrent(interview)
    setTab('interview')
  })

  const confirmEnd = () => guard(async () => {
    if (!pendingEnd) return
    const target = pendingEnd
    await api(`/interviews/${target.id}/finish`, { method: 'POST', body: '{}' })
    setPendingEnd(null)
    if (current?.id === target.id) {
      const latest = await api(`/interviews/${target.id}`)
      setCurrent(latest)
    }
    setNotice(`「${target.title}」已结束，记录仍可查看与导出。`)
    await refresh()
  })

  const exportRecord = (id) => {
    const target = typeof id === 'string' ? id : current?.id
    if (target) window.open(`/parable-api/interviews/${target}/export?format=md`, '_blank')
  }

  const saveConfig = (draft) => guard(async () => {
    const saved = await api('/config', { method: 'PUT', body: JSON.stringify(draft) })
    setConfig(saved)
    setNotice('配置已保存，新访谈将使用这份配置。')
  })

  const createFolder = (name) => guard(async () => {
    const result = await api('/folders', { method: 'POST', body: JSON.stringify({ name }) })
    setFolders(result.folders ?? [])
    setNotice(`文件夹「${result.folder?.name ?? name}」已创建。`)
  })

  const removeFolder = (folder) => guard(async () => {
    const result = await api(`/folders/${folder.id}`, { method: 'DELETE' })
    setFolders(result.folders ?? [])
    if (current?.folder === folder.id) setCurrent({ ...current, folder: '' })
    await refresh()
    setNotice(`文件夹「${folder.name}」已删除，里面的纪要已移到未分类。`)
  })

  const moveRecord = (id, folderId) => guard(async () => {
    const updated = await api(`/interviews/${id}/meta`, {
      method: 'POST',
      body: JSON.stringify({ folder: folderId }),
    })
    if (current?.id === id) setCurrent(updated)
    await refresh()
  })

  // 真人访谈创建时不填受访者，这里在记录详情里补一个可改的称呼。
  const renameRespondent = (id, name) => guard(async () => {
    const updated = await api(`/interviews/${id}/meta`, {
      method: 'POST',
      body: JSON.stringify({ respondentName: name }),
    })
    if (current?.id === id) setCurrent(updated)
    await refresh()
  })

  // 总结可能跑一两分钟：单独一个 busy，避免整页的「正在生成」提示串味。
  const generateSummary = async (mode) => {
    if (!current || summarizing) return
    setError('')
    setNotice('')
    const target = current.id
    setSummarizing(true)
    try {
      const updated = await api(`/interviews/${target}/summary`, {
        method: 'POST',
        body: JSON.stringify({ mode }),
      })
      if (currentRef.current?.id === target) setCurrent(updated)
      await refresh()
      setNotice('纪要总结已生成。')
    } catch (err) {
      setError(String(err.message || err))
    } finally {
      setSummarizing(false)
    }
  }

  const imported = (interview) => {
    setImportOpen(false)
    setCurrent(interview)
    setTab('interview')
    setNotice(`「${interview.title}」已导入，共 ${interview.messages.length} 条发言。`)
    refresh()
  }

  let body
  if (tab === 'settings') {
    body = config
      ? h(Settings, { config, onSave: saveConfig, busy, saved: Boolean(notice) })
      : h('div', { style: { color: T.muted, fontFamily: T.sans, fontSize: 13 } }, '正在读取配置…')
  } else if (tab === 'records') {
    body = h(Records, {
      interviews,
      folders,
      onOpen: openRecord,
      onExport: exportRecord,
      onEnd: setPendingEnd,
      onMove: moveRecord,
      onCreateFolder: createFolder,
      onDeleteFolder: removeFolder,
    })
  } else {
    body = current
      ? h(Conversation, {
        interview: current, busy, running,
        summaryBusy: summarizing,
        folders,
        onAnswer: async (content) => { await answer(content) },
        onSimulate: simulate,
        onStop: () => { stopRef.current = true },
        onFinish: finish,
        onExport: exportRecord,
        onBack: leave,
        onGenerateSummary: generateSummary,
        onMoveFolder: moveRecord,
        onRenameRespondent: renameRespondent,
      })
      : h(InterviewLanding, {
        busy,
        modelLabel: 'DSH 默认模型',
        respondents: config?.respondents ?? [],
        onStart: start,
        onOpenImport: () => setImportOpen(true),
      })
  }

  return h(Shell, { tab, wall: tab === 'interview' && !current, onTab: (next) => { setError(''); setNotice(''); setTab(next) }, status, version },
    h(Toast, {
      error,
      notice,
      action: error ? { label: '刷新', onClick: () => { refresh() } } : undefined,
      onClose: () => { setError(''); setNotice('') },
    }),
    h(ConfirmDialog, {
      open: Boolean(pendingEnd),
      title: '结束这场访谈？',
      body: pendingEnd ? `「${pendingEnd.title}」结束后不能再继续问答，已有记录仍可查看和导出。` : '',
      confirmLabel: '结束访谈',
      busy,
      onCancel: () => setPendingEnd(null),
      onConfirm: confirmEnd,
    }),
    h(ImportDialog, {
      open: importOpen,
      folders,
      onClose: () => setImportOpen(false),
      onImported: imported,
    }),
    body,
  )
}

/* ------------------------------------------------------------------ *
 * 侧栏图标
 * ------------------------------------------------------------------ */

function ParableIcon({ size = 18, active = false }) {
  const stroke = active ? T.gold : 'currentColor'
  return h('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    stroke, strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
  },
    h('path', { d: 'M6 3.5h9.5a2 2 0 0 1 2 2V21l-5.75-3.2L6 21V3.5Z' }),
    h('path', { d: 'M9 8.2h5.2M9 11.6h3.4', opacity: active ? .9 : .55 }),
  )
}

/* ------------------------------------------------------------------ *
 * 注册
 * ------------------------------------------------------------------ */

exports.inject = ['slots']

exports.apply = function apply(ctx) {
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: 'parable',
  }, WorkbenchPage))

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: 'parable',
    order: 20,
    label: 'Parable',
  }, ParableIcon))
}

return module.exports; } });
