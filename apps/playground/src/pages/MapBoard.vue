<template>
  <div ref="pageRef" class="board-demo" :style="themeVars">
    <!-- 功能开关面板（与地图演示 / 数据大屏共用 MapFeaturePanel） -->
    <map-feature-panel
      :visible="featureOpen"
      :state="panelState"
      :texture-options="[]"
      :region-scale-default="regionScaleDefault"
      :palette="palette"
      @close="featureOpen = false"
      @refresh="refreshMap"
      @angle-change="applyMapAngle"
    />
    <!-- 整页地图展示层：地图铺满整个页面（参考双高平台 /#/admin/board） -->
    <div class="bd-map-stage">
      <div class="bd-map">
        <region-map-3d
          ref="mapRef"
          v-model:path="drillPath"
          :map-loader="loadMapData"
          :points="points"
          :rotate-mode="dragMode === 'rotate'"
          :hidden-groups="hiddenGroups"
          :hover-focus="hoverFocus"
          :lift-on-hover="liftOnHover"
          :show-pillars="showPillars"
          :show-region-labels="showRegionLabels"
          :region-label-style="regionLabelStyle"
          :text-size="textSize"
          :text-color="textColor"
          :text-stroke-color="textStrokeColor"
          :show-tooltip="showTooltip"
          :pillar-style="pillarStyle"
          :pillar-size="pillarSize"
          :pillar-label-style="pillarLabelStyle"
          :pillar-label-color="pillarLabelColor"
          :pillar-label-light="pillarLabelLight"
          :show-background="showBackground"
          :show-hex="showHex"
          :show-compass="showCompass"
          :show-edge-glow="showEdgeGlow"
          :edge-glow-style="edgeGlowStyle"
          :edge-glow-size="edgeGlowSize"
          :background-style="backgroundStyle"
          :static-background-style="staticBackgroundStyle"
          :compass-style="compassStyle"
          :decor-size="decorSize"
          :static-bg-size="staticBgSize"
          :dynamic-bg-size="dynamicBgSize"
          :map-gradient="mapGradient"
          :map-gradient-colors="mapGradientColors"
          :palette="palette"
          marker-unit-name="双高院校"
          @select="openDetail"
          @stats="mapStats = $event"
          @zoom-change="zoomPct = $event"
        />
      </div>

      <!-- 返回上一级 -->
      <button v-if="drillPath.length > 1" type="button" class="bd-map-back" @click="goBack">
        <span aria-hidden="true">←</span>{{ drillPath.length > 2 ? '返回上一级' : '返回全省' }}
      </button>

      <!-- 左下角：当前区域 -->
      <div class="bd-region-name" aria-live="polite">
        <span class="bd-region-sub">当前区域</span>
        <b>{{ regionName }}</b>
      </div>

      <!-- 顶部：统计周期（演示） -->
      <div class="bd-period-bar">
        <span class="bd-period-ico" aria-hidden="true">📅</span>
        <span class="bd-period-label">统计周期</span>
        <select v-model="period" class="bd-period-select" aria-label="统计周期" @change="onPeriodChange">
          <option value="all">全部（2025—2026 建设周期累计）</option>
          <option value="q1">2025 年第一季度</option>
          <option value="q2">2025 年第二季度</option>
          <option value="q3">2025 年第三季度</option>
          <option value="q4">2025 年第四季度</option>
        </select>
      </div>

      <!-- 右下角：图例 + 地图工具栏 -->
      <div class="bd-bottom-dock">
        <div v-if="showLegend" class="bd-map-legend" aria-label="地图图例">
          <button type="button" class="lg-item" :class="{ 'is-off': hiddenGroups.includes('national') }" :aria-pressed="!hiddenGroups.includes('national')" @click="toggleGroup('national')">
            <i class="lgdot is-nat" aria-hidden="true" />
            <span>国家级双高</span><b>{{ nationalCount }}</b><em>所</em>
          </button>
          <button type="button" class="lg-item" :class="{ 'is-off': hiddenGroups.includes('provincial') }" :aria-pressed="!hiddenGroups.includes('provincial')" @click="toggleGroup('provincial')">
            <i class="lgdot" aria-hidden="true" />
            <span>省级双高</span><b>{{ provincialCount }}</b><em>所</em>
          </button>
        </div>
        <div class="bd-map-tools" :class="{ 'is-fixed': toolbarFollowTheme === false }" role="toolbar" aria-label="地图控制">
          <div class="mt-zoom" role="group" aria-label="缩放">
            <button type="button" class="mt-btn" aria-label="缩小" title="缩小" :disabled="zoomPct <= 0" @click="zoomBy(-10)">−</button>
            <button type="button" class="mt-pct" aria-label="恢复 100%" title="恢复缩放 100%" @click="setMapZoom(100)">{{ zoomPct }}%</button>
            <button type="button" class="mt-btn" aria-label="放大" title="放大" :disabled="zoomPct >= 600" @click="zoomBy(10)">+</button>
          </div>
          <i class="mt-sep" aria-hidden="true" />
          <div class="mt-modes" role="group" aria-label="鼠标拖动模式">
            <button type="button" class="mt-mode" :class="{ 'is-on': dragMode === 'pan' }" :aria-pressed="dragMode === 'pan'" title="左键拖动平移地图位置" @click="dragMode = 'pan'">✥</button>
            <button type="button" class="mt-mode" :class="{ 'is-on': dragMode === 'rotate' }" :aria-pressed="dragMode === 'rotate'" title="左键拖动旋转地图视角" @click="dragMode = 'rotate'">↻</button>
          </div>
          <i class="mt-sep" aria-hidden="true" />
          <button type="button" class="mt-reset" aria-label="回到原位" title="回到默认视角与位置" @click="resetMapView">↺</button>
          <i class="mt-sep" aria-hidden="true" />
          <button type="button" class="mt-reset" :class="{ 'is-on': theme === 'danxia' }" :title="`切换主题色：当前 ${theme === 'danxia' ? '丹霞红' : '青绿'}（点击切换）`" @click="toggleTheme">◐</button>
          <i class="mt-sep" aria-hidden="true" />
          <button type="button" class="mt-reset mt-toggle" :class="{ 'is-on': isFs }" :aria-pressed="isFs" :aria-label="isFs ? '退出全屏' : '全屏显示'" :title="isFs ? '退出全屏' : '全屏显示'" @click="toggleFullscreen">⛶</button>
        </div>
      </div>

      <button type="button" class="bd-fab" title="打开功能开关面板（图层 / 样式 / 文本 / 主题色 / 尺寸）" @click="featureOpen = true">功能开关</button>

      <!-- 右侧：双高院校清单（可收起） -->
      <aside class="bd-panel bd-side-right" :class="{ 'is-collapsed': rightOff }" aria-label="双高院校排名清单">
        <div class="bdp-head">
          <span class="bdp-ico" aria-hidden="true">▤</span>
          <h3>双高院校清单</h3>
          <button type="button" class="bd-collapse" :class="{ 'is-off': rightOff }" :title="rightOff ? '展开右侧清单' : '收起右侧清单'" :aria-label="rightOff ? '展开右侧清单' : '收起右侧清单'" @click="rightOff = !rightOff">{{ rightOff ? '‹' : '›' }}</button>
        </div>
        <div v-if="!rightOff" class="bd-list">
          <div v-if="!citySchools.length" class="bd-empty">{{ activeCityLabel }}暂无双高院校</div>
          <button v-for="(s, i) in citySchools" :key="s.id" type="button" class="bd-row" @click="openDetail(s)">
            <span class="bd-rank">{{ activeCity ? i + 1 : s.rank }}</span>
            <span class="bd-row-main">
              <span class="bd-row-head">
                <span class="bd-row-type" :class="s.type === '国家级' ? 'is-nat' : 'is-prov'">{{ typeLabel(s.type) }}</span>
                <span class="bd-row-name">{{ shortOf(s) }}</span>
              </span>
              <span class="bd-row-bar"><i :style="{ width: Math.max(0, Math.min(100, Number(s.progress) || 0)) + '%' }" /></span>
            </span>
            <span class="bd-row-prog">{{ fmtNum(s.progress) }}%</span>
          </button>
        </div>
      </aside>
    </div>

    <!-- 上报详情弹窗 -->
    <div v-if="detail" class="bd-modal-mask" @click.self="detail = null">
      <section class="bd-modal" role="dialog" aria-modal="true" :aria-label="detail.name + ' 上报详情'">
        <header class="bd-modal-head">
          <h2>{{ detail.name }}（{{ typeLabel(detail.type) }}）</h2>
          <button type="button" title="关闭" @click="detail = null">✕</button>
        </header>
        <div class="bd-modal-body">
          <div class="dt-grid">
            <div class="dt-cell"><div class="k">所属市州 / 负责人</div><div class="v">{{ detail.area }} · {{ detail.leader }}<button type="button" class="bd-drill-link" @click="drillFromDetail">查看该市州 →</button></div></div>
            <div class="dt-cell"><div class="k">上报状态</div><div class="v"><b :class="detail.reported ? 'st-ok' : 'st-bad'">{{ detail.reported ? '已上报' : '未按时上报' }}</b></div></div>
            <div class="dt-cell"><div class="k">任务完成率 / 进度排名</div><div class="v mono">{{ fmtNum(detail.progress) }}% · 第 {{ detail.rank }} 名 / {{ SCHOOLS.length }} 所</div></div>
            <div class="dt-cell"><div class="k">资金执行率 / 佐证完整率</div><div class="v mono">{{ fmtNum(detail.fund) }}% / {{ fmtNum(detail.proof) }}%</div></div>
          </div>
          <div class="dt-sec-title">{{ periodName }} 上报内容详情</div>
          <div class="dt-sec">
            <p><b>1. 建设任务推进：</b>共设置建设任务 {{ detail.tasks }} 项（一级任务 {{ detail.topCount }} 项、二级任务点 {{ detail.subCount }} 个），当前已完成 {{ detail.done }} 项，任务完成率 {{ fmtNum(detail.progress) }}%。</p>
            <p><b>2. 资金与设备采购：</b>建设资金预算 {{ fmtNum(detail.budget) }} 万元，累计支出 {{ fmtNum(detail.used) }} 万元，资金执行率 {{ fmtNum(detail.fund) }}%。</p>
            <p><b>3. 佐证材料与成果：</b>佐证完整率 {{ fmtNum(detail.proof) }}%；登记标志性成果 {{ detail.outs }} 项、绩效指标 {{ detail.inds }} 项。</p>
            <p><b>4. 监测建议：</b>{{ detail.reported ? (detail.progress >= 60 ? '本季度上报完整、任务推进正常，继续保持。' : '本季度已上报，任务进度偏慢，建议加快二级任务点填报与佐证上传。') : '该院校尚未完成本季度上报，请及时发起催办。' }}</p>
          </div>
        </div>
        <footer class="bd-modal-foot">
          <button type="button" class="bd-btn" @click="detail = null">关闭</button>
        </footer>
      </section>
    </div>

    <!-- 案例 API 说明 -->
    <div v-if="apiOpen" class="bd-modal-mask" @click.self="apiOpen = false">
      <section class="bd-modal bd-modal--api" role="dialog" aria-modal="true" aria-label="双高地图案例 / API">
        <header class="bd-modal-head">
          <h2>双高院校地图案例 / API（参考 /#/admin/board）</h2>
          <button type="button" title="关闭" @click="apiOpen = false">✕</button>
        </header>
        <div class="bd-modal-body">
          <p>本页参考双高平台管理端 <code>/#/admin/board</code>：整页铺满 3D 地图 + 左下当前区域 + 右下工具栏 / 图例 + 右侧双高院校清单 + 上报详情弹窗，使用 <code>@graph/map-3d</code> 的 <code>path + mapLoader</code> 实现 甘肃省 → 市州 → 区县 三级下钻。</p>
          <h3>核心 Props</h3>
          <table>
            <thead><tr><th>参数</th><th>传参</th><th>说明</th></tr></thead>
            <tbody>
              <tr><td><code>path</code></td><td><code>[{ adcode: '620000', name: '甘肃省' }]</code></td><td>下钻路径栈；点击板块自动追加市州 / 区县层级</td></tr>
              <tr><td><code>mapLoader</code></td><td><code>(adcode) =&gt; Promise&lt;{ geo, outline } | null&gt;</code></td><td>按 adcode 加载 <code>map3d/provinces|cities|counties/&lt;code&gt;.json</code> 与 <code>map3d/outline/&lt;code&gt;.json</code></td></tr>
              <tr><td><code>points</code></td><td><code>{ value: [lng, lat, progress], label, short, type: '国家级' | '省级', area, tipLines, tipHint, payload }</code></td><td>院校光柱；<code>progress</code> 决定柱高；<code>type</code> 推导 <code>isNat</code>（国双高 / 省双高配色）；<code>payload</code> 为院校详情</td></tr>
              <tr><td><code>hiddenGroups</code></td><td><code>['national']</code> / <code>['provincial']</code></td><td>图例点击显隐对应分组</td></tr>
              <tr><td><code>palette</code></td><td><code>BRAND_PALETTES.jade</code> / <code>danxia</code></td><td>主题色（工具栏 ◐ 切换青绿 / 丹霞红）</td></tr>
              <tr><td><code>hoverFocus / rotateMode</code></td><td><code>true</code> / <code>dragMode === 'rotate'</code></td><td>悬停聚焦；工具栏切换左上拖动平移 / 旋转</td></tr>
            </tbody>
          </table>
          <h3>数据格式与定位</h3>
          <ul>
            <li><code>points</code> 坐标使用 <code>value: [经度, 纬度, 完成率]</code>（经度在前）；未传坐标时按 <code>area / name</code> 匹配板块兜底显示。位置 = 当前地图包围盒等距圆柱投影 → yaw/pitch 旋转 + 正交投影，贴合地图顶面；密集光柱在所属板块内自动散开防重叠。</li>
            <li>悬停提示显示 <code>tipLines</code>（所属市州 · 类型 · 排名 / 完成率 · 上报状态），点击光柱或清单行打开详情；详情内「查看该市州 →」可下钻到对应市州。</li>
            <li>完整 Props / 数据格式 / 传参示例见广东地图页右上角「功能 / API」弹窗与 <code>docs/MAP3D.md</code>。</li>
          </ul>
        </div>
        <footer class="bd-modal-foot">
          <button type="button" class="bd-btn" @click="apiOpen = false">关闭</button>
        </footer>
      </section>
    </div>
  </div>
