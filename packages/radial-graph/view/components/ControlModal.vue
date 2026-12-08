<template>
  <div id="ctrlModal" class="modal">
    <div class="box ctrl-modal-box ctrl-modal-wide">
      <div class="mh"><span>运行控制设置</span><button id="closeCtrl">✕</button></div>
      <div class="ctrl-shell">
        <!-- 分类页签：v-show 切换（所有引擎绑定的 id 必须一直留在 DOM 里） -->
        <nav class="ctrl-nav" aria-label="设置分类">
          <button
            v-for="t in TABS"
            :key="t.id"
            type="button"
            :class="{ on: tab === t.id }"
            @click="tab = t.id"
          >{{ t.label }}</button>
        </nav>
        <div class="ctrl-panel" :data-tab="tab">
          <!-- ==================== 布局 ==================== -->
          <div class="ctrl-section" data-tab="layout"><b>布局与视图</b><i>先选图谱模式；视图方式 / 节点对齐为两种模式通用</i></div>
          <div class="ctrl-box" data-tab="layout">
            <div class="ctrl-cap"><b>图谱模式</b><i>LAYOUT</i></div>
            <p class="ctrl-desc">固定高度：列内滚动，放不下就循环 / 来回；全量展开：全部节点罗列，拖动画布查看。下方两组分别对应两种模式。</p>
            <div class="ctrl-body">
              <div id="layoutModes" class="seg">
                <button data-layout="fixed" :class="{ on: defaults.layoutMode === 'fixed' }" title="列内固定高度：内容放不下时列内滚动 / 循环（默认）">◧ 固定高度</button>
                <button data-layout="list" :class="{ on: defaults.layoutMode === 'list' }" title="不固定高度、全部节点罗列、不滚动；按住画布拖动查看全部">▤ 全量展开</button>
              </div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="layout">
            <div class="ctrl-cap"><b>视图方式</b><i>VIEW</i></div>
            <p class="ctrl-desc">通用：适配居中自动缩放到画板宽度并居中；原始尺寸按 100% 展示，超出部分拖动画布查看。</p>
            <div class="ctrl-body">
              <div id="viewModes" class="seg">
                <button data-view="fit" :class="{ on: defaults.viewMode === 'fit' }" title="整块等比缩放到画板宽度并水平 / 垂直居中：列少时放大铺满，列多时缩小；纵向超出拖动画布查看（默认）">▣ 适配居中</button>
                <button data-view="actual" :class="{ on: defaults.viewMode === 'actual' }" title="按 100% 正常大小展示，整块居中；超出画板的部分左右 / 上下均分，拖动画布查看">◱ 原始尺寸</button>
              </div>
            </div>
          </div>
          <div id="nodeAlignBox" class="ctrl-box" style="display:none" data-tab="layout">
            <div class="ctrl-cap"><b>节点对齐</b><i>NODE ALIGN</i></div>
            <p class="ctrl-desc">通用（三列轨道=无时）：节点相对列头的横向对齐方式。</p>
            <div class="ctrl-body">
              <div id="nodeAlignModes" class="seg">
                <button data-nodealign="left" :class="{ on: defaults.nodeAlign === 'left' }" title="节点左缘对齐列头左缘（仅三列轨道=无时生效）">◧ 左对齐</button>
                <button data-nodealign="center" :class="{ on: defaults.nodeAlign === 'center' }" title="节点整列居中于列头之下（仅三列轨道=无时生效，默认）">▣ 居中</button>
                <button data-nodealign="right" :class="{ on: defaults.nodeAlign === 'right' }" title="节点右缘对齐列头右缘（仅三列轨道=无时生效）">◨ 右对齐</button>
              </div>
            </div>
          </div>

          <div class="ctrl-section" data-tab="layout"><b>固定高度专属</b><i>仅「图谱模式 = 固定高度」时生效：列内容高度 · 列内滚动</i></div>
          <div class="ctrl-box" data-dep="fixedmode" data-tab="layout">
            <div class="ctrl-cap"><b>列内容高度</b><i>COL HEIGHT</i></div>
            <p class="ctrl-desc">自适应撑满可视区；自定义取右侧高度（屏幕 px）。</p>
            <div class="ctrl-body">
              <div id="colHeightModes" class="seg">
                <button data-colh="auto" :class="{ on: defaults.colHeightMode !== 'custom' }" title="列内容高度撑满当前图谱容器（按屏幕可视高度，随缩放自适应；仅固定高度模式生效）">◫ 自适应</button>
                <button data-colh="custom" :class="{ on: defaults.colHeightMode === 'custom' }" title="固定列内容高度，取右侧输入值（屏幕 px；仅固定高度模式生效）">▭ 自定义</button>
              </div>
              <input class="nw-input" id="colHeight" type="number" min="120" max="1200" step="10" :value="defaults.colHeight" :disabled="defaults.colHeightMode !== 'custom'" title="自定义列内容高度（屏幕 px，120–1200）">
              <b class="nw-now" id="colHeightVal" title="当前列内容高度">{{ defaults.colHeightMode === 'custom' ? defaults.colHeight + 'px' : '自适应' }}</b>
            </div>
            <p class="ctrl-dep">↑ 仅「固定高度」模式生效（当前为全量展开）。</p>
          </div>
          <div class="ctrl-box" data-dep="fixedmode" data-tab="layout">
            <div class="ctrl-cap"><b>列内容滚动</b><i>CONTENT</i></div>
            <p class="ctrl-desc">列内内容的滚动方式：来回（到端点折返）/ 向下循环 / 向上循环，以及速度。</p>
            <div class="ctrl-body">
              <div id="contentModes" class="seg">
                <button data-cmode="bounce" :class="{ on: defaults.contentMode === 'bounce' }" title="数据不循环，跑到头再反向回来">⇅ 来回</button>
                <button data-cmode="topdown" :class="{ on: defaults.contentMode === 'topdown' }" title="从上而下循环">↓ 向下</button>
                <button data-cmode="bottomup" :class="{ on: defaults.contentMode === 'bottomup' }" title="从下而上循环">↑ 向上</button>
              </div>
              <div class="minispeed"><span>速度</span><input id="contentSpeed" type="range" min="0" max="1000" :value="Math.round(defaults.contentSpeed * 100)"><b id="contentSpeedVal">{{ speedLabel(defaults.contentSpeed) }}</b></div>
            </div>
            <p class="ctrl-dep">↑ 仅「固定高度」模式生效（当前为全量展开）。</p>
          </div>

          <div class="ctrl-section" data-tab="layout"><b>全量展开专属</b><i>仅「图谱模式 = 全量展开」时生效：顶部留白 · 点击节点聚焦</i></div>
          <div class="ctrl-box" data-dep="listmode" data-tab="layout">
            <div class="ctrl-cap"><b>全量展开顶部留白</b><i>LIST TOP PAD</i></div>
            <p class="ctrl-desc">列头上方额外留出的空白（占视口高度百分比；0% = 列头紧贴页尾总览条下方）。</p>
            <div class="ctrl-body">
              <div class="minispeed"><span>留白</span><input id="listTopPad" type="range" min="0" max="40" :value="defaults.listTopPadPct" title="全量展开时在列头上方额外加的留白（占视口高百分比，默认 0% = 列头紧贴页头总览条下方）"><b id="listTopPadVal">{{ defaults.listTopPadPct }}%</b></div>
            </div>
            <p class="ctrl-dep">↑ 仅「全量展开」模式生效（当前为固定高度）。</p>
          </div>
          <div class="ctrl-box" data-dep="listmode" data-tab="layout">
            <div class="ctrl-cap"><b>聚焦模式</b><i>FOCUS MODE</i></div>
            <p class="ctrl-desc">点击节点（含搜索结果）时，是否平滑把节点移到视口中心。</p>
            <div class="ctrl-body">
              <div id="focusModeModes" class="seg">
                <button data-focusmode="search" :class="{ on: defaults.focusMode !== 'none' }" title="全量展开下点击节点（含搜索结果）时，平滑把该节点移到视口中心（默认）">◎ 搜索聚焦</button>
                <button data-focusmode="none" :class="{ on: defaults.focusMode === 'none' }" title="点击节点只高亮，不移动画布">○ 关闭</button>
              </div>
            </div>
            <p class="ctrl-dep">↑ 仅「全量展开」模式生效（当前为固定高度）。</p>
          </div>

          <div class="ctrl-section" data-tab="layout"><b>列与间距</b><i>列间距 · 圆心间距 · 列滚动按钮</i></div>
          <div class="ctrl-box" data-tab="layout">
            <div class="ctrl-cap"><b>列间距</b><i>COLUMN GAP</i></div>
            <p class="ctrl-desc">相邻两列之间的空白距离（滑条或直接输入逻辑 px）。</p>
            <div class="ctrl-body">
              <div class="minispeed"><span>列与列</span><input id="colSpacing" type="range" min="20" max="300" :value="Math.round(defaults.colSpacing * 100)"><b id="colSpacingVal">{{ sizeLabel(defaults.colSpacing) }}</b></div>
              <input id="colGapPx" class="nw-input" type="number" min="0" max="600" step="1" :value="colGapPx" title="相邻两列之间的空白距离（逻辑 px，0–600）">
              <b id="colGapPxVal" class="nw-now" title="当前列间距（逻辑 px）">{{ colGapPx }}</b>
            </div>
          </div>
          <div class="ctrl-box" data-tab="layout">
            <div class="ctrl-cap"><b>圆心间距</b><i>CORE GAP</i></div>
            <p class="ctrl-desc">圆心到第一列的距离（滑条 0.5 处 = 基准 1×）。</p>
            <div class="ctrl-body">
              <div class="minispeed"><span>圆心↔首列</span><input id="coreGap" type="range" min="50" max="110" :value="Math.round(defaults.coreGap * 100)" title="圆心↔首列距离：滑条 0.5 处 = 基准 1×，最右 1.1 = 2.2×"><b id="coreGapVal">{{ sizeLabel(defaults.coreGap / 0.5) }}</b></div>
            </div>
          </div>
          <div class="ctrl-box wide" data-tab="layout">
            <div class="ctrl-cap"><b>列滚动按钮</b><i>SCROLL BTN</i></div>
            <p class="ctrl-desc">每列底部的「上滑 / 下滑」按钮：是否显示、哪些列显示、对齐与文案。</p>
            <div class="ctrl-row">
              <span class="ctrl-label">显隐</span>
              <div id="scrollBtnVisibleModes" class="seg">
                <button data-sbvisible="1" :class="{ on: defaults.scrollBtnVisible !== false }" title="显示每列的上滑 / 下滑按钮">◉ 显示按钮</button>
                <button data-sbvisible="0" :class="{ on: defaults.scrollBtnVisible === false }" title="隐藏整组列滚动按钮，且不占据画面空间（列内滚动 / 拖动照常可用）">○ 不显示（不占位）</button>
              </div>
            </div>
            <div class="ctrl-sub" data-dep="scrollbtn">
              <div class="ctrl-row">
                <span class="ctrl-label">显示范围</span>
                <div id="scrollBtnStaticModes" class="seg">
                  <button data-sbstatic="0" :class="{ on: defaults.scrollBtnShowStatic !== true }" title="内容不足一屏、不滚动的列不显示按钮（默认）">◉ 仅可滚动列</button>
                  <button data-sbstatic="1" :class="{ on: defaults.scrollBtnShowStatic === true }" title="所有可见列都显示按钮；不滚动的列置灰不可点，数据足以滚动后自动恢复可点">○ 无数据也显示（置灰）</button>
                </div>
              </div>
              <div class="ctrl-row">
                <span class="ctrl-label">对齐</span>
                <div id="scrollBtnAlignModes" class="seg">
                  <button data-sbalign="left" :class="{ on: defaults.scrollBtnAlign === 'left' }" title="按钮左缘对齐该列左缘">◧ 左对齐</button>
                  <button data-sbalign="center" :class="{ on: defaults.scrollBtnAlign === 'center' }" title="按钮居中对齐该列（默认）">▣ 居中</button>
                  <button data-sbalign="right" :class="{ on: defaults.scrollBtnAlign === 'right' }" title="按钮右缘对齐该列右缘">◨ 右对齐</button>
                  <button data-sbalign="custom" :class="{ on: defaults.scrollBtnAlign === 'custom' }" title="以列中心为基准 + 自定义水平偏移">✎ 自定义</button>
                </div>
                <input id="scrollBtnOffset" class="nw-input" type="number" min="-400" max="400" step="1" :value="defaults.scrollBtnOffset" title="自定义水平偏移（屏幕 px，正数向右；仅「自定义」生效）">
                <b class="nw-now" id="scrollBtnOffsetVal" title="当前偏移（屏幕 px）">{{ defaults.scrollBtnOffset }}</b>
              </div>
              <div class="ctrl-row">
                <span class="ctrl-label">文案</span>
                <div id="scrollBtnNameModes" class="seg">
                  <button data-sbname="1" :class="{ on: defaults.scrollBtnShowName }" title="按钮里显示列名文案">◉ 显示文案</button>
                  <button data-sbname="0" :class="{ on: !defaults.scrollBtnShowName }" title="按钮里不显示列名，只留上下箭头">○ 隐藏文案</button>
                </div>
              </div>
              <p class="ctrl-dep">↑「显示范围 / 对齐 / 文案」需先「显示按钮」。</p>
            </div>
          </div>

          <!-- ==================== 节点 / 列头 ==================== -->
          <div class="ctrl-section" data-tab="nodes"><b>节点</b><i>卡片宽度与高度 · 间距 · 操作栏 · 渲染阈值</i></div>
          <div id="nodeWidthBox" class="ctrl-box nw-box" data-tab="nodes"></div>
          <div id="nodeHeightBox" class="ctrl-box nw-box" data-tab="nodes"></div>
          <div id="nodeGapBox" class="ctrl-box" data-tab="nodes">
            <div class="ctrl-cap"><b>节点与轨道距离</b><i>NODE GAP</i></div>
            <p class="ctrl-desc">卡片左缘相对轨道 / 列头中心线的外移量，越大离轨道越远。</p>
            <div class="ctrl-body">
              <div class="minispeed"><span>贴合轨道</span><input id="nodeGap" type="range" min="0" max="40" :value="defaults.nodeGap"><b id="nodeGapVal">{{ defaults.nodeGap }}</b></div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="nodes">
            <div class="ctrl-cap"><b>纵向节点间距</b><i>NODE SPACING</i></div>
            <p class="ctrl-desc">上下相邻卡片之间的纵向间距（逻辑 px，默认 40）。</p>
            <div class="ctrl-body">
              <div id="nodeVGapModes" class="seg">
                <button data-nvgap="default" :class="{ on: defaults.nodeVGap === 40 }" title="恢复默认节点间距 40 逻辑 px">默认</button>
              </div>
              <input class="nw-input" id="nodeVGap" type="number" min="0" max="200" step="1" :value="defaults.nodeVGap" title="上下相邻节点卡片之间的纵向间距（逻辑 px，0–200；默认 40）">
              <b class="nw-now" id="nodeVGapVal" title="当前节点间距（逻辑 px）">{{ defaults.nodeVGap }}</b>
            </div>
          </div>
          <div class="ctrl-box" data-tab="nodes">
            <div class="ctrl-cap"><b>悬停操作栏位置</b><i>ACTION BAR</i></div>
            <p class="ctrl-desc">鼠标悬停节点时，快捷操作栏显示在卡片上方还是下方。</p>
            <div class="ctrl-body">
              <div id="nodeActionPosModes" class="seg">
                <button data-nactionpos="top" :class="{ on: defaults.nodeActionPos === 'top' }" title="节点悬停操作栏显示在卡片上方（默认）">▴ 节点上</button>
                <button data-nactionpos="bottom" :class="{ on: defaults.nodeActionPos === 'bottom' }" title="节点悬停操作栏显示在卡片下方">▾ 节点下</button>
              </div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="nodes">
            <div class="ctrl-cap"><b>卡片渲染阈值</b><i>LOD</i></div>
            <p class="ctrl-desc">卡片屏幕宽度低于该值时改画简化色块（0 = 关闭，始终画完整卡片）。</p>
            <div class="ctrl-body">
              <div class="minispeed">
                <span>简化阈值</span>
                <input id="nodeLodPx" type="range" min="0" max="160" step="4" :value="defaults.nodeLodPx" title="卡片屏幕宽度低于该值时不烘焙纹理、改画简化色块（px，0=关闭 LOD 始终画完整卡片；默认 36）">
                <b id="nodeLodPxVal">{{ defaults.nodeLodPx ? `${defaults.nodeLodPx}px` : '关闭' }}</b>
              </div>
            </div>
          </div>

          <div class="ctrl-section" data-tab="nodes"><b>列头</b><i>显隐 · 宽度 · 高度 · 位置 · 间距</i></div>
          <div class="ctrl-box" data-tab="nodes">
            <div class="ctrl-cap"><b>列头显示</b><i>COLUMN HEAD</i></div>
            <p class="ctrl-desc">每列顶部的「列名 + 数量 + 按钮」胶囊是否显示。</p>
            <div class="ctrl-body">
              <div id="colHeadModes" class="seg">
                <button data-colhead="1" :class="{ on: defaults.colHeadsVisible }" title="显示列头胶囊">◉ 显示</button>
                <button data-colhead="0" :class="{ on: !defaults.colHeadsVisible }" title="隐藏列头胶囊">○ 隐藏</button>
              </div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="nodes">
            <div class="ctrl-cap"><b>列头宽度</b><i>HEAD WIDTH</i></div>
            <p class="ctrl-desc">内容撑开：按列名自动变宽；同节点宽：与卡片同宽；自定义：取右侧数值。</p>
            <div class="ctrl-body">
              <div id="colHeadWidthModes" class="seg">
                <button data-chwmode="auto" :class="{ on: defaults.colHeadWidthMode === 'auto' }" title="按列名 / 数量等内容撑开（默认）">◧ 内容撑开</button>
                <button data-chwmode="node" :class="{ on: defaults.colHeadWidthMode === 'node' }" title="拉伸到该列节点卡片同宽，内容水平居中（「节点宽度 = 列头同宽」的列不拉伸）">▣ 同节点宽</button>
                <button data-chwmode="custom" :class="{ on: defaults.colHeadWidthMode === 'custom' }" title="固定宽度，取右侧输入值；内容更宽时仍以内容为准">▭ 自定义</button>
              </div>
              <input class="nw-input" id="colHeadW" type="number" min="60" max="800" step="1" :value="defaults.colHeadWidth" :disabled="defaults.colHeadWidthMode !== 'custom'" title="自定义列头宽度（逻辑 px，60–800；仅「自定义」模式生效）">
              <b class="nw-now" id="colHeadWVal" title="当前列头宽度状态">自动</b>
            </div>
          </div>
          <div class="ctrl-box" data-tab="nodes">
            <div class="ctrl-cap"><b>列头高度</b><i>HEAD HEIGHT</i></div>
            <p class="ctrl-desc">自动跟随皮肤默认高度；自定义取右侧数值，节点内容起点跟着下移。</p>
            <div class="ctrl-body">
              <div id="colHeadHeightModes" class="seg">
                <button data-chhmode="auto" :class="{ on: defaults.colHeadHeightMode !== 'custom' }" title="跟随皮肤默认高度（capH，当前 40）">◫ 自动</button>
                <button data-chhmode="custom" :class="{ on: defaults.colHeadHeightMode === 'custom' }" title="固定高度，取右侧输入值；节点内容起点跟着下移">▭ 自定义</button>
              </div>
              <input class="nw-input" id="colHeadH" type="number" min="20" max="120" step="1" :value="defaults.colHeadHeight" :disabled="defaults.colHeadHeightMode !== 'custom'" title="自定义列头高度（逻辑 px，20–120；仅「自定义」模式生效）">
              <b class="nw-now" id="colHeadHVal" title="当前列头高度">40</b>
            </div>
          </div>
          <div class="ctrl-box" data-tab="nodes">
            <div class="ctrl-cap"><b>列头位置</b><i>HEAD ALIGN</i></div>
            <p class="ctrl-desc">列头中点相对节点卡带的对齐方式，可再叠加水平偏移。</p>
            <div class="ctrl-body">
              <div id="colHeadAlignModes" class="seg">
                <button data-chalign="left" :class="{ on: defaults.colHeadAlign === 'left' }" title="列头中点对齐卡带左缘（整体左移）">▥ 左对齐</button>
                <button data-chalign="center" :class="{ on: defaults.colHeadAlign === 'center' }" title="列头中点对齐卡带中心（默认）">▣ 居中</button>
                <button data-chalign="right" :class="{ on: defaults.colHeadAlign === 'right' }" title="列头中点对齐卡带右缘（整体右移）">▤ 右对齐</button>
              </div>
              <input class="nw-input" id="colHeadOffset" type="number" min="-400" max="400" step="1" :value="defaults.colHeadOffset" title="在所选对齐的基础上再水平偏移（逻辑 px，负=向左）">
              <b class="nw-now" id="colHeadOffsetVal" title="当前水平偏移（逻辑 px）">{{ defaults.colHeadOffset }}</b>
            </div>
          </div>
          <div class="ctrl-box" data-tab="nodes">
            <div class="ctrl-cap"><b>列头间距</b><i>HEAD GAP</i></div>
            <p class="ctrl-desc">列头胶囊与节点列之间的垂直距离，可点预设或输入数值。</p>
            <div class="ctrl-body">
              <div id="headGapPresets" class="seg">
                <button data-gap="0" title="列头与节点列紧贴">0</button>
                <button data-gap="8" title="默认间距">8</button>
                <button data-gap="24" title="较宽">24</button>
                <button data-gap="48" title="宽">48</button>
                <button data-gap="80" title="很宽">80</button>
              </div>
              <input class="nw-input" id="headGap" type="number" min="0" max="200" step="1" value="8" title="列头胶囊与节点列之间的垂直间距（逻辑 px，0–200）；也可用左侧预设">
              <b class="nw-now" id="headGapVal" title="当前列头间距（逻辑 px）">8</b>
            </div>
          </div>

          <!-- ==================== 连线 ==================== -->
          <div class="ctrl-section" data-tab="wires"><b>连线</b><i>显示与配色 · 流光 · 箭头 · 端口 · 曲线</i></div>
          <div class="ctrl-box wide" data-tab="wires">
            <div class="ctrl-cap"><b>节点连线</b><i>LINKS</i></div>
            <p class="ctrl-desc">连线的显示、配色（深色 / 跟随列主题色）、拖拽预览线配色、流光点、方向箭头与端口显示。</p>
            <div class="ctrl-row">
              <span class="ctrl-label">显示</span>
              <div id="wireModes" class="seg">
                <button data-wire="1" :class="{ on: defaults.wireVisible }" title="显示节点之间的关系连线">◉ 显示</button>
                <button data-wire="0" :class="{ on: !defaults.wireVisible }" title="隐藏节点之间的关系连线">○ 隐藏</button>
              </div>
            </div>
            <div class="ctrl-row">
              <span class="ctrl-label">方向</span>
              <div id="wireDirModes" class="seg">
                <button data-wiredir="ltr" :class="{ on: defaults.wireDirection !== 'both' }" title="默认：只允许左→右（relNext）">仅左 → 右</button>
                <button data-wiredir="both" :class="{ on: defaults.wireDirection === 'both' }" title="同时允许左→右（relNext）+ 右→左（relPrev）；拖拽时右缘拖出=左→右，左缘拖出=右→左">双向 ← →</button>
              </div>
            </div>
            <div class="ctrl-sub" data-dep="wire">
              <div class="ctrl-row">
                <span class="ctrl-label">配色</span>
                <div id="wireColorModes" class="seg">
                  <button data-wirecolor="static" :class="{ on: defaults.wireColor === 'static' }" title="深蓝静态连线">● 深色</button>
                  <button data-wirecolor="dynamic" :class="{ on: defaults.wireColor === 'dynamic' }" title="按当前列主题色着色（红/金/蓝）">◐ 动态</button>
                </div>
                <div id="wireDragColorModes" class="seg">
                  <button data-wiredragcolor="static" :class="{ on: defaults.wireDragColor !== 'dynamic' }" title="拖拽建连时的预览线用深蓝色（默认）">● 拉线深色</button>
                  <button data-wiredragcolor="dynamic" :class="{ on: defaults.wireDragColor === 'dynamic' }" title="拖拽建连时的预览线跟随源节点所在列的主题色">◐ 拉线动态</button>
                </div>
              </div>
              <div class="ctrl-row">
                <span class="ctrl-label">效果</span>
                <div id="wireFlowModes" class="seg">
                  <button data-wireflow="1" :class="{ on: defaults.wireFlow }" title="连线上显示流动光点">◉ 流光点</button>
                  <button data-wireflow="0" :class="{ on: !defaults.wireFlow }" title="关闭流光点">○ 无流光</button>
                </div>
                <div id="wireArrowModes" class="seg">
                  <button data-wirearrow="1" :class="{ on: defaults.wireArrow }" title="连线末端（指向目标节点一端）显示实心箭头，表达方向">➤ 箭头</button>
                  <button data-wirearrow="0" :class="{ on: !defaults.wireArrow }" title="不显示方向箭头">○ 无箭头</button>
                </div>
              </div>
              <div class="ctrl-row">
                <span class="ctrl-label">端口</span>
                <div id="portDisplayModes" class="seg">
                  <button data-portdisplay="hover" :class="{ on: defaults.portDisplay !== 'always' }" title="鼠标悬停节点时显示端口（默认）">◌ 悬停显示</button>
                  <button data-portdisplay="always" :class="{ on: defaults.portDisplay === 'always' }" title="所有节点始终显示端口，无论有没有连线">◉ 始终显示</button>
                </div>
              </div>
              <p class="ctrl-dep">↑「配色 / 效果 / 端口」需先开启「显示」。</p>
            </div>
            <p v-if="capLocked('showWires')" class="ctrl-lock">连线整体由 props 关闭：{{ capReason('showWires') }}</p>
            <div class="ctrl-row ui-row">
              <span class="ctrl-label">连线细节</span>
              <span class="ui-name">中点取消关联</span>
              <div class="seg">
                <button type="button" :class="{ on: effective.showWireDelete === true }" :disabled="capLocked('showWireDelete')" @click="emitSetting('showWireDelete', true)">显示</button>
                <button type="button" :class="{ on: effective.showWireDelete === false }" :disabled="capLocked('showWireDelete')" @click="emitSetting('showWireDelete', false)">隐藏</button>
              </div>
              <span v-if="capLocked('showWireDelete')" class="ctrl-lock">{{ capReason('showWireDelete') }}</span>
            </div>
            <div class="ctrl-row ui-row">
              <span class="ctrl-label"></span>
              <span class="ui-name">端口拖拽建连</span>
              <div class="seg">
                <button type="button" :class="{ on: effective.showWireCreate === true }" :disabled="capLocked('showWireCreate')" @click="emitSetting('showWireCreate', true)">显示</button>
                <button type="button" :class="{ on: effective.showWireCreate === false }" :disabled="capLocked('showWireCreate')" @click="emitSetting('showWireCreate', false)">隐藏</button>
              </div>
              <span v-if="capLocked('showWireCreate')" class="ctrl-lock">{{ capReason('showWireCreate') }}</span>
            </div>
          </div>
          <div class="ctrl-box wide" data-tab="wires">
            <div class="ctrl-cap"><b>连线曲线</b><i>CURVE</i></div>
            <p class="ctrl-desc">两个贝塞尔控制点的水平拉距倍率（X）与纵向偏移（Y）；默认 1x / 0 即原有 S 形。</p>
            <div class="ctrl-sub" data-dep="wire">
              <div class="ctrl-body">
                <div class="minispeed"><span>控制点1 X</span><input id="wireC1X" type="range" min="0" max="200" :value="Math.round(defaults.wireCurveX1 * 100)" title="起点一侧控制点的水平拉距倍率（1x = 原有 S 形；0 = 拉直）"><b id="wireC1XVal">{{ sizeLabel(defaults.wireCurveX1) }}</b></div>
                <div class="minispeed"><span>控制点1 Y</span><input id="wireC1Y" type="range" min="-200" max="200" :value="Math.round(defaults.wireCurveY1 * 100)" title="起点一侧控制点的纵向偏移（±1x ≈ 45° 出线；0 = 水平出线，原有 S 形）"><b id="wireC1YVal">{{ signedLabel(defaults.wireCurveY1) }}</b></div>
                <div class="minispeed"><span>控制点2 X</span><input id="wireC2X" type="range" min="0" max="200" :value="Math.round(defaults.wireCurveX2 * 100)" title="终点一侧控制点的水平拉距倍率（1x = 原有 S 形；0 = 拉直）"><b id="wireC2XVal">{{ sizeLabel(defaults.wireCurveX2) }}</b></div>
                <div class="minispeed"><span>控制点2 Y</span><input id="wireC2Y" type="range" min="-200" max="200" :value="Math.round(defaults.wireCurveY2 * 100)" title="终点一侧控制点的纵向偏移（±1x ≈ 45° 进线；0 = 水平进线，原有 S 形）"><b id="wireC2YVal">{{ signedLabel(defaults.wireCurveY2) }}</b></div>
              </div>
              <p class="ctrl-dep">↑ 曲线设置需先开启「节点连线 · 显示」。</p>
            </div>
          </div>

          <!-- ==================== 轨道动车 ==================== -->
          <div class="ctrl-section" data-tab="trains"><b>动车</b><i>两种模式通用：动车显隐 / 停放 / 大小 / 速度</i></div>
          <div class="ctrl-box" data-tab="trains">
            <div class="ctrl-cap"><b>动车显隐</b><i>VISIBILITY</i></div>
            <p class="ctrl-desc">三列动车 / 圆心动车是否显示。</p>
            <div class="ctrl-body">
              <span class="ctrl-label">三列</span>
              <div id="colTrainModes" class="seg">
                <button data-coltrain="1" :class="{ on: defaults.colTrainsVisible }" title="显示三列动车">◉ 显示</button>
                <button data-coltrain="0" :class="{ on: !defaults.colTrainsVisible }" title="隐藏三列动车">○ 隐藏</button>
              </div>
              <span class="ctrl-label">圆心</span>
              <div id="coreTrainModes" class="seg">
                <button data-coretrain="1" :class="{ on: defaults.coreTrainVisible }" title="显示圆心动车">◉ 显示</button>
                <button data-coretrain="0" :class="{ on: !defaults.coreTrainVisible }" title="隐藏圆心动车">○ 隐藏</button>
              </div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="trains">
            <div class="ctrl-cap"><b>动车运行</b><i>TRAIN</i></div>
            <p class="ctrl-desc">三列动车的运行方式与速度（来回 / 向下 / 向上 / 随内容方向）。</p>
            <div class="ctrl-sub" data-dep="coltrain">
              <div class="ctrl-body">
                <div id="trainModes" class="seg">
                  <button data-tmode="bounce" :class="{ on: defaults.trainMode === 'bounce' }" title="到端点折返">⇅ 来回</button>
                  <button data-tmode="topdown" :class="{ on: defaults.trainMode === 'topdown' }" title="从上而下循环">↓ 向下</button>
                  <button data-tmode="bottomup" :class="{ on: defaults.trainMode === 'bottomup' }" title="从下而上循环">↑ 向上</button>
                  <button data-tmode="follow" :class="{ on: defaults.trainMode === 'follow' }" title="跟随对应列内容方向">◈ 随内容</button>
                </div>
                <div class="minispeed"><span>速度</span><input id="trainSpeed" type="range" min="0" max="300" :value="Math.round(defaults.trainSpeed * 100)"><b id="trainSpeedVal">{{ speedLabel(defaults.trainSpeed) }}</b></div>
              </div>
              <p class="ctrl-dep">↑ 需在「动车显隐」中显示三列动车，或在「动车停放」中设置停放位置。</p>
            </div>
          </div>
          <div class="ctrl-box" data-tab="trains">
            <div class="ctrl-cap"><b>动车停放</b><i>TRAIN PARK</i></div>
            <p class="ctrl-desc">隐藏动车时，动车静止停放的位置（不显示 / 轨道上 / 中 / 下）。</p>
            <div class="ctrl-body">
              <div id="trainParkModes" class="seg">
                <button data-park="none" :class="{ on: defaults.trainPark === 'none' }" title="隐藏动车时完全不显示（默认）">○ 不显示</button>
                <button data-park="top" :class="{ on: defaults.trainPark === 'top' }" title="隐藏动车时，动车静止停在轨道上端（不开动）">↑ 上</button>
                <button data-park="mid" :class="{ on: defaults.trainPark === 'mid' }" title="隐藏动车时，动车静止停在轨道中段（不开动）">↕ 中</button>
                <button data-park="bottom" :class="{ on: defaults.trainPark === 'bottom' }" title="隐藏动车时，动车静止停在轨道下端（不开动）">↓ 下</button>
              </div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="trains">
            <div class="ctrl-cap"><b>动车大小</b><i>TRAIN SIZE</i></div>
            <p class="ctrl-desc">三列动车与圆心动车的整体缩放倍率。</p>
            <div class="ctrl-body">
              <div class="minispeed"><span>三列</span><input id="colTrainScale" type="range" min="50" max="200" :value="Math.round(defaults.colTrainScale * 100)"><b id="colTrainScaleVal">{{ sizeLabel(defaults.colTrainScale) }}</b></div>
              <div class="minispeed"><span>圆心</span><input id="coreTrainScale" type="range" min="50" max="200" :value="Math.round(defaults.coreTrainScale * 100)"><b id="coreTrainScaleVal">{{ sizeLabel(defaults.coreTrainScale) }}</b></div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="trains">
            <div class="ctrl-cap"><b>圆心动车</b><i>CORE</i></div>
            <p class="ctrl-desc">圆心环上动车的运行方向（向下 / 向上 / 随动车）与速度。</p>
            <div class="ctrl-sub" data-dep="coretrain">
              <div class="ctrl-body">
                <div id="coreModes" class="seg">
                  <button data-comode="down" :class="{ on: defaults.coreMode === 'down' }" title="圆心环正向运行">↓ 向下</button>
                  <button data-comode="up" :class="{ on: defaults.coreMode === 'up' }" title="圆心环反向运行">↑ 向上</button>
                  <button data-comode="follow" :class="{ on: defaults.coreMode === 'follow' }" title="跟随三列动车方向">◈ 随动车</button>
                </div>
                <div class="minispeed"><span>速度</span><input id="coreSpeed" type="range" min="0" max="300" :value="Math.round(defaults.coreSpeed * 100)"><b id="coreSpeedVal">{{ speedLabel(defaults.coreSpeed) }}</b></div>
              </div>
              <p class="ctrl-dep">↑ 需在「动车显隐」中显示圆心动车，或设置圆心停放位置。</p>
            </div>
          </div>
          <div class="ctrl-box" data-tab="trains">
            <div class="ctrl-cap"><b>圆心动车停放</b><i>CORE PARK</i></div>
            <p class="ctrl-desc">隐藏圆心动车时静止停放的位置。</p>
            <div class="ctrl-body">
              <div id="coreTrainParkModes" class="seg">
                <button data-cpark="none" :class="{ on: defaults.coreTrainPark === 'none' }" title="隐藏圆心动车时完全不显示（默认）">○ 不显示</button>
                <button data-cpark="top" :class="{ on: defaults.coreTrainPark === 'top' }" title="隐藏圆心动车时，静止停在圆环上方（不开动）">↑ 上</button>
                <button data-cpark="bottom" :class="{ on: defaults.coreTrainPark === 'bottom' }" title="隐藏圆心动车时，静止停在圆环下方（不开动）">↓ 下</button>
                <button data-cpark="left" :class="{ on: defaults.coreTrainPark === 'left' }" title="隐藏圆心动车时，静止停在圆环左侧（不开动）">← 左</button>
                <button data-cpark="right" :class="{ on: defaults.coreTrainPark === 'right' }" title="隐藏圆心动车时，静止停在圆环右侧（不开动）">→ 右</button>
              </div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="trains">
            <div class="ctrl-cap"><b>大小同步</b><i>SYNC</i></div>
            <p class="ctrl-desc">调整动车 / 轨道尺寸时，同组其余尺寸是否按比例联动。</p>
            <div class="ctrl-body">
              <div id="syncModes" class="seg">
                <button data-sync="1" :class="{ on: defaults.syncSize }" title="调整动车大小 / 轨道宽度 / 轨道大小时，同组其余尺寸按同比例跟随">◉ 同步</button>
                <button data-sync="0" :class="{ on: !defaults.syncSize }" title="各尺寸独立调整，互不影响">○ 独立</button>
              </div>
            </div>
          </div>

          <div class="ctrl-section" data-tab="trains"><b>轨道</b><i>三列轨道 · 圆心轨道</i></div>
          <div class="ctrl-box wide" data-tab="trains">
            <div class="ctrl-cap"><b>三列轨道</b><i>COL TRACK</i></div>
            <p class="ctrl-desc">三列轨道样式（无 / 单轨 / 双轨 / 纯线 / 单线）与宽度、大小、圆弧度。</p>
            <div class="ctrl-row">
              <span class="ctrl-label">样式</span>
              <div id="colTrackModes" class="seg">
                <button data-coltrack="none" :class="{ on: defaults.colTrackMode === 'none' }" title="不显示轨道（动车仍沿原轨迹运行）">⊘ 无</button>
                <button data-coltrack="single" :class="{ on: defaults.colTrackMode === 'single' }" title="单轨，与动车搭配">─ 单轨</button>
                <button data-coltrack="double" :class="{ on: defaults.colTrackMode === 'double' }" title="双轨，钢轨居中、枕木在两侧">═ 双轨</button>
                <button data-coltrack="pure" :class="{ on: defaults.colTrackMode === 'pure' }" title="只显示一条轨道线（深色描边 + 银白钢轨分层）">／ 纯线</button>
                <button data-coltrack="line" :class="{ on: defaults.colTrackMode === 'line' }" title="一条纯色线（无道砟 / 枕木 / 钢轨分层）">— 单线</button>
              </div>
            </div>
            <div class="ctrl-body">
              <div class="minispeed"><span>宽度</span><input id="colTrackWidth" type="range" min="50" max="500" :value="Math.round(defaults.colTrackWidth * 100)"><b id="colTrackWidthVal">{{ sizeLabel(defaults.colTrackWidth) }}</b></div>
              <div class="minispeed"><span>大小</span><input id="colTrackScale" type="range" min="85" max="115" :value="Math.round(defaults.colTrackScale * 100)"><b id="colTrackScaleVal">{{ sizeLabel(defaults.colTrackScale) }}</b></div>
              <div class="minispeed"><span>圆弧度</span><input id="colArcBend" type="range" min="0" max="200" :value="Math.round(defaults.colArcBend * 100)"><b id="colArcBendVal">{{ bendLabel(defaults.colArcBend) }}</b></div>
            </div>
          </div>
          <div class="ctrl-box wide" data-tab="trains">
            <div class="ctrl-cap"><b>圆心轨道</b><i>CORE TRACK</i></div>
            <p class="ctrl-desc">圆心环形轨道的样式与尺寸；校徽放大时轨道会自动跟着放大。</p>
            <div class="ctrl-row">
              <span class="ctrl-label">样式</span>
              <div id="coreTrackModes" class="seg">
                <button data-coretrack="none" :class="{ on: defaults.coreTrackMode === 'none' }" title="不显示轨道（校徽底色保留，圆心动车仍沿原轨迹运行）">⊘ 无</button>
                <button data-coretrack="single" :class="{ on: defaults.coreTrackMode === 'single' }" title="单轨">─ 单轨</button>
                <button data-coretrack="double" :class="{ on: defaults.coreTrackMode === 'double' }" title="双轨，钢轨居中、枕木在两侧">═ 双轨</button>
                <button data-coretrack="pure" :class="{ on: defaults.coreTrackMode === 'pure' }" title="只显示一条环形线（深色描边 + 银白钢轨分层）">／ 纯线</button>
                <button data-coretrack="line" :class="{ on: defaults.coreTrackMode === 'line' }" title="一条纯色圆环线（无道砟 / 枕木 / 钢轨分层）">— 单线</button>
              </div>
            </div>
            <div class="ctrl-body">
              <div class="minispeed"><span>宽度</span><input id="coreTrackWidth" type="range" min="50" max="500" :value="Math.round(defaults.coreTrackWidth * 100)"><b id="coreTrackWidthVal">{{ sizeLabel(defaults.coreTrackWidth) }}</b></div>
              <div class="minispeed"><span>大小</span><input id="coreTrackScale" type="range" min="90" max="300" :value="Math.round(defaults.coreTrackScale * 100)" title="轨道大小最大 3x；校徽放大时轨道会自动跟着放大，保证包住校徽"><b id="coreTrackScaleVal">{{ sizeLabel(defaults.coreTrackScale) }}</b></div>
              <div class="minispeed"><span>校徽大小</span><input id="coreEmblemScale" type="range" min="50" max="200" :value="Math.round(defaults.coreEmblemScale * 100)" title="圆心中间校徽图片的大小（0.5x–2x，默认 1x）"><b id="coreEmblemScaleVal">{{ sizeLabel(defaults.coreEmblemScale) }}</b></div>
            </div>
          </div>

          <!-- ==================== 圆心 / 页头页尾 ==================== -->
          <div class="ctrl-section" data-tab="core"><b>圆心区域</b><i>圆 + 文案 / 仅圆 / 仅文案 / 隐藏 · 文案框尺寸</i></div>
          <div class="ctrl-box" data-tab="core">
            <div class="ctrl-cap"><b>圆心区域</b><i>CORE ZONE</i></div>
            <p class="ctrl-desc">左侧圆心区显示哪些部分：圆 + 文案 / 仅圆 / 仅文案 / 隐藏（列吃掉空白）。</p>
            <div class="ctrl-body">
              <div id="coreZoneModes" class="seg">
                <button data-coredisplay="both" :class="{ on: defaults.coreDisplay === 'both' }" title="显示圆（轨道 / 动车 / 校徽）与圆下方的校名文案">◉ 圆+节点</button>
                <button data-coredisplay="circle" :class="{ on: defaults.coreDisplay === 'circle' }" title="只显示圆，隐藏下方的校名文案">◉ 仅圆</button>
                <button data-coredisplay="title" :class="{ on: defaults.coreDisplay === 'title' }" title="只显示校名文案，隐藏圆">◉ 仅节点</button>
                <button data-coredisplay="none" :class="{ on: defaults.coreDisplay === 'none' }" title="隐藏整个圆心区域（不占位），列吃掉这块空白并带动画过渡">○ 隐藏</button>
              </div>
            </div>
          </div>
          <div class="ctrl-box wide" data-tab="core">
            <div class="ctrl-cap"><b>圆心文案框</b><i>CORE TITLE</i></div>
            <p class="ctrl-desc">圆心下方校名胶囊的宽度模式与尺寸（留空 / 0 = 自适应）。</p>
            <div class="ctrl-row">
              <span class="ctrl-label">宽度模式</span>
              <div id="coreTitleWidthModes" class="seg">
                <button data-ctitlewm="auto" :class="{ on: defaults.coreTitleWidthMode !== 'custom' }" title="宽度随校名文字自动撑开（默认）">◧ 自适应</button>
                <button data-ctitlewm="custom" :class="{ on: defaults.coreTitleWidthMode === 'custom' }" title="宽度不小于设定值；文字更长时仍自动撑开">▣ 自定义</button>
              </div>
            </div>
            <div class="ctrl-body">
              <div class="minispeed"><span>宽度</span><input class="nw-input" id="coreTitleW" type="number" min="80" max="800" step="2" :value="defaults.coreTitleWidth" title="文案框宽度下限（逻辑 px，仅自定义模式生效）"><b class="nw-now" id="coreTitleWVal">{{ defaults.coreTitleWidth }}px</b></div>
              <div class="minispeed"><span>高度</span><input class="nw-input" id="coreTitleH" type="number" min="0" max="160" step="2" :value="defaults.coreTitleHeight" title="文案框高度（逻辑 px；0 = 自适应）"><b class="nw-now" id="coreTitleHVal">{{ defaults.coreTitleHeight || '自动' }}</b></div>
              <div class="minispeed"><span>字号</span><input class="nw-input" id="coreTitleFont" type="number" min="0" max="48" step="1" :value="defaults.coreTitleFontSize" title="校名文字字号（逻辑 px；0 = 自适应）"><b class="nw-now" id="coreTitleFontVal">{{ defaults.coreTitleFontSize || '自动' }}</b></div>
              <div class="minispeed"><span>内边距</span><input class="nw-input" id="coreTitlePad" type="number" min="-1" max="80" step="1" :value="defaults.coreTitlePadX" title="文字左右内边距（逻辑 px；-1 = 自适应）"><b class="nw-now" id="coreTitlePadVal">{{ defaults.coreTitlePadX >= 0 ? defaults.coreTitlePadX + 'px' : '自动' }}</b></div>
            </div>
          </div>
          <div class="ctrl-box wide" data-tab="core">
            <div class="ctrl-cap"><b>圆心文案内容</b><i>CORE TEXTS · props</i></div>
            <p class="ctrl-desc">对应 props core-title / core-type / core-desc / core-logo；空 = 用内置文案。</p>
            <div class="ctrl-row ui-row">
              <span class="ctrl-label">标题</span>
              <input class="nw-input ctrl-text" :value="effective.coreTitle" placeholder="默认：关系图谱" @change="emitSetting('coreTitle', $event.target.value)">
              <span class="ctrl-label">类型</span>
              <input class="nw-input ctrl-text" :value="effective.coreType" placeholder="默认：核心" @change="emitSetting('coreType', $event.target.value)">
            </div>
            <div class="ctrl-row ui-row">
              <span class="ctrl-label">描述</span>
              <input class="nw-input ctrl-text" :value="effective.coreDesc" placeholder="默认：关系总览" @change="emitSetting('coreDesc', $event.target.value)">
              <span class="ctrl-label">徽标</span>
              <input class="nw-input ctrl-text" :value="effective.coreLogo" placeholder="图片地址 / dataURI，空 = 不画" @change="emitSetting('coreLogo', $event.target.value)">
            </div>
            <button type="button" class="ctrl-reset" @click="resetGroup('core')">恢复默认</button>
          </div>

          <div class="ctrl-section" data-tab="core"><b>页头页尾</b><i>画在画布里的总览条：显隐 · 纵向偏移 · 宽度 · 高度 · 对齐</i></div>
          <div class="ctrl-box wide" data-tab="core">
            <div class="ctrl-cap"><b>页头 / 页尾总览条</b><i>PAGE BARS</i></div>
            <p class="ctrl-desc">画布顶部 / 底部的汇总条（内容由页面通过 pageHeaderItems / pageFooterItems 传入）。</p>
            <div class="ctrl-row">
              <span class="ctrl-label">显示</span>
              <div id="pageHeaderModes" class="seg">
                <button data-pageheader="1" :class="{ on: defaults.pageHeaderVisible }" title="在画布内容里显示页头总览条（内容由 pageHeaderItems 传入；贴列头跟随图谱）">◉ 页头显示</button>
                <button data-pageheader="0" :class="{ on: !defaults.pageHeaderVisible }" title="隐藏页头总览条（不占位）">○ 页头隐藏</button>
              </div>
              <div id="pageFooterModes" class="seg">
                <button data-pagefooter="1" :class="{ on: defaults.pageFooterVisible }" title="在画布内容里显示页尾总览条（内容由 pageFooterItems 传入；排在全部节点之后）">◉ 页尾显示</button>
                <button data-pagefooter="0" :class="{ on: !defaults.pageFooterVisible }" title="隐藏页尾总览条（不占位）">○ 页尾隐藏</button>
              </div>
            </div>
            <div class="ctrl-sub" data-dep="pagebar">
              <div class="ctrl-row">
                <span class="ctrl-label">纵向偏移</span>
                <span class="ctrl-label" style="min-width:auto">页头下移</span>
                <input class="nw-input" id="pageHeaderOffset" type="number" min="0" max="400" step="1" :value="defaults.pageHeaderOffset || 0" title="页头整体下移量（逻辑 px，0–400）：页头条与列头 / 内容区一起下移">
                <b class="nw-now" id="pageHeaderOffsetVal" title="当前页头下移量">0px</b>
                <span class="ctrl-label" style="min-width:auto">页尾上移</span>
                <input class="nw-input" id="pageFooterOffset" type="number" min="0" max="400" step="1" :value="defaults.pageFooterOffset || 0" title="页尾整体上移量（逻辑 px，0–400）：固定高度下页尾离可视底边的距离增大（可用于避开底部工具条），内容带同步让位">
                <b class="nw-now" id="pageFooterOffsetVal" title="当前页尾上移量">0px</b>
              </div>
              <div class="ctrl-row">
                <span class="ctrl-label">宽度</span>
                <div id="pageBarWidthModes" class="seg">
                  <button data-pbwm="cols" :class="{ on: defaults.pageBarWidthMode !== 'custom' }" title="条带宽度 = 所有可见列的宽度 + 列与列之间的间距，并与列带左右对齐（随缩放 / 平移 / 隐藏列实时跟随，默认）">▥ 跟随列宽</button>
                  <button data-pbwm="custom" :class="{ on: defaults.pageBarWidthMode === 'custom' }" title="固定宽度，取右侧输入值（屏幕 px），按对齐在列带内定位">▭ 自定义</button>
                </div>
                <input class="nw-input" id="pageBarW" type="number" min="200" max="4000" step="10" :value="defaults.pageBarWidth" :disabled="defaults.pageBarWidthMode !== 'custom'" title="自定义条带宽度（屏幕 px，200–4000；仅「自定义」模式生效）">
                <b class="nw-now" id="pageBarWVal" title="当前页头/页尾宽度状态">跟随列宽</b>
              </div>
              <div class="ctrl-row">
                <span class="ctrl-label">高度</span>
                <div id="pageBarHeightModes" class="seg">
                  <button data-pbhm="auto" :class="{ on: defaults.pageBarHeightMode !== 'custom' }" title="跟随默认高度（随视口缩放，约 34–46px）">◫ 自动高度</button>
                  <button data-pbhm="custom" :class="{ on: defaults.pageBarHeightMode === 'custom' }" title="固定高度，取右侧输入值（屏幕 px）">▭ 自定义高度</button>
                </div>
                <input class="nw-input" id="pageBarH" type="number" min="20" max="120" step="1" :value="defaults.pageBarHeight" :disabled="defaults.pageBarHeightMode !== 'custom'" title="自定义条带高度（屏幕 px，20–120；仅「自定义」模式生效）">
                <b class="nw-now" id="pageBarHVal" title="当前页头/页尾高度状态">自动</b>
              </div>
              <div class="ctrl-row">
                <span class="ctrl-label">对齐</span>
                <div id="pageBarAlignModes" class="seg">
                  <button data-pba="left" :class="{ on: defaults.pageBarAlign === 'left' }" title="条带左缘对齐列带左缘（仅自定义宽度时生效）">◧ 左对齐</button>
                  <button data-pba="center" :class="{ on: defaults.pageBarAlign !== 'left' && defaults.pageBarAlign !== 'right' }" title="条带中心对齐列带中心（默认；仅自定义宽度时生效）">▣ 居中</button>
                  <button data-pba="right" :class="{ on: defaults.pageBarAlign === 'right' }" title="条带右缘对齐列带右缘（仅自定义宽度时生效）">◨ 右对齐</button>
                </div>
                <input class="nw-input" id="pageBarOffset" type="number" min="-400" max="400" step="1" :value="defaults.pageBarOffset" title="在所选对齐基础上再水平偏移（屏幕 px，正数向右；-400–400）">
                <b class="nw-now" id="pageBarOffsetVal" title="当前水平偏移（屏幕 px）">{{ defaults.pageBarOffset }}</b>
              </div>
              <p class="ctrl-dep">↑ 以上设置需先显示页头或页尾。</p>
            </div>
          </div>

          <!-- ==================== 界面 ==================== -->
          <div class="ctrl-section" data-tab="ui"><b>交互开关</b><i>拖动 / 滚轮 / 缩放（props 为硬上限，运行期只能关闭）</i></div>
          <div class="ctrl-box wide" data-tab="ui">
            <div class="ctrl-cap"><b>交互</b><i>INTERACTION</i></div>
            <p class="ctrl-desc">对应 props enable-drag / enable-wheel / enable-zoom；props 关闭时锁定。</p>
            <div class="ctrl-body">
              <div class="ui-row" v-for="it in INTERACTIONS" :key="it.key">
                <span class="ui-name">{{ it.label }}</span>
                <code class="ui-prop">{{ it.key }}</code>
                <div class="seg">
                  <button type="button" :class="{ on: effective[it.key] === true }" :disabled="capLocked(it.key)" @click="emitSetting(it.key, true)">开启</button>
                  <button type="button" :class="{ on: effective[it.key] === false }" :disabled="capLocked(it.key)" @click="emitSetting(it.key, false)">关闭</button>
                </div>
                <span v-if="capLocked(it.key)" class="ctrl-lock">{{ capReason(it.key) }}</span>
              </div>
            </div>
          </div>

          <div class="ctrl-section" data-tab="ui"><b>界面元素</b><i>工具栏 / 面板 / 列头 / 节点操作段（对应 show-* props）</i></div>
          <div class="ctrl-box wide" data-tab="ui" v-for="g in UI_GROUPS" :key="g.title">
            <div class="ctrl-cap"><b>{{ g.title }}</b><i>{{ g.en }}</i></div>
            <div class="ctrl-body">
              <div class="ui-row" v-for="it in g.items" :key="it.key">
                <span class="ui-name">{{ it.label }}</span>
                <code class="ui-prop">{{ it.key }}</code>
                <div class="seg">
                  <button type="button" :class="{ on: effective[it.key] === true }" :disabled="capLocked(it.key)" @click="emitSetting(it.key, true)">显示</button>
                  <button type="button" :class="{ on: effective[it.key] === false }" :disabled="capLocked(it.key)" @click="emitSetting(it.key, false)">隐藏</button>
                </div>
                <span v-if="capLocked(it.key)" class="ctrl-lock">{{ capReason(it.key) }}</span>
              </div>
              <div v-if="g.title === '工具栏 / 面板'" class="ui-row">
                <span class="ui-name">导出按钮位置</span>
                <code class="ui-prop">exportPos</code>
                <select class="nw-input ctrl-select" :value="effective.exportPos" @change="emitSetting('exportPos', $event.target.value)">
                  <option value="bottomright">右下角</option>
                  <option value="topright">右上角</option>
                </select>
              </div>
              <div v-if="g.title === '工具栏 / 面板'" class="ui-row">
                <span class="ui-name">设置按钮</span>
                <code class="ui-prop">showSettings</code>
                <div class="seg">
                  <button type="button" class="on" disabled>显示</button>
                  <button type="button" disabled>隐藏</button>
                </div>
                <span class="ctrl-lock">{{ capReason('showSettings') }}</span>
              </div>
            </div>
            <p v-if="g.title === '工具栏 / 面板'" class="ctrl-note">图例 / 鸟瞰图默认展开由 props legend-open / bird-open 控制（初始化生效）。</p>
          </div>

          <div class="ctrl-section" data-tab="ui"><b>高亮与搜索</b><i>高亮范围 · 专注 · 搜索匹配</i></div>
          <div class="ctrl-box" data-tab="ui">
            <div class="ctrl-cap"><b>高亮模式</b><i>HIGHLIGHT</i></div>
            <p class="ctrl-desc">点击节点时高亮的范围：仅直接相邻，或沿血缘链的全部祖先 + 后代。</p>
            <div class="ctrl-body">
              <div id="highlightModes" class="seg">
                <button data-hl="adjacent" :class="{ on: defaults.highlightMode === 'adjacent' }" title="只高亮与选中节点直接相连的边（一跳）">◉ 相邻节点</button>
                <button data-hl="lineage" :class="{ on: defaults.highlightMode === 'lineage' }" title="沿直系血缘链：全部祖先 + 全部后代，不横向扩散">◉ 全关联节点</button>
              </div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="ui">
            <div class="ctrl-cap"><b>高亮节点</b><i>FOCUS</i></div>
            <p class="ctrl-desc">高亮时：不关联的节点是淡出显示（不专注），还是直接隐藏（专注）。</p>
            <div class="ctrl-body">
              <div id="highlightFocusModes" class="seg">
                <button data-focus="fade" :class="{ on: !defaults.highlightFocus }" title="不关联的节点只是降低透明度，仍然可见（原有行为）">◐ 不专注</button>
                <button data-focus="focus" :class="{ on: defaults.highlightFocus }" title="只显示关联节点，不关联的节点隐藏；点击空白处恢复全部">◉ 专注</button>
              </div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="ui">
            <div class="ctrl-cap"><b>搜索高亮</b><i>SEARCH</i></div>
            <p class="ctrl-desc">搜索时是否只亮匹配节点（其余节点 / 连线淡出），或整体不淡化。</p>
            <div class="ctrl-body">
              <div id="searchHlModes" class="seg">
                <button data-searchhl="focus" :class="{ on: defaults.searchHighlight === 'focus' }" title="搜索时所有连线降低透明度，匹配节点高亮、其余节点淡出">◉ 只亮匹配</button>
                <button data-searchhl="keep" :class="{ on: defaults.searchHighlight === 'keep' }" title="搜索时不降低节点 / 连线透明度（默认）">◉ 不淡化</button>
              </div>
            </div>
          </div>
          <div class="ctrl-box" data-tab="ui">
            <div class="ctrl-cap"><b>搜索匹配</b><i>SEARCH MATCH</i></div>
            <p class="ctrl-desc">搜索时匹配哪些字段：仅节点名称（精确），或名称 / 来源 / 描述等全部字段。</p>
            <div class="ctrl-body">
              <div id="searchMatchModes" class="seg">
                <button data-searchmatch="name" :class="{ on: defaults.searchMatch === 'name' }" title="只匹配节点名称（默认精确匹配）">◉ 精确匹配</button>
                <button data-searchmatch="all" :class="{ on: defaults.searchMatch === 'all' }" title="匹配名称、来源、描述等所有字段">◉ 全字段</button>
              </div>
            </div>
          </div>

          <div class="ctrl-section" data-tab="ui"><b>控件位置</b><i>搜索栏 / 缩放组 / 功能按钮的位置</i></div>
          <div class="ctrl-box wide" data-tab="ui">
            <div class="ctrl-cap"><b>控件位置</b><i>POSITION</i></div>
            <p class="ctrl-desc">搜索栏、缩放组、右下角功能按钮组的停靠方位；选「自定义」时取右侧 X / Y 偏移（屏幕 px）。</p>
            <div class="pos-row">
              <span>搜索栏</span>
              <div id="searchPosModes" class="seg">
                <button data-spos="tl" title="左上角">↖ 左上</button>
                <button data-spos="tc" title="顶部居中">↑ 上中</button>
                <button data-spos="tr" title="右上角">↗ 右上</button>
                <button data-spos="bl" title="左下角">↙ 左下</button>
                <button data-spos="bc" title="底部居中（默认）">↓ 下中</button>
                <button data-spos="br" title="右下角">↘ 右下</button>
                <button data-spos="custom" title="自定义：取右侧 X / Y 偏移（屏幕 px）">✎ 自定义</button>
              </div>
              <input class="nw-input" id="searchPosX" type="number" min="-2000" max="4000" step="1" value="0" title="自定义 X（屏幕 px，相对画布左缘）">
              <input class="nw-input" id="searchPosY" type="number" min="-2000" max="3000" step="1" value="0" title="自定义 Y（屏幕 px，相对画布顶缘）">
            </div>
            <div class="pos-row">
              <span>缩放组</span>
              <div id="zoomPosModes" class="seg">
                <button data-zpos="tl" title="左上角">↖ 左上</button>
                <button data-zpos="tc" title="顶部居中">↑ 上中</button>
                <button data-zpos="tr" title="右上角">↗ 右上</button>
                <button data-zpos="bl" title="左下角（默认）">↙ 左下</button>
                <button data-zpos="bc" title="底部居中">↓ 下中</button>
                <button data-zpos="br" title="右下角">↘ 右下</button>
                <button data-zpos="custom" title="自定义：取右侧 X / Y 偏移（屏幕 px）">✎ 自定义</button>
              </div>
              <input class="nw-input" id="zoomPosX" type="number" min="-2000" max="4000" step="1" value="0" title="自定义 X（屏幕 px，相对画布左缘）">
              <input class="nw-input" id="zoomPosY" type="number" min="-2000" max="3000" step="1" value="0" title="自定义 Y（屏幕 px，相对画布顶缘）">
            </div>
            <div class="pos-row">
              <span>功能按钮组</span>
              <div id="toolsPosModes" class="seg">
                <button data-tpos="tl" title="左上角">↖ 左上</button>
                <button data-tpos="tc" title="顶部居中">↑ 上中</button>
                <button data-tpos="tr" title="右上角">↗ 右上</button>
                <button data-tpos="bl" title="左下角">↙ 左下</button>
                <button data-tpos="bc" title="底部居中">↓ 下中</button>
                <button data-tpos="br" title="右下角（默认）">↘ 右下</button>
                <button data-tpos="custom" title="自定义：取右侧 X / Y 偏移（屏幕 px）">✎ 自定义</button>
              </div>
              <input class="nw-input" id="toolsPosX" type="number" min="-2000" max="4000" step="1" value="0" title="自定义 X（屏幕 px，相对画布左缘）">
              <input class="nw-input" id="toolsPosY" type="number" min="-2000" max="3000" step="1" value="0" title="自定义 Y（屏幕 px，相对画布顶缘）">
            </div>
          </div>

          <!-- 旧「按钮显隐」段：不再作为操作入口（由上面的界面元素页签统一接管）；
               保留在 DOM 里是为了让引擎 bindToolbar 的既有绑定继续可用（隐藏、不可见）。 -->
          <div class="ctrl-box wide" data-tab="legacy" aria-hidden="true">
            <div class="ctrl-cap"><b>按钮显隐（旧）</b><i>LEGACY</i></div>
            <div class="ctrl-body">
              <div id="btnVisModes" class="seg">
                <button data-vis="legend">图例</button>
                <button data-vis="bird">鸟瞰图</button>
                <button data-vis="export">导出</button>
                <button data-vis="import">导入</button>
                <button data-vis="settings">设置</button>
                <button data-vis="full">全屏</button>
                <button data-vis="zoomin">放大</button>
                <button data-vis="zoomout">缩小</button>
                <button data-vis="zoomreset">重置</button>
                <button data-vis="zoomslider">进度</button>
              </div>
            </div>
          </div>

          <!-- ==================== 主题 ==================== -->
          <div class="ctrl-section" data-tab="theme"><b>主题与皮肤</b><i>节点 / 列头 / 圆心 / 轨道 / 动车 / 操作栏 / 调色板</i></div>
          <div class="ctrl-box wide" data-tab="theme">
            <div class="ctrl-cap"><b>快捷预设</b><i>PRESET</i></div>
            <p class="ctrl-desc">一键切换整套皮肤（也可下面逐项调整）。</p>
            <div class="ctrl-body">
              <div class="seg">
                <button type="button" @click="applyThemePreset('glass')">玻璃浅色</button>
                <button type="button" @click="applyThemePreset('light')">浅色</button>
                <button type="button" @click="applyThemePreset('dark')">深色</button>
              </div>
              <button type="button" class="ctrl-reset" @click="resetGroup('theme')">恢复默认</button>
            </div>
          </div>
          <div class="ctrl-box wide" data-tab="theme">
            <div class="ctrl-cap"><b>皮肤逐项</b><i>SKINS</i></div>
            <div class="ctrl-body ui-rows">
              <div class="ui-row" v-for="f in SKIN_FIELDS" :key="f.key">
                <span class="ui-name">{{ f.label }}</span>
                <code class="ui-prop">{{ f.key }}</code>
                <select class="nw-input ctrl-select" :value="effective[f.key]" @change="emitSetting(f.key, $event.target.value)">
                  <option v-for="o in f.options" :key="o[0]" :value="o[0]">{{ o[1] }}</option>
                </select>
              </div>
            </div>
            <p class="ctrl-note">column-colors / wire-colors 为数据 props，请通过页面 props 配置。</p>
          </div>

          <!-- ==================== 导出 ==================== -->
          <div class="ctrl-section" data-tab="export"><b>导出设置</b><i>版本 · 文件名 · 格式白名单 · 档位与弹窗区块</i></div>
          <div class="ctrl-box wide" data-tab="export">
            <div class="ctrl-cap"><b>基本信息</b><i>EXPORT</i></div>
            <div v-if="exportLocked" class="ctrl-lock">{{ capReason('showExport') }}</div>
            <div class="ctrl-row ui-row">
              <span class="ctrl-label">弹窗版本</span>
              <select class="nw-input ctrl-select" :value="effective.exportVariant" :disabled="exportLocked" @change="emitSetting('exportVariant', $event.target.value)">
                <option value="simple">简约（simple）</option>
                <option value="classic">复刻（classic）</option>
              </select>
              <span class="ctrl-label">文件名</span>
              <input class="nw-input ctrl-text" :value="effective.exportName" :disabled="exportLocked" placeholder="不含扩展名" @change="emitSetting('exportName', $event.target.value)">
            </div>
            <div class="ctrl-row ui-row">
              <span class="ctrl-label">标题</span>
              <input class="nw-input ctrl-text" :value="effective.exportTitle" :disabled="exportLocked" @change="emitSetting('exportTitle', $event.target.value)">
              <span class="ctrl-label">提示</span>
              <input class="nw-input ctrl-text" :value="effective.exportHint" :disabled="exportLocked" placeholder="空 = 不显示" @change="emitSetting('exportHint', $event.target.value)">
            </div>
          </div>
          <div class="ctrl-box wide" data-tab="export">
            <div class="ctrl-cap"><b>格式白名单</b><i>FORMATS</i></div>
            <p class="ctrl-desc">只能在 props export-formats 白名单内勾选。</p>
            <div class="ctrl-body">
              <label v-for="f in EXPORT_FORMATS" :key="f[0]" class="ui-check">
                <input
                  type="checkbox"
                  :checked="isFormatOn(f[0])"
                  :disabled="exportLocked || !formatAllowed(f[0])"
                  @change="toggleExportFormat(f[0], $event.target.checked)"
                >
                <span>{{ f[1] }}</span>
              </label>
            </div>
            <div class="ctrl-body">
              <div class="ui-row" v-for="it in EXPORT_TOGGLES" :key="it.key">
                <span class="ui-name">{{ it.label }}</span>
                <code class="ui-prop">{{ it.key }}</code>
                <div class="seg">
                  <button type="button" :class="{ on: effective[it.key] === true }" :disabled="exportLocked" @click="emitSetting(it.key, true)">显示</button>
                  <button type="button" :class="{ on: effective[it.key] === false }" :disabled="exportLocked" @click="emitSetting(it.key, false)">隐藏</button>
                </div>
              </div>
            </div>
          </div>
          <div class="ctrl-box wide" data-tab="export">
            <div class="ctrl-cap"><b>图片档位</b><i>SCALE</i></div>
            <div class="ctrl-body">
              <span class="ctrl-label">默认 PNG</span>
              <select class="nw-input ctrl-select" :value="effective.exportDefaultPngScale" :disabled="exportLocked || effective.exportShowScale === false" @change="emitSetting('exportDefaultPngScale', Number($event.target.value))">
                <option v-for="o in scaleOpts(caps.exportPngScales && caps.exportPngScales.options)" :key="o.value" :value="o.value">{{ o.label }}</option>
              </select>
              <span class="ctrl-label">默认 SVG</span>
              <select class="nw-input ctrl-select" :value="effective.exportDefaultSvgSize" :disabled="exportLocked || effective.exportShowScale === false" @change="emitSetting('exportDefaultSvgSize', Number($event.target.value))">
                <option v-for="o in scaleOpts(caps.exportSvgSizes && caps.exportSvgSizes.options)" :key="o.value" :value="o.value">{{ o.label }}</option>
              </select>
            </div>
            <p class="ctrl-note">export-fields / export-filtering 为数据 / 函数 props，请通过页面 props 配置。</p>
            <button type="button" class="ctrl-reset" @click="resetGroup('export')">恢复默认</button>
          </div>

          <!-- ==================== 加载 ==================== -->
          <div class="ctrl-section" data-tab="loading"><b>加载进度</b><i>数据阶段 + 渲染阶段：显示策略 · 样式 · 阈值 · 文案</i></div>
          <div class="ctrl-box wide" data-tab="loading">
            <div class="ctrl-cap"><b>显示策略</b><i>LOADING</i></div>
            <p class="ctrl-desc">auto：渐进式构建或节点数达到阈值才显示；always 总是；off 关闭自动进度（宿主 loading 仍可显示）。</p>
            <div v-if="caps.loadingLocked" class="ctrl-lock">宿主已通过 :loading="false" 强制关闭内置加载层；请在页面 props 中打开。</div>
            <div class="ctrl-body ui-rows">
              <div class="ui-row">
                <span class="ui-name">显示</span>
                <div class="seg">
                  <button type="button" :class="{ on: loadingConfig.mode === 'auto' }" :disabled="caps.loadingLocked" @click="emitLoading({ loadingMode: 'auto' })">自动</button>
                  <button type="button" :class="{ on: loadingConfig.mode === 'always' }" :disabled="caps.loadingLocked" @click="emitLoading({ loadingMode: 'always' })">总是</button>
                  <button type="button" :class="{ on: loadingConfig.mode === 'off' }" :disabled="caps.loadingLocked" @click="emitLoading({ loadingMode: 'off' })">关闭</button>
                </div>
              </div>
              <div class="ui-row">
                <span class="ui-name">样式</span>
                <div class="seg">
                  <button type="button" :class="{ on: loadingConfig.style === 'bar' }" :disabled="caps.loadingLocked || loadingConfig.mode === 'off'" @click="emitLoading({ loadingStyle: 'bar' })">进度条</button>
                  <button type="button" :class="{ on: loadingConfig.style === 'ring' }" :disabled="caps.loadingLocked || loadingConfig.mode === 'off'" @click="emitLoading({ loadingStyle: 'ring' })">环形</button>
                </div>
              </div>
              <div class="ui-row">
                <span class="ui-name">节点阈值</span>
                <input class="nw-input" type="number" min="0" step="100" :value="loadingConfig.threshold" :disabled="caps.loadingLocked || loadingConfig.mode !== 'auto'" title="auto：节点总数达到该值才显示（渐进式构建始终显示）" @change="emitLoading({ loadingThreshold: Math.max(0, Number($event.target.value) || 0) })">
              </div>
              <div class="ui-row">
                <span class="ui-name">最短展示</span>
                <input class="nw-input" type="number" min="0" step="50" :value="loadingConfig.minMs" :disabled="caps.loadingLocked || loadingConfig.mode === 'off'" title="最短展示时长（ms），避免小图一闪而过" @change="emitLoading({ loadingMinMs: Math.max(0, Number($event.target.value) || 0) })">
                <span class="ui-unit">ms</span>
              </div>
              <div class="ui-row">
                <span class="ui-name">预览</span>
                <button type="button" class="ctrl-preview" :disabled="caps.loadingLocked" title="按当前样式 / 文案播放一次加载过程（不重新拉数据）" @click="emitLoadingPreview">播放加载过程</button>
                <span class="ui-unit">检查进度条 / 环形与文案</span>
              </div>
            </div>
          </div>
          <div class="ctrl-box wide" data-tab="loading">
            <div class="ctrl-cap"><b>文案</b><i>TEXTS</i></div>
            <p class="ctrl-desc">留空 = 使用内置文案（displayTexts.loading）。</p>
            <div class="ctrl-body ui-rows">
              <div class="ui-row">
                <span class="ui-name">标题</span>
                <input class="nw-input ctrl-text" :value="loadingConfig.titleOverride" :disabled="caps.loadingLocked || loadingConfig.mode === 'off'" :placeholder="loadingTexts.title" @change="emitLoading({ loadingTitle: $event.target.value })">
              </div>
              <div class="ui-row">
                <span class="ui-name">数据阶段</span>
                <input class="nw-input ctrl-text" :value="loadingConfig.dataTextOverride" :disabled="caps.loadingLocked || loadingConfig.mode === 'off'" :placeholder="loadingTexts.data" @change="emitLoading({ loadingDataText: $event.target.value })">
              </div>
              <div class="ui-row">
                <span class="ui-name">渲染阶段</span>
                <input class="nw-input ctrl-text" :value="loadingConfig.renderTextOverride" :disabled="caps.loadingLocked || loadingConfig.mode === 'off'" :placeholder="loadingTexts.render" @change="emitLoading({ loadingRenderText: $event.target.value })">
              </div>
              <div class="ui-row">
                <span class="ui-name">完成文案</span>
                <input class="nw-input ctrl-text" :value="loadingConfig.doneTextOverride" :disabled="caps.loadingLocked || loadingConfig.mode === 'off'" :placeholder="loadingTexts.done" @change="emitLoading({ loadingDoneText: $event.target.value })">
              </div>
            </div>
            <p class="ctrl-note">当前节点数 {{ caps.nodeCount || 0 }}；渐进式构建{{ caps.progressive ? '已开启' : '未开启' }}。宿主也可通过 props loading / 方法 showLoading() / setLoadingProgress() 接管。</p>
            <button type="button" class="ctrl-reset" @click="resetGroup('loading')">恢复默认</button>
          </div>
        </div>
      </div>
      <div class="ctrl-foot">
        <button id="btnPlay" class="btn on"><span class="ic">⏸</span><span>暂停</span></button>
      </div>
    </div>
  </div>
