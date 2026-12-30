<template>
  <div class="map-demo" :data-theme="theme" :style="themeVars">
    <!-- 功能面板：全地图统一复用 MapFeaturePanel 组件 -->
    <map-feature-panel
      :visible="featureOpen"
      :state="panelState"
      :texture-options="TEXTURE_OPTIONS"
      :region-scale-default="regionScaleDefault"
      :palette="basePalette"
      @close="featureOpen = false"
      @refresh="refreshMap"
      @angle-change="onViewAngleChange"
    >
    </map-feature-panel>

    <section ref="mapCard" class="md-map-card" :class="{ 'is-fullscreen': isFullscreen }">
      <region-map-3d
        ref="mapRef"
        v-model:path="drillPath"
        :map-loader="loadMapData"
        :points="points"
        :rotate-mode="rotateMode"
        :hidden-groups="hiddenGroups"
        :hover-focus="hoverFocus"
        :palette="palette"
        :map-texture="mapTexture"
        :markers="visibleMarkers"
        :fly-lines="visibleFlyLines"
        :show-pillars="showPillars"
        :show-background="showBackground"
        :show-hex="showHex"
        :show-compass="showCompass"
        :show-edge-glow="showEdgeGlow"
        :scene-rain="sceneRain"
        :scene-snow="sceneSnow"
        :scene-wind="sceneWind"
        :scene-sun="sceneSun"
        :scene-cloud="sceneCloud"
        :scene-tech="sceneTech"
        :scene-particles="sceneParticles"
        :pillar-style="pillarStyle"
        :pillar-label-style="pillarLabelStyle"
        :pillar-label-color="pillarLabelColor"
        :pillar-label-light="pillarLabelLight"
        :region-label-style="regionLabelStyle"
        :marker-label-style="markerLabelStyle"
        :ripple-label-style="rippleLabelStyle"
        :marker-style="markerStyle"
        :ripple-style="rippleStyle"
        :marker-size="markerSize"
        :ripple-size="rippleSize"
        :pillar-size="pillarSize"
        :fly-line-size="flyLineSize"
        :edge-glow-size="edgeGlowSize"
        :text-size="textSize"
        :text-color="textColor"
        :text-stroke-color="textStrokeColor"
        :fly-line-style="flyLineStyle"
        :edge-glow-style="edgeGlowStyle"
        :background-style="backgroundStyle"
        :static-background-style="staticBackgroundStyle"
        :compass-style="compassStyle"
        :decor-size="decorSize"
        :static-bg-size="staticBgSize"
        :dynamic-bg-size="dynamicBgSize"
        :default-pitch="viewPitch"
        :default-yaw="viewYaw"
        :ring-textures="ringTextures"
        :show-region-labels="showRegionLabels"
        :show-pillar-labels="showPillarLabels"
        :show-marker-labels="showMarkerLabels"
        :show-ripple-labels="showRippleLabels"
        :show-tooltip="showTooltip"
        :lift-on-hover="liftOnHover"
        :region-data="activeRegionData"
        :region-color-scale="activeRegionColorScale"
        :map-gradient="mapGradient"
        :map-gradient-colors="mapGradientColors"
        :inner-wall="innerWall"
        :base-color="baseColor"
        :region-border-color="regionBorderColor"
        :lift-border-color="liftBorderColor"
        :outer-border-width="outerBorderWidth"
        :outer-border-color="outerBorderColor"
        :show-base="showBase"
        :base-opacity="baseOpacity"
        :map-reveal-instant="mapRevealInstant"
        :map-only-instant="mapOnlyInstant"
        :drillable-adcodes="ds.drillableAdcodes"
        :drillable-levels="ds.drillableLevels"
        marker-unit-name="双高院校"
        @select="onSelect"
        @stats="onStats"
        @zoom-change="zoomPct = $event"
      />

      <!-- 右上角工具条：缩放 + 平移 / 旋转分段切换 + 聚焦 / 复位 -->
      <div class="md-tools" :class="{ 'is-fixed': toolbarFollowTheme === false }" role="toolbar" aria-label="地图控制" title="地图控制：缩放 / 平移旋转 / 聚焦 / 复位 / 刷新">
        <div class="md-zoom" role="group" aria-label="缩放">
          <button type="button" class="md-tool" aria-label="缩小" title="缩小" @click="zoomBy(-10)">−</button>
          <button type="button" class="md-tool md-pct" aria-label="恢复 100%" title="恢复缩放 100%" @click="setZoom(100)">{{ zoomPct }}%</button>
          <button type="button" class="md-tool" aria-label="放大" title="放大" @click="zoomBy(10)">+</button>
        </div>
        <i class="md-sep" aria-hidden="true" />
        <div class="md-modes" role="group" aria-label="鼠标左键拖动模式">
          <button
            type="button"
            class="md-mode"
            :class="{ on: dragMode === 'pan' }"
            :aria-pressed="dragMode === 'pan'"
            title="左键拖动平移地图位置"
            @click="dragMode = 'pan'"
          ><span class="md-mode-ico" aria-hidden="true">✥</span>平移</button>
          <button
            type="button"
            class="md-mode"
            :class="{ on: dragMode === 'rotate' }"
            :aria-pressed="dragMode === 'rotate'"
            title="左键拖动旋转地图视角"
            @click="dragMode = 'rotate'"
          ><span class="md-mode-ico" aria-hidden="true">↻</span>旋转</button>
        </div>
        <i class="md-sep" aria-hidden="true" />
        <button type="button" class="md-tool md-toggle" :class="{ on: hoverFocus }" :aria-pressed="hoverFocus" title="聚焦模式：悬停板块时只显示当前板块的柱状、散点等内容，其它板块淡出并隐藏" @click="hoverFocus = !hoverFocus">聚焦</button>
        <button type="button" class="md-tool" title="复位：回到默认视角与位置" @click="resetView">复位</button>
        <button type="button" class="md-tool md-tool-refresh" title="按当前开关与样式重播整套出场动画（不清空按钮状态）" @click="refreshMap">刷新</button>
        <button type="button" class="md-tool" title="导出地图（PNG 图片 / Excel 表格 / JSON 数据）" @click="openExport">导出</button>
        <button type="button" class="md-tool" title="导入地图数据（JSON 数据快照 / Excel .xlsx）" @click="openImport">导入</button>
        <button type="button" class="md-tool" :title="isFullscreen ? '退出全屏' : '全屏显示地图'" @click="toggleFullscreen">{{ isFullscreen ? '退出全屏' : '全屏' }}</button>
      </div>

      <!-- 功能开关：浮在底部居中 -->
      <button type="button" class="md-fab" title="打开功能开关面板（图层 / 样式 / 尺寸 / 文字 / 贴图 / 主题色）" @click="featureOpen = true">功能开关</button>

      <!-- 返回按钮：左上角（参照项目样式） -->
      <button v-if="drillPath.length > 1" type="button" class="md-back" title="返回上一级地图" @click="goBack">← {{ drillPath.length > 2 ? '返回上一级' : ds.backRootLabel }}</button>

      <!-- 左下角：当前区域（参照项目样式：胶囊副标题 + 大号渐变区域名） -->
      <div v-if="regionTextCfg.show !== false" class="md-region-name" :class="{ 'has-rt-color': !!regionTextCfg.color, 'has-rt-shadow': !!regionTextCfg.shadow, 'has-rt-aux-color': !!regionTextCfg.auxColor }" :style="regionTextStyle" aria-live="polite">
        <span v-if="regionTextCfg.auxText" class="md-region-sub">{{ regionTextCfg.auxText }}</span>
        <b v-if="regionTextCfg.showMain !== false">{{ regionTextCfg.text }}</b>
        <span v-if="regionTextCfg.showSub !== false && regionTextCfg.subText" class="md-region-sub-en">{{ regionTextCfg.subText }}</span>
      </div>

      <!-- 右下角：图例（6 组，点击切换显隐；由功能栏「图例」开关控制显示） -->
      <div v-show="showLegend && hasLegendLayers" class="md-legend" role="group" aria-label="图例">
        <div class="md-legend-head">图例<span>点击切换显隐</span></div>
                <template v-if="showPillars">
        <div class="md-legend-list">
          <button
            v-for="g in GROUPS"
            :key="g.key"
            type="button"
            class="md-lg"
            :class="{ off: hiddenGroups.includes(g.key) }"
            :aria-pressed="!hiddenGroups.includes(g.key)"
            :title="`点击隐藏 / 显示${g.label}`"
            @click="toggleGroup(g.key)"
          >
            <i class="md-dot" :class="`md-dot--${pillarStyle}`" :style="{ '--dot-light': g.light, '--dot-color': g.color }" />
            <span>{{ g.label }}</span>
            <b>{{ groupCount(g.key) }}</b>
            <em>所</em>
          </button>
        </div>
        </template>
        <template v-if="showMarkers">
        <div class="md-legend-sec">标记点<span>点击切换显隐</span></div>
        <div class="md-legend-list md-legend-list--layers">
          <button
            v-for="g in layerGroupsOf('marker')"
            :key="g.key"
            type="button"
            class="md-lg"
            :class="{ off: !showMarkers || hiddenGroups.includes(g.key) }"
            :aria-pressed="showMarkers && !hiddenGroups.includes(g.key)"
            :title="`点击隐藏 / 显示${g.label}`"
            @click="toggleGroup(g.key)"
          >
            <i class="md-lgi" :class="`md-lgi-marker--${markerStyle}`" :style="{ '--dot-color': g.color, '--dot-light': g.light }" />
            <span>{{ g.label }}</span>
            <b>{{ layerGroupCount(g.key) }}</b>
            <em>个</em>
          </button>
        </div>
        </template>
<template v-if="showRipples">
        <div class="md-legend-sec">扩散点<span>点击切换显隐</span></div>
        <div class="md-legend-list md-legend-list--layers">
          <button
            v-for="g in layerGroupsOf('ripple')"
            :key="g.key"
            type="button"
            class="md-lg"
            :class="{ off: !showRipples || hiddenGroups.includes(g.key) }"
            :aria-pressed="showRipples && !hiddenGroups.includes(g.key)"
            :title="`点击隐藏 / 显示${g.label}`"
            @click="toggleGroup(g.key)"
          >
            <i class="md-lgi" :class="`md-lgi-ripple--${rippleStyle}`" :style="{ '--dot-color': g.color, '--dot-light': g.light }" />
            <span>{{ g.label }}</span>
            <b>{{ layerGroupCount(g.key) }}</b>
            <em>个</em>
          </button>
        </div>
        </template>
