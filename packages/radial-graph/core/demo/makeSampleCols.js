/**
 * 演示数据：通用的 5 列关系图（约 60 节点），不绑定任何业务字段。
 *
 * 结构与引擎的 `graphData` 契约完全一致：
 *   { cols: [{ id, name, type, speed, items, relNext, coreLinks }], counts }
 * relNext[i] 表示本列第 i 个节点连到下一列的下标数组；首列 coreLinks 连向圆心。
 */

const RESOURCES = 12;
const RESULTS = 8;

export function makeSampleCols() {
  // 1) 分组：4 个
  const level1 = ['A', 'B', 'C', 'D'].map((tag, i) => ({
    id: 'group_' + i,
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
        name: '主题 ' + (gi * 3 + ti + 1),
        fullName: level1[gi].name + ' · 主题 ' + (ti + 1),
        /* 卡片右上角层级标签（item.cardTag）演示 */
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

  /*
   * 反向关系（relPrev：右列 → 左列），仅在设置 wireDirection='both' 时显示；
   * 与 relNext 同时存在，用来看双向连线效果。
   */
  const topicPrev = topics.map((_, i) => [i % level1.length]);
  const entryPrev = entries.map((_, i) => [Math.floor(i / 2)]);
  const resourcePrev = resources.map((_, i) => [i % entries.length]);
  const resultPrev = results.map((_, i) => [i % RESOURCES, (i + 2) % RESOURCES]);

  const cols = [
    { id: 'level1', name: '分组', type: 'point', speed: 1, items: level1, coreLinks: [0, 1, 2, 3] },
    { id: 'level2', name: '主题', type: 'task', speed: 1, items: topics, relNext: topicRel, relPrev: topicPrev },
    { id: 'level3', name: '事项', type: 'point', speed: 1, items: entries, relNext: entryRel, relPrev: entryPrev },
    { id: 'level4', name: '资源', type: 'path', speed: 1, items: resources, relNext: resourceRel, relPrev: resourcePrev },
    { id: 'level5', name: '结果', type: 'task', speed: 1, items: results, relNext: resultRel, relPrev: resultPrev }
  ];

  let relations = cols[0].coreLinks.length;
  for (let ci = 0; ci < cols.length; ci += 1) {
    (cols[ci].relNext || []).forEach((arr) => { relations += (arr || []).length; });
    (cols[ci].relPrev || []).forEach((arr) => { relations += (arr || []).length; });
  }
  return { cols, counts: { relations } };
}
