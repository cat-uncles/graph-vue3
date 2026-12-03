/**
 * 圆心区域：校徽、名称标签、环绕轨道与圆心动车。
 *
 * 轨道沿用三列弧线的「侧视单轨」画法：道砟 + 枕木 + 工字钢轨，
 * 默认银白色，选中圆心节点后高亮为发光蓝。
 */
import { S, COLS, CAR_LEN, CAR_TEX_SCALE, TRAIN_SEG, TRAIN_S } from './state';
import { col, circ, roundRectPath } from './theme';
import {
  coreTitleBox, hubXFrac, coreCenterY, coreUnit,
  coreEmblemRadius, coreTrackRadius, coreRailRadius
} from './geometry';
import { DISPLAY_TEXTS } from '../config/displayTexts';

/* 自定义圆心徽标（coreLogo）：按 src 缓存一张，避免逐帧 new Image。默认不画徽标。 */
let CUSTOM_LOGO = null;

/** 当前圆心徽标图片：空 / null = 不画，其他 = 自定义图片 */
function coreEmblemImage() {
  const src = S.CORE ? S.CORE.logoSrc : '';
  if (!src) return null;
  if (!CUSTOM_LOGO || CUSTOM_LOGO.__src !== src) {
    CUSTOM_LOGO = new Image();
    CUSTOM_LOGO.__src = src;
    CUSTOM_LOGO.src = src;
  }
  return CUSTOM_LOGO;
}

/** 轨道辅助层：原辅助圈/放射线已按需求移除，这里只同步圆心精灵位置。 */
export function drawOrbit() {
  const cx = S.BR.left + hubXFrac() * S.BR.width;
  const cy = coreCenterY();
  /* 每列完整圆弧辅助圈已按需求清除（原贯穿空白处的淡蓝大弧） */
  /* 放射斜线已按需求清除（原穿过所有节点卡片） */
  // 圆心精灵固定是最后一个：只找它，避免 10w 节点时每帧扫全表
  for (let i = S.nodeSprites.length - 1; i >= 0; i -= 1) {
    const ns = S.nodeSprites[i];
    if (!ns.core) continue;
    ns.fx = cx;
    ns.fy = cy;
    // 圆心锚点参与命中 / 连线；「仅节点」模式下改由校名文案框充当该节点，
    // 「隐藏」模式整块不占位（精灵显隐由 frameNodes 收口）
    ns.sp.visible = (S.CTRL.coreDisplay || 'both') !== 'none';
    break;
  }
}

/**
 * 圆心区域的组成：
 *   circle = 环形轨道 + 圆心动车 + 校徽
 *   title  = 圆下方的校名文案框
 * 由设置「圆心区域」决定：both（默认）/ circle（仅圆）/ title（仅文案）/ none（隐藏，
 * 整块不占位，列铺满画板）。
 */
function coreParts() {
  const mode = S.CTRL.coreDisplay || 'both';
  return {
    circle: mode !== 'title' && mode !== 'none',
    title: mode !== 'circle' && mode !== 'none'
  };
}

/**
 * 圆心图层入口，绘制顺序固定：
 *   轨道（含道砟 / 枕木 / 钢轨） → 圆心动车 → 校徽 → 校名文案。
 * 校徽只画在轨道内侧（coreEmblemRadius 已按 inner track + 安全间距反解 coreRingScale），
 * 连线端口由 nodes.js 的 drawPorts 在以上全部图层之后再画，且落在轨道外（corePortRadius）。
 */
