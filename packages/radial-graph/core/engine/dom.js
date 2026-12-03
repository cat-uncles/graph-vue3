/**
 * DOM 小工具。
 * 原脚本用 $ = document.querySelector；这里保持同名同义，并额外记录事件监听，
 * 让页面销毁时可以统一解绑（SPA 里离开页面后引擎不再持有窗口事件）。
 */
import { S } from './state';

/** document.querySelector 简写。 */
export function $(selector) {
  return document.querySelector(selector);
}

/** 注册事件并登记，便于 stopEngine 统一解绑。 */
export function on(target, type, fn, opts) {
  target.addEventListener(type, fn, opts);
  S.listeners.push({ target, type, fn, opts });
}

/** 解绑所有通过 on() 注册的事件。 */
export function offAll() {
  S.listeners.forEach(item => {
    item.target.removeEventListener(item.type, item.fn, item.opts);
  });
  S.listeners = [];
}
