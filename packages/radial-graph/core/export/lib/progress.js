/**
 * 导出进度浮层 —— 全屏、挂 `body`、`z-index` 高于导出弹窗（2500）。
 *
 * ───────────────────────────────────────────────────────────────
 * 为什么不用 `LoadingPlugin` / `<t-loading>`
 * ───────────────────────────────────────────────────────────────
 *
 * `LoadingPlugin` 返回的实例只有 `hide()`，**改不了文案**；而节点多时一次导出
 * 要几十秒，静态的一行字和「卡死」在用户眼里没区别。这里直接用原生 DOM。
 *
 * ───────────────────────────────────────────────────────────────
 * 长什么样（2026-11-18 对齐参考实现「批量导出」那张进度卡）
 * ───────────────────────────────────────────────────────────────
 *
 *     ┌─────────────────────────────────────────────┐
 *     │ 正在导出                                     │  标题
 *     │ 节点较多时可能需要较长时间，请保持页面打开          │  副标题
 *     │ 进度: 35%                      已完成: 3 / 8 │  百分比 + 计数
 *     │ ███████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │  4px 进度条
 *     │ 正在导出 3/8：前端开发工程师                  │  当前这一步（current-module）
 *     │                [ 取消导出 ]                  │
 *     └─────────────────────────────────────────────┘
 *
 * 进度条与图谱加载遮罩（graph-center 的 `GraphLoadOverlay.vue`）**同一身皮**：
 * 4px 圆角 2 的条 + `#0052d9` 实色；percent 缺省时同样来回走
 * （`translateX(-40%) → 233%`、1.1s 交替无限）。两边改一边就要改另一边。
 *
 *     beginExportProgress()            开（复位取消、挂「取消导出」）
 *     setExportProgress(文案, %, 计数)   改文案 / 进度条 / 已完成数
 *     endExportProgress()              关
 *
 * ⚠️ 导出期间主线程被栅格化 / 编码占着，Vue 的响应式更新要等下一次微任务 + 渲染，
 * 来不及；直接改 `textContent` / `style.width` 最稳，配合引擎每页 `await` 一帧，
 * 进度就能一页一页地走，取消按钮也点得动。
 *
 * ───────────────────────────────────────────────────────────────
 * 取消
 * ───────────────────────────────────────────────────────────────
 *
 *     requestExportCancel()   「取消」按钮 / 宿主自己调
 *     isExportCancelled()     长循环（PNG 逐页 / 批量逐节点）每轮查一次
 *
 * ⚠️ 取消标记是**模块级**的：宿主开导出时 `beginExportProgress` 会把它复位，
 *    所以不用每个调用方自己管生命周期。
 *
 * ⚠️ 业务方**可以不用它**（自己画遮罩），它只是把「导出期间至少要有个进度」这件事
 * 和导出放在同一个包里；文案由调用方传。
 */
let host = null;
let titleEl = null;
let subtitleEl = null;
let percentEl = null;
let countEl = null;
let bar = null;
let barAnimation = null;
let cancelButton = null;
/** 已显示过的最大百分比 —— 阶段标定不完美，进度条只进不退 */
let lastPercent = 0;
/** 调用方上报过的最大真实百分比 —— 平滑推进的保底，显示值永远不低于它 */
let realPercent = 0;
/** 平滑推进定时器（栅格化一个条带就要几秒，真实回调太稀，条子会像卡死） */
let creepTimer = null;
let cancelRequested = false;
/** 本次导出开始时刻 / 副标题原文 —— 用「已用 h:mm:ss」告诉用户还在跑 */
let startedAt = 0;
let subtitleBase = '';
/** 收尾补 100% 用的延时句柄 / 正在收尾的浮层节点 */
let closeTimer = null;
let closingNode = null;
/** 卡片根节点 —— 完成态要把「取消导出」按钮换成「导出完成」文案 */
let cardEl = null;
/** 本次导出被取消了吗 —— 长循环每轮查一次 */
let cancelled = false;
const DEFAULT_SUBTITLE = '节点较多时可能需要较长时间，请保持页面打开';
/** 正常结束后「导出完成」的停留时长 —— 给用户看清 100% 与完成文案 */
const DONE_HOLD_MS = 500;
/**
 * 平滑推进的上限：92–100 留给收尾（栅格化完成 / 下载）。
 * 每 250ms 按剩余量缓动（前期 ~0.4~0.5%/s，越接近 92 越慢），
 * 真实进度到达时直接顶上去、creep 继续从新高点爬。
 */
