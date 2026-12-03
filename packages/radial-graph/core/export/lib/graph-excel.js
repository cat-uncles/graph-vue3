/**
 * 表头 / 单元格样式（蓝底白字 + 细边框 + 居中）—— **在 `STYLES_XML` 里按单元格样式
 * 下标引用**（`STYLE_HEADER` / `STYLE_BODY`），不再由表格库按属性逐格设置。
 *
 * ⚠️ 改样式要两处一起改：这里只说明口径，真正的 XML 在下面 `STYLES_XML`。
 */
const STYLE_HEADER = 1;
const STYLE_BODY = 2;
function safeSheetName(name) {
    /* Excel：≤31 字符、不能出现 []:*?/\ */
    return name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || '图谱';
}
/** 从第 0 列起连续非空的长度 —— 补漏行从中间往外填，可能带空洞，这里不看它们 */
function leadingRun(row) {
    let run = 0;
    while (run < row.length && row[run])
        run += 1;
    return run;
}
/** 一行的前缀签名（只取前 `length` 列，按 id 比、不按文案） */
function prefixKey(row, length) {
    var _a, _b;
    const ids = [];
    for (let index = 0; index < length; index += 1) {
        ids.push((_b = (_a = row[index]) === null || _a === void 0 ? void 0 : _a.id) !== null && _b !== void 0 ? _b : '');
    }
    return JSON.stringify(ids);
}
/**
 * 丢掉没有任何新信息的行。
 *
 * ───────────────────────────────────────────────────────────────
 * 为什么需要这一遍
 * ───────────────────────────────────────────────────────────────
 * 中间的列**没勾**时（典型：导出 Excel 不勾「产业链」），第一列（专业根）到下一列
 * 没有直连边 —— 中间那一层是桥，被裁掉之后 `walk` 走到死路，就地留下一行「只有专业」；
 * 而补漏那一遍又会给每个下级节点补出带「专业」前缀的行。于是表头下面多出一条
 * **只有合并格、其余全空**的行（用户看到的就是「多一条空白行」）。
 *
 * 判据：一行的非空格**全都**是另一行同一位置上的同一个节点，且那行还有别的非空格
 * ⇒ 这一行的信息量为零，丢掉不影响任何数据（纵向合并后观感也不变）。
 *
 * ⚠️ 只按「从第 0 列起连续的非空前缀」比：第一遍 DFS 产出的行都是前缀（0..i 连续）；
 * 补漏行由 `reachableAt` 从中间往外填、可能带空洞，那种行不参与「谁是谁的前缀」判断。
 */
function dropRedundantPrefixRows(rows) {
    /** 前缀签名 → 说明存在某一行以它开头、且后面还有别的非空格 */
    const longerPrefixes = new Set();
    for (const row of rows) {
        const run = leadingRun(row);
        for (let length = 1; length < run; length += 1) {
            longerPrefixes.add(prefixKey(row, length));
        }
    }
    return rows.filter((row) => {
        const run = leadingRun(row);
        /* 带空洞 / 末列非空的整行走不到这一支，原样保留 */
        const nonEmpty = row.reduce((sum, node) => (node ? sum + 1 : sum), 0);
        if (run !== nonEmpty)
            return true;
        return !longerPrefixes.has(prefixKey(row, run));
    });
}
/**
 * 按勾选**精确**裁行：没勾的节点清成空格，清完再收一遍 ——
 * 全空行、重复行、以及「整行内容都已被另一行包含」的纯前缀行（见 `dropRedundantPrefixRows`）。
 *
 * ⚠️ 顺序不能反：前缀判断要在清格**之后**再跑一遍。清格会把「只有没勾节点不同」的两行
 * 变成同一行 / 前缀行（例如没勾某个技术 + 它的岗位，那一行清完只剩祖先），
 * 提前跑的话它们还长得不一样、删不掉。
 */