<template v-if="showFlyLines">
        <div class="md-legend-sec">轨迹飞线<span>点击切换显隐</span></div>
        <div class="md-legend-list md-legend-list--layers">
          <button
            v-for="g in layerGroupsOf('fly')"
            :key="g.key"
            type="button"
            class="md-lg"
            :class="{ off: !showFlyLines || hiddenGroups.includes(g.key) }"
            :aria-pressed="showFlyLines && !hiddenGroups.includes(g.key)"
            :title="`点击隐藏 / 显示${g.label}`"
            @click="toggleGroup(g.key)"
          >
            <i class="md-lgi" :class="`md-lgi-fly--${flyLineStyle}`" :style="{ '--dot-color': g.color, '--dot-light': g.light }" />
            <span>{{ g.label }}</span>
            <b>{{ layerGroupCount(g.key) }}</b>
            <em>条</em>
          </button>
        </div>
        </template>

      </div>

      <div v-if="selected" class="md-selected">
        已选择：<b>{{ selected.name }}</b>
        <span>{{ selectedDesc }}</span>
        <button type="button" @click="selected = null">✕</button>
      </div>

      <!-- 导出弹窗：参考径向关系图谱导出弹窗（左侧勾选导出内容，右侧选择格式；支持 PNG / Excel / JSON） -->
      <div v-if="exportOpen" class="md-panel-mask md-export-mask" @click.self="exportOpen = false">
        <section class="md-panel md-export" role="dialog" aria-modal="true" aria-label="导出地图">
          <header class="md-panel-head">
            <div>
              <h2>导出地图</h2>
              <p>左侧勾选导出内容，右侧选择格式并导出</p>
            </div>
            <button type="button" class="md-panel-close" title="关闭" @click="exportOpen = false">✕</button>
          </header>
          <div class="md-export-main">
            <section class="md-export-left">
              <div class="md-export-col-title">导出内容 <span>{{ selectedExportSheetCount }}/{{ EXPORT_SHEETS.length }} 项</span></div>
              <div class="md-export-list">
                <button
                  v-for="s in EXPORT_SHEETS"
                  :key="s.key"
                  type="button"
                  class="md-export-row"
                  :class="{ on: exportSheets[s.key] }"
                  :aria-pressed="!!exportSheets[s.key]"
                  :title="`点击勾选 / 取消导出「${s.label}」`"
                  @click="exportSheets[s.key] = !exportSheets[s.key]"
                >
                  <span class="md-check" :class="{ on: exportSheets[s.key] }" />
                  <span class="md-export-row-main">
                    <span class="md-export-row-name">{{ s.label }}</span>
                    <span class="md-export-row-meta">{{ exportSheetMeta(s) }}</span>
                  </span>
                </button>
              </div>
              <div class="md-export-actions">
                <button type="button" class="md-link-btn" title="全选所有导出内容" @click="setAllExportSheets(true)">全选</button>
                <button type="button" class="md-link-btn" title="清空所有导出内容" @click="setAllExportSheets(false)">清空</button>
              </div>
              <p class="md-export-note">PNG 图片导出当前地图视图画布（忽略勾选）；Excel / JSON 仅导出勾选项。</p>
            </section>
            <section class="md-export-right">
              <div class="md-export-col-title">导出设置</div>
              <div class="md-export-field">
                <div class="md-export-field-label">导出格式</div>
                <div class="md-prow">
                  <button type="button" class="md-fbtn" :class="{ on: exportFormat === 'png' }" :aria-pressed="exportFormat === 'png'" title="导出当前地图视图为 PNG 图片" @click="exportFormat = 'png'">PNG 图片</button>
                  <button type="button" class="md-fbtn" :class="{ on: exportFormat === 'xlsx' }" :aria-pressed="exportFormat === 'xlsx'" title="导出为 Excel (.xlsx) 工作簿，每个勾选内容一个工作表" @click="exportFormat = 'xlsx'">Excel 表格</button>
                  <button type="button" class="md-fbtn" :class="{ on: exportFormat === 'json' }" :aria-pressed="exportFormat === 'json'" title="导出当前地图数据与样式配置为 JSON 数据快照" @click="exportFormat = 'json'">JSON 数据</button>
                </div>
              </div>
              <div v-if="exportFormat === 'png'" class="md-export-field">
                <div class="md-export-field-label">图片清晰度</div>
                <div class="md-prow">
                  <button v-for="sc in [1, 2, 3]" :key="sc" type="button" class="md-fbtn" :class="{ on: exportScale === sc }" :aria-pressed="exportScale === sc" :title="`导出 ${sc}× 清晰度`" @click="exportScale = sc">{{ sc }}×</button>
                </div>
              </div>
              <div class="md-export-field">
                <div class="md-export-field-label">文件名</div>
                <input v-model.trim="exportName" class="md-export-input" type="text" :placeholder="`${ds.pageTitle}-${regionName}`" title="导出文件名（不含扩展名，留空使用默认名称）" />
              </div>
              <p class="md-export-note">{{ exportSummaryText }}</p>
            </section>
          </div>
          <footer class="md-panel-foot">
            <button type="button" class="md-btn" @click="exportOpen = false">取消</button>
            <button type="button" class="md-btn md-btn-primary" :disabled="exportBusy || !canExport" @click="doExport">{{ exportBusy ? '导出中…' : '开始导出' }}</button>
          </footer>
        </section>
      </div>

      <!-- 导入弹窗：支持导入 JSON 数据快照与 Excel (.xlsx) 工作簿 -->
      <div v-if="importOpen" class="md-panel-mask md-export-mask" @click.self="importOpen = false">
        <section class="md-panel md-export md-import-dialog" role="dialog" aria-modal="true" aria-label="导入地图">
          <header class="md-panel-head">
            <div>
              <h2>导入地图</h2>
              <p>支持导入 JSON 数据快照或 Excel (.xlsx) 工作簿</p>
            </div>
            <button type="button" class="md-panel-close" title="关闭" @click="importOpen = false">✕</button>
          </header>
          <div class="md-export-main">
            <section class="md-export-left">
              <div class="md-export-col-title">导入说明</div>
              <ul class="md-import-tips">
                <li>支持导入本页导出的 <b>JSON 数据快照</b>（.json）与 <b>Excel 工作簿</b>（.xlsx，包含光柱数据 / 标记点 / 扩散点 / 轨迹飞线 / 板块数据 / 样式配置工作表）。</li>
                <li>导入后会替换当前地图数据；下钻路径仍以当前地图层级为准。</li>
                <li>勾选下方选项可同时应用文件中的样式配置（背景 / 环形 / 光柱 / 标记 / 文字等）。</li>
              </ul>
              <div class="md-export-field">
                <div class="md-export-field-label">导入模板</div>
                <div class="md-prow">
                  <button type="button" class="md-fbtn" title="下载 Excel 导入模板（含各工作表表头、示例行与「填写说明」工作表）" @click="downloadImportTemplate('xlsx')">下载 Excel 模板</button>
                  <button type="button" class="md-fbtn" title="下载 JSON 导入模板（含 _说明 字段与数据快照示例）" @click="downloadImportTemplate('json')">下载 JSON 模板</button>
                </div>
              </div>
              <details class="md-tpl-guide">
                <summary>查看模板填写说明</summary>
                <div class="md-tpl-guide-body">
                  <p><b>通用规则：</b>第 1 行为表头，请勿删除 / 改名；不需要的工作表或行可直接删除；经度在前、纬度在后；经纬度需落在当前地图范围内；颜色填 <code>#RRGGBB</code>；多条备注用 <code> / </code> 分隔。Excel 模板内也附有「填写说明」工作表，JSON 模板内附 <code>_说明</code> 字段。</p>
                  <ul>
                    <li><b>光柱数据：</b>名称（必填）、标签、分组 key、经度（必填）、纬度（必填）、完成率 0~100、颜色、备注。</li>
                    <li><b>标记点：</b>名称（必填）、标签、类型 <code>dot / image</code>、样式 <code>halo / pin / ring / plain / circle / square</code>、经度（必填）、纬度（必填）、分组、颜色、图片 URL（图片标记）、备注。</li>
                    <li><b>扩散点：</b>名称（必填）、标签、样式 <code>wave / radar / pulse</code>、经度（必填）、纬度（必填）、分组、颜色、大小（默认 11）、备注。</li>
                    <li><b>轨迹飞线：</b>起点经度 / 起点纬度 / 终点经度 / 终点纬度（必填）、颜色、弧高、线宽、速度、尾迹、分组、样式 <code>comet / dash / pulse / plane / double</code>（留空跟随全局）。</li>
                    <li><b>板块数据：</b>adcode（选填）、名称（必填，与板块名称一致）、数值、指标、单位、颜色。</li>
                    <li><b>样式配置：</b>配置项用点号路径（如 <code>appearance.textSize</code>、<code>pillars.style</code>），数组 / 对象用 JSON；需勾选「同时应用样式配置」才生效。</li>
                  </ul>
                </div>
              </details>
              <button
                type="button"
                class="md-export-row md-import-apply"
                :class="{ on: importApplyStyle }"
                :aria-pressed="importApplyStyle"
                title="导入时一并应用文件中的样式配置"
                @click="importApplyStyle = !importApplyStyle"
              >
                <span class="md-check" :class="{ on: importApplyStyle }" />
                <span class="md-export-row-main">
                  <span class="md-export-row-name">同时应用样式配置</span>
                  <span class="md-export-row-meta">背景 / 环形 / 光柱 / 标记 / 文字颜色等</span>
                </span>
              </button>
            </section>
            <section class="md-export-right">
              <div class="md-export-col-title">选择文件</div>
              <input ref="importInput" class="md-import-file" type="file" accept=".json,.xlsx,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" @change="onImportFileChange" />
              <button type="button" class="md-btn md-btn-primary md-import-pick" title="选择 JSON 或 Excel (.xlsx) 文件" @click="pickImportFile">选择 JSON / Excel 文件</button>
              <div v-if="importFileName" class="md-import-file-name">已选择：<b>{{ importFileName }}</b></div>
              <div v-if="importParsed" class="md-import-preview">
                <div>光柱：<b>{{ importParsed.counts.pillars }}</b></div>
                <div>标记点：<b>{{ importParsed.counts.markers }}</b></div>
                <div>扩散点：<b>{{ importParsed.counts.ripples }}</b></div>
                <div>轨迹飞线：<b>{{ importParsed.counts.flyLines }}</b></div>
                <div>板块数据：<b>{{ importParsed.counts.regions }}</b></div>
                <div>样式配置：<b>{{ importParsed.counts.styles ? '有' : '无' }}</b></div>
              </div>
              <p v-if="importStatus" class="md-export-note" :class="{ 'is-error': importError }">{{ importStatus }}</p>
            </section>
          </div>
          <footer class="md-panel-foot">
            <button type="button" class="md-btn" @click="importOpen = false">取消</button>
            <button type="button" class="md-btn md-btn-primary" :disabled="!importParsed || importBusy" @click="doImport">{{ importBusy ? '导入中…' : '确认导入' }}</button>
          </footer>
        </section>
      </div>

      <div v-if="apiOpen" class="md-api-mask" @click.self="apiOpen = false">
        <section class="md-api">
          <header>
            <h2>3D 地图 · 功能 / API</h2>
            <button type="button" @click="apiOpen = false">✕</button>
          </header>
          <div class="md-api-body">
            <h3>功能清单</h3>
            <table>
              <thead><tr><th>功能</th><th>说明</th></tr></thead>
              <tbody>
                <tr v-for="r in API_FEATURES" :key="r[0]">
                  <td><b>{{ r[0] }}</b></td><td>{{ r[1] }}</td>
                </tr>
              </tbody>
            </table>
            <h3>Props</h3>
            <table>
              <thead><tr><th>参数</th><th>类型</th><th>默认</th><th>说明</th></tr></thead>
              <tbody>
                <tr v-for="r in API_PROPS" :key="r[0]">
                  <td class="mono">{{ r[0] }}</td><td class="mono">{{ r[1] }}</td><td class="mono">{{ r[2] }}</td><td>{{ r[3] }}</td>
                </tr>
              </tbody>
            </table>
            <h3>数据格式</h3>
            <table>
              <thead><tr><th>数据</th><th>格式</th><th>字段说明 / 定位规则</th></tr></thead>
              <tbody>
                <tr v-for="r in API_DATA" :key="r[0]">
                  <td><b>{{ r[0] }}</b></td><td class="mono" style="white-space:normal">{{ r[1] }}</td><td>{{ r[2] }}</td>
                </tr>
              </tbody>
            </table>
            <h3>传参示例</h3>
            <div v-for="ex in API_EXAMPLES" :key="ex.title" class="md-ex">
              <b>{{ ex.title }}</b>
              <pre class="md-code">{{ ex.code }}</pre>
            </div>
            <h3>进场顺序（默认严格串行）</h3>
            <ol class="md-order">
              <li v-for="(o, i) in API_ORDER" :key="i">{{ o }}</li>
            </ol>
            <p class="md-note">默认按以上 1 → 2 → 3 → 4 顺序播放（<code>mapRevealInstant: false</code> 且 <code>mapOnlyInstant: false</code>，地图淡入）；功能面板「快速入场」（<code>mapRevealInstant: true</code>）跳过前奏，地图 / 背景 / 罗盘立即呈现，光柱 / 标签 / 飞线快速依次出场；功能面板「纯地图快入场」（<code>mapOnlyInstant: true</code>）仅地图本体立即出现（不淡入），静态背景 / 罗盘 / 光柱 / 标记 / 标签 / 飞线 / 动态背景仍按顺序依次入场。</p>
            <h3>事件</h3>
            <table>
              <thead><tr><th>事件</th><th>参数</th><th>说明</th></tr></thead>
              <tbody>
                <tr v-for="r in API_EVENTS" :key="r[0]">
                  <td class="mono">{{ r[0] }}</td><td class="mono">{{ r[1] }}</td><td>{{ r[2] }}</td>
                </tr>
              </tbody>
            </table>
            <h3>实例方法</h3>
            <table>
              <thead><tr><th>方法</th><th>说明</th></tr></thead>
              <tbody>
                <tr v-for="r in API_METHODS" :key="r[0]">
                  <td class="mono">{{ r[0] }}</td><td>{{ r[1] }}</td>
                </tr>
              </tbody>
            </table>
            <h3>快捷键 / 操作</h3>
            <table>
              <thead><tr><th>操作</th><th>说明</th></tr></thead>
              <tbody>
                <tr v-for="r in API_SHORTCUTS" :key="r[0]">
                  <td class="mono">{{ r[0] }}</td><td>{{ r[1] }}</td>
                </tr>
              </tbody>
            </table>
            <h3>用法</h3>
            <pre class="md-code">&lt;region-map-3d
  v-model:path="drillPath"
  :map-loader="loadMapData"
  :points="points"
  :rotate-mode="false"
  :hidden-groups="hiddenGroups"
  :hover-focus="true"
  :palette="palette"
  :map-texture="mapTexture"
  :markers="markers"
  :fly-lines="flyLines"
  :show-pillars="true"
  :show-background="true"
  :show-hex="true"
  :show-compass="true"
  :show-edge-glow="true"
  pillar-style="beam"
  fly-line-style="comet"
  edge-glow-style="flow"
  @select="onSelect"
  @stats="onStats"
  @zoom-change="zoomPct = $event"
/&gt;</pre>
            <p class="md-note">完整说明见仓库 <span class="mono">docs/MAP3D.md</span>。纯 JS 引擎可从 <span class="mono">@graph/map-3d/core</span> 引入 <span class="mono">createRegionMap3D</span>。</p>
          </div>
        </section>
      </div>
    </section>
  </div>
</template>

<script>
import { publicAsset } from '@graph/shared';
import { BRAND_PALETTES } from '@graph/map-3d/core';
import RegionMap3D from '@graph/map-3d';
import { DATASETS } from './mapDemoDatasets';
import MapFeaturePanel from '../components/MapFeaturePanel.vue';
import { regionEnglishName } from '../utils/regionEnglish';
import { applyPaletteAlpha, applyColorsAlpha } from '../utils/color';