</template>

<script>
import { DISPLAY_TEXTS } from '@graph/radial-graph/core/config/displayTexts';
import { colGapPxOf } from '@graph/radial-graph/core/engine/spacing';

import { DEFAULT_CTRL } from '@graph/radial-graph/core/ctrl';

/** 设置弹窗页签（全部用 v-show 隐藏；引擎绑定按 id 查询，隐藏不影响绑定） */
const TABS = [
  { id: 'layout', label: '布局' },
  { id: 'nodes', label: '节点列头' },
  { id: 'wires', label: '连线' },
  { id: 'trains', label: '轨道动车' },
  { id: 'core', label: '圆心页头' },
  { id: 'ui', label: '界面' },
  { id: 'theme', label: '主题' },
  { id: 'export', label: '导出' },
  { id: 'loading', label: '加载' }
];

/** 界面元素开关（对应 props show-* / 行为布尔） */
const UI_GROUPS = [
  {
    title: '工具栏 / 面板',
    en: 'TOOLBAR',
    items: [
      { key: 'showSearch', label: '搜索框' },
      { key: 'showFullscreen', label: '全屏' },
      { key: 'showLegend', label: '图例' },
      { key: 'showBirdView', label: '鸟瞰图' },
      { key: 'showZoomControl', label: '缩放控件' },
      { key: 'showExport', label: '导出' },
      { key: 'showImport', label: '导入' }
    ]
  },
  {
    title: '列头操作',
    en: 'COLUMN',
    items: [
      { key: 'showColumnCount', label: '数量胶囊' },
      { key: 'showColumnAdd', label: '新增' },
      { key: 'showColumnImport', label: '导入' },
      { key: 'showColumnExport', label: '导出' },
      { key: 'showColumnFilter', label: '筛选漏斗' }
    ]
  },
  {
    title: '节点操作',
    en: 'NODE',
    items: [
      { key: 'showNodeDrag', label: '拖动换序' },
      { key: 'showNodeCheckbox', label: '多选框' },
      { key: 'showNodeRadio', label: '单选框' },
      { key: 'showNodeAdd', label: '新增' },
      { key: 'addAskPosition', label: '新增先选位置' },
      { key: 'showNodeInfo', label: '详情' },
      { key: 'showNodeEdit', label: '编辑' },
      { key: 'showNodeDelete', label: '删除' },
      { key: 'showNodeJump', label: '查看总览' },
      { key: 'nativeDrawer', label: '内置详情卡片' },
      { key: 'keepViewOnDataChange', label: '刷新保留视图' }
    ]
  }
];

