/**
 * 极简 toast（替代原项目的 tdesign MessagePlugin，去掉第三方 UI 依赖）。
 *
 * 只做「右上角浮层 + 自动消失」，样式内联，不引 CSS；无 DOM（SSR/Node）时退回 console。
 * 宿主如果需要自己的提示组件，可在应用层监听组件事件后自行提示，不必用这里。
 */
let host = null;

function ensureHost() {
  if (host && host.parentNode) return host;
  if (typeof document === 'undefined' || !document.body) return null;
  host = document.createElement('div');
  host.setAttribute('data-rg-toast', '');
  host.style.cssText = [
    'position:fixed',
    'top:18px',
    'right:18px',
    'z-index:5000',
    'display:flex',
    'flex-direction:column',
    'gap:8px',
    'pointer-events:none'
  ].join(';');
  document.body.appendChild(host);
  return host;
}

function show(type, message, duration) {
  const text = String(message == null ? '' : message);
  if (typeof console !== 'undefined' && (typeof document === 'undefined' || !document.body)) {
    console.log('[radialGraph:' + type + ']', text);
    return;
  }
  const wrap = ensureHost();
  if (!wrap) return;
  const el = document.createElement('div');
  const palette = {
    success: ['#e8f8ee', '#1f9d55'],
    error: ['#fdecef', '#d6455d'],
    info: ['#eaf2ff', '#2f6fe4']
  }[type] || ['#eaf2ff', '#2f6fe4'];
  el.style.cssText = [
    'max-width:360px',
    'padding:9px 14px',
    'border-radius:8px',
    'font:13px/1.5 "Microsoft YaHei","PingFang SC",sans-serif',
    'box-shadow:0 8px 24px rgba(20,40,80,.16)',
    'background:' + palette[0],
    'color:' + palette[1],
    'opacity:0',
    'transform:translateY(-6px)',
    'transition:opacity .18s ease,transform .18s ease'
  ].join(';');
  el.textContent = text;
  wrap.appendChild(el);
  requestAnimationFrame(() => {
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
  });
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-6px)';
    setTimeout(() => el.remove(), 200);
  }, duration == null ? 2400 : duration);
}

export const toast = {
  success: (message, duration) => show('success', message, duration),
  error: (message, duration) => show('error', message, duration),
  info: (message, duration) => show('info', message, duration)
};
