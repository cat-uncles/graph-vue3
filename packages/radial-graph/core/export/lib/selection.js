/** 勾选集里节点的键 */
export function nodeValue(id) {
    return `node:${id}`;
}
/** 勾选集里整列的键（只给「这一列没有节点」时用） */
export function columnValue(key) {
    return `col:${key}`;
}
export function buildExportSelection(options) {
    var _a;
    const nodesByColumn = new Map();
    for (const node of options.nodes) {
        const list = nodesByColumn.get(node.column);
        if (list)
            list.push(node);
        else
            nodesByColumn.set(node.column, [node]);
    }
    const columns = [];
    const nodeIds = [];
    for (const column of options.columns) {
        const nodes = (_a = nodesByColumn.get(column.key)) !== null && _a !== void 0 ? _a : [];
        const allChecked = options.checked.has(columnValue(column.key)) ||
            (nodes.length > 0 && nodes.every((node) => options.checked.has(nodeValue(node.id))));
        const picked = allChecked
            ? nodes.map((node) => node.id)
            : nodes.filter((node) => options.checked.has(nodeValue(node.id))).map((node) => node.id);
        if (allChecked || picked.length > 0) {
            columns.push(column.key);
            nodeIds.push(...picked);
        }
    }
    if (columns.length === 0)
        return null;
    return {
        columns,
        nodeIds,
        fields: options.fields
            .filter((field) => options.checkedFields.has(field.key))
            .map((field) => field.key),
    };
}
