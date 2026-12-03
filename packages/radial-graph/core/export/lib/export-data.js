import { reconnectToVisible } from './reconnect.js';
/**
 * 把全量节点裁成「要导出的那一份」，并把父指针接回最近的可见祖先。
 *
 * @returns `null` = 没有可导出的列 / 节点
 */
export function prepareExportSources(options) {
    var _a, _b;
    const wanted = (_a = options.selection) === null || _a === void 0 ? void 0 : _a.columns;
    const columns = wanted === undefined
        ? [...options.columns]
        : options.columns.filter((column) => wanted.includes(column.key));
    if (columns.length === 0)
        return null;
    const keys = new Set(columns.map((column) => column.key));
    const allowedIds = ((_b = options.selection) === null || _b === void 0 ? void 0 : _b.nodeIds) === undefined ? null : new Set(options.selection.nodeIds);
    const picked = options.nodes.filter((item) => keys.has(item.column) && (allowedIds === null || allowedIds.has(item.id)));
    if (picked.length === 0)
        return null;
    /* 父指针接回最近的可见祖先 —— 与点图例隐藏一层同一条规则 */
    const sources = reconnectToVisible(picked, options.nodes);
    const visible = new Set(sources.map((item) => item.id));
    const edges = [];
    for (const item of sources) {
        if (item.parentId !== null && visible.has(item.parentId)) {
            edges.push({ source: item.parentId, target: item.id });
        }
    }
    return { columns, sources, edges };
}