const INTERACTIONS = [
  { key: 'enableDrag', label: '拖动 / 平移' },
  { key: 'enableWheel', label: '滚轮滚动列' },
  { key: 'enableZoom', label: '缩放' }
];

const SKIN_FIELDS = [
  {
    key: 'nodeSkin',
    label: '节点卡片',
    options: [
      ['glass', '玻璃'], ['light', '浅色'], ['dark', '深色'],
      ['ticket', '票券'], ['stack', '层叠'], ['tab', '标签'], ['fold', '折页'], ['organic', '柔边'], ['train', '列车']
    ]
  },
  { key: 'headSkin', label: '列头', options: [['light', '浅色'], ['dark', '深色']] },
  { key: 'coreSkin', label: '圆心区域', options: [['light', '浅色'], ['dark', '深色']] },
  { key: 'trackSkin', label: '轨道', options: [['light', '浅色'], ['dark', '深色']] },
  { key: 'trainSkin', label: '动车', options: [['light', '浅色'], ['dark', '深色']] },
  { key: 'pillSkin', label: '悬停操作栏', options: [['', '跟随节点'], ['glass', '玻璃'], ['light', '浅色'], ['dark', '深色']] },
  { key: 'palette', label: '调色板', options: [['light', '浅色'], ['dark', '深色']] }
];