function applyNodeSelection(rows, selectedIds) {
    const cleaned = rows.map((row) => row.map((node) => (node !== null && selectedIds.has(node.id) ? node : null)));
    const seen = new Set();
    const kept = [];
    for (const row of cleaned) {
        if (!row.some((node) => node !== null))
            continue;
        const key = JSON.stringify(row.map((node) => { var _a; return (_a = node === null || node === void 0 ? void 0 : node.id) !== null && _a !== void 0 ? _a : ''; }));
        if (seen.has(key))
            continue;
        seen.add(key);
        kept.push(row);
    }
    return dropRedundantPrefixRows(kept);
}
/**
 * 边表 → **父指针**（子 → 父）—— 列序就是层级方向。
 *
 *     两端都在选中列里   列序靠左的是父级（反向边也按列序翻过来）
 *     跨列 / 桥节点      按边本身的方向（导出数据的边由父指针推出，`source` 就是父级）
 *
 * 同一个子只取第一条边 —— 与 `parentsOf` / `linksOf` 的口径一致。
 *
 * ⚠️ Excel / Word（`buildExcelRows`）与 XMind（`buildTopicTree`）共用这一份：
 * 「谁是谁的上级」只能有一条规则，两个格式各写一个判断迟早走散。
 */
export function buildParentMap(columns, nodes, edges) {
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const columnOf = new Map(columns.map((column, index) => [column.key, index]));
    const selectedIndexOf = new Map();
    for (const node of nodes) {
        const index = columnOf.get(node.column);
        if (index !== undefined)
            selectedIndexOf.set(node.id, index);
    }
    const parentOf = new Map();
    for (const edge of edges) {
        if (!nodeById.has(edge.source) || !nodeById.has(edge.target))
            continue;
        const sourceIndex = selectedIndexOf.get(edge.source);
        const targetIndex = selectedIndexOf.get(edge.target);
        const reversed = sourceIndex !== undefined && targetIndex !== undefined && sourceIndex > targetIndex;
        const parentId = reversed ? edge.target : edge.source;
        const childId = reversed ? edge.source : edge.target;
        if (parentId === childId || parentOf.has(childId))
            continue;
        parentOf.set(childId, parentId);
    }
    return parentOf;
}
/**
 * 行里 `index` 左边**最近的非空节点**（补漏行插入时贴住的上级锚点）。
 * 返回 `null` = 左边一格都没有（没有上级可贴）。
 */
function nearestLeftOf(row, index) {
    for (let k = index - 1; k >= 0; k -= 1) {
        const cell = row[k];
        if (cell)
            return { node: cell, index: k };
    }
    return null;
}
function pushAdj(map, from, to) {
    const list = map.get(from);
    if (list)
        list.push(to);
    else
        map.set(from, [to]);
}
/**
 * 把「列 + 节点 + 边」铺成 Excel 行 —— 算法说明见文件头。
 *
 * @param columns 选中的层级列（顺序 = 列序）
 * @param nodes   全部可见节点（**含未选中列的节点** —— 它们是跨列的桥）
 * @param edges   全部可见边
 */
