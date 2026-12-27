/**
 * 导出前的**父指针重连**：把父级不在导出集合里的节点，沿**原始父指针**接到
 * **最近的可见祖先**上。
 *
 * 与 `@edustd/logic-diagram` 画布上「点图例隐藏一层」的效果同一条规则
 * （`nearestVisibleParent`）：父 → 被隐藏 → 子 改写成 父 → 子 直连。
 * 区别只是这里的「可见」是**按任意节点集合**裁（导出勾选），不是按隐藏层级。
 *
 * ⚠️ **为什么必须有这一步**：按选择导出时先把节点裁成子集，`linksOf` 只会保留
 * 两端都在子集里的边 —— 父级被裁掉时整条边消失，导出的图就成了「节点全在、
 * 一根线都没有」。
 *
 * ⚠️ `all` 必须是**裁剪前**的全量节点：父级链可能穿过被裁掉的节点，
 * 只拿 `nodes` 往上找会在第一跳就断掉。
 * ⚠️ 链上再也找不到可见祖先 ⇒ `parentId: null`（当根），**不产生悬空边**。
 */
export function reconnectToVisible(nodes, all) {
    const visible = new Set(nodes.map((node) => node.id));
    const byId = new Map(all.map((node) => [node.id, node]));
    return nodes.map((node) => {
        if (node.parentId === null || visible.has(node.parentId))
            return node;
        const visited = new Set([node.id]);
        let cursor = node.parentId;
        while (cursor !== null && !visited.has(cursor)) {
            visited.add(cursor);
            const parent = byId.get(cursor);
            if (!parent)
                break;
            if (visible.has(parent.id))
                return { ...node, parentId: parent.id };
            cursor = parent.parentId;
        }
        return { ...node, parentId: null };
    });
}
