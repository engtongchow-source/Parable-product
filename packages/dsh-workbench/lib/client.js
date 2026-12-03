window.__ModuleLoader__.load({ id: '@parable/dsh-workbench', factory: (require) => {
var module = { exports: {} }; var exports = module.exports;

const React = require('react')
const h = React.createElement
const HarnessContext = React.createContext(null)
const { useCallback, useEffect, useMemo, useRef, useState } = React

/** 与 package.json / lib/index.js 保持一致；用于发现“页面新、服务端旧”。 */
const CLIENT_VERSION = '0.7.1'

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
.pw-materials { border: 1px solid #DFD5C4; background: #FFFDF8; border-radius: 12px; padding: 16px; display: grid; gap: 12px; min-width: 0; margin: 12px 0; max-height: 60vh; overflow: auto; }
.pw-material-row,.pw-tools { display: flex; flex-wrap: wrap; align-items:center; gap:8px; }
.pw-material-row strong { flex-basis: 100%; overflow-wrap:anywhere; }
.pw-materials select,.pw-tools select,.pw-materials textarea,.pw-materials input:not([type=checkbox]) { padding:7px; max-width:100%; border:1px solid #DDD5C7; border-radius:6px; color:#1B2432; background:#FFF; }
.pw-materials textarea { flex:1 1 14rem; }
.pw-field,.pw-prep-review { display:grid; gap:8px; }
.pw-excerpt { white-space:pre-wrap; overflow-wrap:anywhere; max-height:12rem; overflow:auto; }
.pw-textarea { resize: vertical; }
.pw-textarea:focus, .pw-input:focus { outline: none; border-color: #C6A472; box-shadow: 0 0 0 3px rgba(168,130,76,.13); }
.pw-dot { animation: pwPulse 1.6s ease-in-out infinite; }
.pw-spin { animation: pwSpin .9s linear infinite; }
.pw-end-chip {
  display: inline-grid; grid-template-areas: "label"; align-items: center; justify-items: center;
  cursor: pointer;
  font-family: "Inter", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  font-size: 12.5px; letter-spacing: .02em; padding: 5px 12px; border-radius: 999px; line-height: 1.4;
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
/* 三条分寸是并排的三列，装饰线会抢走描述文字的宽度，这里只保留文字。 */
.pw-rules .pw-rule { display: block; }
.pw-rules .pw-rule::before, .pw-rules .pw-rule::after { display: none; }
.pw-rule-num { flex: 0 0 auto; }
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
.pw-docs { width:100%; max-width:1160px; margin:0 auto; color:#27354a }
.pw-doc-head,.pw-doc-filters,.pw-doc-row,.pw-prep-picks .pw-tools { display:flex; gap:14px; align-items:center; flex-wrap:wrap }
.pw-doc-head { justify-content:space-between }
.pw-doc-head h2,.pw-doc-panel h3,.pw-source-picker h3 { font-family:Georgia,"Songti SC",serif; margin:6px 0 12px; overflow-wrap:anywhere }
.pw-doc-head h2 { flex:1 }
.pw-doc-head .pw-btn:first-child { order:1 }
.pw-doc-hint,.pw-doc-row span,.pw-doc-row small,.pw-doc-panel small,.pw-pick-list small { color:#66685d; font-size:13px; line-height:1.7 }
.pw-doc-filters { align-items:end; padding:15px 0 22px }
.pw-doc-field { display:grid; gap:5px; color:#605848; font-size:13px; min-width:120px }
.pw-doc-field input,.pw-doc-field select,.pw-source-picker input[type=search] { padding:9px 12px; background:#fffdf8; color:#27354a; border:1px solid #d8cebc; border-radius:8px }
.pw-doc-item,.pw-bin-row,.pw-bin-actions { display:flex; gap:12px; align-items:center }
.pw-doc-item { background:#fffdf8; border-bottom:1px solid #ded5c4; padding-right:12px }
.pw-doc-item .pw-doc-row { flex:1; min-width:0; border-bottom:0 }
.pw-bin { display:flex; flex-direction:column; max-height:80vh; max-width:90vw }
.pw-bin h3 { margin:0 0 12px }
.pw-bin-list { overflow:auto; min-height:0 }
.pw-bin-row { justify-content:space-between; padding:10px 0; border-bottom:1px solid #ded5c4; overflow-wrap:anywhere }
.pw-bin-row small { display:block; color:#66685d; margin-top:4px }
.pw-bin-actions { justify-content:flex-end; margin-top:18px }
.pw-doc-list { border-top:1px solid #d8cebc }
.pw-doc-row { background:#fffdf8; border:0; border-bottom:1px solid #ded5c4; color:inherit; width:100%; padding:16px; text-align:left; cursor:pointer }
.pw-doc-row:hover,.pw-pick-list label:hover { background:#f4eddf }
.pw-doc-row strong { flex:1; min-width:150px; overflow-wrap:anywhere }
.pw-doc-row small { min-width:5em; text-align:end }
.pw-doc-spread { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:20px; align-items:start }
.pw-doc-panel,.pw-source-picker { background:#fffdf8; border:1px solid #d8cebc; border-radius:14px; padding:20px; overflow-wrap:anywhere }
.pw-doc-panel article { border-top:1px solid #e7e0d3; padding:10px 0; line-height:1.8 }
.pw-doc-panel article h4 { margin:4px 0 }
.pw-doc-panel article p { margin:4px 0 8px; white-space:pre-wrap }
.pw-doc-panel { max-height:65vh; overflow:auto }
.pw-doc-panel:last-child { display:flex; flex-direction:column }
.pw-source-pane { overflow:auto; line-height:1.9; white-space:pre-wrap; min-height:4em }
.pw-source-pane small,.pw-pick-list small { display:block }
.pw-source-pane mark { background:#ffdc78; color:#302514 }
.pw-citation { cursor:pointer; border:1px solid #d8c5a2; border-radius:5px; background:#faf4e7; color:#654e2e; margin:0 6px 4px 0 }
.pw-citation[aria-pressed=true] { background:#f5ddac }
.pw-doc-error { white-space:pre-line; color:#873e30 }
.pw-prep-picks { margin-top:16px }
.pw-landing:has(.pw-source-picker) { animation:none }
.pw-source-overlay { position:fixed; inset:0; z-index:80; display:flex; justify-content:flex-end; align-items:center; padding:16px; background:#18233735 }
.pw-source-picker { width:min(360px,100%); max-height:80vh; display:flex; flex-direction:column; gap:12px; box-shadow:0 12px 40px #26324633; animation:pw-slide-in .16s ease-out }
@keyframes pw-slide-in { from { transform:translateX(30px); opacity:0 } }
.pw-pick-list { overflow:auto; max-height:50vh }
.pw-pick-list label { display:flex; align-items:center; gap:10px; padding:10px 4px; border-bottom:1px solid #e7e0d3; cursor:pointer }
@media(max-width:800px) { .pw-doc-spread { grid-template-columns:1fr } .pw-doc-field { min-width:0 } }

.pw-session { width:100%; min-width:0; flex:none; container-type:inline-size; container-name:session }
.pw-session-grid { display:grid; gap:22px; align-items:start; margin-top:16px; grid-template-columns:minmax(0,1fr) }
.pw-session-grid.has-brief { grid-template-columns:minmax(0,1.55fr) minmax(245px,1fr) }
.pw-session-main { min-width:0 }
.pw-focus-question { background:#fffdf8; border:1px solid #dbd0ba; border-left:4px solid #a8824c; border-radius:12px; padding:16px 20px; margin:0 0 12px; overflow-wrap:anywhere }
.pw-focus-question small { font-size:12px; color:#745833; font-weight:600 }
.pw-focus-question p { white-space:pre-wrap; margin:7px 0 0; font-family:Georgia,"Songti SC",serif; color:#1e2e48; font-size:clamp(18px,2.1cqw,24px); line-height:1.65 }
.pw-session-aside { min-width:0; background:#fcfaf4; border:1px solid #dfd5c4; border-radius:12px; padding:16px 18px; overflow-wrap:anywhere; max-height:65vh; overflow:auto; position:sticky; top:0 }
.pw-session-aside h3,.pw-session-aside h4 { margin:0 0 10px; color:#253248 }
.pw-session-aside h3 { font-family:Georgia,"Songti SC",serif; font-size:19px }
.pw-brief-points { margin:0; padding:0; list-style:none }
.pw-brief-points li + li,.pw-evidence { border-top:1px solid #e6ddce; margin-top:12px; padding-top:12px }
.pw-brief-points p,.pw-evidence-point p,.pw-passage p { margin:4px 0; font-size:14px; line-height:1.75 }
.pw-cite-link,.pw-brief-jump { color:#72542e; background:transparent; border:0; text-align:left; cursor:pointer; text-decoration:underline; text-underline-offset:3px; padding:4px 0; overflow-wrap:anywhere }
.pw-passage { background:#fffdf8; border:1px solid #dfd5c4; border-radius:8px; padding:10px; margin:6px 0 }
.pw-passage-head { display:flex; align-items:center; justify-content:space-between; gap:8px }
.pw-passage small { display:block; color:#706957 }
.pw-passage mark { background:#ffdf86 }
.pw-evidence summary,.pw-session-history summary { cursor:pointer; padding:7px 0; color:#3d4d60 }
.pw-session-history { border-top:1px solid #ded5c4; margin-top:14px }
.pw-session-history .pw-scroll { max-height:45vh }
.pw-session-tools { margin:12px 0; font-size:13px }
.pw-brief-jump { display:none }
.pw-session-head { flex-wrap:wrap }
.pw-session-head > div { flex-wrap:wrap; min-width:0 }
@container session (max-width:650px) {
 .pw-session-grid.has-brief { grid-template-columns:minmax(0,1fr) }
 .pw-session-aside { position:static; max-height:none }
 .pw-brief-jump { display:inline-block; margin:0 0 6px }
}

.pw-nav-dot { width: 5px; height: 5px; transform: rotate(45deg); background: #C2A678; display: inline-block; }
.pw-colophon { display: flex; align-items: center; justify-content: center; gap: 12px;
  padding: 20px 44px 22px; color: #A79C88; font-family: "Inter", "PingFang SC", system-ui, sans-serif;
  font-size: 10.5px; letter-spacing: .22em; text-transform: uppercase; }
.pw-main { position: relative; isolation: isolate; }
@media (max-width: 1100px) { .pw-trace-cell, .pw-vision-slot { display: none !important; } }
.pw-voice-choice { padding:9px 12px; max-width:350px; border:1px solid #DFD1BB; border-radius:10px; background:#FFFDF8; }
.pw-voice-choice small[role=status] { order:-1; flex-basis:100%; line-height:1.55; }
.pw-start-actions { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px 16px; margin-top:16px; }
.pw-landing-grid { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 56px; align-items: stretch; }
.pw-settings-grid { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 32px; align-items: start; }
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

/* ---- 说明页 ---- */
.pw-about { width: 100%; max-width: 1000px; margin: 0 auto; display: flex; flex-direction: column; }
.pw-about-sec + .pw-about-sec { margin-top: 84px; }
.pw-about-eyebrow {
  font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 10.5px;
  letter-spacing: .28em; text-transform: uppercase; color: #A8824C; margin-bottom: 12px;
}
.pw-bridge { display: grid; grid-template-columns: minmax(0, 1fr) 104px 116px 104px minmax(0, 1fr); align-items: center; margin-top: 26px; }
.pw-side {
  background: #FBF7EE; border: 1px solid #E6DFD1; border-radius: 14px; padding: 18px 20px;
  display: flex; flex-direction: column; align-self: center;
}
.pw-side-tag { font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 10px; letter-spacing: .24em; color: #A8824C; margin-bottom: 14px; }
.pw-role + .pw-role { border-top: 1px solid #EFE7D8; margin-top: 14px; padding-top: 14px; }
.pw-role-name { font-family: "Noto Serif SC", "Songti SC", Georgia, serif; font-size: 16px; font-weight: 600; color: #1B2432; letter-spacing: .01em; margin-bottom: 5px; }
.pw-role-line { font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 12px; line-height: 1.65; color: #6E7683; }
.pw-bridge-bar {
  background: #1E2E48; border-radius: 12px; display: grid; place-items: center; padding: 20px 0;
  align-self: stretch;
  box-shadow: 0 18px 34px -26px rgba(30, 46, 72, .9);
}
.pw-bridge-bar span {
  writing-mode: vertical-rl; text-orientation: upright; font-family: Georgia, "Times New Roman", serif;
  font-size: 13px; letter-spacing: .46em; color: #EBD9B8;
}
.pw-lane { display: flex; flex-direction: column; justify-content: center; gap: 5px; padding: 0 10px; }
.pw-lane-label {
  font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 10.5px;
  letter-spacing: .04em; color: #8C8272; text-align: center; white-space: nowrap;
}
.pw-lane-track { position: relative; height: 1px; background: #DCCBA9; }
.pw-lane-track.is-right::after {
  content: ''; position: absolute; right: 0; top: -3px; width: 6px; height: 6px;
  border-top: 1px solid #C2A678; border-right: 1px solid #C2A678; transform: rotate(45deg);
}
.pw-lane-track.is-left::after {
  content: ''; position: absolute; left: 0; top: -3px; width: 6px; height: 6px;
  border-top: 1px solid #C2A678; border-left: 1px solid #C2A678; transform: rotate(-45deg);
}
.pw-about-note { margin-top: 28px; font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 12px; color: #8C8272; line-height: 1.65; letter-spacing: .01em; text-wrap: pretty; }
.pw-method-card { background: #FFFDF8; border: 1px solid #E6DFD1; border-radius: 16px; padding: 24px 26px 22px; margin-top: 22px; }
.pw-core { background: #1E2E48; color: #fff; border-radius: 10px; padding: 14px 22px; text-align: center; max-width: 560px; margin: 0 auto; }
.pw-core strong { display: block; font-family: "Noto Serif SC", "Songti SC", Georgia, serif; font-size: 17px; font-weight: 600; color: #F4E2C2; margin-bottom: 4px; }
.pw-core span { font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 11.5px; color: #C9D2DE; }
.pw-stroke { width: 1px; height: 24px; background: #C2A678; margin: 0 auto; position: relative; }
.pw-stroke::after {
  content: ''; position: absolute; bottom: -1px; left: -3px; width: 6px; height: 6px;
  border-right: 1px solid #C2A678; border-bottom: 1px solid #C2A678; transform: rotate(45deg);
}
.pw-sense { border: 1px solid #D9C2A0; background: #F7EFE0; border-radius: 10px; padding: 14px 20px; text-align: center; max-width: 560px; margin: 0 auto; }
.pw-sense strong { font-family: "Noto Serif SC", "Songti SC", Georgia, serif; font-size: 16px; font-weight: 600; color: #1E2E48; }
.pw-sense p { margin: 6px 0 0; font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 12px; color: #7A7468; line-height: 1.7; }
.pw-branch { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 24px; padding-top: 16px; position: relative; }
.pw-branch::before { content: ''; position: absolute; left: 16.6%; right: 16.6%; top: 8px; border-top: 1px solid #DCCBA9; }
.pw-branch::after { content: ''; position: absolute; left: 50%; top: 0; height: 8px; border-left: 1px solid #DCCBA9; }
.pw-method { position: relative; border: 1px solid #E6DFD1; background: #fff; border-radius: 10px; padding: 15px 13px 13px; text-align: center; }
.pw-method::before { content: ''; position: absolute; top: -16px; left: 50%; height: 16px; border-left: 1px solid #DCCBA9; }
.pw-method h4 { font-family: "Noto Serif SC", "Songti SC", Georgia, serif; font-size: 16px; font-weight: 600; color: #1B2432; margin: 0 0 6px; }
.pw-method p { margin: 0; font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 11.5px; line-height: 1.7; color: #7C8590; }
.pw-loop { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 18px; font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 11.5px; color: #8A7355; }
.pw-loop span:first-child { font-family: Georgia, serif; font-size: 17px; }
.pw-memory { margin-top: 14px; background: #F3EBDC; border-radius: 9px; padding: 11px 16px; text-align: center; font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 11.5px; line-height: 1.7; color: #6F6858; }
.pw-rules { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; margin-top: 28px; border-top: 1px solid #E6DFD1; padding-top: 20px; }
.pw-rule-num { font-family: Georgia, serif; font-size: 11px; letter-spacing: .12em; color: #A8824C; margin-bottom: 7px; }
.pw-rule-title { flex: 0 0 auto; font-family: "Noto Serif SC", "Songti SC", Georgia, serif; font-size: 15px; font-weight: 600; color: #1B2432; margin-bottom: 6px; white-space: nowrap; }
.pw-rule-line { flex: 1; min-width: 0; font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 11.5px; line-height: 1.8; color: #7A8390; }
.pw-about-foot { margin-top: 60px; padding-top: 14px; border-top: 1px solid #EFE7D8; font-family: "Inter", "PingFang SC", system-ui, sans-serif; font-size: 11.5px; line-height: 1.65; color: #9AA1AB; letter-spacing: .01em; text-wrap: pretty; }
@media (max-width: 980px) {
  .pw-bridge { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .pw-lane { display: none; }
  .pw-bridge-bar { padding: 14px 0; justify-self: center; }
  .pw-bridge-bar span { writing-mode: vertical-rl; text-orientation: upright; letter-spacing: .4em; }
  .pw-branch { grid-template-columns: minmax(0, 1fr); gap: 10px; padding-top: 0; }
  .pw-branch::before, .pw-branch::after, .pw-method::before { display: none; }
  .pw-rules { grid-template-columns: minmax(0, 1fr); gap: 16px; }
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
    slate: { color: '#5C6B80', borderColor: '#D3DEEA', background: '#F1F5FA' },
  }
  return h('span', {
    style: {
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: T.sans,
      fontSize: 12.5, letterSpacing: '.02em', padding: '5px 12px', lineHeight: 1.4, whiteSpace: 'nowrap', flexShrink: 0,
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
    style: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 8 },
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


/** 资料目录只有在打开文档页或访前选择器时才读取。后台生成期间只轮询轻量索引。 */
function useDocuments(revision = 0) {
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const seq = useRef(0)
  const reload = useCallback(async () => {
    const request = ++seq.current
    try {
      const data = await api('/documents')
      if (request === seq.current) { setRows(data); setError('') }
    } catch (err) { if (request === seq.current) setError(err.message) }
    finally { if (request === seq.current) setLoading(false) }
  }, [])
  useEffect(() => { void reload(); return () => { seq.current++ } }, [reload, revision])
  const pending = rows.some(row => row.status === 'pending')
  useEffect(() => {
    if (!pending) return
    const timer = setInterval(reload, 3000)
    return () => clearInterval(timer)
  }, [pending, reload])
  return { rows, loading, error, reload }
}

const docStatus = { idle: '待分析', pending: '正在分析', done: '总结已就绪', failed: '分析失败' }
const contentKinds = ['家谱', '家族宪章', '访谈纪要', '书信', '回忆录', '其他']
const formatName = value => ({ docx: 'Word', txt: 'TXT', md: 'Markdown', pdf: 'PDF' })[value] || value
const docField = (label, child) => h('label', { className: 'pw-doc-field' }, label, child)
const matchingName = (text, query) => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
const docError = message => message && h('p', { role: 'alert', className: 'pw-doc-error' }, message)

/** 只有引文经过服务端逐字比对后才显示按钮；高亮位置采用同一份归档正文的段号和偏移。 */
function DocumentReader({ row, families, kinds, onRefresh, onImport, onBack, onTrash }) {
  const [doc, setDoc] = useState(null)
  const [family, setFamily] = useState(row.family)
  const [kind, setKind] = useState(row.kind)
  const [citation, setCitation] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [liveSummary, setLiveSummary] = useState(null)
  useEffect(() => {
    if (row.status !== 'pending') { if (row.status === 'failed') setLiveSummary(null); return }
    setLiveSummary(null)
    const controller = new AbortController()
    requestStream('/documents/' + row.id + '/preview', {signal:controller.signal}, event => {
      if (!controller.signal.aborted && event.stage === 'preview') setLiveSummary(event.value)
    }).then(result => {
      if (!controller.signal.aborted) { setLiveSummary(result); if (result.error) setError(result.error) }
    }).catch(err => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [row.id, row.status, reloadKey])
  const [page, setPage] = useState(0)
  const pageSize = 48
  const mark = useRef(null)
  const reader = useRef(null)
  useEffect(() => {
    let active = true
    api('/documents/' + row.id).then(data => { if (active) { setDoc(data); setError('') } })
      .catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [row.id, row.status, reloadKey])
  useEffect(() => {
    // 只滚动原文栏，保留正在阅读的总结位置；窄屏时将原文栏带入视野。
    if (!mark.current) return
    const pane = reader.current
    pane.scrollTop += mark.current.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientHeight / 3
    if (window.matchMedia('(max-width: 800px)').matches) pane.scrollIntoView({ block: 'center' })
  }, [citation])
  async function update(action) {
    setSaving(true); setError('')
    try {
      await api('/documents/' + row.id + (action === 'save' ? '' : '/analyze'), action === 'save'
        ? { method: 'PUT', body: JSON.stringify({ family, kind }) } : { method: 'POST' })
      await onRefresh()
    } catch (err) { setError(err.message) }
    finally { setSaving(false) }
  }
  const withSuggestions = (value, onChange, list) => h('input', { value, list, maxLength: 80, placeholder: '选择或输入名称', onChange: e => onChange(e.target.value) })
  const location = p => (doc?.pages?.[p-1] ? '第 ' + doc.pages[p-1] + ' 页 · ' : '') + '第 ' + p + ' 段'
  return h('section', { className: 'pw-docs pw-fade' },
    h('div', { className: 'pw-doc-head' }, h(Button, { onClick: onBack, size:'sm' }, '返回文档'), h('h2', null, row.name)),
    h('div', { className: 'pw-doc-filters' },
      docField('家族', withSuggestions(family,setFamily,'pw-families')), docField('内容种类', withSuggestions(kind,setKind,'pw-kinds')),
      h('datalist', {id:'pw-families'}, families.map(k=>h('option',{key:k,value:k}))),
      h('datalist', {id:'pw-kinds'}, kinds.map(k=>h('option',{key:k,value:k}))),
      h(Button,{disabled:saving || (row.family === family && row.kind === kind),onClick:()=>update('save')},'保存分类'),
      h(Button,{onClick:()=>onImport(row)},'导入为访谈记录'),
      h(Button,{variant:'danger',onClick:()=>onTrash(row)},'删除')),
    docError(error), error && !doc && h(Button,{onClick:()=>setReloadKey(k=>k+1)},'重新读取'),
    h('div', {className:'pw-doc-spread'},
      h('section', {className:'pw-doc-panel'}, h('h3',null,'文档总结'),
        row.status !== 'done' && h('p', {role:'status'}, row.error || docStatus[row.status]),
        ['pending','failed'].includes(row.status) && row.total > 0 && h('small', null,
          '已核对 ' + row.completed + ' / ' + row.total + ' 块' +
          (row.status === 'failed' && row.completed > 0 ? '，重试会复用已核对的部分。' : '')),
        ['idle','failed'].includes(row.status) && h(Button,{disabled:saving,onClick:()=>update('analyze')},row.status === 'idle' ? '生成总结' : '重试分析'),
        (doc?.status === 'done' ? doc.sections : (liveSummary?.sections || doc?.sections || [])).map((s,i)=>h('article',{key:i},h('h4',null,s.title),h('p',null,s.body),
          s.citations.map((c,j)=>h('button',{type:'button',className:'pw-citation',key:j,title:c.quote,
            'aria-pressed':citation?.section===i && citation?.index===j,
            onClick:()=>{setPage(Math.floor((c.p-1)/pageSize));setCitation({...c,section:i,index:j})}},location(c.p))))),
        row.status === 'pending' && liveSummary?.draft && h('article',null,h('small',null,'正在生成 · 引文待核对'),h('p',{style:{whiteSpace:'pre-wrap'}},liveSummary.draft))),
      h('section', {className:'pw-doc-panel'},h('h3',null,'原文'),h('small',null,row.name),
        doc && doc.paragraphs.length > pageSize && h('div',{className:'pw-tools'},
          h(Button,{size:'sm',disabled:page===0,onClick:()=>{setPage(page-1);reader.current.scrollTop=0}},'上一组'),
          h('small',null,(page+1)+' / '+Math.ceil(doc.paragraphs.length/pageSize)),
          h(Button,{size:'sm',disabled:(page+1)*pageSize>=doc.paragraphs.length,onClick:()=>{setPage(page+1);reader.current.scrollTop=0}},'下一组')),
        h('div',{ref:reader,className:'pw-source-pane',tabIndex:0,'aria-label':'文档原文'},
          !doc && h('p',null,'正在读取原文…'),
          doc?.paragraphs.slice(page*pageSize,(page+1)*pageSize).map((line,index)=>{
            const i=page*pageSize+index
            const c = citation?.p === i+1 ? citation : null
            return h('p',{key:i}, h('small',null,location(i+1)), c
              ? [line.slice(0,c.offset),h('mark',{key:'quote',ref:mark},line.slice(c.offset,c.offset+c.quote.length)),line.slice(c.offset+c.quote.length)] : line)
          })))))
}

function Documents({ onImport, onTrash, onBin, revision }) {
  const {rows, reload, loading, error} = useDocuments(revision)
  const [selected, setSelected] = useState('')
  const [query, setQuery] = useState('')
  const [family, setFamily] = useState('*')
  const [kind, setKind] = useState('*')
  const [format, setFormat] = useState('*')
  const [uploading, setUploading] = useState(false)
  const [failures, setFailures] = useState([])
  const picker = useRef(null)
  const unique = key => [...new Set(rows.map(row => row[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh'))
  const current = rows.find(row=>row.id === selected)
  useEffect(() => { if (selected && !current) setSelected('') }, [selected, current])
  const families = unique('family'), kinds = unique('kind')
  async function upload(files) {
    setUploading(true); setFailures([])
    for (const file of files) {
      try {
        const response = await fetch('/parable-api/documents?name='+encodeURIComponent(file.name), {method:'POST',body:file})
        if (!response.ok) throw new Error((await response.json()).error || '上传失败')
        await reload()
      } catch (err) { setFailures(list=>[...list,file.name+' · '+err.message]) }
    }
    setUploading(false)
  }
  if (current) return h(DocumentReader,{key:current.id,row:current,families,kinds:[...new Set([...contentKinds,...kinds])],onRefresh:reload,onImport,onTrash,onBack:()=>setSelected('')})
  const filter = (label,value,set,values,formatLabel = s=>s) => docField(label,h('select',{'aria-label':label,value,onChange:e=>set(e.target.value)},
    h('option',{value:'*'},'全部'),values.map(k=>h('option',{value:k,key:k},formatLabel(k) || '未分类'))))
  const filtered = rows.filter(row => matchingName(row.name,query) && (family === '*' || row.family === family)
    && (kind === '*' || row.kind === kind) && (format === '*' || row.format === format))
  return h('section',{className:'pw-docs pw-fade'},
    h('div',{className:'pw-doc-head'},h('h2',null,'文档'),h(Button,{onClick:onBin},'回收站'),h(Button,{variant:'primary',disabled:uploading,onClick:()=>picker.current.click()},uploading?'正在上传…':'上传文档'),
      h('input',{ref:picker,type:'file',multiple:true,hidden:true,accept:'.docx,.pdf,.md,.markdown,.txt',onChange:e=>{const files=Array.from(e.target.files);e.target.value='';void upload(files)}})),
    h('p',{className:'pw-doc-hint'},'支持 Word、文字版 PDF、TXT 和 Markdown，单份上限 15 MB。上传后由当前 DSH 模型生成带出处的总结。'),
    h('div',{className:'pw-doc-filters'},docField('按名称搜索',h('input',{type:'search',placeholder:'输入文件名',value:query,onChange:e=>setQuery(e.target.value)})),
      filter('家族',family,setFamily,['',...families]),filter('内容种类',kind,setKind,['',...kinds]),filter('文件格式',format,setFormat,unique('format'),formatName)),
    docError([error,...failures].filter(Boolean).join('\n')), error && h(Button,{onClick:reload},'重新读取'),
    h('div',{className:'pw-doc-list'},filtered.map(row=>h('div',{key:row.id,className:'pw-doc-item'},
      h('button',{className:'pw-doc-row',type:'button',onClick:()=>setSelected(row.id)},
        h('strong',null,row.name),h('span',null,[row.family || '未归档家族',row.kind || '未分类',formatName(row.format)].join(' · ')),h('small',null,docStatus[row.status])),
      h(Button,{size:'sm',variant:'danger',title:'删除 '+row.name,onClick:()=>onTrash(row)},'删除')))),
    !filtered.length && !error && h('p',null,loading?'正在读取文档…':rows.length?'没有符合条件的文档。':'文档库中还没有文件。'))
}

/** 选择结果由父表单持有。搜索、切换窗口或关闭窗口均会保留已勾选的资料。 */
function SourcePicker({ title, rows, selected, toggle, onClose, loading, error, retry }) {
  const [query,setQuery] = useState('')
  const panel = useRef(null)
  useEffect(()=>{
    const previous=document.activeElement
    panel.current.querySelector('input').focus()
    return ()=>previous?.focus()
  },[])
  const visible = rows.filter(row=>matchingName(row.name,query))
  function keydown(event) {
    if (event.key === 'Escape') onClose()
    if (event.key !== 'Tab') return
    const controls=panel.current.querySelectorAll('input,button')
    const first=controls[0], last=controls[controls.length-1]
    if (event.shiftKey && document.activeElement===first) {event.preventDefault(); last.focus()}
    if (!event.shiftKey && document.activeElement===last) {event.preventDefault(); first.focus()}
  }
  return h('div',{className:'pw-source-overlay',onClick:e=>{if(e.target===e.currentTarget)onClose()}},
    h('section',{className:'pw-source-picker',ref:panel,role:'dialog','aria-modal':true,'aria-label':title,onKeyDown:keydown},
      h('h3',null,title),h('input',{type:'search','aria-label':'搜索名称',placeholder:'按名称搜索',value:query,onChange:e=>setQuery(e.target.value)}),
      h('div',{className:'pw-pick-list'},visible.map(row=>h('label',{key:row.id},
        h('input',{type:'checkbox',checked:selected.some(s=>s.id===row.id && s.archive===row.archive),onChange:()=>toggle(row)}),
        h('span',null,row.name,row.info && h('small',null,row.info))))),
      docError(error),error && h(Button,{onClick:retry},'重新读取'),
      !visible.length && !error && h('p',null,loading?'正在读取…':query?'没有匹配的资料。':'暂无可选资料。'),
      h(Button,{variant:'primary',onClick:onClose},'完成选择')))
}

/* A network read can end inside a Chinese character or a JSON line. Only the explicit
 * terminal frame denotes success; a cut connection must never commit provisional content. */
async function requestStream(path, init, onEvent) {
  const response = await fetch('/parable-api' + path, { ...init,
    headers:{'content-type':'application/json', accept:'application/x-ndjson'} })
  if (!response.headers.get('content-type')?.includes('application/x-ndjson')) {
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || '请求失败（HTTP '+response.status+'）')
    return data
  }
  const reader = response.body.getReader(), decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const {value, done} = await reader.read()
      buffer += decoder.decode(value, {stream:!done})
      const lines = buffer.split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        if (!line.trim()) continue
        const event = JSON.parse(line)
        if (event.stage === 'error') throw new Error(event.message)
        if (event.stage === 'ready') return event.value ?? event
        onEvent?.(event)
      }
      if (done) throw new Error('生成连接已中断，请重新打开查看已保存的结果。')
    }
  } finally { await reader.cancel().catch(()=>{}); reader.releaseLock() }
}

function generate(path, body, onText) {
  return requestStream(path, {method:'POST', body:JSON.stringify(body)},
    event => { if (event.stage === 'preview') onText(event.value) })
}

async function requestPreparation(sources, onProgress) {
  const result = await requestStream('/preparations', {method:'POST', body:JSON.stringify({person:'本次受访者', sources})}, onProgress)
  if (!result.id) throw new Error('准备访谈失败')
  return result.id
}

function preparationProgress(event) {
  if (!event) return '正在读取所选资料…'
  if (event.stage === 'brief') return '线索已核对，正在生成访前简报…'
  if (event.stage === 'start') return '简报已就绪，正在打开访谈…'
  const prefix = '资料 ' + event.index + ' / ' + event.total + ' · ' + event.name
  return prefix + (event.stage === 'reuse' ? ' · 已复用文档总结' : ' · 正在核对第 '+event.chunk+' 块')
}

function PreparationForm({ interviews, onStart, busy, title, host }) {
  const { rows, loading, error, reload } = useDocuments()
  const [picker,setPicker] = useState('')
  const [sources,setSources] = useState([])
  const [progress,setProgress] = useState(null)
  const toggle = row => setSources(prev => prev.some(s=>s.id===row.id && s.archive===row.archive)
    ? prev.filter(s=>s.id!==row.id || s.archive!==row.archive) : [...prev,row])
  const records = interviews.filter(r=>r.mode!=='simulation').map(r=>({id:r.id,name:r.title,archive:true,kind:'旧访谈',info:fmtTime(r.createdAt)}))
  const files = rows.map(r=>({id:r.id,name:r.name,archive:false,kind:r.kind || '文档',info:[r.family,r.kind,formatName(r.format)].filter(Boolean).join(' · ')}))
  return h('div',{className:'pw-prep-picks'},
    h('div',{className:'pw-tools'},...['file','record'].map(type=>h(Button,{key:type,disabled:busy,onClick:()=>setPicker(type)},
      (type==='file'?'选择文件':'选择已有记录')+'（'+sources.filter(s=>s.archive===(type==='record')).length+'）')),
      h(Button,{variant:'primary',disabled:busy || !sources.length,onClick:()=>{setProgress(null);onStart({title,host,mode:'human',sources:sources.map(({id,archive,kind})=>({id,archive,kind,access:'use'}))},setProgress)}},busy?'正在准备访谈…':'开始访谈')),
    busy && h('p',{role:'status',className:'pw-doc-hint'},preparationProgress(progress)),
    busy && progress?.stage === 'brief' && progress.text && h('p',{style:{whiteSpace:'pre-wrap'}},progress.text),
    sources.length>0 && h('p',{className:'pw-doc-hint'},sources.map(s=>s.name).join('、')),
    picker && h(SourcePicker,{title:picker==='file'?'选择文件':'选择已有记录',rows:picker==='file'?files:records,selected:sources,toggle,onClose:()=>setPicker(''),
      loading:picker==='file' && loading,error:picker==='file' && error,retry:reload}))
}

function InterviewLanding({ onStart, busy, modelLabel, respondents, interviews }) {
  const [title, setTitle] = useState('')
  const [mode, setMode] = useState('human')
  const [materials, setMaterials] = useState(false)
  const [host, setHost] = useState('ai')
  const [respondentId, setRespondentId] = useState(respondents[0]?.id ?? '')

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
      }, '什么是 parable'),
      h('div', { style: { fontFamily: T.serif, fontSize: 19, lineHeight: 1.95, letterSpacing: '.03em', marginBottom: 14 } },
        h('strong', { style: { fontWeight: 600 } }, 'parable，家族寓言'),
        h('br'),
        '通过经历传承智慧。'),
      h('div', { style: { fontFamily: T.sans, fontSize: 13.5, lineHeight: 1.95, color: 'rgba(244,238,225,.72)' } },
        '企业可以继承，财富可以安排；塑造一位创始人的经历与判断，只有被讲述，才能传下去。'),
    ),
    // 右栏按自身内容排列，展开资料选择不会改变两张卡片之间的距离。
    h('div', null,
      card([
        eyebrow('我们期待'),
        belief('01', '重新发现创始人的智慧', '从具体经历里，发现传承愿景的本质。'),
        belief('02', '让故事承担教化', '保留困境、犹豫与教训，不把故事标签化。'),
        belief('03', '走向家族共同的未来', '让「为什么珍视这些原则」成为家族对话与治理的起点。'),
      ], '26px 26px 22px')),
  )

  return h('div', {
    className: 'pw-fade pw-landing',
    style: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px 0' },
  },
    h('div', { style: { width: '100%', maxWidth: 1160 } },
    h('div', { className: 'pw-landing-grid' },
      h('div', { style: { minWidth: 0, display: 'flex', flexDirection: 'column' } },
        h('div', { style: { fontFamily: T.sans, fontSize: 11.5, letterSpacing: '.28em', color: T.gold, textTransform: 'uppercase', marginBottom: 14 } }, 'Pre-Interview'),
        h('h2', { style: { fontFamily: T.serif, fontSize: 33, fontWeight: 600, margin: '0 0 16px', color: T.ink, letterSpacing: '.02em' } }, '开始一场预访谈'),
        h('p', { style: { fontFamily: T.sans, fontSize: 15.5, color: T.muted, lineHeight: 2, margin: 0, maxWidth: 560 } },
          '陪家族企业创始人回望走过的路，把一生积累的经验、判断与精神，留给下一代。'),
        h(OrnamentRule, { style: { margin: '20px 0 24px' } }),
        h('div', { style: { display: 'flex', gap: 18, marginBottom: 30 } },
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
          ),
        ),
        h('div', null,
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
        h('div', { className:'pw-start-actions' },
          mode === 'human' ? h('div', {className:'pw-tools'},
            h('select', { 'aria-label':'真人访谈主持方式', value:host, onChange:e=>setHost(e.target.value) }, h('option',{value:'ai'},'当事人与 AI 对话'), h('option',{value:'lawyer'},'律师主持 · AI 辅助')),
            h('label',null,h('input',{ type:'checkbox', checked:materials, onChange:e=>setMaterials(e.target.checked) }),'用已有资料开始访谈'))
            : h('span',null,modelLabel),
          !(mode === 'human' && materials) && h(Button, { variant: 'primary', disabled: busy, onClick: () => onStart({ title, mode, respondentId, host }) },
            busy ? '正在创建…' : '开始访谈', h('span', { 'aria-hidden': true }, '↗')),
        ),
        mode === 'human' && materials && h(PreparationForm, { interviews, busy, onStart, title, host }),
      ),
      guide,
    ),
    ),
  )
}

function MessageBubble({ message, index, questionNo, respondentName }) {
  const isUnknown = message.actor === 'unknown'
  const isInterviewer = message.actor === 'interviewer'
  return h('article', {
    id: message.id ? `msg-${message.id}` : undefined,
    className: 'pw-fade',
    style: { display: 'flex', gap: 14, alignItems: 'flex-start', marginBottom: 26, scrollMarginTop: 12 },
  },
    h('div', {
      style: {
        flex: '0 0 auto', width: 34, height: 34, borderRadius: 12,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: T.serif, fontSize: 14, fontWeight: 600,
        background: isUnknown ? '#EFEEE8' : isInterviewer ? T.navy : T.goldSoft,
        color: isUnknown ? '#6F6A5E' : isInterviewer ? '#F7F2E7' : '#7A5A2E',
        border: `1px solid ${isUnknown ? '#DCD8CC' : isInterviewer ? T.navy : '#E4D2B4'}`,
      },
    }, isUnknown ? '记' : isInterviewer ? '问' : '答'),
    h('div', { style: { flex: 1, minWidth: 0 } },
      h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 7 } },
        h('span', { style: { fontFamily: T.sans, fontSize: 12.5, fontWeight: 600, color: T.inkSoft } },
          isUnknown ? '原始记录' : isInterviewer ? `${message.host === 'lawyer' ? '律师' : '采访者'} · 第 ${questionNo} 轮` : (respondentName || '受访者')),
        h('span', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.faint } }, fmtTime(message.at)),
      ),
      h('div', {
        style: {
          background: isUnknown ? '#FAF9F4' : isInterviewer ? T.card : '#FBF7EE',
          border: `1px solid ${isUnknown ? T.lineSoft : isInterviewer ? T.line : T.lineSoft}`,
          borderRadius: 14, padding: '18px 20px',
          fontFamily: T.sans, fontSize: 14.5, lineHeight: 1.95, color: T.ink,
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        },
      }, message.content),
    ),
  )
}

const STAGE_TONE = { 经历探询: 'slate', 张力挑战: 'gold', 实践取舍: 'green' }
/** 旧记录里的阶段名，只做显示兼容。 */
const STAGE_ALIAS = { 陈述: '经历探询', 张力: '张力挑战', 实践: '实践取舍' }
const stageName = (value) => STAGE_ALIAS[value] ?? value
const ACTION_LABEL = {
  summarize: '小结',
  switch: '收束转向',
  pause: '暂停',
  end: '结束',
}
/** action 缺失时用 action 反推阶段，兼容旧记录或标记解析失败后补回的数据。 */
const ACTION_STAGE = { experience: '经历探询', major_question: '张力挑战', rule: '实践取舍' }
const SKILL_LABEL = {
  core_vision_sensing: '愿景察觉',
  experience_probing: '经历追问',
  contradiction_testing: '张力检验',
  rule_formulation: '规则探索',
  switch: '收束转向',
  clarify: '澄清', // 仅为旧记录显示；action 已取消，新对话不会再产生
  pause: '暂停',
  end: '结束',
}

const STATUS_LABEL = { pending: '待谈', discussing: '在谈', clear: '清晰', paused: '暂停', withdrawn: '撤回' }
const IMPACT_LABEL = {
  adds: '补充', changes: '修正', clarifies: '澄清', no_change: '无变化', new_vision: '新主线', pause: '暂停',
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
        stage ? h(Pill, { tone: STAGE_TONE[stageName(stage)] ?? 'neutral', children: stageName(stage) }) : null,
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

  const stageLabel = stageName(trace.stage) || ACTION_STAGE[trace.action] || ''
  return h('div', {
    style: { border: `1px solid ${T.line}`, borderRadius: 10, background: T.card, padding: '10px 12px' },
  },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 6 } },
      h('span', { style: { fontFamily: T.sans, fontSize: 11, color: T.faint } }, `第 ${item.round} 轮`),
      stageLabel ? h(Pill, { tone: STAGE_TONE[stageLabel] ?? 'neutral', children: stageLabel }) : null,
      !stageLabel && ACTION_LABEL[trace.action]
        ? h(Pill, { tone: 'neutral', children: ACTION_LABEL[trace.action] })
        : null,
      !stageLabel && !ACTION_LABEL[trace.action] && ['switch', 'pause', 'end'].includes(trace.skill)
        ? h(Pill, { tone: 'neutral', children: SKILL_LABEL[trace.skill] })
        : null,
      !stageLabel && !ACTION_LABEL[trace.action] && !['switch', 'pause', 'end'].includes(trace.skill)
        && (trace.skill && trace.skill !== 'core_vision_sensing')
        ? h('span', {
          style: { fontFamily: T.sans, fontSize: 11, color: T.muted },
        }, `方法：${SKILL_LABEL[trace.skill] ?? trace.skill}`)
        : null,
      trace.coreVisionSensing
        ? h('span', {
          title: trace.visionAdded ? '本轮新识别或加深了愿景' : '本轮顺带更新了愿景理解',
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

/** The host accepts mono PCM16 at 16 kHz. Decode the browser's negotiated container
 * and resample before encoding; a desktop microphone commonly delivers 44.1 or 48 kHz. */
async function dictationWave(parts, mime, limitSeconds) {
  const blob = new Blob(parts, {type:mime})
  if (!blob.size) throw new Error('录音为空，请检查麦克风后重试。')
  const context = new AudioContext()
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer())
    const length = Math.max(1, Math.floor(Math.min(decoded.duration,limitSeconds)*16000))
    const offline = new OfflineAudioContext(1,length,16000)
    const source = offline.createBufferSource()
    source.buffer = decoded; source.connect(offline.destination); source.start()
    const pcm = (await offline.startRendering()).getChannelData(0)
    const bytes = new Uint8Array(44 + pcm.length*2), view = new DataView(bytes.buffer)
    const label = (offset, ascii) => { for (let i=0;i<ascii.length;i++) bytes[offset+i]=ascii.charCodeAt(i) }
    label(0,'RIFF'); view.setUint32(4,bytes.length-8,true); label(8,'WAVE'); label(12,'fmt ')
    view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,1,true)
    view.setUint32(24,16000,true); view.setUint32(28,32000,true); view.setUint16(32,2,true); view.setUint16(34,16,true)
    label(36,'data'); view.setUint32(40,pcm.length*2,true)
    for (let i=0;i<pcm.length;i++) {
      const sample=Math.max(-1,Math.min(1,pcm[i]))
      view.setInt16(44+i*2,Math.round(sample*(sample<0?32768:32767)),true)
    }
    return bytes
  } finally { await context.close() }
}

const VOICE_BUNDLE = '@deepseek-ai/dsh-experimental-voice-input-bundle'
const VOICE_RESUME = 'parable:resume-voice-model'

/** An installation owned by the host outlives the current page. Only a restart between enabling
 * and preparing needs a short-lived reminder of the user's explicit download consent. */
function rememberVoiceDownload(pending) {
  try {
    if (pending) localStorage.setItem(VOICE_RESUME,String(Date.now()+2*60*60*1000))
    else localStorage.removeItem(VOICE_RESUME)
  } catch { /* Storage may be unavailable in a private window. */ }
}

function waitForVoice(signal) {
  signal.throwIfAborted()
  return new Promise((resolve,reject) => {
    const stop = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(() => { signal.removeEventListener('abort',stop); resolve() }, 750)
    signal.addEventListener('abort',stop,{once:true})
  })
}

/** Use the same caller and permission checks as the Harness Plugins page. The package and
 * version for hosts that ship it on demand come from the host's own catalog. */
async function enableVoiceBundle(ctx, signal) {
  const manager = ctx.get('remote.pluginManager')
  if (!manager) throw new Error('此窗口无法管理 Harness 插件，请在有管理权限的桌面窗口启用语音。')
  const answer = await manager.listBundles()
  if (!answer.ok) throw new Error(answer.error.message)
  signal.throwIfAborted()
  const bundle = answer.value.find(item => item.name === VOICE_BUNDLE)
  if (!bundle) throw new Error('这个 Harness 版本没有提供本地语音输入，请更新 Harness 后再试。')
  let change
  if (bundle.availability === 'missing') {
    if (!bundle.official || !bundle.installTarget?.spec) throw new Error('当前 Harness 缺少适用的语音插件，请更新后再试。')
    change = await manager.installBundle(bundle.installTarget.spec,{enabled:true})
  } else {
    change = await manager.setBundleEnabled(VOICE_BUNDLE,true)
  }
  if (!change.ok) throw new Error(change.error.message)
  const result = change.value
  if (!['applied','restart-required'].includes(result.application))
    throw new Error(result.error?.diagnostic || '宿主未能启用本地语音插件，请重试。')
  return result.application
}

/** Inspect before asking to download. The host checks existing assets, joins downloads and
 * verifies the weights. Polling stops on unmount; leaving the panel never cancels a host download. */
async function checkDictation(ctx, signal, confirmed, progress) {
  let state = await api('/speech/status',{signal})
  let resuming = false
  try { resuming = state.phase !== 'needs-enable' && Number(localStorage.getItem(VOICE_RESUME)) > Date.now() } catch {}
  let consent = confirmed || resuming, activated = false, requested = false, sawDownload = false
  let activationDeadline = 0
  for (;;) {
    signal.throwIfAborted()
    if (['ready','standby','waking'].includes(state.phase)) {
      rememberVoiceDownload(false)
      // A long download can finish while the user is doing something else. Start the mic only
      // on a fresh dictation click; ordinary warm starts go straight through.
      if (consent || sawDownload) return {message:'本地语音已就绪，点击听写按钮即可录音。'}
      return {limits:state}
    }
    if (state.phase === 'needs-enable') {
      if (!consent) return {offer:true, message:'启用 Harness 本地语音后会检查已有模型。首次下载约 241 MB，已缓存的文件会复用。'}
      if (!activated) {
        progress('正在启用本地语音…')
        // A hot reload can interrupt the return from enablement. Retain consent for the next
        // explicit dictation click on this origin, and clear it if the host refuses the change.
        rememberVoiceDownload(true)
        let application
        try { application = await enableVoiceBundle(ctx,signal) }
        catch (error) { rememberVoiceDownload(false); throw error }
        signal.throwIfAborted()
        activated = true; activationDeadline = Date.now()+30000
        if (application === 'restart-required') {
          return {message:'语音插件已启用。此版本需要重启 Harness，重启后点击听写按钮即可继续准备。'}
        }
      } else if (Date.now() > activationDeadline) {
        throw new Error('宿主尚未加载语音插件，请重新点击听写按钮检查。')
      }
    } else if (['unprepared','cancelled','failed'].includes(state.phase)) {
      if (!consent || (requested && state.phase !== 'unprepared')) {
        const failure = state.phase === 'failed' ? '上次准备失败：'+(state.message || '宿主未返回原因')+'。' : ''
        const size = /SenseVoice.*INT8/i.test(state.providerName) ? '约 241 MB，' : ''
        return {offer:true, message:failure+'需下载本地识别模型。'+size+'已校验的文件会复用。'}
      }
      if (!requested) {
        progress('正在准备本地语音模型…')
        // After hot activation the host catalog can appear before the client Remote mounts.
        const deadline = Date.now()+20000
        while (!ctx.get('remote.speech') && Date.now()<deadline) await waitForVoice(signal)
        const speech = ctx.get('remote.speech')
        if (!speech) throw new Error('语音服务尚未连接，请重新点击听写按钮。')
        signal.throwIfAborted()
        const result = await speech.prepare(state.providerId,{})
        if (!result.ok) throw new Error(result.error.message)
        rememberVoiceDownload(false); requested=true; activationDeadline=Date.now()+30000
      } else if (Date.now()>activationDeadline) throw new Error('宿主未开始准备模型，请重试。')
    } else if (state.phase === 'downloading') {
      sawDownload = true
      const mb = bytes => (bytes/1000000).toFixed(1)+' MB'
      const amount = Number.isFinite(state.completedBytes) ? mb(state.completedBytes) + (state.totalBytes ? ' / '+mb(state.totalBytes) : '') : ''
      progress('正在下载当前模型文件'+(amount ? ' · '+amount : '…'))
    } else if (['checking','loading','cancelling'].includes(state.phase)) {
      progress(({checking:'正在核对模型文件…',loading:'正在加载本地识别引擎…',cancelling:'正在结束上一次准备…'})[state.phase])
    } else { throw new Error('宿主返回了未知的语音准备状态，请更新 Harness 后重试。') }
    await waitForVoice(signal)
    state = await api('/speech/status',{signal})
  }
}

/** One recording belongs to this mounted input. Releasing the mic, late permission grants
 * and in-flight transcriptions all follow the same lifetime when leaving an interview. */
function Dictation({label='语音输入', disabled, onText, onActive}) {
  const [phase,setPhase] = useState('idle'), [note,setNote] = useState('')
  const host = React.useContext(HarnessContext)
  const [offerSetup,setOfferSetup] = useState(false)
  const [offerBrowser,setOfferBrowser] = useState(false)
  const active = useRef(null), latest = useRef(onText)
  latest.current = onText
  function release(job) {
    clearTimeout(job.timer)
    job.stream?.getTracks().forEach(track=>track.stop())
  }
  function discard() {
    const job = active.current
    if (!job) return
    active.current = null; job.controller.abort(); release(job)
    try { job.browser?.abort() } catch { /* Browser already released its capture. */ }
    if (job.recorder?.state === 'recording') job.recorder.stop()
  }
  useEffect(() => () => { discard(); onActive?.(false) }, [])
  function reset(job,message) {
    if (!job || job !== active.current) return
    discard(); setPhase('idle'); onActive?.(false); setNote(message)
  }
  function finish(job) {
    if (!job || active.current !== job) return
    if (job.browser) { job.browser.stop(); setPhase('transcribing'); return }
    if (job.recorder?.state !== 'recording') return
    clearTimeout(job.timer); setPhase('transcribing'); job.recorder.stop()
  }
  async function start(confirmed = false) {
    if (disabled || active.current) return
    const job = {controller:new AbortController()}, signal = job.controller.signal
    active.current = job; setOfferSetup(false); setOfferBrowser(false)
    setNote('正在检查本地语音…'); setPhase('checking')
    try {
      const {limits,offer,message} = await checkDictation(host,signal,confirmed,text=>{if (!signal.aborted) setNote(text)})
      signal.throwIfAborted()
      if (!limits) {
        setOfferSetup(Boolean(offer))
        setOfferBrowser(Boolean(offer && (window.SpeechRecognition || window.webkitSpeechRecognition)))
        reset(job,message); return
      }
      setPhase('opening'); setNote(''); onActive?.(true)
      window.speechSynthesis?.cancel()
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined')
        throw new Error('此窗口无法读取麦克风，请使用 DSH 桌面窗口或本机安全连接。')
      job.stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true}})
      if (signal.aborted) { release(job); return }
      const recorder = new MediaRecorder(job.stream), parts = []
      job.recorder = recorder
      recorder.ondataavailable = event => { if (!signal.aborted && event.data.size) parts.push(event.data) }
      recorder.onerror = () => reset(job,'麦克风录音中断，请检查设备后重试。')
      for (const track of job.stream.getAudioTracks()) track.onended = () => reset(job,'麦克风已断开，请重新选择设备。')
      recorder.onstop = async () => {
        release(job)
        if (signal.aborted) return
        try {
          const wave = await dictationWave(parts,recorder.mimeType,limits.maxDurationSeconds)
          signal.throwIfAborted()
          const result = await api('/speech?provider='+encodeURIComponent(limits.providerId), {
            method:'POST',headers:{'content-type':'audio/wav'},body:wave,signal,
          })
          if (!signal.aborted && result.text?.trim()) latest.current(result.text.trim())
          reset(job,result.text?.trim() ? '' : '录音中没有识别到人声，可以再试一次。')
        } catch (error) { reset(job,error.message) }
      }
      recorder.start(); setPhase('recording')
      job.timer = setTimeout(()=>finish(job),Math.min(limits.maxDurationSeconds,(limits.maxAudioBytes-44)/32000)*1000)
    } catch (error) {
      const reasons = {NotAllowedError:'麦克风权限被拒绝，请在系统或桌面应用中允许麦克风访问。',NotFoundError:'没有找到麦克风，请检查输入设备。',NotReadableError:'麦克风正被占用或无法读取，请检查输入设备。'}
      if (!signal.aborted) setOfferBrowser(Boolean(window.SpeechRecognition || window.webkitSpeechRecognition))
      reset(job,reasons[error.name] || error.message)
    }
  }
  // Older hosts may have no native provider. Browser dictation can use a network service,
  // so expose it as a separate, deliberate choice before requesting any microphone audio.
  function startBrowser() {
    if (active.current || disabled) return
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) return
    const browser = new Recognition(), job = {browser,controller:new AbortController()}
    let text = ''
    active.current = job; setOfferSetup(false); setOfferBrowser(false); setNote(''); onActive?.(true)
    window.speechSynthesis?.cancel()
    browser.lang = 'zh-CN'; browser.continuous = true
    browser.onresult = event => {
      if (active.current !== job) return
      for (let i=event.resultIndex;i<event.results.length;i++) if (event.results[i].isFinal) text += event.results[i][0].transcript
    }
    browser.onerror = event => {
      if (active.current !== job) return
      const reason = event.error === 'network' ? '浏览器听写服务连接失败。' : '浏览器听写失败（'+event.error+'）。'
      if (text.trim()) latest.current(text.trim())
      reset(job,reason)
    }
    browser.onend = () => {
      if (active.current !== job) return
      if (text.trim()) latest.current(text.trim())
      reset(job,text.trim() ? '' : '没有识别到人声。')
    }
    try { browser.start(); setPhase('recording') } catch (error) { reset(job,error.message) }
  }
  const recording = phase === 'recording'
  return h('span',{className:offerSetup?'pw-voice-choice':'',style:{display:'inline-flex',flexWrap:'wrap',alignItems:'center',gap:6}},
    h(Button,{size:'sm',variant:offerSetup?'gold':undefined,disabled:(disabled && !recording) || ['checking','opening','transcribing'].includes(phase),
      onClick:recording ? ()=>finish(active.current) : ()=>start(offerSetup)},
      recording?'停止并转写':phase==='checking'?'准备语音中…':phase==='opening'?'正在打开麦克风…':phase==='transcribing'?'本机转写中…':offerSetup?'启用并下载':label),
    offerSetup && phase==='idle' && h(Button,{size:'sm',onClick:()=>{setOfferSetup(false);setOfferBrowser(false);setNote('')}},'暂不启用'),
    phase==='idle' && offerBrowser && h(Button,{size:'sm',disabled,onClick:startBrowser},'使用浏览器听写（可能联网）'),
    phase!=='idle' && h(Button,{size:'sm',onClick:()=>reset(active.current,'')},phase==='checking'?'关闭进度':'取消录音'),
    note && h('small',{role:'status',style:{color:T.muted,maxWidth:320}},note))
}

/** 单人听写沿用当前说话人的身份；双人转写按服务返回的说话人标签校对。 */
function LawyerDesk({ interview, onSaved, onFinish, changeHost }) {
  const key = 'parable-lawyer:' + interview.id
  const [rows, setRows] = useState(() => { try { return JSON.parse(sessionStorage.getItem(key) || '[]') } catch { return [] } })
  const [actor, setActor] = useState('interviewer')
  const [live, setLive] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const [suggestion, setSuggestion] = useState('')
  const [references, setReferences] = useState([])
  const [voice, setVoice] = useState(false)
  const [saving, setSaving] = useState(false)
  const [auto, setAuto] = useState(true)
  const stop = useRef(null)
  const finishCapture = useRef(null)
  const session = useRef(0)
  const [localMic,setLocalMic] = useState(false)
  const currentActor = useRef(actor)
  const map = useRef({})
  const inFlight = useRef(false)
  const latestRequest = useRef(0)
  const mounted = useRef(true)
  const stopCapture = () => {
    session.current++
    stop.current?.(); stop.current = null
    finishCapture.current = null
    setLive(false); setInterim('')
  }
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; session.current++; stop.current?.(); window.speechSynthesis?.cancel() }
  }, [])
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(rows)) } catch {} }, [key, rows])
  const append = (content, role, speaker = '') => {
    const segment = { id: crypto.randomUUID(), at: new Date().toISOString(), actor: role, speaker, rawText: content, content }
    setRows(prev => [...prev, segment])
  }
  const request = async () => {
    const revision = ++latestRequest.current
    try {
      setReferences([])
      const data = await generate('/interviews/' + interview.id + '/suggest', {draft:rows.map(r=>({actor:r.actor,text:r.content}))}, text => {
        if (mounted.current && revision === latestRequest.current) setSuggestion(text)
      })
      if (mounted.current && revision === latestRequest.current) {
        setSuggestion(data.question); setReferences(data.references || [])
      }
    } catch (e) { if (mounted.current && revision === latestRequest.current) { setSuggestion(''); setError(e.message) } }
  }
  // 临时字幕不触发生成；停顿以后读稳定片段。后来的纠错使旧请求的回复失效。
  useEffect(() => {
    latestRequest.current++
    setSuggestion(!rows.length && !interview.messages.length ? interview.proposedOpening || '' : '')
    setReferences([])
    if (!auto || !rows.at(-1)?.content.trim() || rows.at(-1)?.actor !== 'respondent') return
    const timer = setTimeout(request, 1600)
    return () => clearTimeout(timer)
  }, [rows, auto, interview.messages.length])
  const startCloud = async () => {
    if (!window.confirm('开始后，麦克风音频将发送至 Deepgram，用于中文转写和区分说话人。继续吗？')) return
    window.speechSynthesis?.cancel()
    const generation = ++session.current
    let stream, socket, recorder, closing = false, closeTimer
    const close = () => {
      clearTimeout(closeTimer)
      if (recorder?.state === 'recording') recorder.stop()
      stream?.getTracks().forEach(track => track.stop())
      if (socket && socket.readyState < 2) socket.close()
    }
    stop.current = close; setLive(true); setError(''); map.current = {}
    try {
      const { token } = await api('/interviews/' + interview.id + '/speech-token', { method:'POST', body:'{}' })
      if (session.current !== generation) return
      stream = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:true } })
      if (session.current !== generation) { close(); return }
      socket = new WebSocket('wss://api.deepgram.com/v1/listen?model=nova-2&language=zh-CN&diarize=true&interim_results=true&punctuate=true', ['bearer', token])
      socket.onopen = () => {
        if (session.current !== generation) { close(); return }
        try {
          recorder = new MediaRecorder(stream, { mimeType:'audio/webm;codecs=opus' })
          recorder.ondataavailable = e => { if (socket.readyState === 1 && e.data.size) socket.send(e.data) }
          // 正常暂停时，录音器先发最后一个数据块。服务确认最后一段后才释放连接。
          recorder.onstop = () => {
            if (closing && socket.readyState === 1) socket.send(JSON.stringify({type:'CloseStream'}))
          }
          recorder.start(250)
          finishCapture.current = () => {
            if (closing) return
            closing = true
            recorder.stop()
            stream.getTracks().forEach(track=>track.stop())
            closeTimer = setTimeout(() => { if (generation === session.current) { stopCapture(); setError('转写结束确认超时，请核对最后一段。') } }, 10000)
          }
        } catch (e) { setError(e.message); stopCapture() }
      }
      socket.onmessage = event => {
        if (session.current !== generation) return
        const msg = JSON.parse(event.data)
        const alt = msg.channel?.alternatives?.[0]
        if (!alt?.transcript) return
        setInterim(msg.is_final ? '' : alt.transcript)
        if (!msg.is_final) return
        // 一条最终结果可能跨两位发言人。按词的说话人拆开，未知身份留待核对。
        const groups = []
        for (const w of alt.words || []) {
          const speaker = String(w.speaker ?? '?')
          if (groups.at(-1)?.speaker !== speaker) groups.push({ speaker, words:[] })
          groups.at(-1).words.push(w.punctuated_word || w.word)
        }
        if (!groups.length) append(alt.transcript, 'unknown')
        for (const g of groups) {
          const tag = generation + '/' + g.speaker
          append(g.words.join(''), map.current[tag] || 'unknown', tag)
        }
      }
      socket.onerror = () => { if (session.current === generation) setError('双人云转写连接失败，可切换至按角色听写。') }
      socket.onclose = () => { if (session.current === generation) { if (!closing) setError('双人收音已中断，请核对最后一段后重新开启。'); stopCapture() } }
    } catch (e) { if (session.current === generation) { stopCapture(); setError(e.message) } }
  }
  const save = async () => {
    if (inFlight.current) return
    const batch = rows
    inFlight.current = true; setSaving(true); setError('')
    try {
      const result = await api('/interviews/' + interview.id + '/live', {method:'POST',body:JSON.stringify({segments:batch})})
      if (!mounted.current) return
      const ids = new Set(batch.map(s=>s.id))
      setRows(prev=>prev.filter(s=>!ids.has(s.id))); onSaved(result)
    } catch (e) { if (mounted.current) setError(e.message) }
    finally { inFlight.current = false; if (mounted.current) setSaving(false) }
  }
  const speak = text => {
    if (!text) return
    // 播报前暂停麦克风，系统的提问不会被当作回答录入。
    stopCapture()
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'zh-CN'; window.speechSynthesis.speak(utterance)
  }
  const chooseRole = (row, value) => {
    if (row.speaker) map.current[row.speaker] = value
    setRows(prev => prev.map(s => s.id === row.id || (row.speaker && s.speaker === row.speaker) ? { ...s, actor:value } : s))
  }
  return h('section', { className:'pw-materials' },
    h('strong', null, '律师现场辅助'),
    h('div', { className:'pw-tools' },
      h('select', { 'aria-label':'当前听写角色', disabled:live||localMic, value:actor, onChange:e=>{currentActor.current=e.target.value; setActor(e.target.value)} }, h('option',{value:'interviewer'},'律师'), h('option',{value:'respondent'},'当事人')),
      h(Dictation,{label:'按角色听写',disabled:live||saving,onActive:setLocalMic,onText:text=>append(text,currentActor.current)}),
      h(Button, { size:'sm', disabled:live||localMic, onClick:startCloud }, '双人云转写'),
      h(Button, { size:'sm', disabled:!live, onClick:()=>finishCapture.current ? finishCapture.current() : stopCapture() }, '暂停收音'),
      h(Button, { size:'sm', onClick:()=>append('',actor) }, '键入发言')),
    live && h('div', { role:'status' }, interim || '正在收音…'),
    rows.map(row=>h('div',{ key:row.id, className:'pw-material-row' },
      h('select',{ value:row.actor, disabled:saving, 'aria-label':'核对说话人', onChange:e=>chooseRole(row,e.target.value) },
        h('option',{value:'unknown'},'请指定说话人 '+row.speaker), h('option',{value:'interviewer'},'律师'), h('option',{value:'respondent'},'当事人')),
      h('textarea',{ 'aria-label':'实际发言', value:row.content, disabled:saving, onChange:e=>setRows(prev=>prev.map(s=>s.id===row.id?{...s,content:e.target.value}:s)) }),
      h(Button,{size:'sm',disabled:saving,onClick:()=>setRows(prev=>prev.filter(s=>s.id!==row.id))},'移除此段'))),
    h('div',{ className:'pw-tools' },
      h(Button,{disabled:saving || !rows.length || rows.some(s=>s.actor==='unknown'||!s.content.trim()),onClick:save},'保存实际发言'),
      h('label',null,h('input',{ type:'checkbox', checked:auto, onChange:e=>setAuto(e.target.checked) }),'停顿时建议追问'),
      h(Button,{onClick:request},'给我一个追问'),
      h('label',null,h('input',{type:'checkbox',checked:voice,disabled:!window.speechSynthesis,onChange:e=>{setVoice(e.target.checked);window.speechSynthesis?.cancel()}}),'启用语音播报')),
    suggestion && h('div',{className:'pw-prep-review'},h('strong',null,'建议问法'),h('p',null,suggestion),
      references.length > 0 && h('details',null,h('summary',null,'本轮参考材料'),references.map((r,i)=>h('p',{key:i},r.name+' §'+r.p+' · '+r.speaker+'：'+r.quote))),
      voice && h(Button,{disabled:live||localMic,title:live||localMic?'暂停收音后播报，保留句尾转写':'朗读所选问题',onClick:()=>speak(suggestion)},'朗读这道问题'),
      voice && h(Button,{onClick:()=>window.speechSynthesis.cancel()},'停止播报')),
    error && h('p',{role:'alert'},error),
    h('div',{className:'pw-tools'},
      h(Button,{disabled:live||localMic||saving||rows.length>0,onClick:()=>changeHost('ai')},'交给 AI 主持'),
      h(Button,{disabled:live||localMic||saving||rows.length>0,onClick:onFinish},'结束访谈')))
}

/** 每个原文片段紧跟对应按钮。切换引文或访谈时丢弃过期响应，防止出处串行显示错误。 */
function Passage({ id, item, onClose }) {
  const [lines,setLines] = useState(null)
  const [error,setError] = useState('')
  const [attempt,setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setError('')
    api('/preparations/'+id+'/sources/'+item.source+'?p='+item.p).then(data=>{
      if (active) setLines(data)
    }, err=>{ if (active) setError(err.message) })
    return ()=>{active=false}
  },[id,item,attempt])
  return h('div',{className:'pw-passage'},
    h('div',{className:'pw-passage-head'},h('strong',null,'引用原文'),h(Button,{size:'sm',onClick:onClose},'收起')),
    error ? h('div',{role:'alert'},error,h(Button,{size:'sm',onClick:()=>setAttempt(n=>n+1)},'重试'))
      : !lines ? h('p',{role:'status'},'正在读取原文…') : lines.map(line=>{
        const hit = line.p === item.p
        const offset = hit && line.text.slice(item.offset,item.offset+item.quote.length) === item.quote
          ? item.offset : hit ? line.text.indexOf(item.quote) : -1
        return h('p',{key:line.p},h('small',null,'第 '+line.p+' 段'), offset < 0 ? line.text :
          [line.text.slice(0,offset),h('mark',{key:'quote'},item.quote),line.text.slice(offset+item.quote.length)])
      }))
}

function SessionSources({ id, opening }) {
  const [prep,setPrep] = useState(null)
  const [error,setError] = useState('')
  const [attempt,setAttempt] = useState(0)
  const [active,setActive] = useState('')
  useEffect(()=>{
    let live=true
    setError('')
    api('/preparations/'+id).then(data=>{if(live)setPrep(data)},err=>{if(live)setError(err.message)})
    return ()=>{live=false}
  },[id,attempt])
  // 同一小节可能有多段证据。按来源和要点归组，保留每条引文的独立段号和偏移。
  const groups=useMemo(()=>{
    const files=new Map()
    for(const [index,item] of (prep?.evidence || []).entries()) {
      if(!files.has(item.source)) files.set(item.source,{name:item.name,points:new Map()})
      const points=files.get(item.source).points
      if(!points.has(item.point)) points.set(item.point,[])
      points.get(item.point).push({index,item})
    }
    return [...files.values()]
  },[prep])
  const openingIndex = opening ? prep?.evidence.findIndex(item=>item.question===opening) : -1
  const citation=(i,section,label)=>{
    const item=prep.evidence[i], key=section+'-'+i
    return h('div',{className:'pw-cite-row',key},
      h('button',{type:'button',className:'pw-cite-link','aria-expanded':active===key,
        title:item.quote,onClick:()=>setActive(prev=>prev===key?'':key)},(i===openingIndex?'首问出处 · ':'')+label+' · 第 '+item.p+' 段'),
      active===key && h(Passage,{key,id,item,onClose:()=>setActive('')}))
  }
  return h('aside',{id:'pw-interview-brief',className:'pw-session-aside','aria-label':'访前简报与出处',tabIndex:-1},
    h('h3',null,'访前简报'),
    h('button',{type:'button',className:'pw-brief-jump',onClick:()=>document.getElementById('pw-current-turn')?.focus()},'返回当前对话 ↑'),
    error && h('div',{role:'alert'},error,h(Button,{onClick:()=>setAttempt(n=>n+1)},'重新读取')),
    !prep && !error && h('p',{role:'status'},'正在读取简报…'),
    prep && h(React.Fragment,null,
      prep.briefItems?.length ? h('ul',{className:'pw-brief-points'},prep.briefItems.map(i=>{
        const item=prep.evidence[i]
        return h('li',{key:i},h('p',null,item.point),citation(i,'brief',item.name))
      })) : h('div',{className:'pw-brief-prose'},renderSummaryText(prep.brief),
        openingIndex>=0 && citation(openingIndex,'opening',prep.evidence[openingIndex].name)),
      groups.length>0 && h('section',{className:'pw-evidence'},h('h4',null,'资料出处'),
        groups.map((file,n)=>h('details',{key:n},h('summary',null,file.name),
          [...file.points].map(([point,refs])=>h('div',{className:'pw-evidence-point',key:point},
            h('p',null,point),refs.map(({index})=>citation(index,'file','查看原文')))))))))
}

function Conversation({ interview, preview, busy, running, onAnswer, onSimulate, onStop, onFinish, onExport, onBack, onSummary, onSaved, changeHost }) {
  const draftKey = `parable-draft:${interview.id}`
  const [draft, setDraft] = useState(() => {
    try { return localStorage.getItem(draftKey) ?? '' } catch { return '' }
  })
  const [limit, setLimit] = useState(3)
  const boxRef = useRef(null)
  const sessionRef = useRef(null)
  // 首页常滚到最底部才能点击开始。建立或打开一场访谈时，把主阅读区定位到当前问题。
  React.useLayoutEffect(() => {
    const main = sessionRef.current?.closest('.pw-main')
    if (main) main.scrollTop = 0
  }, [interview.id])
  const ended = interview.status === 'ended'
  const simulation = interview.mode === 'simulation'
  const respondentName = interview.respondentName || interview.snapshot?.respondent?.name || ''
  const [readAloud, setReadAloud] = useState(false)
  const last = interview.messages.at(-1)
  const waiting = !ended && last?.actor === 'interviewer'
  useEffect(() => {
    if (!readAloud || ended || interview.host === 'lawyer' || last?.actor !== 'interviewer' || !window.speechSynthesis) return
    const utterance = new SpeechSynthesisUtterance(last.content)
    utterance.lang = 'zh-CN'
    window.speechSynthesis.speak(utterance)
    return () => window.speechSynthesis.cancel()
  }, [readAloud, last?.id, ended, interview.host])

  useEffect(() => {
    const box = boxRef.current
    if (box) box.scrollTop = box.scrollHeight
  }, [interview.messages.length, busy, preview?.text])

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
      const trace = interview.messages[index]?.trace
      const value = trace?.stage || ACTION_STAGE[trace?.action]
      if (value) return value
    }
    return ''
  }, [interview.messages])

  const submit = async () => {
    const content = draft.trim()
    if (!content || busy || listening || polishing) return
    setVoiceNote('')
    setPolished(false)
    rawSnapshot.current = ''
    await onAnswer(content, () => { setDraft(''); draftRef.current = '' })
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
  const [voiceNote, setVoiceNote] = useState('')
  const [polishing, setPolishing] = useState(false)
  const [polished, setPolished] = useState(false)
  const rawSnapshot = useRef('')
  const draftRef = useRef('')

  useEffect(() => { draftRef.current = draft }, [draft])

  const [polishPreview,setPolishPreview] = useState(null)
  function insertTranscript(spoken) {
    const full = [draftRef.current?.trim(),spoken].filter(Boolean).join(' ')
    draftRef.current = full; setDraft(full); rawSnapshot.current = full
    setPolished(false)
    void polishDraft(true,full)
  }

  const polishDraft = async (auto, captured) => {
    const text = (captured ?? draftRef.current ?? '').trim()
    if (!text) {
      if (!auto) setVoiceNote('先输入或说点什么，再润色。')
      return
    }
    if (!auto) rawSnapshot.current = text
    setPolishing(true)
    setVoiceNote(auto ? '语音转写完成后自动润色…' : '')
    try {
      const result = await generate('/polish', {text}, setPolishPreview)
      if (result?.text) {
        setDraft(result.text)
        setPolished(true)
        setVoiceNote(auto ? '语音已转写并润色，可直接发送或继续修改。' : '已润色，可继续修改。')
      }
    } catch (error) {
      setVoiceNote(`润色失败：${error.message}`)
    } finally {
      setPolishing(false); setPolishPreview(null)
    }
  }

  // 真人当轮的问答使用页面本身的滚动区域，短窗口也会给问题完整的自然高度。
  const focused = !ended && !simulation && interview.host !== 'lawyer'
  const displaySession = focused || Boolean(interview.preparationId)
  const historyMessages = focused && last ? interview.messages.slice(0,-1) : interview.messages
  const header = h('div', { className:'pw-session-head',
      style: {
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        gap: 16, paddingBottom: 16, borderBottom: `1px solid ${T.line}`,
      },
    },
      h('div', null,
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 } },
          h(Pill, { tone: ended ? 'neutral' : 'green', children: ended ? '已结束' : '进行中' }),
          interview.source === 'import' ? h(Pill, { tone: 'navy', children: '导入记录' }) : null,
          h(Pill, { children: interview.source === 'import' ? '外部记录' : interview.mode === 'human' ? '真人访谈' : '模拟访谈' }),
          h(Pill, { tone: 'gold', children: `v${interview.snapshot?.interviewer?.version ?? ''}` }),
        ),
        h('h2', { style: { fontFamily: T.serif, fontSize: 21, fontWeight: 600, margin: 0, color: T.ink } }, interview.title),
      ),
      h('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
        h(Button, { size: 'sm', onClick: () => onExport('md') }, '导出'),
        h(Button, {
          size: 'sm',
          disabled: !ended,
          title: ended ? '查看访谈纪要与采访者总结' : '访谈结束后可以生成总结',
          onClick: () => onSummary?.(interview.id),
        }, '总结'),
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
    )
  const hostControls = !ended && interview.mode === 'human' && interview.host !== 'lawyer' && h('div',{className:'pw-tools pw-session-tools'},
      h(Button,{size:'sm',disabled:busy || listening || polishing || Boolean(draft.trim()),onClick:()=>changeHost('lawyer')},'由律师接手'),
      h('label',null,h('input',{type:'checkbox',checked:readAloud,disabled:!window.speechSynthesis,onChange:e=>setReadAloud(e.target.checked)}),'朗读 AI 问题'))
  const vision = simulation
      ? h('div', { className: 'pw-vision-slot', style: { display: 'flex', justifyContent: 'flex-end', padding: '0 6px 10px', position: 'relative', zIndex: 6 } },
        h(VisionPanel, { state: visionState, stage }))
      : null
  const history = h('div', {
      ref: boxRef, className: 'pw-scroll',
      style: { flex: 1, minHeight: 0, overflowY: 'auto', padding: '10px 6px 12px' },
    },
      h('div', { style: { position: 'relative', minHeight: '100%' } },
        h('div', { className: 'pw-thread' }),
        h('div', { className: 'pw-thread-top' }),
        historyMessages.map((message, index) => h('div', {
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
        preview?.text && !focused ? h(MessageBubble, {
          message:{actor:preview.action === 'simulate' ? 'respondent':'interviewer',content:preview.text},
          index:interview.messages.length, questionNo:(questionNumbers.at(-1) || 0) + (preview.action === 'step' ? 1 : 0), respondentName,
        }) : busy && !focused ? h('div', {
          style: { display: 'flex', alignItems: 'center', gap: 10, color: T.muted, fontFamily: T.sans, fontSize: 12.5, paddingLeft: 48 },
        },
          h('span', { className: 'pw-dot' }, '●'),
          h('span', null, simulation && waiting
            ? `${respondentName || '受访者'}正在作答…`
            : '采访者正在想下一个问题…'),
        ) : null,
      ),
    )
  const composer = ended
      ? h('div', {
        style: {
          marginTop: 12, padding: '13px 16px', borderRadius: 12,
          background: '#FBF8F1', border: `1px solid ${T.line}`,
          fontFamily: T.sans, fontSize: 12.5, color: T.muted,
        },
      }, interview.source === 'import'
        ? '这是一份导入的访谈记录，只读；可以在「记录」里查看或导出。'
        : '这场访谈已经结束。你可以在「访谈记录」里回看或导出。')
      : interview.host === 'lawyer' ? h(LawyerDesk,{key:interview.id,interview,onSaved,onFinish,changeHost})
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
                h(Label, { hint: 'Ctrl + Enter 发送' }, '您的回答'),
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                  h(Dictation,{disabled:busy||polishing,onActive:setListening,onText:insertTranscript}),
                  h(Button, {
                    size: 'sm', variant: 'gold', disabled: busy || listening || polishing || !draft.trim(), onClick: () => polishDraft(false),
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
                className: 'pw-textarea pw-input', 'aria-label':'您的回答', value: polishPreview ?? draft, readOnly:polishing || busy, rows: focused ? 3 : 4,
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
              voiceNote
                ? h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.muted, marginTop: 8 } }, voiceNote)
                : null,
              h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 } },
                h(Button, { variant: 'danger', size: 'sm', disabled: busy, onClick: onFinish }, '结束访谈'),
                h(Button, { variant: 'primary', disabled: busy || listening || polishing || !draft.trim(), onClick: submit }, busy ? '正在生成…' : '发送回答', h('span', { 'aria-hidden': true }, '↗')),
              ),
            )
            : h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
              h(Button, { variant: 'danger', size: 'sm', disabled: busy, onClick: onFinish }, '结束访谈'),
              h(Button, { variant: 'primary', disabled: busy, onClick: () => onAnswer('') }, busy ? '正在生成…' : '让采访者继续', h('span', { 'aria-hidden': true }, '↗')),
            ),
      )

  if (!displaySession) return h('div', {className:'pw-fade',style:{display:'flex',flexDirection:'column',flex:1,height:'100%',minHeight:480}},
    header,hostControls,vision,history,composer)

  return h('section',{className:'pw-fade pw-session',ref:sessionRef},
    header,
    h('div',{className:'pw-session-grid'+(interview.preparationId?' has-brief':'')},
      h('div',{className:'pw-session-main',id:'pw-current-turn',tabIndex:-1},
        focused && last && h('section',{className:'pw-focus-question','aria-label':waiting || preview?.text ? '当前问题':'最近的发言'},
          h('small',null,preview?.text?'当前问题 · 第 '+(questionNumbers.at(-1)+1)+' 轮 · 正在生成':waiting?'当前问题 · 第 '+questionNumbers.at(-1)+' 轮':'最近的发言'),
          h('p',null,preview?.text || last.content)),
        interview.preparationId && h('button',{type:'button',className:'pw-brief-jump',onClick:()=>document.getElementById('pw-interview-brief')?.focus()},'查看访前简报 ↓'),
        ended && history,
        composer,
        hostControls,
        !ended && historyMessages.length>0 && h('details',{className:'pw-session-history'},
          h('summary',null,'此前对话（'+historyMessages.length+' 条）'),history)),
      interview.preparationId && h(SessionSources,{key:interview.preparationId,id:interview.preparationId,
        opening:interview.messages[0]?.actor==='interviewer' ? interview.messages[0].content : interview.proposedOpening})))
}

/* ------------------------------------------------------------------ *
 * 访谈记录
 * ------------------------------------------------------------------ */

/** 一个弹窗只处理当前页面的条目。恢复使用原编号，关联访谈继续通过原来的出处打开。 */
function RecycleDialog({ type, item, onClose, onChanged }) {
  const [rows, setRows] = useState(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const pending = useRef(false)
  const panel = useRef(null)
  const noun = type === 'documents' ? '文档' : '记录'
  const title = item ? '移入回收站？' : noun + '回收站'
  useEffect(() => {
    const trigger = document.activeElement
    panel.current?.focus()
    return () => { if (trigger?.isConnected) trigger.focus() }
  }, [])
  useEffect(() => {
    if (item) return
    let active = true
    api('/trash/' + type).then(data => {
      if (active) { setRows(data); setError('') }
    }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [type, item, revision])

  async function change(row, deleted) {
    if (pending.current) return
    pending.current = true
    setWorking(true); setError('')
    try {
      await api('/' + type + '/' + row.id + (deleted ? '' : '/restore'), { method: deleted ? 'DELETE' : 'POST' })
      if (!deleted) setRows(list => list.filter(r => r.id !== row.id))
      await onChanged(type, row, deleted)
      if (deleted) onClose()
    } catch (err) { setError(err.message) }
    finally { pending.current = false; setWorking(false) }
  }
  const close = () => { if (!pending.current) onClose() }
  function keydown(event) {
    if (event.key === 'Escape') { event.stopPropagation(); close() }
    if (event.key !== 'Tab') return
    const buttons = [...panel.current.querySelectorAll('button:enabled')]
    if (!buttons.length) { event.preventDefault(); return }
    if (event.shiftKey && [buttons[0], panel.current].includes(document.activeElement)) { event.preventDefault(); buttons.at(-1).focus() }
    if (!event.shiftKey && document.activeElement === buttons.at(-1)) { event.preventDefault(); buttons[0].focus() }
  }
  return h('div',{className:'pw-overlay',onClick:e=>{if(e.target===e.currentTarget)close()}},
    h('section',{className:'pw-dialog pw-bin',role:'dialog','aria-modal':true,'aria-label':title,ref:panel,tabIndex:-1,onKeyDown:keydown},
      h('h3',null,title),
      item ? h('p',null,'「'+(item.name || item.title)+'」将从'+noun+'列表移除，可在回收站恢复。')
        : h('div',{className:'pw-bin-list'},
          rows === null && !error && h('p',null,'正在读取…'),
          rows?.length === 0 && h('p',null,'回收站是空的。'),
          rows?.map(row=>h('div',{key:row.id,className:'pw-bin-row'},
            h('div',null,h('strong',null,row.name),h('small',null,'移入于 '+new Date(row.deletedAt).toLocaleString('zh-CN'))),
            h(Button,{size:'sm',disabled:working,onClick:()=>change(row,false)},'恢复')))),
      docError(error),
      h('div',{className:'pw-bin-actions'},
        error && rows === null && !item && h(Button,{onClick:()=>setRevision(n=>n+1)},'重新读取'),
        h(Button,{disabled:working,onClick:close},item?'取消':'关闭'),
        item && h(Button,{variant:'danger',disabled:working,onClick:()=>change(item,true)},working?'正在移入…':'移入回收站'))))
}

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

function Records({ interviews, folders, onTrash, onBin, onOpen, onExport, onEnd, onSummary, onMove, onCreateFolder, onDeleteFolder }) {
  const [collapsed, setCollapsed] = useState(false)
  const [filter, setFilter] = useState('all')
  const [creating, setCreating] = useState(false)
  const [draftName, setDraftName] = useState('')

  // 当前筛选的文件夹被删除后回到「全部」。
  useEffect(() => {
    if (filter === 'all' || filter === 'none') return
    if (!folders.some((folder) => folder.id === filter)) setFilter('all')
  }, [folders, filter])

  const count = (id) => interviews.filter((item) => id === 'all'
    ? true
    : id === 'none'
      ? !item.folder
      : item.folder === id).length
  const visible = interviews.filter((item) => filter === 'all'
    ? true
    : filter === 'none'
      ? !item.folder
      : item.folder === filter)

  const submitFolder = () => {
    const name = draftName.trim()
    if (!name) return
    onCreateFolder(name)
    setDraftName('')
    setCreating(false)
  }

  const header = h('div', { style: { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 6 } },
    h('div', null,
      h('div', { style: { fontFamily: T.sans, fontSize: 10, letterSpacing: '.3em', color: T.gold, textTransform: 'uppercase', marginBottom: 8 } }, 'Archive'),
      h('h2', { style: { fontFamily: T.serif, fontSize: 26, fontWeight: 600, margin: 0, color: T.ink, letterSpacing: '.02em' } }, '访谈记录'),
    ),
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 12 } },
      h(Button,{size:'sm',onClick:onBin},'回收站'),
      h('span', { style: { fontFamily: T.sans, fontSize: 12, color: T.faint, letterSpacing: '.06em' } }, `共 ${interviews.length} 场`),
    ),
  )

  if (interviews.length === 0) {
    return h('div', { className: 'pw-fade' },
      header,
      h(OrnamentRule, { style: { margin: '16px 0 20px' } }),
      h('div', { style: { textAlign: 'center', padding: '56px 0', color: T.muted } },
        h('div', { style: { display: 'flex', justifyContent: 'center' } }, h(Seal, { children: '藏', size: 92 })),
        h('div', { style: { fontFamily: T.serif, fontSize: 17, color: T.inkSoft, marginTop: 22 } }, '还没有访谈记录'),
        h('div', { style: { fontFamily: T.sans, fontSize: 12.5, color: T.faint, marginTop: 8 } }, '从「访谈」开始第一场对话，或导入一份外部记录。'),
        h(OrnamentRule, { style: { width: 220, margin: '26px auto 0' } }),
      ),
    )
  }

  const rail = collapsed
    ? h('button', {
      type: 'button',
      title: '展开文件夹',
      onClick: () => setCollapsed(false),
      style: {
        width: 34, flex: '0 0 34px', alignSelf: 'flex-start', cursor: 'pointer', writingMode: 'vertical-rl',
        fontFamily: T.sans, fontSize: 11.5, letterSpacing: '.18em', color: T.muted,
        background: T.card, border: `1px solid ${T.line}`, borderRadius: 10, padding: '12px 0',
      },
    }, '文件夹')
    : h('div', { style: { width: 172, flex: '0 0 172px' } },
      h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 } },
        h('span', { style: { fontFamily: T.sans, fontSize: 10, letterSpacing: '.22em', color: T.faint, textTransform: 'uppercase' } }, '文件夹'),
        h('button', {
          type: 'button', title: '收起', className: 'pw-link',
          onClick: () => setCollapsed(true),
          style: { background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.sans, fontSize: 12, color: T.faint, padding: 0 },
        }, '‹'),
      ),
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
        [['all', '全部'], ['none', '未分类'], ...folders.map((folder) => [folder.id, folder.name])]
          .map(([id, label]) => h('button', {
            key: id, type: 'button',
            onClick: () => setFilter(id),
            style: {
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
              fontFamily: T.sans, fontSize: 13, textAlign: 'left', cursor: 'pointer',
              padding: '8px 10px', borderRadius: 9,
              border: `1px solid ${filter === id ? '#E0CBA6' : 'transparent'}`,
              background: filter === id ? T.goldSoft : 'transparent',
              color: filter === id ? '#7A5A2E' : T.inkSoft,
            },
          },
            h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, label),
            h('span', { style: { fontFamily: T.sans, fontSize: 11, color: T.faint } }, String(count(id))),
            id !== 'all' && id !== 'none' && onDeleteFolder
              ? h('span', {
                title: '删除文件夹（记录退回未分类）',
                onClick: (event) => { event.stopPropagation(); onDeleteFolder(id) },
                style: { color: T.faint, padding: '0 2px' },
              }, '×')
              : null)),
      ),
      creating
        ? h('div', { style: { display: 'flex', gap: 6, marginTop: 10 } },
          h('input', {
            className: 'pw-input', value: draftName, autoFocus: true,
            onChange: (event) => setDraftName(event.target.value),
            onKeyDown: (event) => { if (event.key === 'Enter') submitFolder(); if (event.key === 'Escape') setCreating(false) },
            placeholder: '文件夹名称',
            style: {
              width: '100%', fontFamily: T.sans, fontSize: 12.5, padding: '7px 9px',
              border: `1px solid ${T.line}`, borderRadius: 8, background: '#FFFDF8', color: T.ink,
            },
          }),
          h(Button, { size: 'sm', title: '新建文件夹', onClick: submitFolder }, '✓'))
        : h('button', {
          type: 'button', className: 'pw-link',
          onClick: () => setCreating(true),
          style: { background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.sans, fontSize: 12.5, color: T.muted, padding: '10px 10px 0', textAlign: 'left' },
        }, '+ 新建文件夹'))

  const rows = visible.length
    ? visible.map((item) => h('div', {
      key: item.id, className: 'pw-row',
      style: {
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12,
        background: T.card, border: `1px solid ${T.line}`, borderRadius: 14, padding: '18px 20px',
      },
    },
      h('div', {
        style: {
          width: 38, height: 38, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: item.source === 'import' ? '#EFEEE8' : item.mode === 'human' ? '#F1F5FA' : T.goldSoft,
          color: item.source === 'import' ? '#6F6A5E' : item.mode === 'human' ? '#3D5375' : '#7A5A2E',
          fontFamily: T.serif, fontSize: 15,
        },
      }, item.source === 'import' ? '记' : item.mode === 'human' ? '◌' : '⟡'),
      h('div', { style: { flex: '1 1 150px', minWidth: 0 } },
        h('div', { style: { fontFamily: T.serif, fontSize: 16, fontWeight: 600, color: T.ink, marginBottom: 5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, item.title),
        h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.muted } },
          `${fmtTime(item.createdAt)} · ${item.source === 'import' ? `${item.segments} 段` : `${item.questions} 次提问 / ${item.answers} 次回答`} · ${item.source === 'import' ? '导入' : `v${item.interviewerVersion}`}`),
      ),
      folders.length
        ? h('select', {
          value: item.folder || '',
          title: '移动到文件夹',
          onChange: (event) => onMove(item.id, event.target.value),
          style: {
            fontFamily: T.sans, fontSize: 11.5, color: T.muted, maxWidth: 110,
            background: T.card, border: `1px solid ${T.line}`, borderRadius: 8, padding: '5px 6px',
          },
        },
          h('option', { value: '' }, '未分类'),
          folders.map((folder) => h('option', { key: folder.id, value: folder.id }, folder.name)))
        : null,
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
      h(Button, {
        size: 'sm',
        disabled: item.status !== 'ended',
        title: item.status === 'ended' ? '查看访谈纪要' : '访谈结束后可以生成总结',
        onClick: () => onSummary?.(item.id),
      }, '总结'),
      h(Button, { size: 'sm', variant: 'gold', onClick: () => onOpen(item.id) }, '打开 ↗'),
      h(Button, { size: 'sm', variant: 'danger', title: '删除 '+item.title, onClick: () => onTrash(item) }, '删除'),
    ))
    : h('div', { style: { textAlign: 'center', padding: '48px 0', fontFamily: T.sans, fontSize: 13, color: T.faint } }, '这个文件夹里还没有记录。')

  return h('div', { className: 'pw-fade' },
    header,
    h(OrnamentRule, { style: { margin: '16px 0 20px' } }),
    h('div', { style: { display: 'flex', gap: 22, alignItems: 'flex-start' } },
      rail,
      h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 } }, rows)),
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
 * 说明页：定位与访谈方法（静态，不依赖服务端）
 * ------------------------------------------------------------------ */

/** 一段双向流向：上行走线朝 dir，下行反向。 */
function BridgeLane({ items }) {
  return h('div', { className: 'pw-lane', 'aria-hidden': true },
    items.map((item, index) => h(React.Fragment, { key: index },
      h('div', { className: 'pw-lane-label' }, item.label),
      h('div', { className: `pw-lane-track is-${item.dir}` }),
    )),
  )
}

function About() {
  const eyebrow = (text) => h('div', { className: 'pw-about-eyebrow' }, text)

  const role = (name, line) => h('div', { className: 'pw-role' },
    h('div', { className: 'pw-role-name' }, name),
    h('div', { className: 'pw-role-line' }, line),
  )

  const method = (name, line) => h('div', { className: 'pw-method' },
    h('h4', null, name),
    h('p', null, line),
  )

  const rule = (index, title, line) => h('div', { className: 'pw-rule' },
    h('div', { className: 'pw-rule-num' }, index),
    h('div', { className: 'pw-rule-title' }, title),
    h('div', { className: 'pw-rule-line' }, line),
  )

  return h('div', { className: 'pw-about pw-fade' },
    h('div', null,
      eyebrow('About / 说明'),
      h('h2', {
        style: {
          fontFamily: T.serif, fontSize: 31, fontWeight: 600, color: T.ink,
          letterSpacing: '.02em', margin: '0 0 14px',
        },
      }, 'parable，家族寓言'),
      h('p', {
        style: { fontFamily: T.sans, fontSize: 14.5, color: T.muted, lineHeight: 2, margin: 0, maxWidth: 760 },
      }, '连接家族成员与律师：不只保存规则的结论，更保留它的制定依据 —— 让规则在新的家族情境下仍能被理解、讨论和完善。'),
    ),

    h('section', { className: 'pw-about-sec' },
      h('div', { className: 'pw-bridge' },
        h('div', { className: 'pw-side' },
          h('div', { className: 'pw-side-tag' }, '家族'),
          role('创始人', '在讲述中重新审视自己的意愿'),
          role('家族后代', '受规则约束，也保留商议的空间'),
        ),
        h(BridgeLane, {
          items: [
            { label: '经历 · 期待', dir: 'right' },
            { label: '追问 · 澄清', dir: 'left' },
          ],
        }),
        h('div', { className: 'pw-bridge-bar' }, h('span', null, 'PARABLE')),
        h(BridgeLane, {
          items: [
            { label: '记录 · 未决', dir: 'right' },
            { label: '框架 · 草案', dir: 'left' },
          ],
        }),
        h('div', { className: 'pw-side' },
          h('div', { className: 'pw-side-tag' }, '专业方'),
          role('律师事务所', '输入框架与草案，取回记录、证据与未决'),
        ),
      ),
      h('div', { className: 'pw-about-note' },
        '个人表达 ≠ 家族共识；法律判断与定稿由律师与有权主体负责。'),
    ),

    h('section', { className: 'pw-about-sec' },
      eyebrow('Charter / 活的宪章'),
      h('h3', {
        style: { fontFamily: T.serif, fontSize: 23, fontWeight: 600, color: T.ink, letterSpacing: '.02em', margin: '0 0 10px' },
      }, '宪章不只是一组条款'),
      h('p', { style: { fontFamily: T.sans, fontSize: 13.5, color: T.muted, lineHeight: 1.95, margin: '0 0 14px', maxWidth: 780 } },
        '一份还能继续生长的宪章，除了写下「怎么做」，还要留下「为什么这样做」：这些安排从哪些经历里长出来、当时在哪些代价之间做了取舍、哪些地方其实还没有想清楚。'),
      h('p', { style: { fontFamily: T.sans, fontSize: 13.5, color: T.muted, lineHeight: 1.95, margin: 0, maxWidth: 780 } },
        '这样下一代遇到新情况时，能理解规则而不是照抄；要改的时候，也知道改的是什么、为什么改。'),
      h('div', { className: 'pw-rules' },
        rule('01 / BASIS', '每条规则有来由', '能回到具体的事与当时的判断，而不是只剩一句结论。'),
        rule('02 / OPEN', '未决就标未决', '还没想清楚的地方如实保留，不替家族提前拍板。'),
        rule('03 / REVISE', '允许被修订', '把条件、代价与依据一起留下，下一代才知道从哪里改起。'),
      ),
      h('div', { className: 'pw-about-note' },
        'parable 提供的是理解、依据与未决；条款起草、法律判断与定稿仍由律师和有权主体完成。'),
    ),

    h('section', { className: 'pw-about-sec' },
      eyebrow('Method / 访谈方法'),
      h('h3', {
        style: { fontFamily: T.serif, fontSize: 23, fontWeight: 600, color: T.ink, letterSpacing: '.02em', margin: '0 0 10px' },
      }, '围绕核心愿景，动态决定下一问'),
      h('p', { style: { fontFamily: T.sans, fontSize: 13.5, color: T.muted, lineHeight: 1.95, margin: 0 } },
        '不是按清单逐项打勾，而是在对话中不断识别「还缺哪一项关键理解」。'),
      h('div', { className: 'pw-method-card' },
        h('div', { className: 'pw-core' },
          h('strong', null, '发现核心愿景'),
          h('span', null, '首次回答后，形成可修订的主要关切'),
        ),
        h('div', { className: 'pw-stroke' }),
        h('div', { className: 'pw-sense' },
          h('strong', null, '每轮愿景察觉'),
          h('p', null, '理解回答 → 关联愿景 → 识别理解缺口 → 决定下一问'),
        ),
        h('div', { className: 'pw-branch' },
          method('经历与认识', '为什么在意？判断如何形成？'),
          method('张力挑战', '何时成立？有哪些重要取舍？'),
          method('规则探索', h('span', null, '什么样的规则能保留创始人的意思？', h('br'), '自由度与约束度的平衡')),
        ),
        h('div', { className: 'pw-loop' },
          h('span', null, '↶'),
          h('span', null, '方法可相互切换；新的认识回到下一轮愿景察觉'),
        ),
        h('div', { className: 'pw-memory' },
          '持续保留：愿景理解 / 回答证据 / 未决问题 / 阶段性规则设想'),
      ),
      h('div', { className: 'pw-rules' },
        rule('01 / ORIENT', '始终围绕重要关切', '不因一个好追问的细节，偏离他真正想留下的东西。'),
        rule('02 / ADAPT', '允许纠正与拒绝', '理解可以修正；坚持、犹豫与暂时未决也是有效结果。'),
        rule('03 / CLOSE', '规则不是必经终点', '可小结、转向、暂停；合适时才探索粗略规则。'),
      ),
    ),

    h('section', { className: 'pw-about-sec' },
      eyebrow('Status / 功能开发中'),
      h('div', { style: { marginBottom: 14 } },
        h('div', { style: { fontFamily: T.sans, fontSize: 14, fontWeight: 600, color: T.ink, marginBottom: 5 } }, '家族内部上下文'),
        h('div', { style: { fontFamily: T.sans, fontSize: 13, color: T.muted, lineHeight: 1.95 } },
          '把同一个人的多轮访谈接续起来，也把不同家族成员的理解放在一起对照：哪些判断一致、哪些有分歧、分歧来自处境还是立场。')),
      h('div', null,
        h('div', { style: { fontFamily: T.sans, fontSize: 14, fontWeight: 600, color: T.ink, marginBottom: 5 } }, '专业管理经验'),
        h('div', { style: { fontFamily: T.sans, fontSize: 13, color: T.muted, lineHeight: 1.95 } },
          '参考家族传承的经典案例库，熟知传承误区和制度陷阱，作为访谈中的对照与追问依据。')),
    ),

    h('div', { className: 'pw-about-foot' },
      `依据采访者 v2.6.10 的人设、Skills 与愿景状态契约整理；工作台 v${CLIENT_VERSION}。`,
      h('br'),
      '模拟访谈是研发测试手段，模拟回答由模型生成，不代表真实家族访谈结果。'),
  )
}

/* ------------------------------------------------------------------ *
 * 页面外壳
 * ------------------------------------------------------------------ */

const TABS = [
  { id: 'interview', label: '访谈', index: '01' },
  { id: 'records', label: '记录', index: '02' },
  { id: 'documents', label: '文档', index: '03' },
  { id: 'settings', label: '设置', index: '04' },
  { id: 'about', label: '说明' },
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
          h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 12 } },
            h('span', { style: { fontFamily: T.serif, fontSize: 19, fontWeight: 600, letterSpacing: '.14em' } }, 'parable'),
            h('span', {
              style: {
                fontFamily: T.serif, fontSize: 13.5, fontWeight: 600,
                color: walled ? '#2F3947' : T.inkSoft, letterSpacing: '.16em',
              },
            }, '家族寓言'),
          ),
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
        item.index
          ? h('span', { style: { fontFamily: T.serif, fontSize: 10.5, color: tab === item.id ? T.gold : (walled ? '#5A6572' : T.faint), letterSpacing: '.1em' } }, item.index)
          : null,
        item.label,
      )),
    ),
    h('main', {
      className: 'pw-scroll pw-main',
      style: { flex: 1, minHeight: 0, overflowY: 'auto', padding: '34px 44px 14px', display: 'flex', flexDirection: 'column' },
    }, children),
    h('div', { className: 'pw-colophon' },
      h('span', null, 'parable 家族寓言'),
      h('span', { style: { color: '#C9B993' } }, '·'),
      h('span', null, '一生的故事，世代的智慧'),
      h('span', { style: { color: '#C9B993' } }, '·'),
      h('span', null, `v${version}`),
    ),
  )
}

/* ------------------------------------------------------------------ *
 * 总结页
 * ------------------------------------------------------------------ */

const SUMMARY_TABS = [
  { id: 'record', label: '访谈纪要', hint: '按访谈内容自主整理，可以独立阅读' },
  { id: 'interviewer', label: '采访者总结', hint: '按访谈框架复盘提问与理解' },
]

/** 极简 Markdown：标题、列表、表格、粗体、段落。 */
function renderSummaryText(text) {
  const inline = (value) => String(value).split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) =>
    part.startsWith('**') && part.endsWith('**')
      ? h('strong', { key: index, style: { fontWeight: 600, color: T.ink } }, part.slice(2, -2))
      : part)

  const splitRow = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim())

  const nodes = []
  let items = []
  const flush = () => {
    if (!items.length) return
    nodes.push(h('ul', {
      key: `ul-${nodes.length}`,
      style: { margin: '2px 0 14px', paddingLeft: 22, fontFamily: T.sans, fontSize: 14.5, lineHeight: 2, color: T.inkSoft },
    }, items.map((item, index) => h('li', { key: index, style: { marginBottom: 5 } }, inline(item)))))
    items = []
  }

  const lines = String(text ?? '').split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].replace(/\s+$/, '')
    if (!line.trim()) { flush(); continue }

    // 表格：表头行 + |---|---| 分隔行，后面连续的行都是表格行。
    if (/^\|/.test(line.trim())) {
      const next = (lines[index + 1] ?? '').trim()
      if (/^\|?[\s:|-]+\|?$/.test(next) && next.includes('-')) {
        flush()
        const header = splitRow(line)
        index += 2
        const rows = []
        while (index < lines.length && /^\|/.test(lines[index].trim())) {
          rows.push(splitRow(lines[index]))
          index += 1
        }
        index -= 1
        nodes.push(h('div', {
          key: `table-${index}`,
          style: { overflowX: 'auto', margin: '4px 0 18px' },
        },
          h('table', {
            style: { width: '100%', borderCollapse: 'collapse', fontFamily: T.sans, fontSize: 13, lineHeight: 1.7, color: T.inkSoft },
          },
            h('thead', null, h('tr', null, header.map((cell, cellIndex) => h('th', {
              key: cellIndex,
              style: {
                textAlign: 'left', padding: '8px 10px', borderBottom: `1px solid ${T.line}`,
                color: T.muted, fontWeight: 600, whiteSpace: 'nowrap',
              },
            }, inline(cell))))),
            h('tbody', null, rows.map((row, rowIndex) => h('tr', { key: rowIndex },
              row.map((cell, cellIndex) => h('td', {
                key: cellIndex,
                style: { padding: '9px 10px', borderBottom: `1px solid ${T.lineSoft}`, verticalAlign: 'top' },
              }, inline(cell))))))))
        )
        continue
      }
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(line)
    if (heading) {
      flush()
      const level = heading[1].length
      nodes.push(h('div', {
        key: `h-${index}`,
        style: {
          fontFamily: T.serif, fontWeight: 600, color: T.ink, letterSpacing: '.02em',
          fontSize: level <= 1 ? 20 : level === 2 ? 17 : 15,
          margin: index === 0 ? '0 0 10px' : '24px 0 8px',
        },
      }, heading[2]))
      continue
    }

    const item = /^[-*]\s+(.*)$/.exec(line)
    if (item) { items.push(item[1]); continue }
    flush()
    nodes.push(h('p', {
      key: `p-${index}`,
      style: { margin: '0 0 13px', fontFamily: T.sans, fontSize: 14.5, lineHeight: 2.05, color: T.inkSoft },
    }, inline(line)))
  }
  flush()
  return nodes
}

/** 家属用稿只从本人勾选的发言生成，排除内部笔记、未采用建议及调试信息。 */
function FamilyReview({ interview }) {
  const [selected, setSelected] = useState([])
  const [recipient, setRecipient] = useState('')
  const answers = interview.messages.filter(m => m.actor === 'respondent')
  const exportFile = () => {
    const paragraphs = answers.filter(m => selected.includes(m.id)).map(m => m.content)
    const text = ['# 价值观传承记录', interview.title, recipient.trim() ? '留给：' + recipient.trim() : '', ...paragraphs].filter(Boolean).join('\n\n')
    const url = URL.createObjectURL(new Blob([text], {type:'text/markdown;charset=utf-8'}))
    const link = document.createElement('a')
    link.href = url; link.download = '传承记录-' + interview.id + '.md'; link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return h('details',{className:'pw-materials'},h('summary',null,'本人审阅 · 选择留给家人的段落'),
    h('input',{'aria-label':'留给谁',value:recipient,placeholder:'留给谁（可选）',onChange:e=>setRecipient(e.target.value)}),
    answers.map(m=>h('label',{key:m.id},h('input',{type:'checkbox',checked:selected.includes(m.id),onChange:e=>setSelected(ids=>e.target.checked?[...ids,m.id]:ids.filter(id=>id!==m.id))}),m.content)),
    h(Button,{disabled:!selected.length,onClick:exportFile},'导出所选段落'))
}

function SummaryView({ interview, tab, preview, busy, onTab, onBack, onGenerate, onSave }) {
  const active = SUMMARY_TABS.find((item) => item.id === tab) ?? SUMMARY_TABS[0]
  const tabs = interview.source === 'import' ? SUMMARY_TABS.filter((item) => item.id === 'record') : SUMMARY_TABS
  const summary = interview.summaries?.[active.id]
  const ended = interview.status === 'ended'
  const status = !summary ? null : summary.status ?? (summary.text ? 'done' : null)
  const runningStale = status === 'running' && summary?.at && Date.now() - Date.parse(summary.at) > 10 * 60 * 1000
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  useEffect(() => { setEditing(false) }, [active.id, summary?.at])

  const meta = [
    interview.snapshot?.respondent?.name,
    fmtTime(interview.createdAt),
    `${interview.messages.filter((m) => m.actor === 'interviewer').length} 轮`,
    `v${interview.snapshot?.interviewer?.version ?? ''}`,
  ].filter(Boolean).join(' · ')

  const card = (children) => h('div', {
    style: { background: T.card, border: `1px solid ${T.line}`, borderRadius: 14, padding: '26px 30px' },
  }, children)

  const body = !ended
    ? h('div', { style: { fontFamily: T.sans, fontSize: 13.5, color: T.muted, lineHeight: 2 } },
      '访谈结束后才能生成总结。可以先回到访谈，把它谈完。')
    : preview?.type === active.id ? h('div',null,h('small',null,'正在生成'+active.label+'…'),renderSummaryText(preview.text))
    : status === 'running' && !runningStale
      ? h('div', null,
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 } },
          h('span', { className: 'pw-dot', style: { width: 7, height: 7, borderRadius: 999, background: T.gold, display: 'inline-block' } }),
          h('span', { style: { fontFamily: T.sans, fontSize: 14, color: T.inkSoft } }, `正在生成${active.label}…`)),
        h('div', { style: { fontFamily: T.sans, fontSize: 12.5, color: T.muted, lineHeight: 2 } },
          '可以离开这个页面，生成会在后台继续；回来时会自动显示结果。'),
        h('div', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.faint, marginTop: 10 } },
          `开始于 ${fmtTime(summary.at)}`))
      : status === 'failed'
        ? h('div', null,
          h('div', { style: { fontFamily: T.sans, fontSize: 13.5, color: '#8A3B29', lineHeight: 2, marginBottom: 6 } },
            `上一次生成没有完成：${summary.error || '未知原因'}`),
          h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.faint, lineHeight: 2, marginBottom: 18 } },
            '可以重新生成。'),
          h(Button, { variant: 'primary', disabled: busy, onClick: () => onGenerate(active.id) }, '重新生成'))
        : !summary?.text
          ? h('div', null,
            h('div', { style: { fontFamily: T.sans, fontSize: 13.5, color: T.muted, lineHeight: 2, marginBottom: 8 } }, active.hint),
            runningStale
              ? h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.faint, lineHeight: 2, marginBottom: 18 } },
                '上一次生成似乎中断了，可以重新生成。')
              : null,
            h(Button, { variant: 'primary', disabled: busy, onClick: () => onGenerate(active.id) },
              busy ? '正在整理…' : `生成${active.label}`))
          : editing
            ? h('div', null,
          h('textarea', {
            className: 'pw-input pw-textarea', value: draft, rows: 18,
            onChange: (event) => setDraft(event.target.value),
            style: {
              width: '100%', fontFamily: T.sans, fontSize: 14, lineHeight: 1.95, color: T.inkSoft,
              background: '#FFFDF8', border: `1px solid ${T.line}`, borderRadius: 10, padding: '14px 16px', resize: 'vertical',
            },
          }),
          h('div', { style: { display: 'flex', gap: 10, marginTop: 14 } },
            h(Button, { variant: 'primary', disabled: busy, onClick: async () => { if (await onSave(active.id, draft) !== false) setEditing(false) } }, '保存'),
            h(Button, { disabled: busy, onClick: () => setEditing(false) }, '取消')))
        : h('div', null,
          renderSummaryText(summary.text),
          h('div', {
            style: {
              display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
              marginTop: 26, paddingTop: 16, borderTop: `1px solid ${T.lineSoft}`,
            },
          },
            h('span', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.faint, marginRight: 'auto' } },
              `生成于 ${fmtTime(summary.at)}${summary.editedAt ? ` · 编辑于 ${fmtTime(summary.editedAt)}` : ''}`),
            h(Button, { size: 'sm', disabled: busy, onClick: () => { setDraft(summary.text); setEditing(true) } }, '编辑'),
            h(Button, { size: 'sm', disabled: busy, onClick: () => onGenerate(active.id) }, '重新生成'),
            h(Button, {
              size: 'sm',
              onClick: () => window.open(`/parable-api/interviews/${interview.id}/export?format=md&summary=${active.id}`, '_blank'),
            }, '导出'),
          ))

  return h('div', { className: 'pw-fade', style: { width: '100%', maxWidth: 880, margin: '0 auto', padding: '4px 0 28px' } },
    h('div', { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 20, marginBottom: 20 } },
      h('div', { style: { minWidth: 0 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 } },
          h(Pill, { tone: 'gold', children: '总结' }),
          h(Pill, { tone: ended ? 'neutral' : 'green', children: ended ? '已结束' : '进行中' }),
        ),
        h('h2', { style: { fontFamily: T.serif, fontSize: 25, fontWeight: 600, margin: 0, color: T.ink, letterSpacing: '.02em' } }, interview.title),
        h('div', { style: { fontFamily: T.sans, fontSize: 12, color: T.muted, marginTop: 9 } }, meta),
      ),
      h(Button, { size: 'sm', onClick: onBack }, '← 返回'),
    ),
    h('div', { style: { display: 'flex', gap: 8, marginBottom: 18 } },
      tabs.map((item) => h('button', {
        key: item.id,
        type: 'button',
        onClick: () => onTab(item.id),
        style: {
          fontFamily: T.sans, fontSize: 13, padding: '8px 16px', borderRadius: 999, cursor: 'pointer',
          border: `1px solid ${item.id === active.id ? '#D8BE93' : T.line}`,
          background: item.id === active.id ? T.goldSoft : T.card,
          color: item.id === active.id ? '#7A5A2E' : T.muted,
          fontWeight: item.id === active.id ? 600 : 400,
        },
      }, item.label))),
    card(body),
    interview.mode === 'human' && interview.status === 'ended' && h(FamilyReview,{interview}),
  )
}

/* ------------------------------------------------------------------ *
 * 导入外部记录
 * ------------------------------------------------------------------ */

function ImportDialog({ document, folders, onClose, onDone }) {
  const [preview, setPreview] = useState(null)
  const fileName = document.name
  const [title, setTitle] = useState('')
  const [respondentName, setRespondentName] = useState('')
  const [folder, setFolder] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    api('/documents/' + document.id + '/transcript').then(data => {
      if (active) { setPreview(data); setTitle(data.title) }
    }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [document.id])

  const submit = async () => {
    if (!preview) return
    setBusy(true)
    setError('')
    try {
      const data = await api('/interviews/import', {
        method: 'POST',
        body: JSON.stringify({
          documentId: document.id,
          title,
          respondentName,
          folder,
          originalName: fileName,
        }),
      })
      onDone(data)
    } catch (err) {
      setError(String(err?.message || err))
    } finally {
      setBusy(false)
    }
  }

  const field = (label, node) => h('div', { style: { marginBottom: 14 } },
    h('div', { style: { fontFamily: T.sans, fontSize: 11.5, color: T.muted, marginBottom: 6 } }, label),
    node)

  const input = (props) => h('input', {
    className: 'pw-input',
    ...props,
    style: {
      width: '100%', fontFamily: T.sans, fontSize: 13.5, color: T.ink,
      background: '#FFFDF8', border: `1px solid ${T.line}`, borderRadius: 9, padding: '9px 11px',
      ...(props?.style ?? {}),
    },
  })

  return h('div', { className: 'pw-overlay', onClick: (event) => { if (event.target === event.currentTarget) onClose() } },
    h('div', {
      style: {
        width: 640, maxWidth: '92vw', maxHeight: '86vh', overflow: 'auto',
        background: T.card, border: `1px solid ${T.line}`, borderRadius: 16, padding: '26px 28px',
        boxShadow: '0 24px 60px rgba(30,30,30,.16)',
      },
    },
      h('div', { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 } },
        h('h3', { style: { fontFamily: T.serif, fontSize: 21, fontWeight: 600, margin: 0, color: T.ink } }, '导入访谈记录'),
        h('button', {
          type: 'button', className: 'pw-link', onClick: onClose,
          style: { background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.sans, fontSize: 20, color: T.faint, lineHeight: 1 },
        }, '×')),
      h('div', { style: { fontFamily: T.sans, fontSize: 12.5, color: T.muted, lineHeight: 1.9, marginBottom: 18 } },
        '从归档文档「' + fileName + '」识别说话人并生成访谈记录。'),
      !preview && !error && h('p',null,'正在识别记录…'),
      error ? h('div', { style: { fontFamily: T.sans, fontSize: 12.5, color: '#8A3B29', background: '#FBEEEA', border: '1px solid #E2BBAF', borderRadius: 9, padding: '9px 11px', marginBottom: 14 } }, error) : null,

      preview ? h('div', null,
        h('div', {
          style: {
            background: '#FBF8F1', border: `1px solid ${T.line}`, borderRadius: 11, padding: '13px 15px',
            fontFamily: T.sans, fontSize: 12.5, color: T.inkSoft, lineHeight: 1.9, marginBottom: 16,
          },
        },
          h('div', null, `识别结果：${formatName(preview.format)} · ${preview.turns} 段 · ${preview.chars} 字`),
          preview.speakers?.length
            ? h('div', null, `说话人：${preview.speakers.map((s) => `${s.label}${s.role === 'interviewer' ? '（采访者）' : s.role === 'respondent' ? '（受访者）' : '（未识别）'}`).join('、')}`)
            : h('div', null, '没有识别出说话人，将作为一份原始记录导入。'),
          preview.sample?.length
            ? h('div', { style: { marginTop: 8, paddingTop: 8, borderTop: `1px solid ${T.line}`, color: T.muted, whiteSpace: 'pre-wrap', maxHeight: 130, overflow: 'auto' } },
              preview.sample.map((m, i) => `${m.actor === 'interviewer' ? '采访者' : m.actor === 'respondent' ? '受访者' : '原始记录'}：${m.content.slice(0, 90)}${m.content.length > 90 ? '…' : ''}`).join('\n'))
            : null),

        field('标题', input({ value: title, onChange: (event) => setTitle(event.target.value), maxLength: 120 })),
        field('受访者（可选）', input({ value: respondentName, onChange: (event) => setRespondentName(event.target.value), maxLength: 40, placeholder: '例如：父亲' })),
        folders.length
          ? field('文件夹', h('select', {
            className: 'pw-input', value: folder, onChange: (event) => setFolder(event.target.value),
            style: {
              width: '100%', fontFamily: T.sans, fontSize: 13.5, color: T.ink,
              background: '#FFFDF8', border: `1px solid ${T.line}`, borderRadius: 9, padding: '9px 11px',
            },
          },
            h('option', { value: '' }, '未分类'),
            folders.map((item) => h('option', { key: item.id, value: item.id }, item.name))))
          : null,
      ) : null,

      h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 } },
        h(Button, { disabled: busy, onClick: onClose }, '取消'),
        h(Button, { variant: 'primary', disabled: busy || !preview, onClick: submit }, busy ? '处理中…' : '导入')),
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
  const [version, setVersion] = useState('0.0.2')
  const [config, setConfig] = useState(null)
  const [interviews, setInterviews] = useState([])
  const [folders, setFolders] = useState([])
  const [current, setCurrent] = useState(null)
  const [summaryView, setSummaryView] = useState(null)
  const [importOpen, setImportOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [running, setRunning] = useState(false)
  const stopRef = useRef(false)
  const epochRef = useRef(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [recycle, setRecycle] = useState(null)
  const [docRevision, setDocRevision] = useState(0)
  const [pendingEnd, setPendingEnd] = useState(null)
  const [summaryBusy, setSummaryBusy] = useState(false)
  const [turnPreview, setTurnPreview] = useState(null)
  const [summaryPreview, setSummaryPreview] = useState(null)
  // Keep transient text tied to its interview and epoch. A final response can only update its owner.
  async function streamTurn(id, action, epoch) {
    try {
      return await generate('/interviews/'+id+'/'+action, {}, text => {
        if (epoch === epochRef.current) setTurnPreview({ id, action, epoch, text })
      })
    } finally { setTurnPreview(null) }
  }

  const currentRef = useRef(null)
  useEffect(() => { currentRef.current = current }, [current])

  const refresh = useCallback(async () => {
    try {
      const data = await api('/state')
      const list = data.interviews ?? []
      setConfig(data.config)
      setInterviews(list)
      setFolders(data.folders ?? [])
      setVersion(data.version ?? version)
      setStatus('ok')
      if (data.version && data.version !== CLIENT_VERSION) {
        setNotice(`服务端仍在 v${data.version}，页面是 v${CLIENT_VERSION}；重启 DSH 后新接口才会生效。`)
      }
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

  // 总结在后台生成时，回到页面会自动轮询，直到状态变成完成或失败。
  useEffect(() => {
    if (!summaryView) return undefined
    const summaries = summaryView.interview.summaries ?? {}
    const running = Object.values(summaries).some((item) => item?.status === 'running')
    if (!running) return undefined
    const id = summaryView.interview.id
    const timer = setInterval(async () => {
      try {
        const interview = await api(`/interviews/${id}`)
        setSummaryView((view) => (view && view.interview.id === id ? { ...view, interview } : view))
        await refresh()
      } catch {
        // 网络抖动时等下一轮；超过 TTL 会显示为中断。
      }
    }, 3000)
    return () => clearInterval(timer)
  }, [summaryView, refresh])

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

  const start = (input, onProgress) => guard(async () => {
    epochRef.current += 1
    if (input.sources?.length) {
      const preparationId = await requestPreparation(input.sources,onProgress)
      onProgress({stage:'start'})
      input = { mode: input.mode, host: input.host, title: input.title || '一次关于传承的对话', preparationId }
    }
    const interview = await api('/interviews', { method: 'POST', body: JSON.stringify(input) })
    setCurrent(interview)
    setTab('interview')
    await refresh()
  })

  const answer = (content, received) => guard(async () => {
    if (!current) return
    const epoch = epochRef.current
    const id = current.id
    let updated = current
    if (content) {
      updated = await api('/interviews/'+id+'/answer', {method:'POST',body:JSON.stringify({content})})
      received?.()
    }
    if (epoch !== epochRef.current) return
    setCurrent(updated)
    const stepped = await streamTurn(id, 'step', epoch)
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
        const answered = await streamTurn(id, 'simulate', epoch)
        if (epoch !== epochRef.current) break
        setCurrent(answered)
        if (stopRef.current) break
        const stepped = await streamTurn(id, 'step', epoch)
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

  // 打开记录/总结页只读，不能被生成任务或单飞锁挡住。
  const loadInterview = async (id) => {
    setError(''); setNotice('')
    try {
      return await api(`/interviews/${id}`)
    } catch (err) {
      setError(String(err?.message || err))
      return null
    }
  }

  const openRecord = async (id) => {
    epochRef.current += 1
    const interview = await loadInterview(id)
    if (!interview) return
    setCurrent(interview)
    setSummaryView(null)
    setTab('interview')
  }

  const openSummary = async (id) => {
    const interview = await loadInterview(id)
    if (!interview) return
    setSummaryView({ interview, tab: 'record' })
  }

  const closeSummary = () => setSummaryView(null)

  const generateSummary = async (type) => {
    if (!summaryView || summaryBusy) return
    setError(''); setNotice('')
    setSummaryBusy(true)
    try {
      const id = summaryView.interview.id
      setSummaryPreview({ id, type, text:'' })
      const data = await generate('/interviews/'+id+'/summary', {type}, text => setSummaryPreview({ id, type, text }))
      setSummaryView(view => view?.interview.id === id ? { ...view, interview:{ ...view.interview, summaries:data.summaries } } : view)
      setNotice('总结已生成。')
      await refresh()
    } catch (err) {
      setError(String(err?.message || err))
    } finally {
      setSummaryPreview(null)
      setSummaryBusy(false)
    }
  }

  const saveSummary = async (type, text) => {
    if (!summaryView || summaryBusy) return
    setError(''); setNotice('')
    setSummaryBusy(true)
    try {
      const data = await api(`/interviews/${summaryView.interview.id}/summary`, {
        method: 'PUT',
        body: JSON.stringify({ type, text }),
      })
      setSummaryView((view) => (view ? { ...view, interview: { ...view.interview, summaries: data.summaries ?? {} } } : view))
      setNotice('总结已保存。')
      return true
    } catch (err) {
      setError(String(err?.message || err))
      return false
    } finally {
      setSummaryBusy(false)
    }
  }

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

  const createFolder = async (name) => {
    setError(''); setNotice('')
    try {
      const data = await api('/folders', { method: 'POST', body: JSON.stringify({ name }) })
      setFolders(data.folders ?? [])
      setNotice(`已新建文件夹「${data.folder?.name ?? name}」。`)
    } catch (err) {
      setError(err?.status === 404
        ? '服务端还没有加载文件夹接口，请重启 DSH（不是刷新页面）后再试。'
        : String(err?.message || err))
    }
  }

  const deleteFolder = async (id) => {
    const target = folders.find((folder) => folder.id === id)
    if (!target) return
    if (!window.confirm(`删除文件夹「${target.name}」？里面的记录会退回「未分类」，记录本身不会删除。`)) return
    setError(''); setNotice('')
    try {
      const data = await api(`/folders/${encodeURIComponent(id)}`, { method: 'DELETE' })
      setFolders(data.folders ?? [])
      await refresh()
      setNotice(`已删除文件夹「${target.name}」。`)
    } catch (err) {
      setError(String(err?.message || err))
    }
  }

  const moveRecord = async (id, folder) => {
    setError(''); setNotice('')
    try {
      await api(`/interviews/${encodeURIComponent(id)}/folder`, { method: 'PUT', body: JSON.stringify({ folder }) })
      await refresh()
    } catch (err) {
      setError(String(err?.message || err))
    }
  }

  const importDone = async (interview) => {
    setImportOpen(false)
    setNotice(`已导入「${interview.title}」。`)
    epochRef.current += 1
    setCurrent(interview)
    setSummaryView(null)
    setTab('interview')
    await refresh()
  }

  let body
  if (summaryView) {
    body = h(SummaryView, {
      interview: summaryView.interview,
      tab: summaryView.tab,
      busy: summaryBusy, preview:summaryPreview?.id === summaryView.interview.id ? summaryPreview : null,
      onTab: (next) => setSummaryView((view) => (view ? { ...view, tab: next } : view)),
      onBack: closeSummary,
      onGenerate: generateSummary,
      onSave: saveSummary,
    })
  } else if (tab === 'about') {
    body = h(About)
  } else if (tab === 'settings') {
    body = config
      ? h(Settings, { config, onSave: saveConfig, busy, saved: Boolean(notice) })
      : h('div', { style: { color: T.muted, fontFamily: T.sans, fontSize: 13 } }, '正在读取配置…')
  } else if (tab === 'documents') {
    body = h(Documents, { onImport: setImportOpen, revision:docRevision,
      onTrash:item=>setRecycle({type:'documents',item}), onBin:()=>setRecycle({type:'documents'}) })
  } else if (tab === 'records') {
    body = h(Records, {
      onTrash:item=>setRecycle({type:'interviews',item}), onBin:()=>setRecycle({type:'interviews'}),
      interviews,
      folders,
      onOpen: openRecord,
      onExport: exportRecord,
      onEnd: setPendingEnd,
      onSummary: openSummary,
      onMove: moveRecord,
      onCreateFolder: createFolder,
      onDeleteFolder: deleteFolder,
    })
  } else {
    body = current
      ? h(Conversation, {
        key: current.id, interview: current, busy, running,
        preview:turnPreview?.id === current.id && turnPreview.epoch === epochRef.current ? turnPreview : null,
        onSaved: item => { setCurrent(prev => prev?.id === item.id ? item : prev); void refresh() },
        changeHost: host => guard(async () => {
          const epoch = epochRef.current
          const next = await api('/interviews/' + current.id + '/host', { method:'POST', body:JSON.stringify({host}) })
          if (epoch === epochRef.current) setCurrent(next)
        }),
        onAnswer: answer,
        onSimulate: simulate,
        onStop: () => { stopRef.current = true },
        onFinish: finish,
        onExport: exportRecord,
        onBack: leave,
        onSummary: openSummary,
      })
      : h(InterviewLanding, {
        busy, interviews,
        modelLabel: 'DSH 默认模型',
        respondents: config?.respondents ?? [],
        onStart: start,
      })
  }

  return h(Shell, {
    tab,
    wall: tab === 'interview' && !current && !summaryView,
    onTab: (next) => { setError(''); setNotice(''); setSummaryView(null); setTab(next) },
    status,
    version,
  },
    h(Toast, {
      error,
      notice,
      action: error ? { label: '刷新', onClick: () => { refresh() } } : undefined,
      onClose: () => { setError(''); setNotice('') },
    }),
    recycle && h(RecycleDialog, { ...recycle, onClose:()=>setRecycle(null), onChanged:async (type, row, deleted)=>{
      if (type === 'documents') setDocRevision(n=>n+1)
      else {
        if (deleted && currentRef.current?.id === row.id) {
          // 禁止正在返回的旧轮次把刚移入回收站的记录重新显示在访谈页。
          epochRef.current++
          stopRef.current = true
          currentRef.current = null
          setCurrent(null)
        }
        await refresh()
      }
      setNotice('「' + (row.name || row.title) + '」' + (deleted ? '已移入回收站。' : '已恢复。'))
    }}),
    h(ConfirmDialog, {
      open: Boolean(pendingEnd),
      title: '结束这场访谈？',
      body: pendingEnd ? `「${pendingEnd.title}」结束后不能再继续问答，已有记录仍可查看和导出。` : '',
      confirmLabel: '结束访谈',
      busy,
      onCancel: () => setPendingEnd(null),
      onConfirm: confirmEnd,
    }),
    importOpen
      ? h(ImportDialog, {
        document: importOpen, folders,
        onClose: () => setImportOpen(false),
        onDone: importDone,
      })
      : null,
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
  }, props => h(HarnessContext.Provider, {value:ctx}, h(WorkbenchPage, props))))

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: 'parable',
    order: 20,
    label: 'parable',
  }, ParableIcon))
}

return module.exports; } });
