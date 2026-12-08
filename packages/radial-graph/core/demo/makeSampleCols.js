/**
 * 演示数据：通用的 5 列关系图（约 60 节点），不绑定任何业务字段。
 *
 * 结构与引擎新契约一致：
 *   { columns: [{ id, name, type, speed }], nodes: [{ id, column, ... }], links: [{ from, to, dir, kind }], counts }
 * 连线只走相邻列 + 圆心（不含跨列 / 列内 / 环 / 无向边）。
 */

const RESOURCES = 12;
const RESULTS = 8;

export function makeSampleCols() {
  // 1) 分组：4 个
  const level1 = ['A', 'B', 'C', 'D'].map((tag, i) => ({
    id: 'group_' + i,
    column: 'level1',
    name: '分组 ' + tag,
    fullName: '分组 ' + tag,
    sub: '3 个主题 · 6 个事项',
    count: 3,
    meta: '示例分组',
    raw: { sampleId: 'group_' + i }
  }));

  // 2) 主题：每个分组 3 个
  const topics = [];
  for (let gi = 0; gi < level1.length; gi += 1) {
    for (let ti = 0; ti < 3; ti += 1) {
      topics.push({
        id: 'topic_' + gi + '_' + ti,
        column: 'level2',
        name: '主题 ' + (gi * 3 + ti + 1),
        fullName: level1[gi].name + ' · 主题 ' + (ti + 1),
        cardTag: ti % 2 ? '进阶' : '基础',
        badge: '2 个事项',
        sub: '2 个事项 · 4 个资源',
        count: 2,
        meta: '示例主题',
        raw: { sampleId: 'topic_' + gi + '_' + ti }
      });
    }
  }
  const topicRel = [];
  for (let gi = 0; gi < level1.length; gi += 1) topicRel.push([gi * 3, gi * 3 + 1, gi * 3 + 2]);

  // 3) 事项：每个主题 2 个
  const entries = [];
  for (let ti = 0; ti < topics.length; ti += 1) {
    for (let ei = 0; ei < 2; ei += 1) {
      entries.push({
        id: 'entry_' + ti + '_' + ei,
        column: 'level3',
        name: '事项 ' + (ti * 2 + ei + 1),
        fullName: topics[ti].fullName + ' · 事项 ' + (ei + 1),
        cardTag: ei ? '扩展' : '核心',
        sub: '示例事项',
        count: 2,
        meta: '示例描述',
        raw: { sampleId: 'entry_' + ti + '_' + ei }
      });
    }
  }
  const entryRel = [];
  for (let ti = 0; ti < topics.length; ti += 1) entryRel.push([ti * 2, ti * 2 + 1]);

  // 4) 资源：12 个（多对多）
  const resources = [];
  for (let i = 0; i < RESOURCES; i += 1) {
    resources.push({
      id: 'resource_' + i,
      column: 'level4',
      name: '资源 ' + (i + 1),
      fullName: '资源 ' + (i + 1),
      sub: '类型 · 示例',
      count: 0,
      meta: '示例位置',
      raw: { sampleId: 'resource_' + i }
    });
  }
  const resourceRel = entries.map((_, i) => [i % RESOURCES, (i + 3) % RESOURCES]);

  // 5) 结果：8 个
  const results = [];
  for (let i = 0; i < RESULTS; i += 1) {
    results.push({
      id: 'result_' + i,
      column: 'level5',
      name: '结果 ' + (i + 1),
      fullName: '结果 ' + (i + 1),
      sub: '示例结果',
      badge: (3 + (i % 4)) + ' 个资源',
      count: 3 + (i % 4),
      meta: '示例说明',
      raw: { sampleId: 'result_' + i }
    });
  }
  const resultRel = resources.map((_, i) => [i % RESULTS, (i + 2) % RESULTS]);

  const columns = [
    { id: 'level1', name: '分组', type: 'point', speed: 1 },
    { id: 'level2', name: '主题', type: 'task', speed: 1 },
    { id: 'level3', name: '事项', type: 'point', speed: 1 },
    { id: 'level4', name: '资源', type: 'path', speed: 1 },
    { id: 'level5', name: '结果', type: 'task', speed: 1 }
  ];

  const nodes = [].concat(level1, topics, entries, resources, results);

  const links = [];
  // 圆心 → 分组（核心关联）
  level1.forEach(n => links.push({ from: 'core:0', to: n.id, dir: 'ltr', kind: 'core' }));
  // 相邻列主关系（ltr）
  const chain = [[level1, topics, topicRel], [topics, entries, entryRel], [entries, resources, resourceRel], [resources, results, resultRel]];
  chain.forEach(([fromArr, toArr, rel]) => {
    rel.forEach((targets, i) => {
      const from = fromArr[i];
      if (!from) return;
      targets.forEach(t => {
        const to = toArr[t];
        if (to) links.push({ from: from.id, to: to.id, dir: 'ltr', kind: 'normal' });
      });
    });
  });

  // 默认演示数据只保留相邻层 + 圆心的常规连线（不含跨列 / 列内 / 环 / 无向边）

  return { columns, nodes, links, counts: { relations: links.length } };
}