const VIEW_PRESETS = [
  { key: 'default', label: '默认', pitch: 0.92, yaw: 0 },
  { key: 'top', label: '俯视', pitch: 1.32, yaw: 0 },
  { key: 'tilt', label: '斜视', pitch: 0.68, yaw: 0 },
  { key: 'low', label: '低视角', pitch: 0.48, yaw: 0 },
  { key: 'side', label: '侧视', pitch: 0.85, yaw: 0.55 }
];
const EXPORT_SHEETS = [
  { key: 'pillars', label: '光柱数据', unit: '个' },
  { key: 'markers', label: '标记点', unit: '个' },
  { key: 'ripples', label: '扩散点', unit: '个' },
  { key: 'flyLines', label: '轨迹飞线', unit: '条' },
  { key: 'regions', label: '板块数据', unit: '条' },
  { key: 'styles', label: '样式配置', unit: '项' }
];
const API_ORDER = [
  '地图淡入（560ms）→ 静态背景展开淡入 → 环形样式（罗盘）缩放 / 旋转收束',
  '板块文字与光柱依次生长',
  '标记点 / 扩散点弹出 → 光柱标签弹出 → 轨迹飞线绘制',
  '最后动态背景淡入'
];
const API_FEATURES = [
  ['多级下钻', '点击可下钻板块经 mapLoader 校验后进入下一级（省 → 市 → 区县），左上角返回上一级；下钻 / 切换地图时 tooltip 与已选择状态立即清除'],
  ['分层出场动画（进场顺序）', '默认严格串行（mapRevealInstant=false）：1. 地图淡入（560ms）→ 静态背景展开淡入 → 环形样式（罗盘）缩放 / 旋转收束；2. 板块文字与光柱依次生长；3. 标记点 / 扩散点弹出 → 光柱标签弹出 → 轨迹飞线绘制；4. 最后动态背景淡入。功能面板「快速入场」（mapRevealInstant=true）跳过前奏快速入场；「纯地图快入场」（mapOnlyInstant=true）仅地图本体不淡入立即出现，其余图层仍按顺序依次入场'],
  ['光柱样式', '光束（beam）/ 星尘光柱（stardust，动态上升星尘）/ 光锥（cone，发光体呼吸光晕）；支持 pillarSize 统一大小'],
  ['柱状图文字标签', '三种样式：胶囊 pill / 科技框 tech（切角 + 霓虹描边）/ 气泡 pointer；按分组颜色区分，支持文字大小与各卡片独立样式'],
  ['标记点样式', '光点 dot / 图钉 pin / 图片标记 image；标记点文字支持纯文字 / 胶囊 / 科技三样式，按标记颜色区分'],
  ['扩散点样式', '波纹 wave / 雷达 radar；扩散点文字支持纯文字 / 胶囊 / 科技三样式，按扩散点颜色区分'],
  ['板块名称文字', '支持显示显隐、文字大小、颜色 / 描边，以及纯文字 plain / 胶囊 pill / 科技 tech 三种样式'],
  ['轨迹飞线', '流星 comet / 虚线 dash / 光点 pulse / 飞机 plane / 双向流星 double；支持弧高 / 线宽 / 图标大小的 flyLineSize 控制'],
  ['板块着色', '按 regionData 数据映射色阶或直接指定 color，悬停提示显示指标与数值'],
  ['静态背景', '网格 grid / 点阵网格 dotGrid（含交点十字与规则点阵），出场缩放展开 + 淡入；层级在动态背景下方'],
  ['动态背景', '蜂窝 hex / 星点 dots / 脉冲 pulse / 波纹 rings，最后出场；开启静态背景时动态背景层级更高'],
  ['环形样式', '科技罗盘 hud（分段粗弧主环 + 副弧 + 点阵弧 + 刻度弧 + 轨道亮弧 + 四向发光箭头 + N/E/S/W 纯文字，出场缩放旋转过渡）/ 旋转光环 rotate / 无 none'],
  ['边界流光', '流光 flow / 呼吸 breath / 虚线 dash / 无 none，支持 edgeGlowSize 大小控制'],
  ['图例（分组筛显）', '右下角图例按当前已开启图层显示对应分组：柱状图 6 组、标记点 6 组、扩散点 6 组、轨迹飞线 6 组；按分组颜色区分，点击任意图例项单独隐藏 / 显示该分组'],
  ['主题色与颜色组', '科技浅蓝 / 党中央红 / 青绿预设实时切换，支持自定义主题色（选一个主色自动生成整组明暗色阶）与主题色透明度调节（0%~100% 透明度同时作用于地图面色 / 侧墙 / 悬停 / 阴影 / 背景与组件样式）；板块着色色阶（regionColorScale）支持自定义色组 / 跟随主题；地图顶面支持主题渐变色（c4 → 底色 → c7）可开关；支持内部板块分界线「围墙效果」开关（开启为分界线向下挤出立体侧壁，关闭为原先纯顶面分界线）；地图底部深色底座颜色支持自定义 / 跟随主题；工具栏可切换是否跟随主题；背景与环形 decorSize、标记点 markerSize、扩散点 rippleSize、柱状图 pillarSize、飞线 flyLineSize、边流光 edgeGlowSize、文字 textSize 均可动态调节'],
  ['当前区域文字', '左下角「当前区域」胶囊 + 大号区域名支持显隐、大小（0.5 ~ 3×）、颜色控制（默认跟随主题色，可选色动态生效）'],
  ['导出功能', '导出弹窗参考径向关系图谱：左侧勾选导出内容（光柱 / 标记点 / 扩散点 / 轨迹飞线 / 板块数据 / 样式配置），支持 PNG 图片（1×/2×/3× 清晰度）、Excel (.xlsx) 多工作表、JSON 数据快照'],
  ['导入功能', '独立导入弹窗：支持 JSON 数据快照与 Excel (.xlsx) 工作簿，解析后预览数量并替换当前数据，可选同时应用样式配置'],
  ['导入模板', '提供 Excel / JSON 导入模板下载；Excel 模板含「填写说明」工作表，JSON 模板含 _说明 字段，导入弹窗内也有折叠填写说明'],
  ['全屏', '右上角工具条「全屏 / 退出全屏」使用浏览器 Fullscreen API 全屏地图卡片，自动触发画布尺寸重算'],
  ['功能开关面板', '底部居中悬浮「功能开关」按钮打开弹窗面板，按图层 / 交互 / 背景与环形 / 各样式 / 文字 / 贴图 / 主题色分类收纳全部控制；主题色卡片支持预设与自定义主色（选主色自动生成整组色阶）与工具栏是否跟随主题切换，图层卡片支持板块着色色阶自定义色组'],
  ['快捷键 / 交互', '左键拖动平移（不限范围）、右键或 Shift + 左键旋转、Shift + 方向键旋转 / 俯仰、滚轮缩放、点击空白清除选择']
];
const API_SHORTCUTS = [
  ['左键拖动', '平移地图位置（不限制范围，保留拖动后的位置）'],
  ['右键拖动 / Shift + 左键拖动', '旋转视角（yaw / pitch）'],
  ['Shift + ← / →', '水平旋转视角'],
  ['Shift + ↑ / ↓', '调整俯仰视角（0.22 ~ 1.42 rad）'],
  ['滚轮', '缩放地图 ±10%（0% ~ 600%）'],
  ['点击板块', '下钻到下一级地图'],
  ['左上角返回按钮', '返回上一级地图'],
  ['点击光柱 / 标记 / 标签', '选中并在顶部显示详情'],
  ['点击图例项', '切换对应分组 / 图层显隐'],
  ['点击空白 / 拖动地图', '立即清除「已选择」状态与悬停提示'],
  ['导出按钮', '打开导出弹窗（PNG / Excel / JSON）'],
  ['导入按钮', '打开导入弹窗（JSON 数据快照 / Excel .xlsx）'],
  ['全屏按钮', '地图区域进入 / 退出浏览器全屏']
];
const API_DATA = [
  ['光柱 points', '{ lng?, lat?, longitude?, latitude?, value?: [lng, lat, progress?], progress?, label?, short?, shortName?, name?, group?, color?, colorLight?, isNat?, national?, type?, tipLines?, tipLine?, tipHint?, payload? }', '坐标：lng/lat（或 longitude/latitude，或 value:[lng,lat,progress]），经度在前、纬度在后（WGS84 十进制度）。未传 / 非法 / [0,0] 坐标时自动兜底：优先按 adcode / region / name 匹配当前地图板块，放在板块视觉中心（多个无坐标项在板块内环形错开）；匹配不到时按数组序号轮流分配板块，仍会正常显示在地图上。progress 范围 0~100（超出截断），决定柱高与标签百分比；标签文本依次取 label → short → shortName → name；color / colorLight 缺省时按 isNat 使用主题色（isNat 也可由 national 或 type:"国家级" 推导）；group 用于图例分组 / hiddenGroups / stats 统计；tipLines 为字符串数组（或 tipLine 单条）；payload 在点击 select 时原样回传（缺省回传整个原始对象）。'],
  ['标记点 / 扩散点 markers', '{ type?: "dot" | "image" | "ripple", style?, lng?, lat?, longitude?, latitude?, value?: [lng, lat], name?, label?, color?, size?, image? | icon? | url?, duration?, group?, tipLines?, tipLine?, tipHint?, payload? }', 'type 缺省 dot（普通标记点），image 为图片标记，ripple 为扩散点；坐标格式与光柱一致（lng/lat 或 longitude/latitude 或 value:[lng,lat]）；未传 / 非法 / [0,0] 坐标时同样走板块匹配 / 序号兜底，在板块内正常显示。size：普通点直径 px / 图片标记高度 px（支持 [w,h]）/ 扩散点最大扩散半径（世界单位，默认 9）；duration 为扩散点单次周期 ms（默认 2200）；image/icon/url 为图片地址；style 可逐项指定（dot: halo/pin/ring；image: plain/circle/square；ripple: wave/radar/pulse）；group 同图例联动；tipLines / tipHint / payload 同光柱。'],
  ['轨迹飞线 flyLines', '{ from: [lng, lat] | { lng, lat }, to: [lng, lat] | { lng, lat }, color?, width?, height?, speed?, tail?, phase?, style?, group?, payload? }', 'from / to 必须是经纬度（数组 [lng,lat] 或对象 {lng,lat}）；两个端点都落在当前地图板块内才会绘制（下钻后自动只保留区域内的飞线）；from / to 未传或坐标无效时按序号兜底到不同板块视觉中心，仍可正常绘制。height 弧高（世界单位，缺省按两点距离取 8~32），width 线宽（默认 2.2），speed 流光速度（默认 0.28），tail 拖尾占比（默认 0.24），phase 错开动画相位，style 可覆盖全局 flyLineStyle，group 用于图例 / hiddenGroups，payload 点击时回传。'],
  ['板块数据 regionData', '[{ adcode?, name?, value?, color?, label?, unit? }]', '按 adcode 优先、其次 name 匹配当前地图板块（支持原始名或精简显示名）。value 数值按全部数据的 min~max 归一化映射到 regionColorScale（默认主题色阶 c3 → c5 → c7 → c9）；color 直接指定板块颜色且优先于 value；label / unit 显示在悬停提示中（未传 label 显示「数值」）。'],
  ['下钻路径 path / mapLoader', 'path: [{ adcode, name }]；mapLoader(adcode) => Promise<{ geo: FeatureCollection, outline?: FeatureCollection } | null>', 'path 最后一项为当前地图，点击可下钻板块时自动追加层级；mapLoader 返回当前层级 GeoJSON 与可选统一外轮廓 outline；返回 null 表示该板块不可下钻。'],
  ['坐标投影与定位规则（为什么光柱在这个位置）', '经纬度 → 地图平面 → 屏幕坐标', '① 取当前地图 GeoJSON 所有板块经纬度包围盒，中心为中点；经度按 cos(中心纬度) 修正（等距圆柱投影，避免横向拉伸）；统一比例 k = 116 / max(经度跨度×cos, 纬度跨度)，映射到世界平面：x=(lng-中心经度)×cos×k，z=-(lat-中心纬度)×k（正北朝屏幕上方）。② 每帧按 yaw 绕 Y 轴、pitch 绕 X 轴旋转 + 正交投影，再经 fitView 自动适配与缩放 / 平移；光柱落点固定在地图顶面高度（DEPTH=5.4 世界单位，悬停抬升板块时随板块顶面一起抬高）。③ 点必须落在当前地图板块多边形内才保留：下钻到市 / 区县后，区域外的光柱 / 标记 / 扩散点自动过滤；飞线要求两个端点都在区域内。④ 光柱防重叠：原始距离 < 4.6 世界单位（约 27px）的光柱会自动成簇，围绕簇心在各自原所属板块内散开（半径 2.2~5.2 世界单位），绝不跨板块；悬停统计与板块归属仍按原始经纬度计算，所以密集处光柱会偏离经纬度原点，孤立光柱则严格位于投影点。⑤ 柱高 = (23 + clamp(progress,0,100) × 0.22) × pillarSize 世界单位，标签位于柱顶上方 1.2 世界单位处。⑥ 标记点 / 扩散点不做散开处理，直接锚定在经纬度投影点（同样按当前地图范围过滤）。'],
  ['地图坐标约定', 'WGS84 十进制度', '所有经纬度均为经度在前、纬度在后（如 [113.28, 23.13]）；经度越大越靠右，纬度越大越靠上（世界 z 轴取负）；下钻 / 切换地图后会按新地图的包围盒重新投影，同一经纬度在新层级的屏幕位置会变化。']
];
const API_EXAMPLES = [
  {
    title: '1. 光柱 points（经纬度定位、进度决定柱高、分组与颜色）',
    code: `<region-map-3d :points="points" :hidden-groups="hiddenGroups" />
const points = [
  {
    lng: 113.2806, lat: 23.1252,          // 经度在前、纬度在后（WGS84），也可用 longitude/latitude
    progress: 88,                         // 0 ~ 100，决定柱高与标签百分比
    label: '广州', name: '广州 · 天河',   // 标签取 label，悬停标题取 name
    group: 'undergrad',                   // 图例分组 key（与 hiddenGroups / stats.groups 联动）
    color: '#0a6f5d', colorLight: '#37cbae', // 不传则按 isNat 取主题色
    isNat: true,                          // 也可写 national: true 或 type: '国家级'
    tipLines: ['本科院校 · 任务完成率 88%'],
    tipHint: '点击查看详情',
    payload: { id: 1, name: '广州 · 天河' },
  },
  // 数组写法：value = [经度, 纬度, 进度]
  { value: [114.0859, 22.547, 72], name: '深圳 · 南山', label: '深圳', group: 'vocational' },
  // 不传经纬度：优先按 name/region/adcode 匹配板块，否则按序号分配到板块视觉中心，仍正常显示
  { name: '佛山', label: '佛山', progress: 65, group: 'secondary' },
];
// hiddenGroups 传分组 key 数组可隐藏对应分组；图例点击会更新它
const hiddenGroups = ['secondary'];`
  },
  {
    title: '2. 标记点 / 图片标记 / 扩散点 markers',
    code: `<region-map-3d :markers="markers" marker-style="dot" ripple-style="wave" />
const markers = [
  // 普通标记点（type 缺省 dot；style = halo / pin / ring）
  { type: 'dot', style: 'pin', lng: 113.28, lat: 23.13, label: '广州', color: '#2f6fe4',
    size: 14, group: 'undergrad', tipLines: ['普通标记点'], tipHint: '点击查看', payload: { id: 1 } },
  // 图片标记（type:'image'；style = plain / circle / square；size 为高度 px，或 [宽, 高]）
  { type: 'image', style: 'circle', value: [113.554, 22.225], image: '/map3d/markers/campus-badge.svg',
    size: 36, label: '横琴', color: '#b23a6b', group: 'base', tipLines: ['图片标记'] },
  // 扩散点（type:'ripple'；style = wave / radar / pulse；size 为最大扩散半径，duration 为周期 ms）
  { type: 'ripple', style: 'wave', lng: 114.4376, lat: 23.0974, label: '惠州', color: '#2f6fe4',
    size: 11, duration: 2200, group: 'vocational', tipLines: ['扩散点'] },
];`
  },
  {
    title: '3. 轨迹飞线 flyLines（两端坐标都在当前地图内才绘制）',
    code: `<region-map-3d :fly-lines="flyLines" fly-line-style="comet" />
const flyLines = [
  {
    from: [113.2806, 23.1252],            // 起点 [经度, 纬度] 或 { lng, lat }
    to: [114.0859, 22.547],               // 终点；两端都必须落在当前地图板块内
    color: '#0a6f5d',
    width: 2.2,                           // 线宽（默认 2.2）
    height: 14,                           // 弧高世界单位（不传按距离取 8 ~ 32）
    speed: 0.3,                           // 流光速度（默认 0.28）
    tail: 0.24,                           // 拖尾占比（默认 0.24）
    phase: 0.1,                           // 动画相位（错开多条线）
    style: 'comet',                       // comet / dash / pulse / plane / double（可省略跟随全局）
    group: 'fly-gz',                      // 图例分组
    payload: { id: 1 },
  },
  { from: { lng: 113.2806, lat: 23.1252 }, to: { lng: 110.365, lat: 21.2749 }, color: '#7a5af8', style: 'plane' },
];`
  },
  {
    title: '4. 板块数据 regionData + 色阶 regionColorScale（板块着色）',
    code: `<region-map-3d
  :region-data="regionData"
  :region-color-scale="['#e0f3ff', '#1677ff', '#003a8c']"
/>
const regionData = [
  { adcode: '440100', name: '广州市', value: 92, label: '任务完成率', unit: '%' }, // value 按 min~max 映射色阶
  { name: '深圳市', value: 86, label: '任务完成率', unit: '%' },                  // 无 adcode 时按 name 匹配
  { name: '佛山市', color: '#2f6fe4' },                                          // color 直接指定颜色，优先于 value
];
// regionColorScale 不传时默认使用主题色阶 c3 → c5 → c7 → c9；功能面板「板块色阶」也可动态调整`
  },
  {
    title: '5. 下钻路径 path 与 mapLoader',
    code: `<region-map-3d :path.sync="drillPath" :map-loader="loadMapData" @update:path="drillPath = $event" />
const drillPath = [{ adcode: '440000', name: '广东省' }]; // 最后一项为当前地图
const loadMapData = async (adcode) => {
  const [geo, outline] = await Promise.all([
    fetch('/map3d/cities/' + adcode + '.json').then((r) => (r.ok ? r.json() : null)),
    fetch('/map3d/outline/' + adcode + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  if (!geo) return null;              // 返回 null 表示该板块不可下钻
  return { geo, outline };            // geo: FeatureCollection；outline 为可选统一外轮廓
};`
  },
  {
    title: '6. 主题色 palette / 地图渐变 mapGradientColors / 工具栏',
    code: `<region-map-3d
  :palette="palette"
  :map-gradient="true"
  :map-gradient-colors="['#f7d94c', '#2f6fe4']"
/>
// 主题色阶 c1..c9（不传时读取 CSS 变量 --td-brand-color-1..9）
const palette = {
  c1: '#f5fbff', c2: '#eaf6ff', c3: '#d7efff', c4: '#bfe4ff', c5: '#a3d8ff',
  c6: '#84ccff', c7: '#6fbdf5', c8: '#5faeee', c9: '#4f9de0',
};
// 支持透明度：c5/c6 可用 rgba(132, 204, 255, 0.45) 或 #84ccff73，也可写 transparent
// 地图顶面渐变：不传 mapGradientColors 时使用主题渐变（c4 → 底色 → c7）；传入 2 个及以上颜色则按顺序自定义渐变
// 关掉地图渐变：:map-gradient="false"（使用单色底色）`
  }
];
const API_PROPS = [
  ['path', 'Array', '[]', '下钻路径栈，最后一项为当前地图：{ adcode, name }'],
  ['mapLoader', 'Function', '必填', '(adcode) => Promise<{ geo, outline? } | null>；返回 null 表示不可下钻'],
  ['points', 'Array', '[]', '光柱数据：{ lng, lat, progress, label, name, group, color, colorLight, isNat, tipLines, tipHint, payload }，也兼容 longitude/latitude 与 value:[lng,lat,progress]；完整字段与坐标定位规则见下方「数据格式」'],
  ['nameFormatter', 'Function', 'null', '板块名称格式化（默认自动精简自治州 / 自治县名称）'],
  ['markerUnitName', 'String', '双高院校', '院校统计单位名（用于悬停提示）'],
  ['rotateMode', 'Boolean', 'false', 'true 时左键拖动旋转视角；默认左键平移（右键 / Shift 始终可旋转）'],
  ['hiddenGroups', 'Array', '[]', "需要隐藏的分组 key：同时作用于光柱 point.group、标记点 / 扩散点 marker.group、轨迹飞线 flyLine.group；兼容旧分组 'national' / 'provincial'；图例点击切换会更新此数组"],
  ['showPillars', 'Boolean', 'true', '是否显示柱状图（光柱及其标签；不影响标记 / 飞线）'],
  ['showText', 'Boolean', 'true', '地图文字总开关（关闭后全部文字隐藏）'],
  ['showRegionLabels', 'Boolean', 'true', '是否显示板块名称文字（省 / 市 / 区县）'],
  ['showPillarLabels', 'Boolean', 'true', '是否显示柱状图（光柱）文字标签'],
  ['showMarkerLabels', 'Boolean', 'true', '是否显示标记点 / 图片标记文字'],
  ['showRippleLabels', 'Boolean', 'true', '是否显示扩散点文字'],
  ['showTooltip', 'Boolean', 'true', '是否显示悬停提示 tooltip（关闭后悬停不弹提示，仍可点击光柱 / 标记 / 板块下钻）'],
  ['liftOnHover', 'Boolean', 'true', '悬停板块时是否抬升浮起（关闭后板块保持贴地，仍可悬停高亮 / 点击下钻）'],
  ['regionData', 'Array', '[]', '板块数据（用于板块着色）：[{ adcode?, name?, value?, color?, label?, unit? }]；value 按最小/最大值映射色阶，color 可直接指定颜色，两者可混用；悬停板块提示同时显示 label: value+unit；可通过导出 JSON / Excel 的「板块数据」表导入还原'],
  ['regionColorScale', 'Array', 'null', '板块数值色阶（颜色数组，低→高渐变）；不传时使用主题色阶 c3 → c5 → c7 → c9；功能面板「板块色阶」可动态调整色组或恢复跟随主题'],
  ['mapGradient', 'Boolean', 'true', '地图顶面渐变色：true 使用渐变色，false 为单色底色；功能面板「主题色 → 地图渐变」可切换'],
  ['mapGradientColors', 'Array', 'null', "自定义地图顶面渐变色组（如 ['#f7d94c', '#2f6fe4'] 黄→蓝，2 个及以上颜色均匀分布）；不传时使用主题渐变色（c4 → 底色 → c7）；渐变仅作为地图顶面底色，开启板块着色时板块数据颜色仍会叠加显示"],
  ['innerWall', 'Boolean', 'false', '内部板块分界线围墙效果：true 沿内部共享边界向下挤出立体侧壁（与外围侧墙同一套受光分档，形成立体分块）；false（默认）为原先的纯顶面白色分界线；功能面板「围墙效果」可切换'],
  ['baseColor', 'String', '', '地图底部深色底座颜色（支持 rgba / #rrggbbaa 透明度）；留空时按主题深色自动推导；功能面板「主题色 → 底座」可自定义或恢复跟随主题'],
  ['showBase', 'Boolean', 'false', '是否显示地图底部底座；默认 false 为无底座（功能面板「主题色 → 底座 → 显示底座」切换）'],
  ['baseOpacity', 'Number', '1', '底座整体透明度倍率（0.1 ~ 1，与 baseColor 自身 alpha 相乘）；功能面板「底座 → 透明」滑块可调'],
  ['mapRevealInstant', 'Boolean', 'false', '快速入场：true 时跳过地图 / 背景 / 罗盘前奏立即呈现并快速依次弹出光柱 / 标签 / 飞线；默认 false 严格按顺序串行出场；功能面板「快速入场」可切换'],
  ['mapOnlyInstant', 'Boolean', 'false', '纯地图快入场：true 时仅地图本体立即出现（不淡入），静态背景 / 罗盘 / 光柱 / 标记 / 标签 / 飞线 / 动态背景仍按顺序依次入场；默认 false 地图淡入后依次入场；功能面板「纯地图快入场」可切换'],
  ['regionBorderColor', 'String', '', '地图内部板块分块线颜色（支持 rgba / #rrggbbaa 透明度）；留空为默认白色 rgba(255,255,255,.5)；功能面板「分块线」可自定义或恢复默认白'],
  ['liftBorderColor', 'String', '', '悬停浮起板块的描边颜色（与分块线分开控制；支持 rgba / #rrggbbaa 透明度）；留空为默认白色 #ffffff；功能面板「浮起线」可自定义或恢复默认白'],
  ['outerBorderWidth', 'Number', '2.2', '最外层地图轮廓线 / 边流光粗细（0.5 ~ 6，默认 2.2）；功能面板「外框线」滑块可调'],
  ['outerBorderColor', 'String', '', '最外层地图轮廓线 / 边流光颜色（支持 rgba / #rrggbbaa 透明度）；留空为默认主题外框线；功能面板「外框线」取色器可自定义或恢复默认'],
  ['pillarStyle', 'String', 'beam', "光柱样式：'beam' 光束（参考项目原版）| 'stardust' 星尘光柱（细亮白芯 + 底部承接圆环与小涟漪 + 动态上升星尘粒子，无外层阴影/光幕）| 'cone' 光锥（原尖锥：修长立体发光圆锥 + 薄光晕呼吸灯 + 底部圆点与小涟漪）"],
  ['pillarLabelStyle', 'String', 'pill', "柱状图文字标签样式：'pill' 胶囊 | 'tech' 科技框（切角面板 + 霓虹描边）| 'pointer' 气泡（底部小三角）；标签按分组颜色区分"],
  ['pillarLabelColor', 'String', '', '柱状图文字标签主色（留空跟随分组颜色）'],
  ['pillarLabelLight', 'String', '', '柱状图文字标签浅色（留空由主色推导 / 跟随分组浅色）'],
  ['regionLabelStyle', 'String', 'plain', "板块名称文字样式：'plain' 纯文字 | 'pill' 胶囊 | 'tech' 科技框（默认跟随主题色）"],
  ['markerLabelStyle', 'String', 'plain', "标记点 / 图片标记文字样式：'plain' 纯文字 | 'pill' 胶囊 | 'tech' 科技框（按标记颜色区分）"],
  ['rippleLabelStyle', 'String', 'plain', "扩散点文字样式：'plain' 纯文字 | 'pill' 胶囊 | 'tech' 科技框（按扩散点颜色区分）"],
  ['showBackground', 'Boolean', 'true', '是否显示背景粒子（3D 静态网格由 staticBackgroundStyle 控制）'],
  ['showHex', 'Boolean', 'true', '是否显示蜂窝背景'],
  ['showCompass', 'Boolean', 'true', '是否显示指南针与轨道'],
  ['showEdgeGlow', 'Boolean', 'true', '是否显示地图周边流光 / 边界动效'],
  ['sceneRain', 'Boolean', 'false', '场景特效 · 下雨：世界空间 3D 斜向雨丝，与地图一起旋转 / 倾斜 / 缩放'],
  ['sceneSnow', 'Boolean', 'false', '场景特效 · 下雪：世界空间 3D 飘落雪花'],
  ['sceneWind', 'Boolean', 'false', '场景特效 · 刮风：地图上方流动的风带'],
  ['sceneSun', 'Boolean', 'false', '场景特效 · 太阳：世界空间固定方位的高空太阳'],
  ['sceneCloud', 'Boolean', 'false', '场景特效 · 多云：高空云团缓慢飘移'],
  ['sceneTech', 'Boolean', 'false', '场景特效 · 科技数字：环绕地图的 3D 全息数字流'],
  ['sceneParticles', 'Boolean', 'false', '场景特效 · 上升粒子：从地图顶面升起的发光粒子'],
  ['edgeGlowStyle', 'String', 'flow', "边界流光样式：'flow' 巡游流光 | 'breath' 呼吸 | 'dash' 虚线 | 'none' 无"],
  ['backgroundStyle', 'String', 'hex', "动态背景样式：'hex' 蜂窝 | 'dots' 星点阵（密）| 'pulse' 脉冲（平滑光带由中心向外加速扩散，径向渐变无线条）| 'rings' 同心波纹（慢速）| 'none' 无"],
  ['staticBackgroundStyle', 'String', 'none', "静态背景样式（独立于动态背景，可同时显示）：'grid' 网格（纯正方形网格线）| 'dotGrid' 点阵网格（网格线 + 交点十字 + 规则点阵，参考 ThreeMaps Grid.js）| 'none' 无"],
  ['compassStyle', 'String', 'hud', "环形样式（原 compassStyle）：'hud' 科技罗盘（HUD 环形分段主环 + 副弧 + 点阵弧 + 刻度弧 + 虚线环 + 轨道亮弧 + 四向发光箭头 + 纯文字 N/E/S/W，出场缩放 / 淡入 / 旋转收束）| 'rotate' 旋转光环（ThreeMaps 双环叠加）| 'none' 无"],
  ['ringTextures', 'Object', 'null', '旋转环形贴图：{ border1, border2 }（对应三图 rotationBorder1 / rotationBorder2，可按当前主题色自动着色）'],
  ['defaultPitch', 'Number', '0.92', '默认地图俯仰角（0.22 ~ 1.42 rad；下钻 / 重置时使用）'],
  ['defaultYaw', 'Number', '0', '默认地图水平旋转角（rad；下钻 / 重置时使用）'],
  ['decorSize', 'Number', '1', '环形样式大小倍率（0.4 ~ 10；控制科技罗盘 / 旋转光环半径；也作为未传 staticBgSize / dynamicBgSize 时的背景回退值）'],
  ['staticBgSize', 'Number', 'null', '静态背景（网格 / 点阵网格）独立大小倍率（默认 null 回退 decorSize；0.2 ~ 10，与动态背景分开控制）'],
  ['dynamicBgSize', 'Number', 'null', '动态背景（蜂窝 / 星点 / 脉冲 / 波纹）独立大小倍率（默认 null 回退 decorSize；0.2 ~ 10，与静态背景分开控制）'],
  ['markerStyle', 'String', 'dot', "标记点样式（非扩散点统一生效）：'dot' 光点 | 'pin' 图钉 | 'image' 图片标记（图片标记属于标记点样式之一）"],
  ['rippleStyle', 'String', 'wave', "扩散点样式：'wave' 波纹 | 'radar' 雷达"],
  ['textColor', 'String', '#ffffff', '地图文字颜色（板块名称 / 标记文字 / 扩散点文字；纯文字样式生效）'],
  ['textStrokeColor', 'String', '', '地图文字描边颜色（留空时跟随主题色 c9；纯文字样式生效）'],
  ['markerSize', 'Number', '1', '标记点大小倍率（默认 1；作用于光点 / 图钉 / 图片标记）'],
  ['rippleSize', 'Number', '1', '扩散点大小倍率（默认 1；作用于波纹 / 雷达 / 脉冲的扩散半径与中心点）'],
  ['pillarSize', 'Number', '1', '柱状图大小倍率（默认 1；作用于光柱高度与落点尺寸）'],
  ['flyLineSize', 'Number', '1', '轨迹飞线大小倍率（默认 1；作用于飞线弧高 / 线宽 / 图标 / 光晕）'],
  ['edgeGlowSize', 'Number', '1', '边界流光大小倍率（默认 1；作用于流光宽度与头部光晕）'],
  ['textSize', 'Number', '1', '地图文字大小倍率（默认 1；作用于板块名称 / 柱状图 / 标记 / 扩散点文字）'],
  ['flyLineStyle', 'String', 'comet', "轨迹飞线样式：'comet' 流星 | 'dash' 虚线箭头 | 'pulse' 光点 | 'plane' 飞机（图标沿弧线飞行 + 尾迹）| 'double' 双向流星"],
  ['drillableAdcodes', 'Array | null', 'null', '可下钻的板块 adcode 白名单；null 表示不限（按 adcode 限制下钻）'],
  ['drillableLevels', 'Array | null', 'null', "可下钻的板块 level 白名单；如 ['province', 'city'] 仅省级 / 地市级可下钻（中国地图示例使用）"],
  ['showLoading', 'Boolean', 'false', '是否显示地图加载 loading 遮罩'],
  ['hoverFocus', 'Boolean', 'false', '聚焦模式：鼠标移入板块时只显示当前板块的光柱 / 标记 / 扩散点 / 飞线 / 标签，其它板块淡出并隐藏（独立于 liftOnHover）'],
  ['palette', 'Object', 'null', '主题色阶覆盖 { c1..c9 }（内置 BRAND_PALETTES：techBlue 科技浅蓝 / partyRed 党中央红 / jade / danxia）；不传时读取 CSS 变量 --td-brand-color-1..9；支持带透明度的颜色（rgba() / #rrggbbaa / #rgba / transparent），地图面色、侧墙、悬停、阴影与 DOM 样式都会按透明度渲染；功能面板「主题色」支持预设与自定义色组动态传入'],
  ['mapTexture', 'String | Object', 'null', '地图材质贴图：图片 URL，或 { url | image, bounds, opacity, tileSize, repeat, blend }；bounds:[minLng,minLat,maxLng,maxLat] 按真实地理范围对齐当前地图投影（多级下钻自动裁取），tileSize 为平铺模式'],
  ['markers', 'Array', '[]', "标记数据：{ type: 'dot' | 'image' | 'ripple', style, lng, lat, value?, name, label, color, size, image, duration, group, tipLines, tipHint, payload }；type 缺省 dot，ripple 为扩散点，image 为图片标记；标记点样式由 markerStyle（光点 / 图钉 / 图片标记）统一控制（也兼容逐项 style：dot halo/pin/ring、image plain/circle/square），扩散点由 rippleStyle（wave/radar/pulse）控制；完整字段见下方「数据格式」"],
  ['flyLines', 'Array', '[]', '轨迹飞线：{ from, to, color, style, width, height, speed, tail, phase, group, payload }；style 可覆盖全局 flyLineStyle；group 用于图例分组；from/to 支持 [lng,lat] 或 { lng, lat }，且两端都必须落在当前地图板块内才绘制；完整字段见下方「数据格式」']
];
const API_EVENTS = [
  ['update:path', 'path: Array', '点击可下钻板块时追加层级；Vue 2 用 :path.sync，Vue 3 用 v-model:path'],
  ['drill', '{ adcode, name }', '下钻到下一级地图'],
  ['select', 'payload | null', '点击光柱 / 标记点 / 图片标记 / 扩散点 / 标签回传 payload；点击空白或拖动地图时回传 null 清除已选择状态'],
  ['stats', '{ total, national, provincial, groups }', '当前地图内光柱分组统计（groups 为各分组数量）'],
  ['zoom-change', 'percent: Number', '缩放百分比变化（0 ~ 600）'],
  ['export', '{ format, filename, scale?, size, sheets? }', '导出成功后触发（PNG / Excel / JSON）'],
  ['export-request', '{ path, format }', '调用 openExport() 时触发，页面可接管自定义导出弹窗']
];
const API_METHODS = [
  ['resetView()', '回到默认视角与位置（yaw=0, pitch=0.92, zoom=100%）'],
  ['setZoomPercent(pct)', '设置缩放百分比（0 ~ 600，100% 为默认适配大小）'],
  ['setViewAngle(options)', '设置地图视角角度：{ pitch?: 0.22~1.42 (俯仰), yaw?: rad (水平旋转) }'],
  ['refreshPalette()', '主题 Token 变化后手动刷新配色'],
  ['refresh()', '重置视角并按当前所有开关 / 样式重播整套严格串行出场动画：地图 → 静态背景 → 环形样式 → 板块文字 / 光柱 / 标记 / 标签 / 飞线 → 动态背景（保留全部按钮状态）'],
  ['exportPng(options)', '导出当前地图视图为 PNG 图片：{ filename, scale (1~3 清晰度倍率), background }'],
  ['exportExcel(options)', '导出 Excel (.xlsx) 工作簿：{ filename, sheets, data }（光柱 / 标记点 / 扩散点 / 轨迹飞线 / 板块数据 / 样式配置，每项一个工作表）'],
  ['exportJson(options)', '导出当前地图数据与样式配置为 JSON：{ filename, sheets, data }'],
  ['parseExcel(buffer)', '解析 Excel (.xlsx) 为地图数据快照（供导入使用）：arrayBuffer → Promise<snapshot>'],
  ['exportTemplate(options)', '下载导入模板：{ format: \'xlsx\' | \'json\', filename }（Excel 含 6 个数据工作表表头与示例行 +「填写说明」工作表；JSON 含 _说明 字段与数据快照示例）'],
  ['openExport()', '向外抛出 export-request 事件，由页面接管自定义导出弹窗']
];

