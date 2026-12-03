/**
 * 三列动车：沿各自轨道运行的编组列车。
 *
 * 列车不是逐节独立精灵，而是一整张长纹理按 TRAIN_SEG 段切图后贴到弧线上，
 * 因此弯道处每段宽度恒定、不会拉伸变形。端点用 smoothstep 渐隐，与轨道淡出对齐。
 */
import { S, COLS, TRAIN_TEX_BY_COL, TRAIN_SEG, CAR_LEN, CAR_TEX_SCALE, TRAIN_S } from './state';
import { $ } from './dom';
import { endPose } from './geometry';

/** 初始化每列动车的运行配置（位置 / 方向 / 速度 / 配色）。 */
export function buildTrains() {
  S.TRAINS.length = 0;
  S.TRAIN_CFG.forEach(cfg => S.TRAINS.push({ ...cfg }));
  const trainCount = $('#trainCount');
  if (trainCount) trainCount.textContent = S.TRAINS.length;
}

/** 推进动车位置：支持来回 / 从上而下 / 从下而上 / 随内容方向。 */
export function moveTrains(dt, running) {
  const cs = S.CTRL.colTrainScale || 1;
  for (const t of S.TRAINS) {
    const g = S.railGeom[t.ci];
    if (!g) continue;
    const arcRate = a => Math.hypot(g.Rx * Math.sin(a), g.Ry * Math.cos(a)) || 1;
    const rate = arcRate(t.t);
    const half = ((CAR_LEN * S.K * TRAIN_S * cs) / rate) / 2;
    // 端点外溢量按弧段比例：bend→0 时 a1-a0 极小，固定 0.04 会让动车跑到画板外
    const over = half + (g.a1 - g.a0) * 0.05;
    const lo = g.a0 - over;
    const hi = g.a1 + over;
    // 角速度按 R 缩放：bend 很小时 R 极大，不缩放会一帧跨完整条近直线轨道
    const speedScale = g.refR ? g.refR / rate : 1;
    // 初始位置 / 切换圆弧度后可能落在轨道范围外：先夹回
    // （topdown 分支只处理上界，缺了这步 bend=0 时动车会一直停在画板外）
    if (t.t > hi) t.t = lo;
    else if (t.t < lo) t.t = hi;
    if (running && S.CTRL.trainSpeed > 0) {
      const m = S.CTRL.trainMode;
      if (m === 'follow') {
        // 跟随对应列内容的移动方向：内容 dir=+1(off增,节点上移) → 动车 t 增大方向 = +1
        const cd = (COLS[t.ci] && COLS[t.ci].dir) || 1;
        t.t += cd * t.v * S.CTRL.trainSpeed * (dt / 1000) * speedScale;
        if (t.t > hi) t.t = lo;
        else if (t.t < lo) t.t = hi; // follow 用循环,不折返
      } else if (m === 'bounce') {
        t.t += t.dir * t.v * S.CTRL.trainSpeed * (dt / 1000) * speedScale;
        if (t.t > hi) {
          t.t = hi;
          t.dir = -1;
        } else if (t.t < lo) {
          t.t = lo;
          t.dir = 1;
        }
      } else if (m === 'topdown') {
        // 从上而下: a0→a1 (t 增大), 越过 a1 后回到 a0 重新跑
        t.dir = 1;
        t.t += t.v * S.CTRL.trainSpeed * (dt / 1000) * speedScale;
        if (t.t > hi) t.t = lo;
      } else {
        // 从下而上: a1→a0 (t 减小), 越过 a0 后回到 a1 重新跑
        t.dir = -1;
        t.t -= t.v * S.CTRL.trainSpeed * (dt / 1000) * speedScale;
        if (t.t < lo) t.t = hi;
      }
    }
    t._alpha = 1; // 渐隐由 drawTrains 逐段按轨道端点处理
    t._rail = g;
  }
}

export function drawTrains() {
  // 三列动车隐藏时：可把动车静止停在轨道上端 / 中段 / 下端（不开动）；none = 完全不显示。
  // 注意「显示」时 park 只是占位 'none'，不能因此提前 return（否则显示不出动车）。
  const visible = !!S.CTRL.colTrainsVisible;
  const park = visible ? 'none' : (S.CTRL.trainPark || 'none');
  if (!visible && park === 'none') return;
  const ctx = S.ctx;
  const cs = S.CTRL.colTrainScale || 1;
  const dhRef = 36 * CAR_TEX_SCALE * S.K * TRAIN_S;
  const dw = ((CAR_LEN * S.K * TRAIN_S) / TRAIN_SEG) * 1.46 * cs;
  const dh = dhRef * cs;
  /* 车轮最低点在纹理 y=34.6（轮心 31.9 + 半径 2.7）。若始终按纹理居中绘制，车轮底到
     车身中心的距离会随缩放变大 → 放大后离开钢轨。这里把绘制原点按同一比例回移
     （cs=1 时等价于 -dh/2），使车轮底保持在与单轨一致的径向位置。 */
  const wheelFrac = 34.6 / 36;
  const wheelRef = (wheelFrac - 0.5) * dhRef;
  const drawY = wheelRef - wheelFrac * dh;
  S.TRAINS.forEach(t => {
    if (S.hiddenCols.has(t.ci)) return; // 图例隐藏的列不画动车
    const tex = S.TEX[TRAIN_TEX_BY_COL[t.ci % TRAIN_TEX_BY_COL.length] || 'trainFull'];
    if (!tex) return;
    const imgW = tex.canvas.width;
    const imgH = tex.canvas.height;
    const srcSeg = imgW / TRAIN_SEG;
    const g = t._rail;
    if (!g) return;
    // 停放位置按弧长比例取：上端 / 中段 / 下端，留出端点渐隐区（15%）不压边
    const span = g.a1 - g.a0;
    const tt = visible ? t.t
      : park === 'top' ? g.a0 + span * 0.22
        : park === 'bottom' ? g.a1 - span * 0.22
          : park === 'mid' ? (g.a0 + g.a1) / 2
            : t.t;
    const rate = Math.hypot(g.Rx * Math.sin(tt), g.Ry * Math.cos(tt)) || 1;
    const totalTh = (CAR_LEN * S.K * TRAIN_S * cs) / rate;
    /* 与轨道完全一致的端点淡出蒙版：FADE 取弧段的 15%（轨道 FADE=.15），
       用 smoothstep 让每段透明度从端点 0 平滑升到 1。真圆几何下 rate 恒定、
       每段 dw 恒定、纹理切片 1:1，仅改 alpha 不改形状 → 淡出绝不变形。 */
    const FADE = (g.a1 - g.a0) * 0.15;
    for (let i = 0; i < TRAIN_SEG; i++) {
      const a = tt + ((i + 0.5) / TRAIN_SEG - 0.5) * totalTh;
      if (a < g.a0 || a > g.a1) continue; // 端点之外不画
      const m = Math.min(a - g.a0, g.a1 - a) / FADE; // 距最近端点的归一化距离
      const segA = m >= 1 ? 1 : m <= 0 ? 0 : m * m * (3 - 2 * m); // smoothstep 淡色蒙版
      if (segA <= 0.01) continue;
      const p = endPose(g, a);
      ctx.globalAlpha = segA;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang);
      ctx.drawImage(tex.canvas, i * srcSeg, 0, srcSeg, imgH, -dw / 2, drawY, dw, dh);
      ctx.restore();
    }
  });
  ctx.globalAlpha = 1;
}
