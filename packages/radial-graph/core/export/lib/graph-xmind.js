import { buildParentMap, fieldTextOf } from './graph-excel.js';
/** 把「列 / 节点 / 边」压成一棵主题树；`null` = 没有任何可导出的节点 */
function buildTopicTree(columns, nodes, edges, selection) {
    if (columns.length === 0)
        return null;
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const orderOf = new Map(nodes.map((node, index) => [node.id, index]));
    const selectedIndexOf = new Map();
    columns.forEach((column, index) => {
        for (const node of nodes) {
            if (node.column === column.key)
                selectedIndexOf.set(node.id, index);
        }
    });
    const byOrder = (a, b) => { var _a, _b; return ((_a = orderOf.get(a.id)) !== null && _a !== void 0 ? _a : 0) - ((_b = orderOf.get(b.id)) !== null && _b !== void 0 ? _b : 0); };
    /* 父指针 —— 与 Excel / Word 共用同一份「谁是谁的上级」 */
    const parentOf = buildParentMap(columns, nodes, edges);
    /**
     * 树上的父级 = 父级链上**第一个也在选中列里**的节点。
     *
     * 中间的列没勾时跨过去挂在上一层（脑图没有「空格」可留，只能这样表达
     * 「这一级不导出」）；链上没有就自己当顶层。
     */
    const treeParentOf = new Map();
    for (const node of nodes) {
        if (!selectedIndexOf.has(node.id))
            continue;
        const visited = new Set([node.id]);
        let cursor = parentOf.get(node.id);
        while (cursor !== undefined && !visited.has(cursor)) {
            visited.add(cursor);
            const parent = nodeById.get(cursor);
            if (!parent)
                break;
            if (selectedIndexOf.has(parent.id)) {
                treeParentOf.set(node.id, parent);
                break;
            }
            cursor = parentOf.get(parent.id);
        }
    }
    /* 每个父级下的子级，都按画布列内顺序排 */
    const childrenByParent = new Map();
    const rootNodes = [];
    for (const node of [...nodes].sort(byOrder)) {
        if (!selectedIndexOf.has(node.id))
            continue;
        const parent = treeParentOf.get(node.id);
        if (parent === undefined) {
            rootNodes.push(node);
            continue;
        }
        const list = childrenByParent.get(parent.id);
        if (list)
            list.push(node);
        else
            childrenByParent.set(parent.id, [node]);
    }
    /**
     * 递归建树 —— 父指针是**单亲**的，同一个节点只会出现一次
     *（改前那版按无向邻接连的，共享节点会在每个分支下各长一份）。
     */
    const buildTopic = (node) => {
        var _a;
        return ({
            node,
            children: ((_a = childrenByParent.get(node.id)) !== null && _a !== void 0 ? _a : []).map(buildTopic),
        });
    };
    const roots = rootNodes.map(buildTopic);
    /*
     * 节点过滤 —— **XMind 的特殊性：树不能断链**。
     *
     * 没勾的节点直接连同**整棵子树**丢掉：它下面的节点即使勾了，也因为没有父级
     * 挂不上去（这正是脑图与表格的区别：表格可以把上一格留空、下一格照写）。
     *
     * ⚠️ 也不要「把子级上提到祖父级」—— 用户没勾中间那一环，就是不想让这条链出现，
     * 上提等于替他改了一棵别的树。
     * ⚠️ 更不要「父级勾了整棵子树都算保留」（最早那版 `inherited`）—— 那是反过来的错：
     * 没勾的子级照样导出。
     */
    const keep = (selection === null || selection === void 0 ? void 0 : selection.nodeIds) === undefined ? null : new Set(selection.nodeIds);
    const prune = (list) => {
        const result = [];
        for (const topic of list) {
            if (keep !== null && !keep.has(topic.node.id))
                continue;
            result.push({ node: topic.node, children: prune(topic.children) });
        }
        return result;
    };
    const pruned = prune(roots);
    return pruned.length > 0 ? pruned : null;
}
/**
 * 生成 `.xmind` 的 Blob —— 宿主拿到后自己下载。
 *
 * @throws 没有可导出的节点时
 */
export async function buildGraphXmind(input) {
    var _a, _b, _c, _d, _e, _f;
    const wanted = (_a = input.selection) === null || _a === void 0 ? void 0 : _a.columns;
    const columns = wanted === undefined
        ? [...input.columns]
        : input.columns.filter((column) => wanted.includes(column.key));
    const roots = buildTopicTree(columns, input.nodes, input.edges, input.selection);
    if (!roots)
        throw new Error('没有可导出的节点');
    const title = (_b = input.title) !== null && _b !== void 0 ? _b : '图谱';
    /* 属性列按导出范围裁（`fields` 缺省 = 全部） */
    const wantedFields = (_c = input.selection) === null || _c === void 0 ? void 0 : _c.fields;
    const fields = wantedFields === undefined
        ? [...((_d = input.fields) !== null && _d !== void 0 ? _d : [])]
        : ((_e = input.fields) !== null && _e !== void 0 ? _e : []).filter((column) => wantedFields.includes(column.key));
    let sequence = 0;
    const nextId = (prefix) => `${prefix}-${Date.now().toString(36)}-${(sequence += 1).toString(36)}`;
    /** 属性 → 备注行（`能力标签: 综合素质`）；一条都没有就返回 `null` */
    const notesOf = (node) => {
        const lines = [];
        for (const column of fields) {
            const text = fieldTextOf(node, column);
            if (text !== '')
                lines.push(`${column.label}: ${text}`);
        }
        return lines.length > 0 ? lines.join('\n') : null;
    };
    const toTopic = (topic) => {
        const result = {
            id: nextId('t'),
            class: 'topic',
            title: topic.node.label,
        };
        const notes = notesOf(topic.node);
        if (notes !== null)
            result.notes = { plain: { content: notes } };
        if (topic.children.length > 0) {
            result.children = { attached: topic.children.map(toTopic) };
        }
        return result;
    };
    /*
     * 只有一个根就直接拿它当中心主题；多个根套一个「图谱」中心 ——
     * 与旧导出（`buildMindRootTopic`）同一口径。
     */
    const rootTopic = roots.length === 1
        ? toTopic(roots[0])
        : {
            id: nextId('t'),
            class: 'topic',
            title,
            structureClass: 'org.xmind.ui.map.unbalanced',
            children: { attached: roots.map(toTopic) },
        };
    const sheetId = nextId('s');
    const now = Date.now();
    const content = [
        {
            id: sheetId,
            class: 'sheet',
            title,
            rootTopic,
        },
    ];
    const metadata = {
        modifier: {},
        creator: {},
        created: now,
        updated: now,
        activeSheetId: sheetId,
    };
    const manifest = {
        'file-entries': {
            'content.json': {},
            'metadata.json': {},
        },
    };
    const mod = await import('jszip');
    const JSZip = ((_f = mod.default) !== null && _f !== void 0 ? _f : mod);
    const zip = new JSZip();
    zip.file('content.json', JSON.stringify(content, null, 2));
    zip.file('metadata.json', JSON.stringify(metadata, null, 2));
    zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    return zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
    });
}