function buildExcelRows(columns, nodes, edges) {
    var _a;
    if (columns.length === 0)
        return [];
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    /** 节点在 `nodes` 里的顺序 —— 同列兄弟按它排（与表格 / 画布的列内顺序一致） */
    const orderOf = new Map(nodes.map((node, index) => [node.id, index]));
    const columnOf = new Map(columns.map((column, index) => [column.key, index]));
    /** 节点所在的**选中列**下标；未选中列 / 脏节点 = undefined */
    const selectedIndexOf = new Map();
    for (const node of nodes) {
        const index = columnOf.get(node.column);
        if (index !== undefined)
            selectedIndexOf.set(node.id, index);
    }
    /* 无向邻接 —— 反向边也走，双向数据才能把两条链串起来 */
    const adjacency = new Map();
    for (const edge of edges) {
        if (!nodeById.has(edge.source) || !nodeById.has(edge.target))
            continue;
        pushAdj(adjacency, edge.source, edge.target);
        pushAdj(adjacency, edge.target, edge.source);
    }
    /*
     * **父指针**（子 → 父）—— 往左填列时只认它，不认「碰到的第一个」。
     *
     * ⚠️ 补漏那一遍不能拿无向 BFS 定归属：某个岗位的父指针若不在技术列（数据脏、
     * 或挂着一条反向边），BFS 会把它挂到**它碰到的第一个技术节点**上 ——
     * 「芯片测试技术员」被挂到「芯片设计技术」就是这么来的。
     * 宁可留空，也不给一个造出来的上级。
     */
    const parentOf = buildParentMap(columns, nodes, edges);
    const byOrder = (a, b) => { var _a, _b; return ((_a = orderOf.get(a.id)) !== null && _a !== void 0 ? _a : 0) - ((_b = orderOf.get(b.id)) !== null && _b !== void 0 ? _b : 0); };
    const rows = [];
    /** 已经出现在某一行里的「列下标 + 节点 id」 */
    const used = new Set();
    const markUsed = (row) => {
        row.forEach((node, index) => {
            if (node)
                used.add(`${index}:${node.id}`);
        });
    };
    /* 第一遍：从第一列出发，按列序 DFS（下一列取直连邻居） */
    const walk = (node, index, row) => {
        var _a;
        row[index] = node;
        if (index + 1 >= columns.length) {
            rows.push([...row]);
            return;
        }
        const nextKey = columns[index + 1].key;
        const seen = new Set();
        const kids = [];
        for (const id of (_a = adjacency.get(node.id)) !== null && _a !== void 0 ? _a : []) {
            const kid = nodeById.get(id);
            if (!kid || kid.column !== nextKey || seen.has(id))
                continue;
            seen.add(id);
            kids.push(kid);
        }
        kids.sort(byOrder);
        if (kids.length === 0) {
            rows.push([...row]);
            return;
        }
        for (const kid of kids) {
            walk(kid, index + 1, row);
            row[index + 1] = null;
        }
    };
    const roots = nodes.filter((node) => node.column === columns[0].key).sort(byOrder);
    for (const root of roots)
        walk(root, 0, new Array(columns.length).fill(null));
    rows.forEach(markUsed);
    /**
     * BFS 找 `targetIndex` 列上**最近的可达节点**。
     *
     * ⚠️ 不穿过 `currentIndex`（当前节点所在列）—— 否则会从知识点绕回另一条
     * 能力要求、再把整棵岗位树走一遍，补漏行就变成了「复制整张图」。
     */
    const reachableAt = (start, targetIndex, currentIndex) => {
        var _a;
        const targetKey = columns[targetIndex].key;
        const visited = new Set([start.id]);
        const queue = [start.id];
        while (queue.length > 0) {
            const id = queue.shift();
            for (const nextId of (_a = adjacency.get(id)) !== null && _a !== void 0 ? _a : []) {
                if (visited.has(nextId))
                    continue;
                visited.add(nextId);
                const next = nodeById.get(nextId);
                if (!next)
                    continue;
                if (next.column === targetKey)
                    return next;
                if (selectedIndexOf.get(next.id) === currentIndex)
                    continue;
                queue.push(nextId);
            }
        }
        return null;
    };
    /**
     * 沿**父级链**往上找 `targetIndex` 列上的祖先（往左填列用）。
     *
     *     找到   真正的祖先
     *     null   链上到不了那一列（含「这个节点根本没有父指针」）—— **留空**
     *
     * ⚠️ 这是「技术—岗位」这类归属关系的唯一正确来源，**没有 BFS 兜底**：
     * 兜底会把「没有上级」的岗位挂到同一列里它碰巧连着的某个技术上，
     * 于是「岗位下都没有的技术，却有技术」。宁可空着，也不凭空安一个归属。
     */
    const ancestorAt = (start, targetIndex) => {
        const targetKey = columns[targetIndex].key;
        const visited = new Set([start.id]);
        let cursor = parentOf.get(start.id);
        while (cursor !== undefined && !visited.has(cursor)) {
            visited.add(cursor);
            const parent = nodeById.get(cursor);
            if (!parent)
                return null;
            if (parent.column === targetKey)
                return parent;
            cursor = parentOf.get(parent.id);
        }
        return null;
    };
    /** 同级兄弟（隔着别的层级能连到的同列节点）—— 决定补漏行插在哪儿 */
    const siblingsOf = (node, index) => {
        var _a;
        const result = new Set();
        const visited = new Set([node.id]);
        const queue = [node.id];
        while (queue.length > 0) {
            const id = queue.shift();
            for (const nextId of (_a = adjacency.get(id)) !== null && _a !== void 0 ? _a : []) {
                if (visited.has(nextId))
                    continue;
                visited.add(nextId);
                const next = nodeById.get(nextId);
                if (!next)
                    continue;
                if (selectedIndexOf.get(next.id) === index) {
                    result.add(next.id);
                    continue;
                }
                queue.push(nextId);
            }
        }
        result.delete(node.id);
        return result;
    };
    /* 第二遍：DFS 没走到的节点，按左右最近可达节点补成一行 */
    for (let index = 1; index < columns.length; index += 1) {
        const levelNodes = nodes
            .filter((node) => node.column === columns[index].key)
            .sort(byOrder);
        for (const node of levelNodes) {
            if (used.has(`${index}:${node.id}`))
                continue;
            const row = new Array(columns.length).fill(null);
            row[index] = node;
            /*
             * 往左：**只按父级链**认祖先（归属关系不能猜，链上没有就留空）。
             * 往右：一格一格往下找，**从上一次找到的那个节点接着找** —— 不能每一列都从
             * `node` 重新 BFS，否则「技术 A」可以配到「技术 B 的岗位」。
             */
            for (let k = index - 1; k >= 0; k -= 1) {
                row[k] = ancestorAt(node, k);
            }
            let cursor = node;
            for (let k = index + 1; k < columns.length; k += 1) {
                cursor = cursor === null ? null : reachableAt(cursor, k, index);
                row[k] = cursor;
            }
            /*
             * 插到「**左边最近的上级那一格**」最后一次出现的位置后面 —— 合并段才不会在这里断开。
             *
             * ⚠️ 不能按「同列兄弟」找（改前那版就是）：兄弟是用 BFS 绕上去认的，
             * 能力行会把**别的任务下**的能力也算成兄弟，于是插到别的任务那一行后面，
             * 把同一个任务的合并段劈成两截 ——「技术交流能力」被拆成两格就是这么来的。
             * 上级那一格才是真正该贴住的锚点。
             * 左边一个节点都没有（没有上级可贴）时才退回同列兄弟。
             */
            const anchor = nearestLeftOf(row, index);
            let insertAt = rows.length;
            if (anchor) {
                for (let r = rows.length - 1; r >= 0; r -= 1) {
                    if (((_a = rows[r][anchor.index]) === null || _a === void 0 ? void 0 : _a.id) === anchor.node.id) {
                        insertAt = r + 1;
                        break;
                    }
                }
            }
            else {
                const siblings = siblingsOf(node, index);
                for (let r = rows.length - 1; r >= 0; r -= 1) {
                    const cell = rows[r][index];
                    if (cell && siblings.has(cell.id)) {
                        insertAt = r + 1;
                        break;
                    }
                }
            }
            rows.splice(insertAt, 0, row);
            markUsed(row);
        }
    }
    /* 两遍铺完之后，去掉「只有前缀、没有新信息」的空白行（见 `dropRedundantPrefixRows`） */
    return dropRedundantPrefixRows(rows);
}
/**
 * 行序：**父级优先** —— 第一列按接口顺序分组，组内再逐列按接口顺序。
 *
 * `buildExcelRows` 的 DFS + 补漏插入大体就是这个顺序，但补漏行落在「锚点最后一次
 * 出现的位置」之后，遇到多父级节点 / 跨列桥节点时可能落到组外。这里再稳定排一遍，
 * 保证「第一列 → 逐列」的接口顺序。
 *
 * ⚠️ 不能按「最右内容列」优先排：多对多数据下（同一产业同时挂在两个专业下）第一列
 * 会被排成 A1, A2, A1 —— 父级合并段被打散，看上去就是「顺序不一致」。
 */