</template>

<script>
import { publicAsset } from '@graph/shared';
import { BRAND_PALETTES } from '@graph/map-3d/core';
import RegionMap3D from '@graph/map-3d';
import MapFeaturePanel from '../components/MapFeaturePanel.vue';

/* 市州 / 院校坐标（与双高平台 board 页一致，未收录院校回退到所在市州中心） */
const CITY_XY = {
  兰州市: [103.83, 36.06], 嘉峪关市: [98.29, 39.77], 酒泉市: [98.51, 39.74], 临夏州: [103.21, 35.60],
  张掖市: [100.45, 38.93], 庆阳市: [107.64, 35.71], 武威市: [102.64, 37.93], 天水市: [105.72, 34.58],
  金昌市: [102.19, 38.52], 白银市: [104.14, 36.55], 平凉市: [106.67, 35.54], 定西市: [104.62, 35.58], 陇南市: [104.92, 33.40], 甘南州: [102.91, 34.98]
};
const SCHOOL_XY = {
  兰州石化职业技术大学: [103.71, 36.555],
  兰州资源环境职业技术大学: [103.90, 36.03],
  酒泉职业技术大学: [98.50, 39.73],
  甘肃钢铁职业技术学院: [98.27, 39.78],
  兰州职业技术学院: [103.70, 36.11],
  临夏现代职院: [103.20, 35.61],
  兰州现代职业学院: [103.69, 36.50],
  培黎职业学院: [101.09, 38.78],
  庆阳职业学院: [107.64, 35.71],
  武威职业技术大学: [102.63, 37.93],
  甘肃交通职业技术学院: [103.73, 36.51],
  甘肃卫生职业学院: [103.72, 36.545],
  甘肃工业职业技术大学: [105.89, 34.57],
  甘肃建筑职业技术学院: [103.75, 36.04],
  甘肃有色冶金职业技术学院: [102.19, 38.50],
  甘肃林业职业技术大学: [105.86, 34.56],
  甘肃畜牧工程职业技术学院: [102.85, 37.68],
  甘肃财贸职院: [103.72, 36.53],
  白银矿冶职业技术学院: [104.17, 36.54],
  平凉职业技术学院: [106.67, 35.55]
};
const SHORT = {
  兰州石化职业技术大学: '兰州石化', 兰州资源环境职业技术大学: '兰州资源环境', 酒泉职业技术大学: '酒泉职大',
  甘肃钢铁职业技术学院: '甘肃钢铁', 兰州职业技术学院: '兰州职院', 临夏现代职院: '临夏现代',
  兰州现代职业学院: '兰州现代', 培黎职业学院: '培黎职院', 庆阳职业学院: '庆阳职院',
  武威职业技术大学: '武威职大', 甘肃交通职业技术学院: '甘肃交院', 甘肃卫生职业学院: '甘肃卫生',
  甘肃工业职业技术大学: '甘肃工业', 甘肃建筑职业技术学院: '甘肃建筑', 甘肃有色冶金职业技术学院: '甘肃有色',
  甘肃林业职业技术大学: '甘肃林业', 甘肃畜牧工程职业技术学院: '甘肃畜牧', 甘肃财贸职院: '甘肃财贸',
  白银矿冶职业技术学院: '白银矿冶', 平凉职业技术学院: '平凉职院'
};
/* 演示院校数据（结构对齐双高平台 board 接口 schools 字段） */
const RAW_SCHOOLS = [
  ['兰州石化职业技术大学', '兰州市', '国家级', 92, true, 88, 91, '王建国', 46, 8, 38, 42, 12600, 11090, 18, 12],
  ['兰州资源环境职业技术大学', '兰州市', '国家级', 87, true, 84, 89, '李明华', 42, 7, 35, 36, 10200, 8560, 15, 10],
  ['酒泉职业技术大学', '酒泉市', '国家级', 84, true, 81, 86, '张伟', 38, 6, 32, 31, 8900, 7200, 12, 9],
  ['甘肃工业职业技术大学', '天水市', '国家级', 82, true, 79, 84, '赵强', 36, 6, 30, 29, 7600, 6000, 11, 8],
  ['武威职业技术大学', '武威市', '国家级', 80, false, 76, 78, '陈涛', 34, 6, 28, 25, 6800, 5160, 9, 7],
  ['兰州职业技术学院', '兰州市', '省级', 81, true, 77, 82, '刘洋', 35, 5, 30, 28, 6400, 4930, 10, 8],
  ['甘肃钢铁职业技术学院', '嘉峪关市', '省级', 78, true, 75, 80, '孙磊', 33, 5, 28, 26, 5900, 4420, 9, 7],
  ['甘肃交通职业技术学院', '兰州市', '省级', 77, true, 72, 76, '周斌', 32, 5, 27, 24, 5800, 4180, 8, 6],
  ['兰州现代职业学院', '兰州市', '省级', 75, true, 71, 74, '吴静', 30, 5, 25, 22, 5200, 3690, 8, 6],
  ['甘肃林业职业技术大学', '天水市', '省级', 74, true, 70, 75, '郑凯', 30, 5, 25, 22, 5100, 3570, 7, 6],
  ['甘肃卫生职业学院', '兰州市', '省级', 73, true, 68, 72, '冯丽', 29, 4, 25, 21, 4900, 3330, 7, 5],
  ['培黎职业学院', '张掖市', '省级', 72, false, 66, 70, '褚刚', 28, 4, 24, 19, 4600, 3040, 6, 5],
  ['甘肃财贸职院', '兰州市', '省级', 71, true, 67, 71, '卫红', 28, 4, 24, 20, 4500, 3010, 6, 5],
  ['甘肃建筑职业技术学院', '兰州市', '省级', 70, true, 65, 69, '蒋军', 27, 4, 23, 18, 4400, 2860, 6, 5],
  ['临夏现代职院', '临夏州', '省级', 69, false, 63, 67, '沈芳', 26, 4, 22, 17, 4200, 2650, 5, 4],
  ['甘肃有色冶金职业技术学院', '金昌市', '省级', 68, true, 64, 68, '韩东', 26, 4, 22, 17, 4100, 2620, 5, 4],
  ['白银矿冶职业技术学院', '白银市', '省级', 67, true, 62, 66, '杨军', 25, 4, 21, 16, 4000, 2480, 5, 4],
  ['庆阳职业学院', '庆阳市', '省级', 66, false, 60, 64, '朱敏', 25, 4, 21, 15, 3900, 2340, 4, 4],
  ['甘肃畜牧工程职业技术学院', '武威市', '省级', 64, true, 59, 63, '秦刚', 24, 3, 21, 15, 3700, 2180, 4, 3],
  ['平凉职业技术学院', '平凉市', '省级', 62, false, 57, 61, '尤慧', 24, 3, 21, 14, 3600, 2050, 4, 3]
];
const SCHOOLS = RAW_SCHOOLS.map((r, i) => ({
  id: i + 1,
  name: r[0], shortName: SHORT[r[0]] || r[0], area: r[1], type: r[2],
  progress: r[3], reported: r[4], fund: r[5], proof: r[6], leader: r[7],
  tasks: r[8], topCount: r[9], subCount: r[10], done: r[11],
  budget: r[12], used: r[13], outs: r[14], inds: r[15]
})).sort((a, b) => b.progress - a.progress).map((s, i) => ({ ...s, rank: i + 1 }));
const GANSU_CITIES = [
  { name: '兰州市', adcode: '620100' }, { name: '嘉峪关市', adcode: '620200' }, { name: '金昌市', adcode: '620300' },
  { name: '白银市', adcode: '620400' }, { name: '天水市', adcode: '620500' }, { name: '武威市', adcode: '620600' },
  { name: '张掖市', adcode: '620700' }, { name: '平凉市', adcode: '620800' }, { name: '酒泉市', adcode: '620900' },
  { name: '庆阳市', adcode: '621000' }, { name: '定西市', adcode: '621100' }, { name: '陇南市', adcode: '621200' },
  { name: '临夏回族自治州', adcode: '622900' }, { name: '甘南藏族自治州', adcode: '623000' }
];
const normCity = (n) => String(n || '').replace(/(回族自治州|藏族自治州|自治州|市|州)$/g, '');
const ROOT_REGION = { adcode: '620000', name: '甘肃省' };
const MAP_CACHE = {};

