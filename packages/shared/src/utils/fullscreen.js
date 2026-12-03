/**
 * 全屏状态判断与监听（页面顶部 / 舞台按钮共用）。
 *
 * Fullscreen API 之外的「F11 浏览器全屏」不会给 document.fullscreenElement，
 * 只能用视口是否铺满屏幕做近似判断；两种都算「全屏中」，保证按钮文案/图标同步。
 */

const FULLSCREEN_EVENTS = ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'];

/** 是否处于 Fullscreen API 全屏（不含 F11） */
export function isApiFullscreen() {
  return !!(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement
  );
}

/**
 * 是否全屏中：只认 Fullscreen API。
 * 不再用「视口 >= 屏幕」推断 F11 —— 浏览器缩放（如 80%）会让 innerWidth 变大，
 * 被误判成全屏（按钮显示「退出全屏」但实际没进全屏）。
 */
export function isFullscreenActive() {
  return isApiFullscreen();
}

/** 对指定元素切换全屏（浏览器不支持时静默忽略）。 */
export function toggleElementFullscreen(el) {
  const target = el || document.documentElement;
  const doc = document;
  const current = doc.fullscreenElement || doc.webkitFullscreenElement;
  if (!current) {
    const req = target.requestFullscreen || target.webkitRequestFullscreen;
    if (req) {
      const p = req.call(target);
      if (p && p.catch) p.catch(() => {});
    }
    return;
  }
  const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
  if (exit) {
    const p = exit.call(doc);
    if (p && p.catch) p.catch(() => {});
  }
}

/** 页面全屏（整页）：/bigScreen 顶部按钮使用。 */
export function togglePageFullscreen() {
  toggleElementFullscreen(document.documentElement);
}

/**
 * 监听全屏变化：Fullscreen API 的事件 + resize（覆盖 F11）。
 * @param {Function} handler 变化时回调
 * @returns {Function} 解绑函数
 */
export function onFullscreenChange(handler) {
  FULLSCREEN_EVENTS.forEach((name) => document.addEventListener(name, handler));
  window.addEventListener('resize', handler);
  return () => {
    FULLSCREEN_EVENTS.forEach((name) => document.removeEventListener(name, handler));
    window.removeEventListener('resize', handler);
  };
}