function sortRowsByColumns(rows, columns, nodes) {
    if (rows.length <= 1 || columns.length === 0)
        return [...rows];
    /** 节点在 `nodes` 里的顺序 = 接口的列内顺序（`graphToSources` 按 cols[].items 逐列 push） */
    const orderOf = new Map(nodes.map((node, index) => [node.id, index]));
    /* 空格子按 Infinity：同一父级下，缺格子的行排在有格子的行后面，不插到中间 */
    const rankOf = (cell) => {
        var _a;
        if (!cell)
            return Infinity;
        return (_a = orderOf.get(cell.id)) !== null && _a !== void 0 ? _a : Infinity;
    };
    return rows
        .map((row, index) => ({ row, index }))
        .sort((a, b) => {
        for (let column = 0; column < columns.length; column += 1) {
            const left = rankOf(a.row[column]);
            const right = rankOf(b.row[column]);
            if (left !== right)
                return left < right ? -1 : 1;
        }
        /* 逐列都相同（多父级重复行）保持铺行时的相对顺序 */
        return a.index - b.index;
    })
        .map((entry) => entry.row);
}
/** 属性列的单元格文本 —— 与表格视图同一口径（数组顿号拼、编码按 `options` 翻） */
export function fieldTextOf(node, column) {
    var _a, _b, _c, _d;
    if (!node)
        return '';
    const raw = node[column.field];
    /* 业务自带展示规则 → 原样用它（默认的拼接 / 码表翻译不再参与） */
    if (column.format)
        return (_a = column.format(raw)) !== null && _a !== void 0 ? _a : '';
    const text = Array.isArray(raw)
        ? raw.filter((item) => item !== null && item !== undefined && item !== '').join('、')
        : raw === null || raw === undefined
            ? ''
            : String(raw);
    if (text === '')
        return '';
    return (_d = (_c = (_b = column.options) === null || _b === void 0 ? void 0 : _b.find((item) => item.value === text)) === null || _c === void 0 ? void 0 : _c.label) !== null && _d !== void 0 ? _d : text;
}
/** 一行里最靠右的节点 —— 属性列的值从它身上取（与表格视图的 `leaf` 同义） */
function leafOf(row) {
    for (let index = row.length - 1; index >= 0; index -= 1) {
        const node = row[index];
        if (node)
            return node;
    }
    return null;
}
/**
 * 「列 + 节点 + 边」→ **表格行**（Excel / Word 共用）。
 *
 * ⚠️ 用**完整的 nodes / edges** 铺行：路径要靠父级串起来，先按节点裁会把
 * 祖先删掉、行路径断成根。范围里的「节点」在**铺完行之后**按格子过滤 ——
 * 没勾的格子清空，全空 / 重复 / 纯前缀行丢弃（见 `applyNodeSelection`）。
 *
 * ⚠️ 行序按**父级优先**（第一列 → 逐列）的接口顺序再稳定排一遍，
 * 见 `sortRowsByColumns`。
 *
 * @throws 没有任何可导出的列时
 */