export default {
  name: 'MapBoard',
  components: { RegionMap3D, 'region-map-3d': RegionMap3D, MapFeaturePanel },
  data() {
    return {
      SCHOOLS,
      drillPath: [{ ...ROOT_REGION }],
      dragMode: 'pan',
      hiddenGroups: [],
      mapStats: { total: 0, national: 0, provincial: 0 },
      zoomPct: 100,
      period: 'all',
      rightOff: false,
      theme: 'jade',
      customPalette: { ...BRAND_PALETTES.jade },
      featureOpen: false,
      showPillars: true,
      showRegionLabels: true,
      regionLabelStyle: 'plain',
      textSize: 1,
      textColor: '#ffffff',
      textStrokeColor: '',
      showTooltip: true,
      liftOnHover: true,
      hoverFocus: true,
      showLegend: true,
      showBackground: true,
      showHex: true,
      showCompass: true,
      showEdgeGlow: true,
      edgeGlowStyle: 'flow',
      edgeGlowSize: 1,
      backgroundStyle: 'hex',
      staticBackgroundStyle: 'none',
      compassStyle: 'hud',
      decorSize: 1,
      staticBgSize: null,
      dynamicBgSize: null,
      pillarStyle: 'beam',
      pillarSize: 1,
      pillarLabelStyle: 'pill',
      pillarLabelColor: '',
      pillarLabelLight: '',
      mapGradient: true,
      mapGradientColors: null,
      regionColorScale: null,
      showRegionColors: false,
      showMarkers: true,
      showRipples: true,
      showFlyLines: true,
      markerStyle: 'dot',
      rippleStyle: 'wave',
      markerSize: 1,
      rippleSize: 1,
      flyLineSize: 1,
      flyLineStyle: 'comet',
      markerLabelStyle: 'plain',
      rippleLabelStyle: 'plain',
      texMode: 'off',
      toolbarFollowTheme: true,
      viewPitch: 0.92,
      viewYaw: 0,
      viewPreset: 'default',
      regionTextState: {
        show: true, showMain: true, showSub: true, auxText: '', text: '', subText: '',
        posX: 0, posY: 100, size: 56, weight: 900, letterSpacing: 5, subSize: 14,
        subLetterSpacing: 2, auxSize: 14, color: '', subColor: '', auxColor: '#ffffff',
        shadow: false, shadowBlur: 12, shadowColor: '#031a30'
      },
      apiOpen: false,
      detail: null,
      isFs: false
    };
  },
  computed: {
    palette() {
      if (this.theme === 'custom') return { ...this.customPalette };
      return BRAND_PALETTES[this.theme] || BRAND_PALETTES.jade;
    },
    regionScaleDefault() {
      const p = this.palette;
      return [p.c3, p.c5, p.c7, p.c9];
    },
    panelState() {
      const obj = {};
      const keys = [
        'backgroundStyle', 'compassStyle', 'customPalette', 'decorSize', 'dynamicBgSize', 'edgeGlowSize', 'edgeGlowStyle',
        'flyLineSize', 'flyLineStyle', 'hoverFocus', 'liftOnHover', 'markerLabelStyle', 'markerSize', 'markerStyle',
        'mapGradient', 'mapGradientColors', 'pillarLabelColor', 'pillarLabelLight', 'pillarLabelStyle', 'pillarSize', 'pillarStyle',
        'regionColorScale', 'regionLabelStyle', 'rippleLabelStyle', 'rippleSize', 'rippleStyle',
        'showFlyLines', 'showLegend', 'showMarkerLabels', 'showMarkers', 'showPillarLabels', 'showPillars',
        'showRegionColors', 'showRegionLabels', 'showRippleLabels', 'showRipples', 'showTooltip',
        'staticBackgroundStyle', 'staticBgSize', 'texMode', 'textColor', 'textSize', 'textStrokeColor',
        'theme', 'toolbarFollowTheme', 'viewPitch', 'viewPreset', 'viewYaw'
      ];
      keys.forEach((k) => Object.defineProperty(obj, k, {
        enumerable: true,
        get: () => this[k],
        set: (v) => { this[k] = v; }
      }));
      Object.defineProperty(obj, 'regionText', {
        enumerable: true,
        get: () => this.regionTextState,
        set: (v) => { this.regionTextState = v; }
      });
      return obj;
    },
    themeVars() {
      const c = this.palette;
      return {
        '--md-brand-1': c.c1, '--md-brand-2': c.c2, '--md-brand-3': c.c3,
        '--md-brand-4': c.c4, '--md-brand-5': c.c5, '--md-brand-6': c.c6,
        '--md-brand-7': c.c7, '--md-brand-8': c.c8, '--md-brand-9': c.c9,
        '--td-brand-color-1': c.c1, '--td-brand-color-2': c.c2, '--td-brand-color-3': c.c3,
        '--td-brand-color-4': c.c4, '--td-brand-color-5': c.c5, '--td-brand-color-6': c.c6,
        '--td-brand-color-7': c.c7, '--td-brand-color-8': c.c8, '--td-brand-color-9': c.c9
      };
    },
    currentRegion() {
      return this.drillPath[this.drillPath.length - 1] || ROOT_REGION;
    },
    regionName() {
      return this.currentRegion.name || '甘肃省';
    },
    cityEntry() {
      return this.drillPath[1] || null;
    },
    activeCity() {
      return this.cityEntry ? normCity(this.cityEntry.name) : '';
    },
    activeCityLabel() {
      return this.cityEntry ? this.cityEntry.name.replace(/(回族自治州|藏族自治州|自治州)$/, '州') : '';
    },
    citySchools() {
      return this.activeCity ? this.SCHOOLS.filter((x) => normCity(x.area) === this.activeCity) : this.SCHOOLS;
    },
    points() {
      const used = {};
      return this.citySchools.map((s) => {
        const xy = SCHOOL_XY[s.name] || CITY_XY[s.area] || [103.83, 36.06];
        let lng = xy[0], lat = xy[1];
        const key = Math.round(lng * 10) + ',' + Math.round(lat * 10);
        const n = used[key] || 0;
        used[key] = n + 1;
        if (n > 0) {
          const k = Math.ceil(n / 2);
          lng += (n % 2 ? 1 : -1) * 0.012 * k;
          lat += (n % 2 ? -1 : 1) * 0.01 * k;
        }
        return {
          ...s,
          label: SHORT[s.name] || s.shortName || s.name,
          value: [lng, lat, s.progress],
          tipLines: [`${s.area} · ${s.type}双高 · 第 ${s.rank} 名`, `任务完成率 ${s.progress}% · ${s.reported ? '已上报' : '未按时上报'}`],
          tipHint: '点击查看上报详情',
          payload: s
        };
      });
    },
    nationalCount() {
      return this.mapStats.national || 0;
    },
    provincialCount() {
      return this.mapStats.provincial || 0;
    },
    periodName() {
      const opt = {
        all: '全部（2025—2026 建设周期累计）',
        q1: '2025 年第一季度', q2: '2025 年第二季度', q3: '2025 年第三季度', q4: '2025 年第四季度'
      };
      return opt[this.period] || opt.all;
    }
  },
  mounted() {
    document.addEventListener('fullscreenchange', this.onFsChange);
  },
  beforeUnmount() {
    document.removeEventListener('fullscreenchange', this.onFsChange);
  },
  methods: {
    openApi() {
      this.apiOpen = true;
    },
    refreshMap() {
      if (this.$refs.mapRef && this.$refs.mapRef.refresh) this.$refs.mapRef.refresh();
    },
    applyMapAngle() {
      if (this.$refs.mapRef && this.$refs.mapRef.setViewAngle) {
        this.$refs.mapRef.setViewAngle({ pitch: Number(this.viewPitch), yaw: Number(this.viewYaw) });
      }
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
            } catch (e) { return null; }
          };
          if (code === '620000') {
            const [geo, outline] = await Promise.all([
              fetchJson('map3d/provinces/620000.json'),
              fetchJson('map3d/outline/620000.json')
            ]);
            return geo ? { geo, outline } : null;
          }
          const [city, county, outline] = await Promise.all([
            fetchJson(`map3d/cities/${code}.json`),
            fetchJson(`map3d/counties/${code}.json`),
            fetchJson(`map3d/outline/${code}.json`)
          ]);
          if (city) return { geo: city, outline: outline || city };
          if (county) return { geo: county, outline: outline || county };
          return null;
        })();
      }
      return MAP_CACHE[code];
    },
    goBack() {
      if (this.drillPath.length > 1) this.drillPath = this.drillPath.slice(0, -1);
    },
    drillTo(area) {
      if (!area) return;
      const key = normCity(area);
      const hit = GANSU_CITIES.find((c) => normCity(c.name) === key);
      if (hit) this.drillPath = [{ ...ROOT_REGION }, { adcode: hit.adcode, name: hit.name }];
    },
    openDetail(s) {
      this.detail = s;
    },
    drillFromDetail() {
      const area = this.detail && this.detail.area;
      this.detail = null;
      this.drillTo(area);
    },
    toggleGroup(g) {
      const i = this.hiddenGroups.indexOf(g);
      if (i >= 0) this.hiddenGroups.splice(i, 1);
      else this.hiddenGroups.push(g);
    },
    resetMapView() {
      if (this.$refs.mapRef && this.$refs.mapRef.resetView) this.$refs.mapRef.resetView();
    },
    setMapZoom(pct) {
      if (this.$refs.mapRef && this.$refs.mapRef.setZoomPercent) this.$refs.mapRef.setZoomPercent(pct);
    },
    zoomBy(delta) {
      const next = Math.max(0, Math.min(600, this.zoomPct + delta));
      if (next !== this.zoomPct) this.setMapZoom(next);
    },
    toggleTheme() {
      this.theme = this.theme === 'jade' ? 'danxia' : 'jade';
    },
    async toggleFullscreen() {
      try {
        if (!document.fullscreenElement) await (this.$refs.pageRef && this.$refs.pageRef.requestFullscreen && this.$refs.pageRef.requestFullscreen());
        else await document.exitFullscreen();
      } catch (e) { /* ignore */ }
    },
    onFsChange() {
      this.isFs = !!document.fullscreenElement;
    },
    onPeriodChange() {
      this.drillPath = [{ ...ROOT_REGION }];
    },
    typeLabel(t) {
      return t === '国家级' ? '国双高' : '省双高';
    },
    shortOf(s) {
      return SHORT[s.name] || s.shortName || s.name;
    },
    fmtNum(v) {
      const n = Number(v);
      if (!Number.isFinite(n)) return '0';
      return n.toLocaleString('zh-CN', { maximumFractionDigits: 1 });
    }
  }
};
</script>