export function drawCoreFx(dt, running) {
  const parts = coreParts();
  const cx = S.BR.left + hubXFrac() * S.BR.width;
  const cy = coreCenterY();
  if (parts.circle) {
    if (running && S.CTRL.coreSpeed > 0) {
      // 圆心动车独立方向控制：down=正向 | up=反向 | follow=跟随三列动车方向
      let cdir = 1;
      if (S.CTRL.coreMode === 'up') cdir = -1;
      else if (S.CTRL.coreMode === 'follow') {
        if (S.CTRL.trainMode === 'bottomup') cdir = -1;
        else if (S.CTRL.trainMode === 'follow') cdir = COLS[0] && COLS[0].dir ? COLS[0].dir : 1;
      }
      S.coreTrainAng = (S.coreTrainAng + cdir * dt * 0.0003 * S.CTRL.coreSpeed + Math.PI * 4) % (Math.PI * 2);
    }
    drawCoreTrack(cx, cy);
    drawCoreTrain(cx, cy);
    drawCoreEmblem(cx, cy);
  }
  if (parts.title) {
    const coreHot = !!(S.selectedKey && S.selectedKey.indexOf('core') === 0);
    drawCoreTitle(cx, cy, coreHot, parts.circle);
  }
}

/** 圆心：圆心徽标 + 内侧单向铁路轨道（默认与弧线同色，点击才高亮）。 */
function drawCoreTrack(cx, cy) {
  const ctx = S.ctx;
  const PI2 = Math.PI * 2;
  // 轨道宽度以**三列轨道**为标准：同一把尺子（S.K * TRAIN_S），默认 2.0x 时
  // 道砟 / 枕木 / 钢轨粗细与三列完全一致（coreUnit 的 1.15K 只用于校徽 / 环半径 / 动车）
  const u = S.K * TRAIN_S;
  const W = S.CTRL.coreTrackWidth || 1;
  const mode = S.CTRL.coreTrackMode || 'single';
  const noTrack = mode === 'none'; // 无：只保留中心镂空底色，不画轨道
  const lineTrack = mode === 'line'; // 单线：一条纯色圆环线
  const doubleTrack = mode === 'double';
  const pureTrack = mode === 'pure';
  const RAIL = coreRailRadius(); // 钢轨半径 ≈ 车轮底
  // 点击核心后才高亮的轨道
  const trackHot = !!(S.selectedKey && S.selectedKey.indexOf('core') === 0);
  const band = (r, w, color, alpha) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, PI2);
    ctx.lineWidth = w;
    ctx.strokeStyle = col(color, alpha);
    ctx.stroke();
  };

  const CS = S.THEME.core; // 圆心皮肤（theme/coreSkins.js）
  const TS = S.THEME.track; // 道砟 / 枕木沿用轨道皮肤
  // 0) 中心镂空底色；宽度滑到最大时保证半径仍为正
  const holeR = Math.max(1, RAIL - 17 * u * W);
  const g = ctx.createRadialGradient(cx, cy, holeR * 0.1, cx, cy, holeR);
  g.addColorStop(0, CS.hole[0]);
  g.addColorStop(0.8, CS.hole[1]);
  g.addColorStop(1, CS.hole[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, holeR, 0, PI2);
  ctx.fill();

  // 钢轨画法：默认银白工字截面，选中核心后高亮发光蓝
  const drawRail = (rail) => {
    if (trackHot) {
      ctx.save();
      ctx.shadowColor = 'rgba(75,129,255,.9)';
      ctx.shadowBlur = 9 * u * W;
      band(rail, 5.2 * u * W, CS.ring.hotA, 1);
      band(rail, 3.2 * u * W, CS.ring.hotB, 1);
      band(rail, 1.6 * u * W, CS.ring.hotHi, 1);
      ctx.restore();
    } else {
      band(rail, 4 * u * W, CS.ring.dark, 0.9);
      band(rail, 2.4 * u * W, CS.ring.steel, 1);
      band(rail + 0.3 * u * W, 1.3 * u * W, CS.ring.hi, 1);
    }
  };

  // 无轨道：中心镂空底色已画好（校徽底），其余全部跳过
  if (noTrack) return;

  // 2) 单线：真·一条纯色圆环线（无描边/高光分层），宽度跟随「宽度」滑杆
  if (lineTrack) {
    band(RAIL, Math.max(1, 2.2 * u * W), CS.ring.line, 0.9);
    return;
  }

  // 3) 纯线：只画一圈贴合动车的环形轨道线（不铺道砟、不画枕木）
  if (pureTrack) {
    drawRail(RAIL);
    return;
  }

  // 3) 道砟：单轨在钢轨内侧；双轨按「两根钢轨 + 两侧枕木」的跨度加宽，厚度比例不变
  const bedCenter = RAIL - 5 * u * W;
  const bedW = doubleTrack ? 13.7 * u * W : 8 * u * W;
  band(bedCenter, bedW, TS.bed[0], TS.bedAlpha[0]);
  band(bedCenter, bedW * 0.75, TS.bed[1], TS.bedAlpha[1]);
  band(bedCenter, bedW * 0.44, TS.bed[2], TS.bedAlpha[2]);
  let seed = 91;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  for (let i = 0; i < 420; i++) {
    const t = rnd() * PI2;
    const rr = bedCenter + (rnd() - 0.5) * bedW * 1.2;
    const pr = (0.4 + rnd() * 0.7) * u * W;
    circ(ctx, cx + Math.cos(t) * rr, cy + Math.sin(t) * rr, pr, rnd() > 0.55 ? TS.gravel[0] : TS.gravel[1], 0.5);
  }

  // 4) 枕木：双轨横跨两根钢轨，内外两端各伸出约 1/4~1/3 轨距（露木色「耳朵」）；
  //    单轨也要是**横贯道砟的长条**：从道砟内缘再外伸 30% 轨距起，到钢轨中心止，
  //    粗细与双轨一致；外端被钢轨盖住，外侧不露头。枕木沿径向绘制 = 垂直轨道切线，按角度等分。
  const gauge = 8 * u * W; // 两根钢轨中心距（写实双轨）
  const ear = gauge * 0.3; // 两端外伸：轨距的 30%
  const railHalf = 2 * u * W; // 单根钢轨半宽（轨身 4uW）
  const outerRailCenter = doubleTrack ? RAIL - 1 * u * W : RAIL;
  const innerRailCenter = doubleTrack ? RAIL - 9 * u * W : RAIL;
  const a1 = doubleTrack ? outerRailCenter + railHalf + ear : RAIL; // 外侧端（半径大）
  const a2 = doubleTrack ? innerRailCenter - railHalf - ear : bedCenter - bedW / 2 - ear; // 内侧端（半径小）
  const NT = Math.max(24, Math.round((PI2 * RAIL) / (13 * u)));
  for (let i = 0; i < NT; i++) {
    const t = (i / NT) * PI2;
    const cs = Math.cos(t);
    const sn = Math.sin(t);
    ctx.beginPath();
    ctx.moveTo(cx + cs * a1, cy + sn * a1);
    ctx.lineTo(cx + cs * a2, cy + sn * a2);
    ctx.lineWidth = 3 * u * W;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = col(TS.sleeper[0], 0.7);
    ctx.stroke();
    // 木色主体略短于深色描边，两端留住深色边，形成写实枕木端面
    ctx.beginPath();
    ctx.moveTo(cx + cs * (a1 - 0.9 * u * W), cy + sn * (a1 - 0.9 * u * W));
    ctx.lineTo(cx + cs * (a2 + 0.9 * u * W), cy + sn * (a2 + 0.9 * u * W));
    ctx.lineWidth = 2.2 * u * W;
    ctx.strokeStyle = col(TS.sleeper[1], 0.9);
    ctx.stroke();
  }

  // 5) 钢轨：双轨两根居中、间距 8 个单位（轨身宽 4，中间留出可见空隙），轨外侧各留 2 个单位枕木；
  //    外侧轨贴近原单轨位置，圆心动车视觉位置不变
  const rails = doubleTrack ? [RAIL - 1 * u * W, RAIL - 9 * u * W] : [RAIL];
  rails.forEach(drawRail);
}

