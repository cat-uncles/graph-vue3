/**
 * 换肤 / 主题入口。
 *
 * 皮肤分域维护，**改样式只动 theme/ 下的文件**：
 *   - nodeSkins.js  节点卡片（配色 + 内容 UI 布局 + 形状 / 背景图覆盖）
 *   - pillSkins.js  节点悬停「胶囊操作栏」
 *   - headSkins.js  列头（配色 + 关键尺寸）
 *   - coreSkins.js  圆心区域（镂空 / 环形轨道 / 校徽尺寸 / 校名文案框）
 *   - trackSkins.js 三列轨道（道砟 / 枕木 / 钢轨）
 *   - trainSkins.js 动车（三列 + 圆心四套车型配色）
 *   - palettes.js   每列颜色 + 连线颜色（本文件再允许 props 覆盖）
 *
 * 页面通过 props 选择皮肤 / 覆盖颜色，引擎启动或 setTheme 时调用 resolveTheme()：
 *   nodeSkin / headSkin / coreSkin / trackSkin / trainSkin : 皮肤名
 *     nodeSkin: glass | light | dark | ticket | stack | tab | fold | organic（后 5 种为异型轮廓）
 *   columnColors: 每列颜色数组（'#rrggbb' 或 { dot, edge }，按列循环）
 *   wireColors:   { direct, base, core } 连线颜色覆盖
 * 所有未知 / 缺省值都退回 light，参数非法不会抛错。
 */
import { COLUMN_PALETTES, WIRE_COLORS, normalizeColor } from './palettes';
import {
  NODE_SKINS, resolveNodeStyle, nodeSkinShape, nodeShapeInsets, nodeEdgeX, nodeShapeContains,
  nodeShapeMetrics, nodeShapeGeom, nodeShapeDecor, nodeShapePathD, nodeDecorPathD, isIrregularShape
} from './nodeSkins';
import { PILL_SKINS } from './pillSkins';
import { HEAD_SKINS, resolveHeadStyle } from './headSkins';
import { CORE_SKINS } from './coreSkins';
import { TRACK_SKINS } from './trackSkins';
import { TRAIN_SKINS } from './trainSkins';

export const THEME_NAMES = {
  node: Object.keys(NODE_SKINS),
  head: Object.keys(HEAD_SKINS),
  core: Object.keys(CORE_SKINS),
  track: Object.keys(TRACK_SKINS),
  train: Object.keys(TRAIN_SKINS),
  pill: Object.keys(PILL_SKINS)
};

function pick(map, name) {
  return (name && map[name]) || map.light;
}

/** 把 props.columnColors（可单色可对象）规整成 [{dot, edge}]，按列循环。 */
function resolveColumns(list, base) {
  if (!Array.isArray(list) || !list.length) return base.slice();
  return list.map((x, i) => {
    const b = base[i % base.length];
    if (x && typeof x === 'object') {
      return { dot: normalizeColor(x.dot, b.dot), edge: normalizeColor(x.edge, b.edge) };
    }
    return { dot: normalizeColor(x, b.dot), edge: b.edge };
  });
}

/** 解析出一份完整主题；`conf` 允许为 null / 部分字段。 */
export function resolveTheme(conf) {
  const c = conf || {};
  const paletteName = c.palette === 'dark' ? 'dark' : 'light';
  const baseCols = COLUMN_PALETTES[paletteName];
  const wc = c.wireColors || {};
  const wireBase = WIRE_COLORS[paletteName];
  return {
    names: {
      node: NODE_SKINS[c.nodeSkin] ? c.nodeSkin : 'light',
      head: HEAD_SKINS[c.headSkin] ? c.headSkin : 'light',
      core: CORE_SKINS[c.coreSkin] ? c.coreSkin : 'light',
      track: TRACK_SKINS[c.trackSkin] ? c.trackSkin : 'light',
      train: TRAIN_SKINS[c.trainSkin] ? c.trainSkin : 'light'
    },
    node: pick(NODE_SKINS, c.nodeSkin),
    head: pick(HEAD_SKINS, c.headSkin),
    core: pick(CORE_SKINS, c.coreSkin),
    track: pick(TRACK_SKINS, c.trackSkin),
    train: pick(TRAIN_SKINS, c.trainSkin),
    pill: pick(PILL_SKINS, c.pillSkin || c.nodeSkin),
    columns: resolveColumns(c.columnColors, baseCols),
    wire: {
      direct: normalizeColor(wc.direct, wireBase.direct),
      base: normalizeColor(wc.base, wireBase.base),
      core: normalizeColor(wc.core, wireBase.core)
    }
  };
}

export {
  resolveNodeStyle, resolveHeadStyle, nodeSkinShape, nodeShapeInsets, nodeEdgeX, nodeShapeContains,
  nodeShapeMetrics, nodeShapeGeom, nodeShapeDecor, nodeShapePathD, nodeDecorPathD, isIrregularShape
};

/** 取某列配色（按列循环）。 */
export function columnAt(theme, ci) {
  const cols = (theme && theme.columns) || COLUMN_PALETTES.light;
  return cols[((ci % cols.length) + cols.length) % cols.length];
}