const LABEL_STYLES = [
  { key: 'plain', label: '纯文字' },
  { key: 'pill', label: '胶囊' },
  { key: 'tech', label: '科技' }
];
const PILLAR_LABEL_STYLES = [
  { key: 'pill', label: '胶囊' },
  { key: 'tech', label: '科技' },
  { key: 'pointer', label: '气泡' }
];
const PILLAR_STYLES = [
  { key: 'beam', label: '光束' },
  { key: 'stardust', label: '星尘光柱' },
  { key: 'cone', label: '光锥' }
];
const BACKGROUND_STYLES = [
  { key: 'hex', label: '蜂窝' },
  { key: 'dots', label: '星点' },
  { key: 'pulse', label: '脉冲' },
  { key: 'rings', label: '波纹' },
  { key: 'none', label: '无' }
];
const STATIC_BACKGROUND_STYLES = [
  { key: 'grid', label: '网格' },
  { key: 'dotGrid', label: '点阵网格' },
  { key: 'none', label: '无' }
];
const COMPASS_STYLES = [
  { key: 'hud', label: '科技罗盘' },
  { key: 'rotate', label: '旋转光环' },
  { key: 'none', label: '无' }
];
const MARKER_STYLES = [
  { key: 'dot', label: '光点' },
  { key: 'pin', label: '图钉' },
  { key: 'image', label: '图片标记' }
];
const RIPPLE_STYLES = [
  { key: 'wave', label: '波纹' },
  { key: 'radar', label: '雷达' }
];
const FLY_LINE_STYLES = [
  { key: 'comet', label: '流星' },
  { key: 'dash', label: '虚线' },
  { key: 'pulse', label: '光点' },
  { key: 'plane', label: '飞机' },
  { key: 'double', label: '双向流星' }
];
const EDGE_GLOW_STYLES = [
  { key: 'flow', label: '流光' },
  { key: 'breath', label: '呼吸' },
  { key: 'dash', label: '虚线' },
  { key: 'none', label: '无' }
];