const EXPORT_FORMATS = [
  ['svg', 'SVG'], ['png', 'PNG'], ['xlsx', 'Excel'], ['xmind', 'XMind'],
  ['pdf', 'PDF'], ['word', 'Word'], ['json', 'JSON']
];

const EXPORT_TOGGLES = [
  { key: 'exportShowSvg', label: 'SVG' },
  { key: 'exportShowPng', label: 'PNG' },
  { key: 'exportShowXlsx', label: 'Excel' },
  { key: 'exportShowXmind', label: 'XMind' },
  { key: 'exportShowPdf', label: 'PDF' },
  { key: 'exportShowWord', label: 'Word' },
  { key: 'exportShowJson', label: 'JSON' },
  { key: 'exportShowSearch', label: '弹窗搜索框' },
  { key: 'exportShowColumns', label: '列选择' },
  { key: 'exportShowFields', label: '属性列' },
  { key: 'exportShowCheckboxes', label: '勾选框' },
  { key: 'exportShowScale', label: '图片档位' },
  { key: 'exportSupportsPicked', label: '按选择导出' },
  { key: 'exportSupportsLive', label: '按如图导出' },
  { key: 'exportSupportsBatch', label: '逐节点导出' },
  { key: 'exportColumnOnly', label: '只在列上勾选' }
];

