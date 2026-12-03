/**
 * 节点卡片右侧图标（每个节点都有）。
 *
 * 图源是 `素材/图标` 里的 6 个蓝色玻璃 3D 图标，已裁掉透明边、缩到 256px 放在
 * `public/bigscreen/node-thumbs/`。按**列**分组，同列节点按序号轮换（避免整列一模一样）。
 * 节点可以用 `item.skin.thumb`（图片 URL）单独换图，或 `item.skin.thumb: false` 关掉。
 */
import { publicAsset } from '@graph/shared/utils/publicAsset';

const BASE = publicAsset('bigscreen/node-thumbs/');

/* 下标 = 列序号 % 3：三种卡片缩略图轮换 */
export const NODE_THUMB_SETS = [
  ['icon-2.png', 'icon-6.png'], // 仪表盘 / 浏览器文档
  ['icon-5.png', 'icon-3.png'], // 立方体 / 火箭
  ['icon-4.png', 'icon-1.png']  // 代码窗口 / 耳机
];

/** 某列某节点的图标 URL（按列循环 + 列内轮换）。 */
export function nodeThumbUrl(ci, ii) {
  const sets = NODE_THUMB_SETS;
  if (!sets.length) return '';
  const set = sets[((ci % sets.length) + sets.length) % sets.length];
  if (!set || !set.length) return '';
  return BASE + set[((ii % set.length) + set.length) % set.length];
}