// 地图 JSON 缓存：下钻校验与真正加载会请求同一 adcode，避免重复拉取
const MAP_CACHE = {};

export default {
  name: 'MapDemo',
  props: {
    /** 数据集：'guangdong' 广东省 | 'china' 中国 */
    dataset: { type: String, default: 'guangdong' }
  },
  components: {
    RegionMap3D,
    // Vue 2/3 的组件名解析按 camelize / capitalize 匹配：RegionMap3D 不会匹配 region-map-3d，
    // 因此显式注册 kebab-case 别名（或模板中直接写 <RegionMap3D>）
    'region-map-3d': RegionMap3D,
    MapFeaturePanel
  },
  data() {
    const ds = DATASETS[this.dataset] || DATASETS.guangdong;
    const isBigData = this.dataset === 'bigdata';
    const isChina = this.dataset === 'china';
    const groupMap = ds.groups.reduce((m, g) => { m[g.key] = g; return m; }, {});
    return {
      ds,
      GROUPS: ds.groups,
      TEXTURE_OPTIONS: ds.textures,
      drillPath: [{ ...ds.rootRegion }],
      points: ds.rawPoints.map((s) => {
        const g = groupMap[s.group];
        return {
          name: s.name,
          short: s.short,
          label: s.short,
          value: [s.xy[0], s.xy[1], s.progress],
          group: s.group,
          color: g.color,
          colorLight: g.light,
          tipLines: [`${s.area} · ${g.label}`, `任务完成率 ${s.progress}%`],
          tipHint: '点击查看详情',
          payload: { ...s, groupLabel: g.label }
        };
      }),
      texMode: 'off', // 默认无贴图；见 TEXTURE_OPTIONS
      // 所有功能开关默认关闭，按需打开后用右上角「刷新」重播效果
      showPillars: isBigData || isChina,
      showRegionLabels: isChina,
      showPillarLabels: isChina,
      showMarkerLabels: isChina,
      showRippleLabels: isChina,
      showTooltip: isChina,
      liftOnHover: false,
      showLegend: isBigData || isChina,
      showRegionColors: isChina,
      showMarkers: isChina,
      showRipples: isChina,
      showFlyLines: isChina,
      showBackground: true,
      showHex: true,
      showCompass: true,
      showEdgeGlow: true,
      sceneRain: false,
      sceneSnow: false,
      sceneWind: false,
      sceneSun: false,
      sceneCloud: false,
      sceneTech: false,
      sceneParticles: false,
      pillarStyle: 'beam',
      pillarLabelStyle: 'pill',
      pillarLabelColor: '',
      pillarLabelLight: '',
      regionLabelStyle: 'plain',
      markerLabelStyle: 'plain',
      rippleLabelStyle: 'plain',
      markerStyle: 'dot',
      rippleStyle: 'wave',
      markerSize: 1,
      rippleSize: 1,
      pillarSize: 1,
      flyLineSize: 1,
      edgeGlowSize: 1,
      textSize: 1,
      textColor: '#ffffff',
      textStrokeColor: '',
      showRegionName: true,
      regionTextState: {
        show: true, showMain: true, showSub: true, auxText: '当前区域', text: '',
        posX: 0, posY: 100, size: 52, subSize: 12, auxSize: 14, weight: 900,
        letterSpacing: 4, subLetterSpacing: 2, color: '', subColor: '', auxColor: '',
        shadow: false, shadowColor: '#031a30', shadowBlur: 12, subText: null
      },
      regionNameSize: 1,
      regionNameColor: '',
      flyLineStyle: 'comet',
      edgeGlowStyle: isChina ? 'flow' : 'none',
      backgroundStyle: isChina ? 'hex' : 'none',
      staticBackgroundStyle: isChina ? 'dotGrid' : 'none',
      compassStyle: isChina ? 'hud' : 'none',
      decorSize: 1,
      staticBgSize: 1,
      dynamicBgSize: 1,
      viewPreset: 'default',
      viewPitch: 0.92,
      viewYaw: 0,
      VIEW_PRESETS,
      ringTextures: {
        border1: publicAsset('map3d/rings/rotation-border-1.png'),
        border2: publicAsset('map3d/rings/rotation-border-2.png')
      },
      PILLAR_STYLES,
      PILLAR_LABEL_STYLES,
      LABEL_STYLES,
      EXPORT_SHEETS,
      MARKER_STYLES,
      RIPPLE_STYLES,
      FLY_LINE_STYLES,
      EDGE_GLOW_STYLES,
      BACKGROUND_STYLES,
      STATIC_BACKGROUND_STYLES,
      COMPASS_STYLES,
      markers: ds.markers,
      flyLines: ds.flyLines,
      dragMode: 'pan', // 'pan' 拖拽位置 | 'rotate' 旋转视角
      hoverFocus: false,
      hiddenGroups: [],
      stats: { total: 0, national: 0, provincial: 0, groups: {} },
      zoomPct: 100,
      selected: null,
      theme: 'techBlue',
      customPalette: { ...BRAND_PALETTES.techBlue },
      themeAlpha: 1,
      regionColorScale: null,
      toolbarFollowTheme: true,
      mapGradient: true,
      mapGradientColors: null,
      innerWall: false,
      baseColor: '',
      showBase: false,
      baseOpacity: 1,
      mapRevealInstant: false,
      mapOnlyInstant: false,
      regionBorderColor: '',
      liftBorderColor: '',
      outerBorderWidth: 2.2,
      outerBorderColor: '',
      apiOpen: false,
      featureOpen: false,
      exportOpen: false,
      importOpen: false,
      exportFormat: 'png',
      exportScale: 2,
      exportName: '',
      exportBusy: false,
      exportSheets: { pillars: true, markers: true, ripples: true, flyLines: true, regions: true, styles: true },
      importFileName: '',
      importParsed: null,
      importStatus: '',
      importError: false,
      importBusy: false,
      importApplyStyle: true,
      isFullscreen: false,
      customRegionData: null,
      API_PROPS,
      API_DATA,
      API_EXAMPLES,
      API_EVENTS,
      API_METHODS,
      API_SHORTCUTS,
      API_FEATURES,
      API_ORDER
    };
  },
  computed: {
    panelState() {
      const obj = {};
      const keys = ['backgroundStyle','compassStyle','customPalette','decorSize','dynamicBgSize','edgeGlowSize','edgeGlowStyle','flyLineSize','flyLineStyle','hoverFocus','liftOnHover','markerLabelStyle','markerSize','markerStyle','pillarLabelColor','pillarLabelLight','pillarLabelStyle','pillarSize','pillarStyle','regionColorScale','regionLabelStyle','rippleLabelStyle','rippleSize','rippleStyle','showFlyLines','showLegend','showMarkerLabels','showMarkers','showPillarLabels','showPillars','showRegionColors','showRegionLabels','showRippleLabels','showRipples','showTooltip','staticBackgroundStyle','staticBgSize','texMode','textColor','textSize','textStrokeColor','theme','themeAlpha','toolbarFollowTheme','mapGradient','mapGradientColors','innerWall','baseColor','showBase','baseOpacity','mapRevealInstant','mapOnlyInstant','regionBorderColor','liftBorderColor','outerBorderWidth','outerBorderColor','viewPitch','viewPreset','viewYaw','regionText','sceneRain','sceneSnow','sceneWind','sceneSun','sceneCloud','sceneTech','sceneParticles'];
      keys.forEach((k) => Object.defineProperty(obj, k, {
        enumerable: true,
        get: () => (k === 'regionText' ? this.regionTextState : this[k]),
        set: (v) => { if (k === 'regionText') this.regionTextState = v; else this[k] = v; }
      }));
      return obj;
    },
    rotateMode() {
      return this.dragMode === 'rotate';
    },
    regionName() {
      const cur = this.drillPath[this.drillPath.length - 1] || this.ds.rootRegion;
      return cur.name || this.ds.rootRegion.name;
    },
    hasLegendLayers() {
      return !!(this.showPillars || this.showMarkers || this.showRipples || this.showFlyLines);
    },
    regionTextCfg() {
      const cur = this.regionName || '';
      const rt = this.regionTextState || {};
      return {
        ...rt,
        text: rt.text || cur,
        subText: rt.subText != null ? rt.subText : regionEnglishName(cur).toUpperCase(),
        auxText: rt.auxText != null ? rt.auxText : ''
      };
    },
    regionTextStyle() {
      const c = this.regionTextCfg;
      const gap = 24;
      const px = Number(c.posX ?? 0), py = Number(c.posY ?? 100);
      let ax, tx, align, ta;
      if (px <= 20) { ax = `${gap}px`; tx = '0%'; align = 'flex-start'; ta = 'left'; }
      else if (px >= 80) { ax = `calc(100% - ${gap}px)`; tx = '-100%'; align = 'flex-end'; ta = 'right'; }
      else { ax = `${px}%`; tx = '-50%'; align = 'center'; ta = 'center'; }
      let ay, ty;
      if (py <= 20) { ay = `${gap}px`; ty = '0%'; }
      else if (py >= 80) { ay = `calc(100% - ${gap}px)`; ty = '-100%'; }
      else { ay = `${py}%`; ty = '-50%'; }
      return {
        '--rt-x': ax,
        '--rt-y': ay,
        '--rt-tx': tx,
        '--rt-ty': ty,
        '--rt-align': align,
        '--rt-text-align': ta,
        '--rt-size': `${Number(c.size) || 52}px`,
        '--rt-sub-size': `${Number(c.subSize) || 12}px`,
        '--rt-aux-size': `${Number(c.auxSize) || 14}px`,
        '--rt-ls': `${Number(c.letterSpacing ?? 4)}px`,
        '--rt-sub-ls': `${Number(c.subLetterSpacing ?? 2)}px`,
        '--rt-weight': `${Number(c.weight) || 900}`,
        '--rt-color': c.color || 'var(--md-brand-7)',
        '--rt-sub-color': c.subColor || 'var(--md-brand-8, #5faeee)',
        '--rt-aux-color': c.auxColor || '#ffffff',
        '--rt-shadow-color': c.shadowColor || '#031a30',
        '--rt-shadow-blur': `${Number(c.shadowBlur ?? 12)}px`
      };
    },
    basePalette() {
      if (this.theme === 'custom') return { ...this.customPalette };
      return BRAND_PALETTES[this.theme] || BRAND_PALETTES.techBlue;
    },
    palette() {
      return applyPaletteAlpha(this.basePalette, this.themeAlpha);
    },
    activeRegionColorScale() {
      return Array.isArray(this.regionColorScale) ? applyColorsAlpha(this.regionColorScale, this.themeAlpha) : null;
    },
    regionScaleDefault() {
      const p = this.basePalette;
      return [p.c3, p.c5, p.c7, p.c9];
    },
    mapTexture() {
      const cfg = this.TEXTURE_OPTIONS.find((t) => t.key === this.texMode);
      if (!cfg) return null;
      return {
        url: publicAsset(cfg.file),
        opacity: cfg.opacity,
        bounds: cfg.bounds,
        blend: cfg.blend
      };
    },
    themeVars() {
      // 主题透明度 / 自定义地图渐变只作用于地图，工具栏、当前区域文字等界面样式保持不透明
      const c = this.basePalette;
      return {
        '--md-brand-1': c.c1, '--md-brand-2': c.c2, '--md-brand-3': c.c3,
        '--md-brand-4': c.c4, '--md-brand-5': c.c5, '--md-brand-6': c.c6,
        '--md-brand-7': c.c7, '--md-brand-8': c.c8, '--md-brand-9': c.c9,
        '--td-brand-color-1': c.c1, '--td-brand-color-2': c.c2, '--td-brand-color-3': c.c3,
        '--td-brand-color-4': c.c4, '--td-brand-color-5': c.c5, '--td-brand-color-6': c.c6,
        '--td-brand-color-7': c.c7, '--td-brand-color-8': c.c8, '--td-brand-color-9': c.c9
      };
    },
    visibleMarkers() {
      return this.markers.filter((m) => (m.type === 'ripple' ? this.showRipples : this.showMarkers));
    },
    visibleFlyLines() {
      return this.showFlyLines ? this.flyLines : [];
    },
    activeRegionData() {
      const list = this.customRegionData || this.ds.regionData || [];
      return this.showRegionColors ? list : [];
    },
    selectedExportSheetCount() {
      return EXPORT_SHEETS.filter((s) => this.exportSheets[s.key]).length;
    },
    canExport() {
      return this.exportFormat === 'png' || this.selectedExportSheetCount > 0;
    },
    exportSelectedSheets() {
      return EXPORT_SHEETS.filter((s) => this.exportSheets[s.key]).map((s) => s.key);
    },
    exportSummaryText() {
      const chosen = EXPORT_SHEETS.filter((s) => this.exportSheets[s.key]).map((s) => s.label);
      if (this.exportFormat === 'png') {
        return '导出当前地图视图画布：背景 / 环形样式 / 光柱 / 标记点 / 扩散点 / 轨迹飞线 / 板块与地图文字；清晰度越高文件越大。';
      }
      if (this.exportFormat === 'xlsx') {
        return chosen.length
          ? `导出为 Excel (.xlsx) 工作簿，包含工作表：${chosen.join('、')}（蓝底白字表头，可直接在 Excel / WPS 打开）。`
          : '请先在左侧至少勾选一项导出内容。';
      }
      return chosen.length
        ? `导出 JSON 数据快照，包含：${chosen.join('、')}，以及当前样式配置；可导入还原。`
        : '请先在左侧至少勾选一项导出内容。';
    },
    selectedDesc() {
      const s = this.selected;
      if (!s) return '';
      if (s.kind) return (s.tipLines || []).join(' · ') || s.name || '';
      return `${s.area} · ${s.groupLabel} · 完成率 ${s.progress}%`;
    }
  },
  methods: {
    // 供外层悬浮导航「功能 / API」按钮调用：打开当前地图模块自己的功能 / API 弹窗
    openApi() {
      this.apiOpen = true;
    },
    loadMapData(adcode) {
      const code = String(adcode || '');
      if (!code) return Promise.resolve(null);
      if (!MAP_CACHE[code]) {
        MAP_CACHE[code] = (async () => {
          const fetchJson = async (path) => {
            try {
              const r = await fetch(publicAsset(path));
              if (!r.ok) return null;
              return await r.json();
            } catch (e) {
              return null;
            }
          };
          if (code === String(this.ds.rootRegion.adcode)) {
            const [geo, outline] = await Promise.all([
              fetchJson(this.ds.rootFile),
              fetchJson(this.ds.rootOutlineFile)
            ]);
            return geo ? { geo, outline } : null;
          }
          // 下钻层级数据：省级地图（地市要素） / 市级地图（区县要素） / 区县单边界 / 轮廓
          const [prov, city, county, outline] = await Promise.all([
            fetchJson(`map3d/provinces/${code}.json`),
            fetchJson(`map3d/cities/${code}.json`),
            fetchJson(`map3d/counties/${code}.json`),
            fetchJson(`map3d/outline/${code}.json`)
          ]);
          if (prov) return { geo: prov, outline: outline || prov };
          if (city) return { geo: city, outline: outline || city };
          if (county) return { geo: county, outline: outline || county };
          return null;
        })();
      }
      return MAP_CACHE[code];
    },
    groupCount(key) {
      return (this.stats.groups && this.stats.groups[key]) || 0;
    },
    layerGroupsOf(kind) {
      return ((this.ds && this.ds.layerGroups) || []).filter((g) => g.kind === kind);
    },
    layerGroupCount(key) {
      const m = this.markers.filter((it) => it.group === key).length;
      if (m) return m;
      return this.flyLines.filter((it) => it.group === key).length;
    },
    goBack() {
      if (this.drillPath.length > 1) this.drillPath = this.drillPath.slice(0, -1);
    },
    onSelect(payload) {
      this.selected = payload || null;
    },
    onStats(stats) {
      this.stats = stats || { total: 0, national: 0, provincial: 0, groups: {} };
    },
    zoomBy(delta) {
      const next = Math.max(0, Math.min(600, this.zoomPct + delta));
      if (next !== this.zoomPct) this.setZoom(next);
    },
    setZoom(pct) {
      if (this.$refs.mapRef) this.$refs.mapRef.setZoomPercent(pct);
    },
    onViewAngleChange() {
      this.$nextTick(() => {
        if (this.$refs.mapRef && this.$refs.mapRef.setViewAngle) {
          this.$refs.mapRef.setViewAngle({ pitch: this.viewPitch, yaw: this.viewYaw });
        }
      });
    },
    resetView() {
      if (this.$refs.mapRef) this.$refs.mapRef.resetView();
    },
    applyViewPreset(key) {
      const p = VIEW_PRESETS.find((x) => x.key === key);
      if (!p) return;
      this.viewPreset = key;
      this.viewPitch = p.pitch;
      this.viewYaw = p.yaw;
      this.$nextTick(() => {
        if (this.$refs.mapRef && this.$refs.mapRef.setViewAngle) {
          this.$refs.mapRef.setViewAngle({ pitch: p.pitch, yaw: p.yaw });
        }
      });
    },
    onViewInput() {
      this.viewPreset = 'custom';
      this.$nextTick(() => {
        if (this.$refs.mapRef && this.$refs.mapRef.setViewAngle) {
          this.$refs.mapRef.setViewAngle({ pitch: this.viewPitch, yaw: this.viewYaw });
        }
      });
    },
    exportSheetMeta(s) {
      let n = 0;
      if (s.key === 'pillars') n = this.points.length;
      else if (s.key === 'markers') n = this.markers.filter((m) => m.type !== 'ripple').length;
      else if (s.key === 'ripples') n = this.markers.filter((m) => m.type === 'ripple').length;
      else if (s.key === 'flyLines') n = this.flyLines.length;
      else if (s.key === 'regions') n = (this.customRegionData || this.ds.regionData || []).length;
      else if (s.key === 'styles') return '下钻路径 / 主题 / 样式与大小配置';
      return `${n} ${s.unit}`;
    },
    setAllExportSheets(val) {
      const next = { ...this.exportSheets };
      EXPORT_SHEETS.forEach((s) => { next[s.key] = !!val; });
      this.exportSheets = next;
    },
    fullExportData() {
      return {
        points: this.points,
        markers: this.markers,
        flyLines: this.flyLines,
        regionData: this.customRegionData || this.ds.regionData || []
      };
    },
    async doExport() {
      if (this.exportBusy || !this.canExport) return;
      const ref = this.$refs.mapRef;
      if (!ref) return;
      const rawBase = this.exportName || `${this.ds.pageTitle || '3D区域地图'}-${this.regionName}`;
      const base = rawBase.replace(/[\\/:*?"<>|]/g, '_');
      this.exportBusy = true;
      try {
        if (this.exportFormat === 'png') {
          await ref.exportPng({ filename: `${base}.png`, scale: this.exportScale });
        } else if (this.exportFormat === 'xlsx') {
          await ref.exportExcel({ filename: `${base}.xlsx`, sheets: this.exportSelectedSheets, data: this.fullExportData() });
        } else {
          await ref.exportJson({ filename: `${base}.json`, sheets: this.exportSelectedSheets, data: this.fullExportData() });
        }
        this.exportOpen = false;
      } catch (e) {
        if (typeof window !== 'undefined' && window.alert) window.alert('导出失败：' + ((e && e.message) || e));
      } finally {
        this.exportBusy = false;
      }
    },
    pickImportFile() {
      const el = this.$refs.importInput;
      if (el) el.click();
    },
    parseImportSnapshot(snap) {
      if (!snap || typeof snap !== 'object') throw new Error('文件内容不是有效 JSON');
      const layers = snap.layers || {};
      const hasPillars = !!(layers.pillars && Array.isArray(layers.pillars.points));
      const markerItems = layers.markers && Array.isArray(layers.markers.items) ? layers.markers.items : [];
      const rippleItems = layers.ripples && Array.isArray(layers.ripples.items) ? layers.ripples.items : [];
      const allMarkers = [...markerItems, ...rippleItems];
      const hasMarkers = !!(layers.markers || layers.ripples);
      const hasFly = !!(layers.flyLines && Array.isArray(layers.flyLines.lines));
      const hasRegions = !!(layers.regions && Array.isArray(layers.regions.data));
      const hasAppearance = !!(snap.appearance && Object.keys(snap.appearance).length);
      const hasLayerMeta = ['pillars', 'markers', 'ripples', 'flyLines', 'regions'].some((k) => layers[k] && Object.keys(layers[k]).some((x) => !['points', 'items', 'lines', 'data'].includes(x)));
      if (!hasPillars && !hasMarkers && !hasFly && !hasRegions && !hasAppearance && !hasLayerMeta) {
        throw new Error('不是有效的 3D 地图导出文件');
      }
      return {
        snapshot: snap,
        pillars: hasPillars ? layers.pillars.points : null,
        markers: hasMarkers ? allMarkers : null,
        flyLines: hasFly ? layers.flyLines.lines : null,
        regions: hasRegions ? layers.regions.data : null,
        counts: {
          pillars: hasPillars ? layers.pillars.points.length : 0,
          markers: markerItems.length,
          ripples: rippleItems.length,
          flyLines: hasFly ? layers.flyLines.lines.length : 0,
          regions: hasRegions ? layers.regions.data.length : 0,
          styles: hasAppearance || hasLayerMeta
        }
      };
    },
    openExport() {
      this.exportOpen = true;
    },
    openImport() {
      this.importParsed = null;
      this.importFileName = '';
      this.importStatus = '';
      this.importError = false;
      this.importOpen = true;
    },
    async downloadImportTemplate(format) {
      const ref = this.$refs.mapRef;
      if (!ref || !ref.exportTemplate) return;
      try {
        await ref.exportTemplate({ format, filename: `3D地图导入模板.${format === 'json' ? 'json' : 'xlsx'}` });
      } catch (e) {
        if (typeof window !== 'undefined' && window.alert) window.alert('模板下载失败：' + ((e && e.message) || e));
      }
    },
    async onImportFileChange(e) {
      const file = e.target && e.target.files && e.target.files[0];
      this.importStatus = '';
      this.importError = false;
      if (!file) return;
      this.importFileName = file.name;
      const lower = (file.name || '').toLowerCase();
      const isExcel = lower.endsWith('.xlsx') || (file.type && file.type.indexOf('spreadsheetml') >= 0);
      try {
        let snap;
        if (isExcel) {
          const ref = this.$refs.mapRef;
          if (!ref || !ref.parseExcel) throw new Error('地图尚未就绪');
          const buf = await file.arrayBuffer();
          snap = await ref.parseExcel(buf);
          this.importParsed = this.parseImportSnapshot(snap);
          this.importStatus = 'Excel 解析成功，点击「确认导入」应用数据。';
        } else {
          const text = await file.text();
          snap = JSON.parse(text);
          this.importParsed = this.parseImportSnapshot(snap);
          this.importStatus = 'JSON 解析成功，点击「确认导入」应用数据。';
        }
      } catch (err) {
        this.importParsed = null;
        this.importError = true;
        this.importStatus = '读取失败：' + ((err && err.message) || err);
      }
      if (e.target) e.target.value = '';
    },
    applyImportedStyle(snap) {
      const app = snap.appearance || {};
      const layers = snap.layers || {};
      const hasKey = (arr, key) => arr.some((x) => x.key === key);
      const setNum = (cur, val, min, max) => {
        const n = Number(val);
        return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : cur;
      };
      if (layers.pillars) {
        const p = layers.pillars;
        if (hasKey(PILLAR_STYLES, p.style)) this.pillarStyle = p.style;
        if (hasKey(PILLAR_LABEL_STYLES, p.labelStyle)) this.pillarLabelStyle = p.labelStyle;
        if (typeof p.labelVisible === 'boolean') this.showPillarLabels = p.labelVisible;
        this.pillarSize = setNum(this.pillarSize, p.size, 0.5, 3);
      }
      if (layers.markers) {
        const m = layers.markers;
        if (hasKey(MARKER_STYLES, m.style)) this.markerStyle = m.style;
        if (hasKey(LABEL_STYLES, m.labelStyle)) this.markerLabelStyle = m.labelStyle;
        if (typeof m.labelVisible === 'boolean') this.showMarkerLabels = m.labelVisible;
        this.markerSize = setNum(this.markerSize, m.markerSize, 0.5, 4);
      }
      if (layers.ripples) {
        const r = layers.ripples;
        if (hasKey(RIPPLE_STYLES, r.style)) this.rippleStyle = r.style;
        if (hasKey(LABEL_STYLES, r.labelStyle)) this.rippleLabelStyle = r.labelStyle;
        if (typeof r.labelVisible === 'boolean') this.showRippleLabels = r.labelVisible;
        this.rippleSize = setNum(this.rippleSize, r.rippleSize, 0.5, 4);
      }
      if (layers.flyLines) {
        const f = layers.flyLines;
        if (hasKey(FLY_LINE_STYLES, f.style)) this.flyLineStyle = f.style;
        this.flyLineSize = setNum(this.flyLineSize, f.size, 0.5, 3);
      }
      if (layers.regions) {
        const r = layers.regions;
        if (hasKey(LABEL_STYLES, r.labelStyle)) this.regionLabelStyle = r.labelStyle;
        if (typeof r.labelVisible === 'boolean') this.showRegionLabels = r.labelVisible;
      }
      if (hasKey(STATIC_BACKGROUND_STYLES, app.staticBackgroundStyle)) this.staticBackgroundStyle = app.staticBackgroundStyle;
      if (hasKey(BACKGROUND_STYLES, app.backgroundStyle)) this.backgroundStyle = app.backgroundStyle;
      if (hasKey(COMPASS_STYLES, app.compassStyle)) this.compassStyle = app.compassStyle;
      if (hasKey(EDGE_GLOW_STYLES, app.edgeGlowStyle)) this.edgeGlowStyle = app.edgeGlowStyle;
      this.decorSize = setNum(this.decorSize, app.decorSize, 0.5, 10);
      this.edgeGlowSize = setNum(this.edgeGlowSize, app.edgeGlowSize, 0.5, 3);
      this.textSize = setNum(this.textSize, app.textSize, 0.5, 3);
      if (typeof app.textColor === 'string') this.textColor = app.textColor;
      if (typeof app.textStrokeColor === 'string') this.textStrokeColor = app.textStrokeColor;
      if (Array.isArray(app.hiddenGroups)) this.hiddenGroups = app.hiddenGroups.map(String);
      ['sceneRain', 'sceneSnow', 'sceneWind', 'sceneSun', 'sceneCloud', 'sceneTech', 'sceneParticles'].forEach((k) => {
        if (typeof app[k] === 'boolean') this[k] = app[k];
      });
    },
    async doImport() {
      if (!this.importParsed || this.importBusy) return;
      this.importBusy = true;
      try {
        const p = this.importParsed;
        const snap = p.snapshot;
        if (p.pillars) this.points = p.pillars.map((pt) => ({ ...pt }));
        if (p.markers) this.markers = p.markers.map((m) => ({ ...m }));
        if (p.flyLines) this.flyLines = p.flyLines.map((l) => ({ ...l }));
        if (p.regions) {
          this.customRegionData = p.regions.map((r) => ({ ...r }));
          this.showRegionColors = true;
        }
        if (this.importApplyStyle) this.applyImportedStyle(snap);
        this.selected = null;
        this.importOpen = false;
        this.exportOpen = false;
        this.$nextTick(() => {
          if (this.$refs.mapRef && this.$refs.mapRef.refresh) this.$refs.mapRef.refresh();
        });
      } catch (err) {
        this.importError = true;
        this.importStatus = '导入失败：' + ((err && err.message) || err);
      } finally {
        this.importBusy = false;
      }
    },
    async toggleFullscreen() {
      const el = this.$refs.mapCard;
      if (!el) return;
      const doc = document;
      const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
      try {
        if (fsEl) {
          if (doc.exitFullscreen) await doc.exitFullscreen();
          else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
        } else if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        } else {
          this.isFullscreen = !this.isFullscreen;
        }
      } catch (e) {
        this.isFullscreen = !this.isFullscreen;
      }
    },
    onFullscreenChange() {
      const doc = document;
      const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
      this.isFullscreen = !!fsEl;
      this.$nextTick(() => {
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('resize'));
      });
    },
    refreshMap() {
      this.selected = null;
      if (this.$refs.mapRef) this.$refs.mapRef.refresh();
    },
    toggleGroup(g) {
      const i = this.hiddenGroups.indexOf(g);
      if (i >= 0) this.hiddenGroups.splice(i, 1);
      else this.hiddenGroups.push(g);
    },
  },
  mounted() {
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', this.onFullscreenChange);
  },
  beforeDestroy() {
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', this.onFullscreenChange);
  },
  beforeUnmount() {
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', this.onFullscreenChange);
  }
};
</script>