<style scoped>
.board-demo {
  position: relative; height: 100%; min-height: 0; overflow: hidden;
  background: #fff; color: #1f2d3d;
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  --bd-edge: 14px; --bd-right-w: 400px; --bd-side-h: min(calc(100% - var(--bd-edge) * 2), 840px);
}
.bd-map-stage { position: absolute; inset: 0; display: flex; flex-direction: column; }
.bd-map { position: absolute; inset: 0; display: flex; }
.bd-map > * { flex: 1; min-width: 0; min-height: 0; }

.bd-map-back {
  position: absolute; left: calc(var(--bd-edge) + 12px); top: 108px; z-index: 6;
  display: inline-flex; align-items: center; gap: 5px; height: 36px; padding: 0 14px;
  border-radius: 999px; border: 1px solid rgba(255, 255, 255, .95);
  background: rgba(255, 255, 255, .92); color: var(--td-brand-color-8, #0a7a66);
  font: inherit; font-size: 15px; font-weight: 650; cursor: pointer;
  box-shadow: 0 8px 20px -12px rgba(16, 24, 40, .32), inset 0 1px 0 #fff;
  transition: all .16s;
}
.bd-map-back:hover { background: var(--td-brand-color-1, #e9faf5); border-color: var(--td-brand-color-3, #9de8d9); transform: translateX(-2px); }

.bd-region-name {
  position: absolute; left: calc(var(--bd-edge) + 12px); bottom: 16px; z-index: 5;
  pointer-events: none; display: flex; flex-direction: column; align-items: flex-start; gap: 5px; user-select: none;
}
.bd-region-sub {
  display: inline-flex; align-items: center; height: 30px; padding: 0 14px; border-radius: 999px;
  background: linear-gradient(135deg, var(--td-brand-color-6, #16c2a3), var(--td-brand-color-8, #0a7a66));
  color: #fff; font-size: 16px; font-weight: 800; letter-spacing: 5px; text-indent: 2px;
  box-shadow: 0 6px 14px -8px color-mix(in srgb, var(--td-brand-color-8, #0a7a66) 75%, transparent), inset 0 1px 0 rgba(255, 255, 255, .3);
}
.bd-region-name b {
  font-size: 56px; font-weight: 900; line-height: 1.08; letter-spacing: 5px;
  background: linear-gradient(180deg, var(--td-brand-color-7, #12a98d) 0%, var(--td-brand-color-9, #0a6f5d) 85%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 3px 0 #fff) drop-shadow(0 10px 22px color-mix(in srgb, var(--td-brand-color-7, #12a98d) 38%, transparent));
}

.bd-period-bar {
  position: absolute; z-index: 9; top: var(--bd-edge); left: calc(var(--bd-edge) + 12px);
  display: inline-flex; align-items: center; gap: 8px; height: 44px; padding: 0 12px;
  border-radius: 14px; background: rgba(255, 255, 255, .92);
  border: 1px solid color-mix(in srgb, var(--td-brand-color-3, #9de8d9) 55%, #fff);
  box-shadow: 0 10px 24px -18px rgba(16, 24, 40, .4), inset 0 1px 0 #fff;
  font-size: 14px;
}
.bd-period-ico { font-size: 16px; }
.bd-period-label { font-weight: 700; color: #48606d; }
.bd-period-select {
  height: 30px; padding: 0 8px; border-radius: 8px; border: 1px solid #dbe7ee;
  background: #fff; color: #33495c; font: inherit; font-size: 13px; outline: none;
}

.bd-bottom-dock {
  position: absolute; right: calc(var(--bd-edge) + var(--bd-right-w) + 12px); bottom: 16px; z-index: 6;
  display: flex; align-items: flex-end; gap: 10px; transition: right .22s ease;
}
.bd-map-legend {
  user-select: none; display: flex; flex-direction: column; gap: 3px; padding: 8px 10px; border-radius: 14px;
  background: rgba(255, 255, 255, .9);
  border: 1px solid color-mix(in srgb, var(--td-brand-color-3, #9de8d9) 60%, #fff);
  box-shadow: 0 10px 24px -18px rgba(16, 24, 40, .4), inset 0 1px 0 #fff;
}
.lg-item {
  display: flex; align-items: center; gap: 8px; padding: 4px 8px; border: none; border-radius: 9px;
  background: transparent; font: inherit; font-size: 14px; font-weight: 600; color: #5a6b7d;
  white-space: nowrap; cursor: pointer; text-align: left; transition: background .15s, opacity .15s;
}
.lg-item:hover { background: var(--td-brand-color-1, #e9faf5); }
.lg-item span { flex: 1; }
.lg-item b { font-size: 20px; font-weight: 800; line-height: 1; color: var(--td-brand-color-8, #0a7a66); font-variant-numeric: tabular-nums; margin-left: 2px; }
.lg-item em { font-style: normal; font-size: 13px; color: #8a98a8; }
.lg-item.is-off { opacity: .45; }
.lgdot { position: relative; width: 13px; height: 27px; display: inline-block; flex: none; }
.lgdot::before { content: ''; position: absolute; left: 50%; bottom: 0; width: 13px; height: 9px; transform: translateX(-50%); border-radius: 50%; background: radial-gradient(ellipse at 50% 45%, #fff 0%, var(--td-brand-color-3, #9de8d9) 58%, var(--td-brand-color-5, #37cbae) 100%); box-shadow: 0 0 7px color-mix(in srgb, var(--td-brand-color-5, #37cbae) 60%, transparent); z-index: 0; }
.lgdot::after { content: ''; position: absolute; left: 50%; top: 0; bottom: 4px; width: 7px; transform: translateX(-50%); border-radius: 999px; background: linear-gradient(180deg, #fff 0%, var(--td-brand-color-3, #9de8d9) 60%, var(--td-brand-color-4, #6bd9c5) 100%); box-shadow: 0 0 7px color-mix(in srgb, var(--td-brand-color-5, #37cbae) 45%, transparent); z-index: 1; }
.lgdot.is-nat::before { background: radial-gradient(ellipse at 50% 45%, var(--td-brand-color-7, #12a98d) 0%, var(--td-brand-color-9, #0a6f5d) 72%); box-shadow: 0 0 7px color-mix(in srgb, var(--td-brand-color-9, #0a6f5d) 60%, transparent); }
.lgdot.is-nat::after { background: linear-gradient(180deg, var(--td-brand-color-7, #12a98d) 0%, var(--td-brand-color-8, #0a7a66) 55%, var(--td-brand-color-9, #0a6f5d) 100%); box-shadow: 0 0 7px color-mix(in srgb, var(--td-brand-color-9, #0a6f5d) 45%, transparent); }

.bd-fab {
  position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 6;
  height: 38px; padding: 0 18px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--td-brand-color-4, #6bd9c5) 60%, #fff);
  background: linear-gradient(135deg, var(--td-brand-color-6, #16c2a3), var(--td-brand-color-7, #12a98d));
  color: #fff; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer;
  box-shadow: 0 10px 24px -12px color-mix(in srgb, var(--td-brand-color-8, #0a7a66) 85%, transparent), inset 0 1px 0 rgba(255, 255, 255, .35);
  transition: transform .15s, filter .15s;
}
.bd-fab:hover { filter: brightness(1.06); transform: translateX(-50%) translateY(-2px); }
.bd-map-tools {
  display: flex; align-items: center; gap: 5px; height: 40px; padding: 0 8px; border-radius: 14px;
  background: linear-gradient(120deg, rgba(255, 255, 255, .95) 35%, color-mix(in srgb, var(--td-brand-color-1, #e9faf5) 88%, transparent));
  border: 1.5px solid color-mix(in srgb, var(--td-brand-color-3, #9de8d9) 72%, #fff);
  box-shadow: 0 10px 24px -14px color-mix(in srgb, var(--td-brand-color-8, #0a7a66) 55%, rgba(16, 24, 40, .3)), inset 0 1px 0 #fff;
}
/* 工具栏不跟随主题：固定默认配色（青绿），不受当前主题色影响 */
.bd-map-tools.is-fixed {
  --td-brand-color-1: #e9faf5; --td-brand-color-2: #c9f3e8; --td-brand-color-3: #9de8d9;
  --td-brand-color-4: #6bd9c5; --td-brand-color-5: #37cbae; --td-brand-color-6: #16c2a3;
  --td-brand-color-7: #12a98d; --td-brand-color-8: #0a7a66; --td-brand-color-9: #0a6f5d;
  background: rgba(255, 255, 255, .95);
  border-color: var(--td-brand-color-3);
}
.mt-zoom { display: inline-flex; align-items: center; gap: 2px; }
.mt-btn, .mt-pct, .mt-reset {
  height: 32px; border: none; border-radius: 9px; background: transparent; color: var(--td-brand-color-8, #0a7a66);
  font: inherit; font-size: 15px; font-weight: 700; cursor: pointer; transition: background .15s;
}
.mt-btn, .mt-reset { width: 32px; display: grid; place-items: center; padding: 0; }
.mt-pct { min-width: 58px; padding: 0 4px; font-variant-numeric: tabular-nums; }
.mt-btn:hover:not(:disabled), .mt-pct:hover, .mt-reset:hover { background: var(--td-brand-color-1, #e9faf5); }
.mt-btn:disabled { opacity: .3; cursor: not-allowed; }
.mt-sep { width: 1px; height: 20px; flex: none; margin: 0 2px; background: color-mix(in srgb, var(--td-brand-color-6, #16c2a3) 24%, #e4edef); }
.mt-modes { display: inline-flex; align-items: center; gap: 2px; padding: 3px; height: 32px; border-radius: 10px; background: color-mix(in srgb, var(--td-brand-color-6, #16c2a3) 11%, #eef4f5); }
.mt-mode {
  display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 26px; padding: 0;
  border: none; border-radius: 8px; background: transparent; color: var(--td-brand-color-8, #0a7a66);
  font: inherit; font-size: 15px; cursor: pointer; transition: all .16s;
}
.mt-mode:hover { background: color-mix(in srgb, var(--td-brand-color-6, #16c2a3) 12%, transparent); }
.mt-mode.is-on { background: linear-gradient(135deg, var(--td-brand-color-6, #16c2a3), var(--td-brand-color-7, #12a98d)); color: #fff; box-shadow: 0 4px 10px -5px color-mix(in srgb, var(--td-brand-color-7, #12a98d) 80%, transparent), inset 0 1px 0 rgba(255, 255, 255, .25); }
.mt-toggle.is-on { background: color-mix(in srgb, var(--td-brand-color-2, #c9f3e8) 70%, #fff); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--td-brand-color-3, #9de8d9) 60%, #fff); }

.bd-panel.bd-side-right {
  position: absolute; top: var(--bd-edge); right: var(--bd-edge); z-index: 7;
  width: var(--bd-right-w); height: var(--bd-side-h); max-height: calc(100% - var(--bd-edge) * 2);
  display: flex; flex-direction: column; overflow: hidden; border-radius: 16px;
  background: #fff; border: 1px solid color-mix(in srgb, var(--td-brand-color-3, #9de8d9) 50%, #fff);
  box-shadow: 0 16px 36px -22px color-mix(in srgb, var(--td-brand-color-8, #0a7a66) 45%, rgba(16, 24, 40, .4)), 0 2px 6px rgba(16, 24, 40, .05);
  transition: width .24s ease, height .24s ease, box-shadow .22s;
}
.bd-side-right.is-collapsed { width: 56px; height: auto; }
.bdp-head {
  flex: none; height: 56px; padding: 0 12px 0 16px; display: flex; align-items: center; gap: 10px;
  background: linear-gradient(120deg, var(--td-brand-color-7, #12a98d) 0%, var(--td-brand-color-9, #0a6f5d) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .25), inset 0 -1px 0 rgba(0, 0, 0, .08);
}
.bd-side-right.is-collapsed .bdp-head { flex-direction: column; height: auto; padding: 16px 0 12px; gap: 10px; }
.bd-side-right.is-collapsed .bdp-head h3 { writing-mode: vertical-rl; letter-spacing: .22em; font-size: 16px; }
.bdp-ico { width: 30px; height: 30px; flex: none; display: grid; place-items: center; border-radius: 9px; background: rgba(255, 255, 255, .2); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .28); color: #fff; font-size: 15px; }
.bdp-head h3 { margin: 0; color: #fff; font-size: 18px; font-weight: 750; letter-spacing: .5px; text-shadow: 0 1px 2px rgba(0, 0, 0, .18); }
.bd-collapse { margin-left: auto; width: 30px; height: 30px; flex: none; display: grid; place-items: center; padding: 0; border: none; border-radius: 999px; background: transparent; color: rgba(255, 255, 255, .9); font-size: 20px; cursor: pointer; transition: background .16s, transform .16s; }
.bd-collapse:hover { background: rgba(255, 255, 255, .16); color: #fff; }
.bd-collapse.is-off { transform: rotate(180deg); }
.bd-list { flex: 1; min-height: 0; overflow: hidden; padding: 6px 8px 8px; display: flex; flex-direction: column; gap: 2px; }
.bd-empty { padding: 24px 8px; text-align: center; color: #8a98a8; font-size: 14px; }
.bd-row {
  display: flex; align-items: center; width: 100%; flex: 1 1 0; min-height: 0; max-height: 44px;
  text-align: left; font: inherit; color: inherit; cursor: pointer; padding: 0 10px; gap: 10px;
  border-radius: 10px; border: none; background: #f8fbfc; white-space: nowrap; transition: background .15s, box-shadow .15s;
}
.bd-row:nth-child(even) { background: #f2f7f9; }
.bd-row:hover { background: var(--td-brand-color-1, #e9faf5); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--td-brand-color-3, #9de8d9) 60%, #fff); }
.bd-rank { flex: 0 0 26px; height: 26px; display: grid; place-items: center; border-radius: 999px; background: var(--td-brand-color-2, #c9f3e8); color: var(--td-brand-color-8, #0a7a66); font-size: 13px; font-weight: 800; }
.bd-row-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; }
.bd-row-head { flex: 1 1 auto; display: flex; align-items: center; gap: 6px; min-width: 0; }
.bd-row-type { flex: none; font-size: 12px; font-weight: 650; line-height: 1.5; padding: 0 5px; border-radius: 5px; }
.bd-row-type.is-nat { color: var(--td-brand-color-9, #0a6f5d); background: var(--td-brand-color-2, #c9f3e8); }
.bd-row-type.is-prov { color: #008858; background: #e3f9e9; }
.bd-row-name { flex: 1 1 auto; min-width: 0; font-size: 14px; font-weight: 600; color: #1f2d3d; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bd-row-bar { flex: none; width: 92px; height: 5px; border-radius: 999px; background: #e8eef4; overflow: hidden; }
.bd-row-bar i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--td-brand-color-6, #16c2a3), var(--td-brand-color-8, #0a7a66)); }
.bd-row-prog { flex: none; font-size: 13px; font-weight: 700; color: var(--td-brand-color-9, #0a6f5d); background: var(--td-brand-color-2, #c9f3e8); padding: 1px 7px; border-radius: 999px; font-variant-numeric: tabular-nums; }

.bd-modal-mask { position: fixed; inset: 0; z-index: 5000; display: flex; align-items: center; justify-content: center; padding: 24px; background: rgba(12, 28, 42, .42); box-sizing: border-box; }
.bd-modal { width: min(680px, 100%); max-height: 86vh; display: flex; flex-direction: column; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 30px 70px -20px rgba(12, 28, 42, .5); }
.bd-modal--api { width: min(820px, 100%); }
.bd-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-bottom: 1px solid #eef2f7; background: linear-gradient(120deg, var(--td-brand-color-7, #12a98d), var(--td-brand-color-9, #0a6f5d)); color: #fff; }
.bd-modal-head h2 { margin: 0; font-size: 17px; font-weight: 750; }
.bd-modal-head button { border: none; background: transparent; color: rgba(255, 255, 255, .9); font-size: 17px; cursor: pointer; }
.bd-modal-body { padding: 16px 18px; overflow: auto; font-size: 13.5px; line-height: 1.7; color: #33495c; }
.bd-modal-body h3 { margin: 14px 0 6px; font-size: 14px; color: var(--td-brand-color-9, #0a6f5d); }
.bd-modal-body code { padding: 1px 5px; border-radius: 5px; background: #f2f7fa; color: #0a7a66; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
.bd-modal-body table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.bd-modal-body th, .bd-modal-body td { padding: 6px 8px; border: 1px solid #e8eef6; text-align: left; vertical-align: top; }
.bd-modal-body th { background: #f5f8fc; color: #5a6b7d; }
.bd-modal-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 18px; border-top: 1px solid #eef2f7; }
.bd-btn { height: 32px; padding: 0 14px; border-radius: 9px; border: 1px solid #dbe7ee; background: #fff; color: #48606d; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.bd-btn:hover { border-color: var(--td-brand-color-3, #9de8d9); background: var(--td-brand-color-1, #e9faf5); color: var(--td-brand-color-8, #0a7a66); }
.dt-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
.dt-cell { background: linear-gradient(160deg, #fff 55%, var(--td-brand-color-1, #e9faf5) 160%); border: 1px solid #eaf0f5; border-radius: 12px; padding: 11px 13px; }
.dt-cell .k { font-size: 12.5px; color: #8a98a8; }
.dt-cell .v { font-size: 14.5px; font-weight: 600; margin-top: 2px; color: #1f2d3d; }
.dt-cell .mono { font-variant-numeric: tabular-nums; }
.dt-sec-title { font-size: 14px; font-weight: 700; margin: 10px 0 6px; padding-left: 9px; border-left: 3px solid var(--td-brand-color-6, #16c2a3); color: #1f2d3d; }
.dt-sec p { margin: 0 0 6px; font-size: 13.5px; line-height: 1.72; color: #48606d; }
.bd-drill-link { margin-left: 8px; border: none; background: transparent; padding: 0; color: var(--td-brand-color-8, #0a7a66); font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.st-ok { color: #008858; }
.st-bad { color: #d54941; }
:fullscreen .bd-map-stage { background: #fff; }

@media (max-width: 1100px) {
  .board-demo { --bd-right-w: 320px; }
  .bd-region-name b { font-size: 38px; }
  .bd-bottom-dock { left: 12px; right: 12px; bottom: 62px; justify-content: center; }
  .bd-map-legend { display: none; }
}
</style>