/** 圆心徽标：仅在 coreLogo 传了图片时绘制（默认不画）。 */
function drawCoreEmblem(cx, cy) {
  const img = coreEmblemImage();
  if (!img || !img.complete || !img.naturalWidth) return;
  const ctx = S.ctx;
  // 校徽半径由 coreEmblemRadius 统一给出；coreRingScale 已保证它落在轨道内侧 + 安全间距
  const size = coreEmblemRadius() * 2;
  ctx.save();
  ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
  ctx.restore();
}

/** 文案：整个圆的下方，框框包住，静态显示；仅文案模式（below=false）时居中到圆心。 */
function drawCoreTitle(cx, cy, hot, below = true) {
  const ctx = S.ctx;
  const R = coreTrackRadius();
  // 尺寸与 nodes.js 的连线端口 / 命中共用 coreTitleBox()
  const { w: boxW, h: boxH, CS, fontPx } = coreTitleBox();
  const T = S.THEME.core.title;
  const bx = cx - boxW / 2;
  const by = below ? cy + R + 13 * CS : cy - boxH / 2;
  ctx.save();
  if (hot) {
    ctx.shadowColor = 'rgba(75,129,255,.55)';
    ctx.shadowBlur = 8 * CS;
  }
  roundRectPath(ctx, bx, by, boxW, boxH, boxH / 2);
  ctx.fillStyle = T.bg;
  ctx.fill();
  // 默认浅蓝边/浅蓝字；点击核心后高亮成深蓝发光（配色来自 theme/coreSkins.js）
  ctx.strokeStyle = hot ? T.hotBorder : T.border;
  ctx.lineWidth = (hot ? 2 : 1.3) * CS;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.font = `700 ${fontPx}px "Microsoft YaHei","PingFang SC",sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = hot ? T.hotText : T.text;
  ctx.fillText((S.CORE && S.CORE.title) || DISPLAY_TEXTS.schoolName, cx, by + boxH / 2 + 0.5 * CS);
  ctx.restore();
}

/** 圆心动车：沿圆环逐段切图，始终保持贴轨。 */
export function drawCoreTrain(cx, cy) {
  // 圆心动车隐藏时：可静止停在圆环 上 / 下 / 左 / 右；none = 完全不显示。
  // 注意「显示」时 park 只是占位 'none'，不能因此提前 return（否则显示不出动车）。
  const visible = !!S.CTRL.coreTrainVisible;
  const park = visible ? 'none' : (S.CTRL.coreTrainPark || 'none');
  if (!visible && park === 'none') return;
  const tex = S.TEX.trainWhite;
  if (!tex) return;
  const ctx = S.ctx;
  const u = coreUnit();
  const R0 = coreTrackRadius();
  const scale = 0.52 * (S.CTRL.coreTrainScale || 1); // 默认 0.52（<0.6 避免弯曲过大），可被设置面板缩放
  const dh = 36 * CAR_TEX_SCALE * u * scale;
  // 车轮底在纹理 y=34.6（轮心 31.9 + 半径 2.7），相对车身中心偏移 (34.6/36-0.5)*dh；
  // 圆心处局部 +y 指向圆心，故把该偏移钉在钢轨半径上，缩放时车底始终贴轨
  const wheelFrac = 34.6 / 36;
  const R = R0 - 7.8 * u + (wheelFrac - 0.5) * dh;
  const imgW = tex.canvas.width;
  const imgH = tex.canvas.height;
  const srcSeg = imgW / TRAIN_SEG;
  const dw = ((CAR_LEN * (S.K * 1.15)) / TRAIN_SEG) * 1.46 * scale;
  const totalTh = (CAR_LEN * (S.K * 1.15) * 1.46 * scale) / R;
  const N = TRAIN_SEG;
  // 停放角度：上 -90° / 下 +90° / 左 180° / 右 0°；显示状态用运行角度
  const baseAng = visible ? S.coreTrainAng
    : park === 'top' ? -Math.PI / 2
      : park === 'bottom' ? Math.PI / 2
        : park === 'left' ? Math.PI
          : park === 'right' ? 0
            : S.coreTrainAng;
  for (let i = 0; i < N; i++) {
    const a = baseAng + ((i + 0.5) / N - 0.5) * totalTh;
    ctx.save();
    ctx.translate(cx + R * Math.cos(a), cy + R * Math.sin(a));
    ctx.rotate(a + Math.PI / 2);
    ctx.drawImage(tex.canvas, i * srcSeg, 0, srcSeg, imgH, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  }
}