<style scoped>
.map-demo {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px clamp(16px, 3vw, 40px) 16px;
  box-sizing: border-box;
  background: radial-gradient(1200px 600px at 15% 0%, #f2f7ff 0%, #e9eef7 55%, #eef2f7 100%);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  color: #1f2d3d;
}
.md-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.md-title h1 { margin: 0 0 6px; font-size: 24px; letter-spacing: 1px; }
.md-title h1 small { margin-left: 8px; font-size: 13px; font-weight: 500; color: #6b7a90; letter-spacing: 0; }
.md-title p { margin: 0; font-size: 13px; color: #6b7a90; }
.md-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.md-btn {
  padding: 7px 14px; border-radius: 999px; border: 1px solid rgba(47, 111, 228, .22);
  background: #fff; color: #2f6fe4; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
  box-shadow: 0 6px 16px -10px rgba(45, 80, 140, .35);
}
.md-btn.on { background: #c05a3d; border-color: #c05a3d; color: #fff; }
.md-featurebar {
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 8px 12px; border-radius: 14px;
  background: rgba(255, 255, 255, .86); border: 1px solid rgba(255, 255, 255, .95);
  box-shadow: 0 10px 26px -18px rgba(45, 80, 140, .32), inset 0 1px 0 #fff;
}

/* 功能面板弹窗 */
/* 导出 / 导入弹窗 */
.md-export-mask { z-index: 4500; }
.md-export { width: min(760px, 100%); }
.md-export .md-panel-head { align-items: center; }
.md-export-tabs { display: inline-flex; gap: 2px; padding: 2px; border-radius: 9px; background: #eef4fa; flex: none; }
.md-export-tabs button { border: none; background: transparent; padding: 5px 14px; border-radius: 7px; font: inherit; font-size: 12.5px; font-weight: 700; color: #5a6b7d; cursor: pointer; }
.md-export-tabs button.on { background: #fff; color: #1f6fd6; box-shadow: 0 2px 6px -2px rgba(31, 111, 214, .25); }
.md-export-main { display: grid; grid-template-columns: minmax(0, .92fr) minmax(0, 1.08fr); overflow: auto; min-height: 300px; }
.md-export-left { padding: 14px 18px; border-right: 1px solid #eef2f7; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.md-export-right { padding: 14px 18px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.md-export-col-title { display: flex; justify-content: space-between; align-items: baseline; font-size: 12.5px; font-weight: 800; color: #33495c; }
.md-export-col-title span { font-size: 11px; font-weight: 500; color: #93a1af; }
.md-export-list { display: flex; flex-direction: column; gap: 4px; }
.md-export-row {
  display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 9px;
  border: 1px solid #e6eef5; background: #fff; font: inherit; text-align: left; cursor: pointer;
  color: #33495c; transition: all .15s; white-space: normal;
}
.md-export-row:hover { border-color: var(--md-brand-4, #bfe4ff); background: #f7fbff; }
.md-export-row.on { border-color: color-mix(in srgb, var(--md-brand-6, #84ccff) 55%, #fff); background: color-mix(in srgb, var(--md-brand-2, #eaf6ff) 55%, #fff); }
.md-check { width: 16px; height: 16px; border-radius: 5px; border: 1.5px solid #c5d5e2; background: #fff; flex: none; position: relative; }
.md-check.on { background: linear-gradient(135deg, var(--md-brand-6, #84ccff), var(--md-brand-7, #6fbdf5)); border-color: var(--md-brand-7, #6fbdf5); }
.md-check.on::after { content: ''; position: absolute; left: 4.5px; top: 1px; width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(42deg); }
.md-export-row-main { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.md-export-row-name { font-size: 12.5px; font-weight: 700; }
.md-export-row-meta { font-size: 11px; color: #8997a6; }
.md-export-actions { display: flex; gap: 10px; }
.md-link-btn { border: none; background: transparent; padding: 0; color: var(--md-brand-8, #5faeee); font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
.md-link-btn:hover { text-decoration: underline; }
.md-export-field { display: flex; flex-direction: column; gap: 6px; }
.md-export-field-label { font-size: 12px; font-weight: 700; color: #4c6073; }
.md-export-input {
  width: 100%; height: 34px; padding: 0 10px; border-radius: 9px; border: 1px solid #dbe7ee;
  background: #fff; font: inherit; font-size: 13px; color: #33495c; box-sizing: border-box;
}
.md-export-input:focus { outline: none; border-color: var(--md-brand-6, #84ccff); }
.md-export-note { margin: 0; font-size: 12px; line-height: 1.6; color: #6b7a90; white-space: normal; }
.md-export-note.is-error { color: #d64545; }
.md-import-tips { margin: 0; padding-left: 18px; font-size: 12px; line-height: 1.7; color: #5a6b7d; }
.md-import-tips li + li { margin-top: 4px; }
.md-import-apply { margin-top: 4px; }
.md-import-file { display: none; }
.md-import-pick { align-self: flex-start; }
.md-import-file-name { font-size: 12px; color: #4c6073; word-break: break-all; }
.md-import-preview { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px; padding: 10px 12px; border-radius: 10px; background: #f7fbff; border: 1px solid #e6eef5; font-size: 12px; color: #4c6073; }
.md-import-preview b { color: #1f6fd6; font-weight: 800; }
.md-tpl-guide { border: 1px solid #e6eef5; border-radius: 9px; background: #fbfdff; padding: 7px 10px; font-size: 12px; color: #5a6b7d; }
.md-tpl-guide summary { cursor: pointer; font-weight: 700; color: #33495c; outline: none; }
.md-tpl-guide-body { margin-top: 6px; line-height: 1.65; }
.md-tpl-guide-body p { margin: 0 0 4px; }
.md-tpl-guide-body ul { margin: 0; padding-left: 17px; }
.md-tpl-guide-body li + li { margin-top: 3px; }
.md-tpl-guide-body code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; padding: 1px 4px; border-radius: 4px; background: #eef4fa; color: #2f6fe4; }
.md-btn:disabled { opacity: .55; cursor: not-allowed; }
@media (max-width: 720px) {
  .md-export-main { grid-template-columns: 1fr; }
  .md-export-left { border-right: none; border-bottom: 1px solid #eef2f7; }
}

/* 底部居中悬浮：功能开关按钮 */
.md-fab {
  position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 7;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 38px; padding: 0 22px; border-radius: 999px;
  border: 1px solid var(--md-brand-7, #6fbdf5);
  background: linear-gradient(135deg, var(--md-brand-6, #84ccff), var(--md-brand-7, #6fbdf5));
  color: #0a4d8f; font: inherit; font-size: 13.5px; font-weight: 800; letter-spacing: .5px;
  cursor: pointer; white-space: nowrap;
  box-shadow: 0 10px 24px -12px color-mix(in srgb, var(--md-brand-7, #6fbdf5) 85%, transparent), inset 0 1px 0 rgba(255, 255, 255, .45);
  transition: transform .15s ease, box-shadow .15s ease, filter .15s ease;
}
.md-fab:hover { filter: brightness(1.04); transform: translateX(-50%) translateY(-2px); }
.md-fab:active { transform: translateX(-50%) translateY(0); }
.map-demo[data-theme="partyRed"] .md-fab { color: #fff; text-shadow: 0 1px 2px rgba(0, 0, 0, .25); }
.md-panel-mask {
  position: fixed; inset: 0; z-index: 4000; display: flex; align-items: center; justify-content: center;
  padding: 24px; background: rgba(12, 28, 42, .42); backdrop-filter: blur(2px); box-sizing: border-box;
}
.md-panel {
  width: min(980px, 100%); max-height: 88vh; display: flex; flex-direction: column;
  background: #fff; border-radius: 18px; overflow: hidden; box-shadow: 0 30px 70px -20px rgba(12, 28, 42, .5);
}
.md-panel-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 16px 20px 13px; border-bottom: 1px solid #eef2f7; }
.md-panel-head h2 { margin: 0 0 3px; font-size: 17px; }
.md-panel-head p { margin: 0; font-size: 12px; color: #7b8a9a; }
.md-panel-close { border: none; background: transparent; font-size: 16px; color: #6b7a90; cursor: pointer; padding: 2px 4px; line-height: 1; }
.md-panel-body { padding: 14px 20px 18px; overflow: auto; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; align-content: start; }
.md-pcard { border: 1px solid #e8eff5; border-radius: 12px; padding: 10px 12px 12px; background: #fbfdff; min-width: 0; }
.md-pcard-title { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; font-size: 12.5px; font-weight: 800; color: #33495c; letter-spacing: .4px; }
.md-pcard-title span { font-size: 11px; font-weight: 500; color: #93a1af; letter-spacing: 0; }
.md-prow { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.md-prow + .md-prow { margin-top: 7px; }
.md-pcard--wide { grid-column: 1 / -1; }
.md-panel-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 20px; border-top: 1px solid #eef2f7; background: #fff; }
.md-btn-primary {
  background: linear-gradient(135deg, var(--md-brand-6, #84ccff), var(--md-brand-7, #6fbdf5));
  border-color: var(--md-brand-7, #6fbdf5); color: #fff; text-shadow: 0 1px 2px rgba(0, 40, 90, .3);
}
.map-demo[data-theme="techBlue"] .md-btn-primary { color: #0a4d8f; text-shadow: none; }
@media (max-width: 720px) {
  .md-panel-body { grid-template-columns: 1fr; }
  .md-panel-mask { padding: 12px; }
}
.md-fgroup { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.md-flabel { margin-right: 2px; font-size: 12px; font-weight: 800; color: #6b7a90; letter-spacing: .5px; }
.md-fbtn {
  display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 11px; border-radius: 9px;
  border: 1px solid #dbe7ee; background: #fff; color: #48606d;
  font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; transition: all .15s;
}
.md-fbtn:hover { border-color: var(--md-brand-4, #9de8d9); color: var(--md-brand-8, #0e8b74); background: #f2fbf8; }
.md-fbtn.on {
  background: linear-gradient(180deg, var(--md-brand-6, #84ccff), var(--md-brand-7, #6fbdf5));
  border-color: var(--md-brand-7, #6fbdf5); color: #fff; text-shadow: 0 1px 2px rgba(0, 40, 90, .3);
  box-shadow: 0 5px 12px -6px color-mix(in srgb, var(--md-brand-7, #6fbdf5) 70%, transparent);
}
/* 科技浅蓝主题偏浅：激活态 / 区域胶囊改用深蓝字保证可读性 */
.map-demo[data-theme="techBlue"] .md-fbtn.on,
.map-demo[data-theme="techBlue"] .md-mode.on,
.map-demo[data-theme="techBlue"] .md-toggle.on { color: #0a4d8f; text-shadow: none; }
.map-demo[data-theme="techBlue"] .md-region-sub { color: #0a4d8f; text-shadow: none; }
.map-demo[data-theme="techBlue"] .md-region-name.is-colored .md-region-sub { color: #fff; text-shadow: 0 1px 2px rgba(0, 0, 0, .22); }
.md-fsep { width: 1px; height: 22px; flex: none; background: #e2ecf2; }
.md-range {
  display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 8px;
  border-radius: 9px; border: 1px solid #dbe7ee; background: #fff;
  font-size: 12px; font-weight: 700; color: #48606d; white-space: nowrap;
}
.md-range input[type="range"] { width: 72px; margin: 0; accent-color: var(--md-brand-6, #84ccff); cursor: pointer; }
.md-range b { min-width: 34px; text-align: right; font-weight: 800; color: var(--md-brand-8, #5faeee); font-variant-numeric: tabular-nums; }
.md-color {
  display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 8px;
  border-radius: 9px; border: 1px solid #dbe7ee; background: #fff;
  font-size: 12px; font-weight: 700; color: #48606d; white-space: nowrap;
}
.md-color input[type="color"] { width: 24px; height: 20px; padding: 0; border: none; border-radius: 4px; background: transparent; cursor: pointer; }
.md-theme-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; border: 1px solid rgba(0, 0, 0, .08); }
.md-theme-dot.tech-blue { background: linear-gradient(135deg, #c7e7ff, #4f9de0); }
.md-theme-dot.party-red { background: linear-gradient(135deg, #ff8884, #8a0d14); }

.md-map-card {
  position: relative; flex: 1; min-height: 0; display: flex;
  border-radius: 18px; overflow: hidden;
  background: #fff;
  box-shadow: 0 18px 44px rgba(45, 80, 140, .16);
  border: 1px solid rgba(75, 129, 255, .12);
}
.md-back {
  position: absolute; left: 14px; top: 12px; z-index: 6;
  display: inline-flex; align-items: center; gap: 5px; height: 36px; padding: 0 14px;
  border-radius: 999px; border: 1px solid rgba(255, 255, 255, .95);
  background: rgba(255, 255, 255, .94); color: var(--md-brand-8, #0e8b74);
  font: inherit; font-size: 14px; font-weight: 650; cursor: pointer;
  box-shadow: 0 8px 20px -12px rgba(16, 24, 40, .32), inset 0 1px 0 #fff;
  backdrop-filter: blur(10px); transition: all .16s;
}
.md-back:hover { background: var(--md-brand-1, #e9faf5); border-color: var(--md-brand-3, #9de8d9); transform: translateX(-2px); }
/* 左下角当前区域：参照项目「胶囊副标题 + 大号渐变标题」 */
.md-region-name {
  position: absolute; left: 24px; bottom: 16px; z-index: 6; pointer-events: none;
  display: flex; flex-direction: column; align-items: flex-start; gap: 5px; user-select: none;
  transform: scale(var(--rn-scale, 1)); transform-origin: left bottom;
}
.md-region-sub {
  display: inline-flex; align-items: center; height: 30px; padding: 0 14px; border-radius: 999px;
  background: linear-gradient(135deg, var(--rn-sub-a, var(--md-brand-6, #16c2a3)), var(--rn-sub-b, var(--md-brand-8, #0e8b74)));
  color: #fff; font-size: 16px; font-weight: 800; letter-spacing: 5px; text-indent: 2px;
  box-shadow: 0 6px 14px -8px color-mix(in srgb, var(--rn-sub-b, var(--md-brand-8, #0e8b74)) 75%, transparent), inset 0 1px 0 rgba(255, 255, 255, .3);
}
.md-region-name b {
  font-size: 56px; font-weight: 900; line-height: 1.08; letter-spacing: 5px;
  background: linear-gradient(180deg, var(--rn-name-a, var(--md-brand-7, #12a98d)) 0%, var(--rn-name-b, var(--md-brand-9, #0a6f5d)) 85%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 3px 0 rgba(255, 255, 255, 1)) drop-shadow(0 10px 22px color-mix(in srgb, var(--rn-name-a, var(--md-brand-7, #12a98d)) 38%, transparent));
}
.md-region-name.is-colored .md-region-sub { color: #fff; text-shadow: 0 1px 2px rgba(0, 0, 0, .22); }


/* 全屏模式 */
.md-map-card:fullscreen { width: 100vw; height: 100vh; border-radius: 0; background: #fff; }
.md-map-card:-webkit-full-screen { width: 100vw; height: 100vh; border-radius: 0; background: #fff; }
.md-map-card.is-fullscreen {
  position: fixed; inset: 0; z-index: 3500; width: 100vw; height: 100vh; border-radius: 0; background: #fff;
}
.md-map-card.is-fullscreen .md-fab { bottom: 20px; }

.md-tools {
  position: absolute; right: 14px; top: 12px; z-index: 6; display: flex; align-items: center; gap: 5px;
  padding: 5px; border-radius: 14px;
  background: color-mix(in srgb, var(--md-brand-6, #84ccff) 16%, color-mix(in srgb, var(--md-brand-1, #f5fbff) 72%, #fff));
  border: 1px solid color-mix(in srgb, var(--md-brand-5, #a3d8ff) 52%, #fff);
  box-shadow: 0 10px 26px -14px color-mix(in srgb, var(--md-brand-8, #5faeee) 42%, rgba(16, 24, 40, .35)), inset 0 1px 0 #fff;
  backdrop-filter: blur(10px);
}
/* 工具栏不跟随主题：固定默认配色（科技浅蓝），不受当前主题色影响 */
.md-tools.is-fixed {
  --md-brand-1: #f5fbff; --md-brand-2: #eaf6ff; --md-brand-3: #d7efff;
  --md-brand-4: #bfe4ff; --md-brand-5: #a3d8ff; --md-brand-6: #84ccff;
  --md-brand-7: #6fbdf5; --md-brand-8: #5faeee; --md-brand-9: #4f9de0;
  background: rgba(255, 255, 255, .94);
  border-color: rgba(255, 255, 255, .95);
  box-shadow: 0 10px 26px -14px rgba(16, 24, 40, .35), inset 0 1px 0 #fff;
}
.md-zoom { display: flex; align-items: center; gap: 2px; }
.md-tool {
  min-width: 32px; height: 32px; padding: 0 9px; border: none; border-radius: 9px; background: transparent;
  color: var(--md-brand-8, #0e8b74); font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; transition: background .15s, color .15s;
}
.md-tool:hover { background: color-mix(in srgb, var(--md-brand-3, #9de8d9) 55%, #fff); }
.md-tool:disabled { opacity: .4; cursor: default; }
.md-pct { min-width: 58px; font-variant-numeric: tabular-nums; }
.md-toggle.on { background: linear-gradient(135deg, var(--md-brand-7, #6fbdf5), var(--md-brand-8, #5faeee)); color: #fff; }
.md-sep { width: 1px; height: 20px; background: color-mix(in srgb, var(--md-brand-6, #16c2a3) 30%, #e4edef); }
.md-modes {
  display: flex; align-items: center; gap: 2px; padding: 2px;
  border-radius: 10px; background: color-mix(in srgb, var(--md-brand-6, #16c2a3) 15%, #fff);
}
.md-mode {
  display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 11px;
  border: none; border-radius: 8px; background: transparent; color: color-mix(in srgb, var(--md-brand-8, #0e8b74) 68%, #33495c);
  font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; transition: all .15s;
}
.md-mode:hover { color: var(--md-brand-8, #0e8b74); }
.md-mode.on {
  background: linear-gradient(135deg, var(--md-brand-7, #6fbdf5), var(--md-brand-8, #5faeee)); color: #fff;
  box-shadow: 0 4px 10px -5px color-mix(in srgb, var(--md-brand-7, #6fbdf5) 80%, transparent), inset 0 1px 0 rgba(255, 255, 255, .25);
}
.md-mode-ico { font-size: 12px; line-height: 1; }

.md-legend {
  position: absolute; right: 14px; bottom: 14px; z-index: 6;
  max-height: calc(100% - 28px); overflow-y: auto; scrollbar-width: thin;
  padding: 10px 12px 11px; border-radius: 14px;
  background: rgba(255, 255, 255, .93);
  border: 1px solid color-mix(in srgb, var(--md-brand-3, #9de8d9) 60%, #fff);
  box-shadow: 0 10px 24px -18px rgba(16, 24, 40, .4), inset 0 1px 0 #fff;
  backdrop-filter: blur(10px);
}
.md-legend-head {
  display: flex; align-items: baseline; gap: 8px; margin-bottom: 7px;
  font-size: 12.5px; font-weight: 800; color: #1f2d3d; letter-spacing: .5px;
}
.md-legend-head span { font-size: 10.5px; font-weight: 500; color: #8a98a8; letter-spacing: 0; }
.md-legend-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 10px; }
.md-lg {
  display: inline-flex; align-items: center; gap: 7px; padding: 5px 8px 6px; border-radius: 9px;
  border: none; background: transparent; font: inherit; font-size: 12.5px; font-weight: 600; color: #48606d; cursor: pointer;
  text-align: left; white-space: nowrap; transition: background .15s, opacity .15s;
}
.md-lg:hover { background: var(--md-brand-1, #e9faf5); }
.md-lg.off { opacity: .45; }
.md-lg.off b { color: #8a98a8; }
.md-lg span { flex: 1; white-space: nowrap; }
.md-lg b { flex: none; min-width: 18px; text-align: right; font-size: 16px; font-weight: 800; color: var(--md-brand-8, #0e8b74); font-variant-numeric: tabular-nums; }
.md-lg em { flex: none; font-style: normal; margin-left: -3px; font-size: 11.5px; font-weight: 600; color: #8a98a8; }
.md-legend-sec {
  display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
  margin: 9px 0 5px; padding-top: 8px;
  border-top: 1px dashed color-mix(in srgb, var(--md-brand-3, #c3e6ff) 70%, #fff);
  font-size: 11px; font-weight: 800; color: #526777; letter-spacing: .4px;
}
.md-legend-sec span { font-size: 10.5px; font-weight: 500; color: #95a3b1; letter-spacing: 0; }
/* 图例图层图标：分别跟随标记点 / 扩散点 / 飞线当前样式 */
.md-lgi { position: relative; width: 18px; height: 18px; flex: none; display: inline-block; }
.md-lgi-marker--dot::before {
  content: ''; position: absolute; left: 50%; top: 50%; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px;
  border-radius: 50%; background: #fff;
  box-shadow: 0 0 0 2px var(--dot-color, #84ccff), 0 0 7px var(--dot-color, #84ccff);
}
.md-lgi-marker--pin::before {
  content: ''; position: absolute; left: 50%; top: 44%; width: 11px; height: 11px;
  transform: translate(-50%, -50%) rotate(-45deg); border-radius: 50% 50% 50% 0;
  background: linear-gradient(135deg, #fff, var(--dot-color, #84ccff));
  box-shadow: 0 0 0 1.5px var(--dot-color, #5faeee);
}
.md-lgi-marker--pin::after {
  content: ''; position: absolute; left: 50%; top: 39%; width: 3.5px; height: 3.5px;
  transform: translate(-50%, -50%); border-radius: 50%; background: var(--dot-color, #4f9de0);
}
.md-lgi-marker--image::before {
  content: ''; position: absolute; inset: 1.5px; border-radius: 5px;
  background: linear-gradient(140deg, #fff 0 42%, var(--dot-light, #a3d8ff) 42% 100%);
  box-shadow: 0 0 0 1.5px var(--dot-color, #5faeee);
}
.md-lgi-marker--image::after {
  content: ''; position: absolute; left: 4.5px; right: 4.5px; bottom: 4px; height: 6px;
  background: var(--dot-color, #5faeee);
  clip-path: polygon(0 100%, 34% 30%, 55% 66%, 72% 42%, 100% 100%);
}
.md-lgi-ripple--wave::before {
  content: ''; position: absolute; inset: 2.5px; border-radius: 50%;
  border: 1.5px solid var(--dot-color, #84ccff);
  box-shadow: inset 0 0 0 2.5px rgba(255, 255, 255, .55), 0 0 5px color-mix(in srgb, var(--dot-color, #84ccff) 55%, transparent);
}
.md-lgi-ripple--wave::after {
  content: ''; position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px 0 0 -2px;
  border-radius: 50%; background: var(--dot-color, #5faeee); box-shadow: 0 0 5px var(--dot-color, #84ccff);
}
.md-lgi-ripple--radar::before {
  content: ''; position: absolute; inset: 2px; border-radius: 50%;
  border: 1.5px solid var(--dot-color, #6fbdf5);
  background: conic-gradient(from 0deg, color-mix(in srgb, var(--dot-color, #84ccff) 80%, transparent) 0 78deg, transparent 78deg 360deg);
}
.md-lgi-ripple--radar::after {
  content: ''; position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px 0 0 -2px;
  border-radius: 50%; background: #fff; box-shadow: 0 0 0 1.4px var(--dot-color, #5faeee), 0 0 5px var(--dot-color, #84ccff);
}
.md-lgi-fly--comet::before,
.md-lgi-fly--dash::before,
.md-lgi-fly--pulse::before,
.md-lgi-fly--plane::before,
.md-lgi-fly--double::before {
  content: ''; position: absolute; left: 1.5px; right: 2px; top: 50%; height: 2px; transform: translateY(-50%);
  border-radius: 2px; background: linear-gradient(90deg, transparent, var(--dot-color, #84ccff) 55%, var(--dot-color, #5faeee));
}
.md-lgi-fly--comet::after,
.md-lgi-fly--dash::after,
.md-lgi-fly--pulse::after,
.md-lgi-fly--double::after {
  content: ''; position: absolute; right: 1px; top: 50%; width: 5px; height: 5px; transform: translateY(-50%);
  border-radius: 50%; background: #fff;
  box-shadow: 0 0 0 1.5px var(--dot-color, #6fbdf5), 0 0 6px var(--dot-color, #84ccff);
}
.md-lgi-fly--dash::before {
  background: repeating-linear-gradient(90deg, var(--dot-color, #6fbdf5) 0 4px, transparent 4px 7px);
}
.md-lgi-fly--pulse::before {
  background: linear-gradient(90deg, transparent 0 18%, var(--dot-color, #84ccff) 18% 82%, transparent 82%);
}
.md-lgi-fly--pulse::after { right: 50%; transform: translate(50%, -50%); }
.md-lgi-fly--plane::after {
  content: '✈'; right: -1px; width: auto; height: auto; border-radius: 0; background: transparent;
  box-shadow: none; transform: translateY(-55%); font-size: 12px; line-height: 1;
  color: var(--dot-color, #5faeee);
}
.md-lgi-fly--double::before {
  background: linear-gradient(90deg, transparent 0 12%, var(--dot-color, #84ccff) 30% 70%, transparent 88% 100%);
}
.md-lgi-fly--double { background-image: radial-gradient(circle at 3px 9px, var(--dot-color, #5faeee) 0 2.3px, transparent 2.9px); }
/* 图例标识与地图光柱一致：光柱覆盖底部落点光斑（::before 光斑在下，::after 光柱在上） */
.md-dot {
  position: relative; width: 15px; height: 27px; display: inline-block; flex: none;
}
.md-dot::before {
  content: ''; position: absolute; left: 50%; bottom: 0; width: 14px; height: 10px; transform: translateX(-50%);
  border-radius: 50%; z-index: 1;
  background: radial-gradient(ellipse at 50% 45%, #ffffff 0%, var(--dot-light, #d7efff) 55%, var(--dot-color, #84ccff) 100%);
  box-shadow: 0 0 7px var(--dot-color, #84ccff);
}
.md-dot::after {
  content: ''; position: absolute; left: 50%; top: 0; width: 7px; height: 23px; transform: translateX(-50%);
  border-radius: 999px; z-index: 2;
  background: linear-gradient(180deg, #ffffff 0%, var(--dot-light, #d7efff) 42%, var(--dot-color, #84ccff) 100%);
  box-shadow: 0 2px 7px -2px var(--dot-color, #84ccff);
}
/* 图例跟随光柱样式：光束（默认）/ 星尘光柱（细亮芯 + 光晕）/ 光锥（修长三角） */
.md-dot--stardust {
  /* 星尘光柱：底部小承接圆环 + 细亮光芯 + 周围星尘小点 */
  background-image:
    radial-gradient(circle, var(--dot-light) 0 1.1px, transparent 1.5px),
    radial-gradient(circle, #ffffff 0 0.9px, transparent 1.3px),
    radial-gradient(circle, var(--dot-color) 0 1.2px, transparent 1.6px),
    radial-gradient(circle, var(--dot-light) 0 0.8px, transparent 1.2px);
  background-repeat: no-repeat;
  background-position: 2px 7px, 12px 4px, 5px 15px, 12px 13px;
}
.md-dot--stardust::before {
  width: 10px; height: 10px; bottom: 1px;
  background: radial-gradient(circle, #ffffff 0%, #ffffff 26%, var(--dot-light) 42%, transparent 52%);
  box-shadow: 0 0 0 1.4px var(--dot-color), 0 0 3px var(--dot-light);
}
.md-dot--stardust::after {
  width: 2.5px; height: 20px; top: 2px;
  background: linear-gradient(180deg, rgba(255, 255, 255, .2) 0%, #ffffff 26%, var(--dot-light) 66%, var(--dot-color) 100%);
  box-shadow: 0 0 3px var(--dot-light);
}
.md-dot--cone::after {
  top: 1px; height: 22px; width: 16px; border-radius: 2px;
  clip-path: polygon(50% 0%, 68% 100%, 32% 100%);
  background: linear-gradient(180deg, #ffffff 0%, var(--dot-light) 35%, var(--dot-color) 100%);
  box-shadow: none;
  animation: md-cone-halo 2.4s ease-in-out infinite;
}
@keyframes md-cone-halo {
  0%, 100% { filter: drop-shadow(0 0 2px color-mix(in srgb, var(--dot-color) 45%, transparent)); }
  50% { filter: drop-shadow(0 0 6px color-mix(in srgb, var(--dot-light) 85%, transparent)); }
}

.md-selected {
  position: absolute; left: 50%; top: 12px; transform: translateX(-50%); z-index: 6; display: flex; align-items: center; gap: 8px;
  max-width: 46%; padding: 9px 12px; border-radius: 12px; background: rgba(19, 43, 49, .94); color: rgba(255, 255, 255, .82);
  font-size: 12.5px; box-shadow: 0 14px 30px -16px rgba(0, 14, 18, .6);
}
.md-selected b { color: #fff; }
.md-selected span { color: rgba(255, 255, 255, .65); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.md-selected button { border: none; background: transparent; color: #9de8d9; cursor: pointer; font-size: 13px; }

.md-api-mask {
  position: fixed; inset: 0; z-index: 5000; display: flex; align-items: center; justify-content: center;
  background: rgba(12, 28, 42, .42); padding: 20px; box-sizing: border-box;
}
.md-api {
  width: min(900px, 100%); max-height: 86vh; display: flex; flex-direction: column;
  background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 30px 70px -20px rgba(12, 28, 42, .5);
}
.md-api header { display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; border-bottom: 1px solid #eef2f7; }
.md-api header h2 { margin: 0; font-size: 17px; }
.md-api header button { border: none; background: transparent; font-size: 16px; color: #6b7a90; cursor: pointer; }
.md-api-body { padding: 16px 20px 22px; overflow: auto; font-size: 13px; line-height: 1.6; }
.md-api-body h3 { margin: 18px 0 8px; font-size: 14px; color: #0e8b74; }
.md-api-body table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.md-api-body th, .md-api-body td { padding: 7px 9px; border: 1px solid #e8eef6; text-align: left; vertical-align: top; }
.md-api-body th { background: #f5f8fc; color: #5a6b7d; font-weight: 700; }
.md-api-body .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: nowrap; }
.md-code { margin: 8px 0 0; padding: 12px 14px; border-radius: 10px; background: #132b31; color: #d8f5ef; font-size: 12px; overflow: auto; }
.md-order { margin: 8px 0 6px; padding-left: 20px; line-height: 1.9; }
.md-ex { margin-top: 10px; }
.md-ex > b { font-size: 12.5px; color: #33495c; }
.md-note { margin: 12px 0 0; color: #6b7a90; font-size: 12.5px; }

/* 当前区域文字：中英文 / 辅助文字 / 样式 / 位置统一配置 */
.map-demo .md-region-name {
  left: var(--rt-x, 24px); top: var(--rt-y, calc(100% - 24px)); bottom: auto; right: auto;
  width: max-content; max-width: calc(100% - 48px); white-space: nowrap;
  transform: translate(var(--rt-tx, 0%), var(--rt-ty, -100%));
  align-items: var(--rt-align, flex-start); text-align: var(--rt-text-align, left); gap: 3px; padding: 0;
}
.map-demo .md-region-name > * { white-space: nowrap; }
.map-demo .md-region-sub {
  height: auto; padding: 2px 12px; font-size: var(--rt-aux-size, 14px); line-height: 1.25;
  text-shadow: none !important; margin: 0 0 1px;
}
.map-demo .md-region-name.has-rt-aux-color .md-region-sub { color: var(--rt-aux-color) !important; }
.map-demo .md-region-name b {
  font-size: var(--rt-size, 52px); font-weight: var(--rt-weight, 900);
  letter-spacing: var(--rt-ls, 4px); text-indent: 0; line-height: 1.05; line-height: 0.95; margin: 0;
  filter: none !important; text-shadow: none !important;
  background: linear-gradient(180deg, var(--md-brand-6), var(--md-brand-8)) !important;
  -webkit-background-clip: text !important; background-clip: text !important;
  color: transparent !important;
}
.map-demo .md-region-name.has-rt-color b {
  background: none !important; -webkit-text-fill-color: var(--rt-color) !important;
  color: var(--rt-color) !important;
}
.map-demo .md-region-name.has-rt-shadow b,
.map-demo .md-region-name.has-rt-shadow .md-region-sub-en {
  text-shadow: 0 2px var(--rt-shadow-blur, 12px) var(--rt-shadow-color, #031a30) !important;
}
.map-demo .md-region-name .md-region-sub-en {
  font-size: var(--rt-sub-size, 12px); letter-spacing: var(--rt-sub-ls, 2px);
  color: var(--rt-sub-color, var(--md-brand-8, #5faeee)); font-weight: 600; line-height: 1.2; margin-top: 2px;
}

</style>