export function buildGraphRows(input) {
    var _a, _b, _c, _d, _e;
    const wanted = (_a = input.selection) === null || _a === void 0 ? void 0 : _a.columns;
    const columns = wanted === undefined
        ? [...input.columns]
        : input.columns.filter((column) => wanted.includes(column.key));
    if (columns.length === 0)
        throw new Error('没有可导出的列');
    const selectedIds = ((_b = input.selection) === null || _b === void 0 ? void 0 : _b.nodeIds) === undefined
        ? null
        : new Set(input.selection.nodeIds);
    /*
     * `nodeIds` 是**精确集合**：没勾的节点一格都不出现。
     *
     * ⚠️ 不能只按「行里有没有勾中的节点」筛行 —— 每一行都带着第一列的根
     *（专业 / 岗位，默认勾选），这个筛子等于形同虚设，没勾的节点照样跟着整行导出。
     */
    const built = sortRowsByColumns(buildExcelRows(columns, input.nodes, input.edges), columns, input.nodes);
    const rows = selectedIds ? applyNodeSelection(built, selectedIds) : built;
    /* 属性列：先按导出范围裁（`fields` 缺省 = 全部），值取这一行的叶子节点（表格视图同一口径） */
    const wantedFields = (_c = input.selection) === null || _c === void 0 ? void 0 : _c.fields;
    const fieldColumns = wantedFields === undefined
        ? [...((_d = input.fields) !== null && _d !== void 0 ? _d : [])]
        : ((_e = input.fields) !== null && _e !== void 0 ? _e : []).filter((column) => wantedFields.includes(column.key));
    const fieldValues = rows.map((row) => {
        const leaf = leafOf(row);
        return fieldColumns.map((column) => fieldTextOf(leaf, column));
    });
    return { columns, fieldColumns, rows, fieldValues };
}
/* ── xlsx 的 XML 写出 ───────────────────────────────────────────────
 *
 * ⚠️⚠️ **不用 exceljs，手写 OOXML**（2026-11-18，对标「湖南铁道课程图谱」那套）。
 *
 * 实测 4000 行 × 4 列：exceljs 逐格设样式 + 合并 + `writeBuffer` 要 **~1.1 秒**
 *（全在主线程，导出时页面直接冻住）；手写拼字符串 + JSZip 只要 **~20ms**。
 * 代价是样式 / 合并 / 筛选都得自己写，改下面这几处 XML 时对着 Excel 打开的
 * 文件核一遍。
 *
 * 保持与改前一致的三样：
 *     冻结首行        `sheetView` 的 `pane`
 *     筛选下拉        `autoFilter` 覆盖到**最后一行**
 *     纵向合并        同一列、连续的同一个节点（按 id）才合并
 */
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
function escapeXmlText(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;')
        /* XML 1.0 不允许的控制字符会让 Excel 直接报「文件已损坏」，先剔掉 */
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}
/** 1 → A、27 → AA（1 基） */
function columnLetter(index) {
    let n = index;
    let out = '';
    while (n > 0) {
        const r = (n - 1) % 26;
        out = String.fromCharCode(65 + r) + out;
        n = Math.floor((n - 1) / 26);
    }
    return out || 'A';
}
function cellXml(ref, style, value) {
    return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXmlText(value)}</t></is></c>`;
}
/**
 * 单元格样式表 —— 三个下标与 `STYLE_DEFAULT / STYLE_HEADER / STYLE_BODY` 对齐。
 *
 *     0  默认（无边框；不往格子上写它就永远用不到）
 *     1  表头：微软雅黑 11 加粗、白字、蓝底 FF4472C4、居中、细边框
 *     2  数据：微软雅黑 11、居中、自动换行、细边框
 */
const STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2">' +
    '<font><sz val="11"/><name val="微软雅黑"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="微软雅黑"/><family val="2"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF4472C4"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right>' +
    '<top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="3">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' +
    '<alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">' +
    '<alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';
/**
 * 纵向合并段 —— 同一列、连续的**同一个节点**（按 id 比较，写的是 label）。
 * 空值不合并；返回的 `from / to` 是 **1 基行号**（第 2 行起，第 1 行是表头）。
 */
function mergeRangesOf(rows, columnCount) {
    var _a, _b, _c, _d;
    const ranges = [];
    for (let columnIndex = 0; columnIndex < columnCount; columnIndex += 1) {
        let start = 0;
        while (start < rows.length) {
            const id = (_b = (_a = rows[start][columnIndex]) === null || _a === void 0 ? void 0 : _a.id) !== null && _b !== void 0 ? _b : '';
            let end = start + 1;
            while (end < rows.length && ((_d = (_c = rows[end][columnIndex]) === null || _c === void 0 ? void 0 : _c.id) !== null && _d !== void 0 ? _d : '') === id) {
                end += 1;
            }
            if (id !== '' && end - start > 1) {
                ranges.push({ column: columnIndex + 1, from: start + 2, to: end + 1 });
            }
            start = end;
        }
    }
    return ranges;
}
function worksheetXml(headers, dataRows, merges) {
    const totalColumns = headers.length;
    const lastRow = dataRows.length + 1;
    const lastRef = `${columnLetter(totalColumns)}${lastRow}`;
    const cols = headers
        .map((_, index) => `<col min="${index + 1}" max="${index + 1}" width="26" customWidth="1"/>`)
        .join('');
    const headerXml = headers
        .map((label, index) => cellXml(`${columnLetter(index + 1)}1`, STYLE_HEADER, label))
        .join('');
    const bodyXml = dataRows
        .map((row, rowIndex) => {
        const r = rowIndex + 2;
        const cells = row
            .map((value, index) => cellXml(`${columnLetter(index + 1)}${r}`, STYLE_BODY, value))
            .join('');
        return `<row r="${r}">${cells}</row>`;
    })
        .join('');
    const mergesXml = merges.length === 0
        ? ''
        : `<mergeCells count="${merges.length}">${merges
            .map((range) => `<mergeCell ref="${columnLetter(range.column)}${range.from}:${columnLetter(range.column)}${range.to}"/>`)
            .join('')}</mergeCells>`;
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        `<dimension ref="A1:${lastRef}"/>` +
        /* 冻结首行 */
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
        '<sheetFormatPr defaultRowHeight="15"/>' +
        `<cols>${cols}</cols>` +
        `<sheetData><row r="1">${headerXml}</row>${bodyXml}</sheetData>` +
        /*
         * 筛选范围要覆盖到**最后一行** —— 只写表头那一行的话下拉会出现，但只筛标题行。
         * ⚠️ 下面有纵向合并单元格，Excel 对「合并格上的筛选」支持有限，属既有行为。
         */
        `<autoFilter ref="A1:${lastRef}"/>` +
        mergesXml +
        '</worksheet>');
}
/**
 * 生成 xlsx 的 Blob —— 宿主拿到后自己 `URL.createObjectURL` 下载。
 *
 * @throws 没有任何可导出的列时
 */
export async function buildGraphExcel(input) {
    var _a;
    const { columns, fieldColumns, rows, fieldValues } = buildGraphRows(input);
    const sheetName = safeSheetName((_a = input.sheetName) !== null && _a !== void 0 ? _a : '图谱');
    const headers = [
        ...columns.map((column) => column.label),
        ...fieldColumns.map((column) => column.label),
    ];
    const dataRows = rows.map((row, rowIndex) => [
        ...columns.map((_, index) => { var _a, _b; return (_b = (_a = row[index]) === null || _a === void 0 ? void 0 : _a.label) !== null && _b !== void 0 ? _b : ''; }),
        ...fieldValues[rowIndex],
    ]);
    const sheet = worksheetXml(headers, dataRows, mergeRangesOf(rows, columns.length));
    const files = {
        '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
            '<Default Extension="xml" ContentType="application/xml"/>' +
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
            '</Types>',
        '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
            '</Relationships>',
        'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
            `<sheets><sheet name="${escapeXmlText(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
            '</workbook>',
        'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
            '</Relationships>',
        'xl/styles.xml': STYLES_XML,
        'xl/worksheets/sheet1.xml': sheet,
    };
    /* 懒加载 —— 只有真的点导出才拉这个包（与 PNG 多页 / XMind 共用同一个依赖） */
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    for (const [path, content] of Object.entries(files))
        zip.file(path, content);
    /* STORE：xlsx 本身已经足够小，deflate 只是白烧 CPU（导出里这点时间很显眼） */
    const buffer = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    return new Blob([buffer], { type: XLSX_MIME });
}