const CREEP_CEILING = 92;
function clampPercent(value) {
    return Math.max(0, Math.min(100, value));
}
/** 时长 → 时:分:秒（0:07 → 0:00:07；超过 1 小时照常进位） */
function formatDuration(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return `${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}
function tickCreep() {
    if (subtitleEl && startedAt && subtitleBase) {
        subtitleEl.textContent = `${subtitleBase} · 已用 ${formatDuration(Date.now() - startedAt)}`;
    }
    if (!bar)
        return;
    const remaining = CREEP_CEILING - lastPercent;
    if (remaining <= 0.05)
        return;
    lastPercent = Math.min(CREEP_CEILING, lastPercent + Math.max(0.04, remaining * 0.0013));
    bar.style.width = `${lastPercent}%`;
    if (percentEl && !cancelRequested)
        percentEl.textContent = `进度: ${Math.round(lastPercent)}%`;
}
function startCreep() {
    if (creepTimer || !host)
        return;
    creepTimer = setInterval(tickCreep, 250);
}
function stopCreep() {
    if (!creepTimer)
        return;
    clearInterval(creepTimer);
    creepTimer = null;
}
/** 不确定进度：与 GraphLoadOverlay 同一支来回走的动画 */
function startIndeterminate() {
    if (!bar)
        return;
    bar.style.width = '30%';
    if (barAnimation || typeof bar.animate !== 'function')
        return;
    barAnimation = bar.animate([{ transform: 'translateX(-40%)' }, { transform: 'translateX(233%)' }], { duration: 1100, easing: 'ease-in-out', iterations: Infinity, direction: 'alternate' });
}
function stopIndeterminate() {
    if (!barAnimation)
        return;
    barAnimation.cancel();
    barAnimation = null;
}
function paintPercent(percent) {
    if (percent === undefined) {
        startIndeterminate();
        if (percentEl)
            percentEl.textContent = '进度: …';
        return;
    }
    stopIndeterminate();
    realPercent = Math.max(realPercent, clampPercent(percent));
    lastPercent = Math.max(lastPercent, realPercent);
    if (bar)
        bar.style.width = `${lastPercent}%`;
    if (percentEl)
        percentEl.textContent = `进度: ${Math.round(lastPercent)}%`;
    startCreep();
}
export function beginExportProgress(text = '正在准备导出数据…', options = {}) {
    var _a, _b, _c, _d;
    /* 每次开导出都复位 —— 上一次取消不能让这一次刚进门就退出 */
    cancelled = false;
    /* 上一次收尾的 100% 动画还没播完就又开始导出：先把它收掉，避免两层浮层叠着 */
    if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
        if (closingNode && closingNode.parentNode)
            closingNode.remove();
        closingNode = null;
    }
    if (host) {
        /* 已经开着（嵌套 / 连续导出）：只换文案，不重建 DOM */
        if (titleEl)
            titleEl.textContent = (_a = options.title) !== null && _a !== void 0 ? _a : '正在导出';
        if (subtitleEl) {
            subtitleEl.textContent = (_b = options.subtitle) !== null && _b !== void 0 ? _b : DEFAULT_SUBTITLE;
            subtitleBase = subtitleEl.textContent;
        }
        return;
    }
    lastPercent = 0;
    realPercent = 0;
    cancelRequested = false;
    startedAt = Date.now();
    stopCreep();
    host = document.createElement('div');
    host.setAttribute('data-testid', 'export-progress');
    host.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:4000',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'background:rgba(255,255,255,0.86)',
        'backdrop-filter:blur(2px)',
        'cursor:progress',
    ].join(';');
    const card = document.createElement('div');
    cardEl = card;
    card.style.cssText = [
        'width:440px',
        'max-width:calc(100vw - 48px)',
        'padding:20px 24px',
        'box-sizing:border-box',
        'border-radius:12px',
        'background:var(--brand-surface, #fff)',
        'border:1px solid var(--brand-border, #e5e7eb)',
        'box-shadow:0 12px 24px rgb(49 65 91 / 20%)',
        'color:var(--brand-text, #1d2129)',
        'font-family:inherit',
    ].join(';');
    titleEl = document.createElement('div');
    titleEl.style.cssText = 'font-size:16px;font-weight:700;line-height:24px';
    titleEl.textContent = (_c = options.title) !== null && _c !== void 0 ? _c : '正在导出';
    subtitleEl = document.createElement('div');
    subtitleEl.style.cssText =
        'margin-top:4px;font-size:12px;line-height:18px;color:var(--brand-text-secondary, #4e5969)';
    subtitleEl.textContent = (_d = options.subtitle) !== null && _d !== void 0 ? _d : DEFAULT_SUBTITLE;
    subtitleBase = subtitleEl.textContent;
    /* 进度 / 已完成 那一行 */
    const info = document.createElement('div');
    info.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px';
    percentEl = document.createElement('div');
    percentEl.style.cssText =
        'font-size:14px;font-weight:600;line-height:20px;color:var(--brand-text, #1d2129)';
    percentEl.textContent = '进度: …';
    countEl = document.createElement('div');
    countEl.style.cssText =
        'font-size:13px;line-height:20px;color:var(--brand-text-secondary, #4e5969);white-space:nowrap';
    countEl.textContent = '';
    info.append(percentEl, countEl);
    /* 进度条 —— 与 GraphLoadOverlay 逐字一致（4px 实色条） */
    const track = document.createElement('div');
    track.style.cssText = [
        'height:4px',
        'margin-top:8px',
        'border-radius:2px',
        'background:#e7e7e7',
        'overflow:hidden',
    ].join(';');
    bar = document.createElement('div');
    bar.style.cssText = [
        'height:100%',
        'width:30%',
        'border-radius:2px',
        'background:#0052d9',
        'transition:width 0.2s ease',
    ].join(';');
    track.appendChild(bar);
    startIndeterminate();
    card.append(titleEl, subtitleEl, info, track);
    if (options.cancelable !== false) {
        cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.setAttribute('data-testid', 'export-cancel');
        cancelButton.textContent = '取消导出';
        cancelButton.style.cssText = [
            'display:block',
            'margin:16px auto 0',
            'height:32px',
            'padding:0 20px',
            'border:1px solid var(--brand-border, #dcdcdc)',
            'border-radius:6px',
            'background:var(--brand-surface, #fff)',
            'color:var(--brand-text, #1d2129)',
            'font-size:13px',
            'cursor:pointer',
            'font-family:inherit',
        ].join(';');
        cancelButton.addEventListener('click', requestExportCancel);
        card.appendChild(cancelButton);
    }
    host.appendChild(card);
    document.body.appendChild(host);
}
/**
 * 改文案 / 进度 / 已完成数。
 *
 * @param text    当前这一步的文案（逐节点 / 逐页）
 * @param percent 进度百分比；**缺省 = 不知道进度**（条停在 30%），给了 `count` 时按它算
 * @param count   已完成 / 总数 —— 显示成「已完成: x / y」
 */
export function setExportProgress(text, percent, count) {
    if (!host)
        return;
    if (countEl) {
        countEl.textContent = count ? `已完成: ${count.done} / ${count.total}` : '';
    }
    const resolved = percent === undefined && count
        ? count.total > 0
            ? (count.done / count.total) * 100
            : 0
        : percent;
    paintPercent(resolved);
}
/**
 * 请求取消 —— 长循环看到 `isExportCancelled()` 后自行收尾。
 * 可以重复调（重复点击只改文案）。
 */
export function requestExportCancel() {
    cancelled = true;
    /* 取消后条子别再自己往前爬，文案也交给「正在取消」 */
    cancelRequested = true;
    stopCreep();
    if (percentEl)
        percentEl.textContent = '进度: 正在取消';
    if (cancelButton) {
        cancelButton.disabled = true;
        cancelButton.textContent = '正在取消…';
        cancelButton.style.cursor = 'default';
        cancelButton.style.opacity = '0.6';
    }
}
export function isExportCancelled() {
    return cancelled;
}
export function endExportProgress() {
    stopIndeterminate();
    stopCreep();
    if (!host)
        return;
    const node = host;
    const elapsed = startedAt ? Date.now() - startedAt : 0;
    /* 正常结束：补到 100% 并显示「导出完成」，稍等再关；取消 / 失败直接关 */
    const celebrate = !cancelled;
    if (celebrate) {
        if (bar)
            bar.style.width = '100%';
        if (percentEl)
            percentEl.textContent = '进度: 100%';
        if (subtitleEl)
            subtitleEl.textContent = startedAt ? `导出完成 · 已用 ${formatDuration(elapsed)}` : '导出完成';
        /* 完成态：不再显示「取消导出」按钮，换成「导出完成」文案 */
        if (cancelButton) {
            cancelButton.remove();
            cancelButton = null;
        }
        if (cardEl) {
            const done = document.createElement('div');
            done.textContent = '导出完成';
            done.style.cssText = 'margin:16px auto 0;text-align:center;font-size:14px;font-weight:600;line-height:32px;color:#00a870';
            cardEl.appendChild(done);
        }
    }
    host = null;
    titleEl = null;
    subtitleEl = null;
    percentEl = null;
    countEl = null;
    bar = null;
    cancelButton = null;
    lastPercent = 0;
    realPercent = 0;
    cancelRequested = false;
    startedAt = 0;
    subtitleBase = '';
    cardEl = null;
    closingNode = node;
    closeTimer = setTimeout(() => {
        closeTimer = null;
        closingNode = null;
        if (node.parentNode)
            node.remove();
    }, celebrate ? DONE_HOLD_MS : 0);
}
