/**
 * 压测数据生成器（从 aigc-mount 的 `/bigScreen/stress` 页面抽出，框架无关）。
 *
 * 生成 colsN 列 × (n / colsN) 行的假数据（不绑定业务字段），连线形状：
 * 约 10% 无连线、50% 连 1 条、25% 连 2–3 条、15% 的「枢纽」连到 fanout 上限。
 * 数据分帧生成（每 1 万行让出主线程），isCancelled() 返回 true 时中止并返回 null。
 */
import { yieldMain } from '@graph/shared/utils/yieldMain';

const GEN_CHUNK = 10000;

const TYPE_TPL = [
  {
    type: 'point',
    items: () => ({ name: '节点 A', fullName: '节点 A', sub: '12 个关联', count: 12, meta: '' })
  },
  {
    type: 'task',
    items: () => ({ name: '节点 B', fullName: '节点 B', badge: '8 个资源', sub: '6 个关联', count: 8, meta: '示例描述' })
  },
  {
    type: 'path',
    items: () => ({ name: '节点 C', fullName: '节点 C', sub: '类型 · 示例', count: 0, meta: '示例位置' })
  }
];

/**
 * @param {number} n 节点总数
 * @param {number} colsN 列数
 * @param {boolean} connect 是否生成连线
 * @param {number} fanout 单个节点的连出上限
 * @param {Function} [isCancelled]
 * @returns {Promise<{cols:Array, counts:{relations:number}}|null>}
 */
export async function makeStressCols(n, colsN, connect, fanout, isCancelled) {
  const per = Math.max(1, Math.floor(n / colsN));
  const fMax = Math.max(1, Math.floor(fanout) || 1);
  let relCount = 0;
  const cols = [];
  for (let ci = 0; ci < colsN; ci += 1) {
    if (isCancelled && isCancelled()) return null;
    const tpl = TYPE_TPL[ci % TYPE_TPL.length];
    // 整列复用同一个 item 对象（引擎只读）。省掉 N 个对象分配，
    // 也让 nodeCardHeight 的 WeakMap 缓存能覆盖整列（否则 100 万次文字测量要十几秒）。
    const sample = tpl.items();
    sample.id = 'stress_' + ci;
    sample.raw = null;
    const items = new Array(per).fill(sample);
    const col = {
      id: 'stress_' + ci,
      name: '第 ' + (ci + 1) + ' 列 · ' + tpl.type,
      type: tpl.type,
      speed: 1,
      items,
      relNext: [],
      coreLinks: []
    };
    cols.push(col);
    await yieldMain();
  }
  if (connect) {
    for (let ci = 0; ci < cols.length - 1; ci += 1) {
      const a = cols[ci].items.length;
      const b = cols[ci + 1].items.length;
      const relNext = new Array(a);
      // 确定性伪随机（同一份数据每次生成一致，方便对比两次改动）
      let seed = ci * 97 + 13;
      const rnd = () => {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
      };
      let i = 0;
      while (i < a) {
        if (isCancelled && isCancelled()) return null;
        const end = Math.min(a, i + GEN_CHUNK);
        for (; i < end; i += 1) {
          const r = rnd();
          let degree;
          if (r < 0.1) degree = 0;
          else if (r < 0.6) degree = 1;
          else if (r < 0.85) degree = Math.min(fMax, 2 + Math.floor(rnd() * 2));
          else degree = Math.min(fMax, 3 + Math.floor(rnd() * fMax));
          const links = [];
          if (degree > 0) {
            const jitter = Math.floor(rnd() * 3) - 1;
            const start = Math.max(0, Math.min(b - 1, Math.floor((i * b) / a) + jitter));
            for (let k = 0; k < degree && start + k < b; k += 1) links.push(start + k);
            relCount += links.length;
          }
          relNext[i] = links;
        }
        await yieldMain();
      }
      cols[ci].relNext = relNext;
    }
  }
  return { cols, counts: { relations: relCount } };
}
