/**
 * 让出主线程：用 MessageChannel 而不是 setTimeout(0)。
 *
 * 嵌套的 setTimeout 会被 Chrome 按 4ms 最小间隔节流；分帧构建 10 万 / 100 万节点时
 * 有几千次「让出」（节点每 2000 个一次），每次都白等 4ms，累计多出好几秒。
 * MessageChannel 的任务没有这个下限，逐块构建的墙钟时间基本只剩实际计算。
 */
let channel = null;
let queue = [];

function ensureChannel() {
  if (channel || typeof MessageChannel === 'undefined') return channel;
  channel = new MessageChannel();
  channel.port1.onmessage = () => {
    const cbs = queue;
    queue = [];
    for (let i = 0; i < cbs.length; i++) cbs[i]();
  };
  return channel;
}

/** @returns {Promise<void>} 下一个宏任务继续 */
export function yieldMain() {
  if (!ensureChannel()) {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
  return new Promise((resolve) => {
    queue.push(resolve);
    channel.port2.postMessage(0);
  });
}
