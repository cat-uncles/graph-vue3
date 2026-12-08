/**
 * 异形节点皮肤演示数据：默认 500 个节点（6 列），每列一套异型皮肤。
 *
 * 与 makeSampleCols 同契约（{ columns, nodes, links, counts }），只是把每个节点都带上
 * `item.skin` 覆盖（形状 / 配色 / 海报排版 / 插画），用于「固定高度 / 全量展开」
 * 两种图谱模式里直接查看异形卡片。
 */
import { NODE_SKINS } from '../theme/nodeSkins';

/** 把某套皮肤展开成单节点覆盖。 */
function skinPatch(name, type) {
  const s = NODE_SKINS[name];
  return {
    shape: s.shape,
    bg: s.bg,
    bgTop: s.bgTop,
    bgBottom: s.bgBottom,
    border: s.border,
    title: s.title,
    sub: s.sub,
    meta: s.meta,
    radius: (s.radius && s.radius[type]) || 20,
    decor: s.decor,
    poster: s.poster,
    tagText: s.tagText,
    badge: s.badge,
    thumb: s.thumb && s.thumb.url,
    bgImage: false
  };
}

const DESIGN = [
  {
    skin: 'ticket',
    name: 'WEEKEND PASS',
    items: [
      { name: 'Weekend pass', sub: 'A little discovery.', meta: 'Explore', footnote: '11:34 SAT / 14:00—18:00' },
      { name: '城市漫游', sub: '留一点时间给偶然。', meta: '去逛逛', footnote: 'SAT / 09:00—12:00' },
      { name: '新展通行', sub: '留一张票给展览。', meta: '查看票根', footnote: 'SUN / 10:00—17:00' },
      { name: '夜游票', sub: '夜里的城市也值得走一走。', meta: '立即出发', footnote: 'FRI / 19:00—22:00' }
    ]
  },
  {
    skin: 'stack',
    name: 'TODAY / FOCUS',
    items: [
      { name: 'Find focus', sub: 'One task at a time.', meta: 'Focus' },
      { name: '深度工作', sub: '一次只做一件事。', meta: '专注' },
      { name: '心流时间', sub: '给自己一段不被打断的时间。', meta: '开始' },
      { name: '专注清单', sub: '把今天最重要的三件事排好。', meta: '查看' }
    ]
  },
  {
    skin: 'tab',
    name: 'DESIGN NOTES',
    items: [
      { name: 'Little wonder', sub: 'Save a thought.', meta: 'Notebook' },
      { name: '灵感收集', sub: '记下小念头。', meta: '笔记' },
      { name: '随手记', sub: '先记下来，再慢慢整理。', meta: '打开' },
      { name: '设计观察', sub: '把看到的细节留下来。', meta: '翻一翻' }
    ]
  },
  {
    skin: 'fold',
    name: 'FIELD REPORT',
    items: [
      { name: 'Turn ideas', sub: '08 observations.', meta: 'Report' },
      { name: '观察记录', sub: '整理现场观察。', meta: '查看' },
      { name: '研究笔记', sub: '把线索串成一条路径。', meta: '打开报告' },
      { name: '现场备忘', sub: '今天的现场值得记一笔。', meta: '阅读' }
    ]
  },
  {
    skin: 'organic',
    name: 'A LITTLE BREAK',
    items: [
      { name: 'Unwind', sub: 'Slow the day down.', meta: 'Take a break' },
      { name: '慢慢喝茶', sub: '让今天慢下来。', meta: '来杯茶' },
      { name: '午后休息', sub: '给自己十分钟放空。', meta: '休息一下' },
      { name: '放空一会', sub: '什么都不做也可以。', meta: '开始放空' }
    ]
  },
  {
    skin: 'train',
    name: 'INTERIOR',
    items: [
      { name: 'Next-gen rail', sub: 'Faster, quieter journeys.', meta: 'Explore' },
      { name: '下一代高铁', sub: '更快、更安静的旅程。', meta: '查看' },
      { name: '车厢视野', sub: '靠窗的位置总会更好。', meta: '选座' },
      { name: '城际快线', sub: '下一班十分钟后到站。', meta: '时刻表' }
    ]
  }
];

const COL_META = [
  { id: 'skin_l1', name: '分组', type: 'point' },
  { id: 'skin_l2', name: '主题', type: 'task' },
  { id: 'skin_l3', name: '事项', type: 'point' },
  { id: 'skin_l4', name: '资源', type: 'path' },
  { id: 'skin_l5', name: '结果', type: 'task' },
  { id: 'skin_l6', name: '车次', type: 'path' }
];

export function makeSkinCols(total, colsN) {
  const n = Math.max(1, total || 500);
  const count = Math.max(1, Math.min(colsN || COL_META.length, COL_META.length));
  const per = Math.max(1, Math.floor(n / count));
  const metas = COL_META.slice(0, count);
  const columns = metas.map((meta, ci) => ({
    id: meta.id,
    name: meta.name,
    type: meta.type,
    speed: 1,
    // 车窗列更宽：左侧正文 + 右侧列车大图
    cardWidth: DESIGN[ci].skin === 'train' ? 320 : 280
  }));

  const colItems = [];
  metas.forEach((meta, ci) => {
    const d = DESIGN[ci];
    const patch = skinPatch(d.skin, meta.type);
    // 每列少量模板对象：节点各自唯一 id，但 __tpl 指回模板 → 同列共享纹理测量
    const base = d.items.map((it, ii) => Object.assign({
      id: meta.id + '_tpl_' + ii,
      fullName: it.name,
      cardTag: d.name,
      count: 1,
      raw: { sampleId: meta.id + '_tpl_' + ii, skin: d.skin }
    }, it, { skin: patch }));
    const items = new Array(per);
    for (let i = 0; i < per; i += 1) {
      const tpl = base[i % base.length];
      items[i] = Object.assign({}, tpl, { id: meta.id + '_' + i, column: meta.id, __tpl: tpl });
    }
    colItems.push(items);
  });

  const nodes = [].concat(...colItems);
  const links = [];
  // 圆心 → 首列前 10 个
  const first = colItems[0];
  for (let i = 0; i < Math.min(10, first.length); i += 1) {
    links.push({ from: 'core:0', to: first[i].id, dir: 'ltr', kind: 'core' });
  }
  // 相邻列稀疏连线：大数量时每 10 个连一条，避免 1w 节点时连线本身成为瓶颈
  const step = per > 1000 ? 10 : 1;
  for (let ci = 0; ci < colItems.length - 1; ci += 1) {
    const a = colItems[ci];
    const b = colItems[ci + 1];
    for (let i = 0; i < a.length; i += step) {
      const to = b[i % b.length];
      if (to) links.push({ from: a[i].id, to: to.id, dir: 'ltr', kind: 'normal' });
    }
  }

  return { columns, nodes, links, counts: { relations: links.length } };
}