/**
 * 运行控制设置弹窗：内容/动车/圆心的方向与速度、动车显隐与大小、轨道样式/宽度/大小/圆弧度、
 * 节点间距、列头显示、连线、圆心区域、暂停。
 * 所有初始值均来自上方 DEFAULT_CTRL；新增的「界面 / 主题 / 导出 / 加载」页签由 Vue 直接受控，
 * 通过事件把运行期覆盖回传给 index.vue（props 仍是硬上限，见 caps）。
 */
export default {
  name: 'ControlModal',
  props: {
    /** 设置功能开关；关闭时强制收起弹窗（入口按钮的显隐在 GraphStage） */
    showSettings: {
      type: Boolean,
      default: false
    },
    /**
     * 页面传入的运行控制预设（= index.vue 的 ctrlOptions）：面板的初始选中 / 数值按它显示。
     * 不传时退回 DEFAULT_CTRL；否则页面预设（如 layoutMode='list'）会让面板与图谱对不上。
     */
    presets: {
      type: Object,
      default: () => ({})
    },
    /** props 硬上限说明：{ [key]: { locked, reason }, canEdit, loadingLocked, nodeCount, progressive, exportFormats... } */
    caps: {
      type: Object,
      default: () => ({})
    },
    /** 运行期有效值（面板开关 / 下拉的当前状态） */
    effective: {
      type: Object,
      default: () => ({})
    },
    /** 加载层当前配置（含内置文案回落） */
    loadingConfig: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {
      tab: 'layout',
      TABS,
      UI_GROUPS,
      INTERACTIONS,
      SKIN_FIELDS,
      EXPORT_FORMATS,
      EXPORT_TOGGLES
    };
  },
  computed: {
    /** 初始展示用的配置：DEFAULT_CTRL 叠加页面预设（不修改 DEFAULT_CTRL 本身） */
    defaults() {
      return Object.assign({}, DEFAULT_CTRL, this.presets || {});
    },
    /** 「列间距」滑杆对应的逻辑 px 缝隙（初始展示用，运行期由引擎同步） */
    colGapPx() {
      return colGapPxOf(this.defaults.colSpacing);
    },
    loadingTexts() {
      return DISPLAY_TEXTS.loading;
    },
    /** 导出页签是否整体锁定（props show-export=false） */
    exportLocked() {
      return !!(this.caps && this.caps.showExport && this.caps.showExport.locked);
    }
  },
  watch: {
    showSettings(val) {
      if (!val && this.$el && this.$el.classList) this.$el.classList.remove('show');
    }
  },
  methods: {
    /** 硬上限：该开关是否被 props / 登录态锁定 */
    capLocked(key) {
      const cap = this.caps && this.caps[key];
      return !!(cap && cap.locked);
    },
    capReason(key) {
      const cap = this.caps && this.caps[key];
      return (cap && cap.reason) || '';
    },
    /** 提交单个 props 运行期覆盖 */
    emitSetting(key, value) {
      if (this.capLocked(key)) return;
      this.$emit('settings-change', { key, value });
    },
    /** 提交加载层配置覆盖（可只传变化的键） */
    emitLoading(patch) {
      if (!patch) return;
      this.$emit('loading-change', patch);
    },
    /** 「加载」页签预览：让 index.vue 用当前配置播放一次加载过程 */
    emitLoadingPreview() {
      this.$emit('loading-preview');
    },
    /** 恢复某一组的运行期覆盖 */
    resetGroup(group) {
      this.$emit('settings-reset', { group });
    },
    /** 一键切换整套皮肤 */
    applyThemePreset(mode) {
      const dark = mode === 'dark';
      this.emitSetting('nodeSkin', mode === 'glass' ? 'glass' : (dark ? 'dark' : 'light'));
      ['headSkin', 'coreSkin', 'trackSkin', 'trainSkin'].forEach((key) => {
        this.emitSetting(key, dark ? 'dark' : 'light');
      });
      this.emitSetting('palette', dark ? 'dark' : 'light');
      this.emitSetting('pillSkin', '');
    },
    /** 导出档位数组归一化：数字或 { value, label } → [{ value, label }] */
    scaleOpts(list) {
      return (list || []).map((item) => {
        if (item && typeof item === 'object') {
          return { value: item.value, label: item.label || String(item.value) };
        }
        return { value: item, label: String(item) };
      });
    },
    formatAllowed(value) {
      const opts = (this.caps && this.caps.exportFormats && this.caps.exportFormats.options) || [];
      return opts.indexOf(value) >= 0;
    },
    isFormatOn(value) {
      return ((this.effective && this.effective.exportFormats) || []).indexOf(value) >= 0;
    },
    /** 勾选 / 取消某导出格式（结构是 props 白名单内的子集） */
    toggleExportFormat(value, checked) {
      if (this.exportLocked || !this.formatAllowed(value)) return;
      const current = ((this.effective && this.effective.exportFormats) || []).slice();
      const idx = current.indexOf(value);
      if (checked && idx < 0) current.push(value);
      if (!checked && idx >= 0) current.splice(idx, 1);
      this.$emit('settings-change', { key: 'exportFormats', value: current });
    },
    /** 速度显示：0 = 停，其余保留一位小数 */
    speedLabel(v) {
      return v === 0 ? DISPLAY_TEXTS.controls.stopped : v.toFixed(1) + DISPLAY_TEXTS.controls.speedSuffix;
    },
    /** 倍率显示：保留两位小数 */
    sizeLabel(v) {
      return v.toFixed(2) + 'x';
    },
    /** 圆弧度：0 就是一条直线，直接标「直线」而不是 0.00x */
    bendLabel(v) {
      return v > 0 ? v.toFixed(2) + 'x' : '直线';
    },
    /** 控制点纵向偏移：带符号倍率，正值显式加 + */
    signedLabel(v) {
      return (v > 0 ? '+' : '') + v.toFixed(2) + 'x';
    }
  }
};
</script>
