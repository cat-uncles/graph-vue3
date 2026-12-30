<template>
  <div class="ms-screen" :style="{ '--ms-enter': currentEnterSeconds + 's' }">
    <div class="ms-bg-grid" aria-hidden="true" />

    <!-- 顶部标题栏：金色展翼 SVG 标题 + 可交互金色导航（点击切换高亮并触发大屏脉冲动画） -->
    <header class="ms-header">
      <div class="ms-head-left">
        <span class="ms-weather"><i class="ms-weather-dot" />{{ screenData.weather }}</span>
        <div class="ms-nav" role="tablist" aria-label="顶部导航">
          <button
            v-for="(n, i) in leftNav"
            :key="'ln' + i"
            type="button"
            role="tab"
            class="ms-nav-btn"
            :class="{ on: activeLeft === i }"
            :aria-selected="activeLeft === i"
            :title="n"
            @click="selectNav('left', i)"
          ><span>{{ n }}</span></button>
        </div>
      </div>

      <div class="ms-head-center">
        <!-- 展翼标题：撑满整行的青蓝展翼 SVG + 居中标题（无金色 / 无两侧竖斜线 / 无浅色细线） -->
        <svg class="ms-gold-banner ms-wing-banner" viewBox="0 70 1079 108" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="msGWing" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#06264a" stop-opacity="0" />
              <stop offset=".45" stop-color="#0e5f9c" stop-opacity=".48" />
              <stop offset="1" stop-color="#5fe3ff" stop-opacity=".92" />
            </linearGradient>
            <linearGradient id="msGWingH" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stop-color="#082d55" stop-opacity="0" />
              <stop offset=".22" stop-color="#1684c8" stop-opacity=".55" />
              <stop offset=".5" stop-color="#d8fbff" stop-opacity=".95" />
              <stop offset=".78" stop-color="#1684c8" stop-opacity=".55" />
              <stop offset="1" stop-color="#082d55" stop-opacity="0" />
            </linearGradient>
            <linearGradient id="msGWingLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stop-color="#45c5ff" stop-opacity="0" />
              <stop offset=".5" stop-color="#c8f8ff" stop-opacity="1" />
              <stop offset="1" stop-color="#45c5ff" stop-opacity="0" />
            </linearGradient>
            <radialGradient id="msGHub">
              <stop offset="0" stop-color="#eaffff" stop-opacity=".95" />
              <stop offset=".35" stop-color="#5fe3ff" stop-opacity=".55" />
              <stop offset="1" stop-color="#2f9bff" stop-opacity="0" />
            </radialGradient>
            <filter id="msFGold" x="-60%" y="-120%" width="220%" height="340%">
              <feGaussianBlur stdDeviation="3.4" result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <filter id="msFSoft" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
            <path id="msWingPath" d="M0 96 H292 C342 96 358 148 402 148 H677 C721 148 737 96 787 96 H1079" />
          </defs>

          <!-- 碗形青蓝填充 -->
          <path d="M292 96 C342 96 358 148 402 148 H677 C721 148 737 96 787 96 L787 92 C737 92 721 92 677 92 H402 C358 92 342 92 292 92 Z" fill="url(#msGWingH)" opacity=".5" />
          <path d="M292 96 C342 96 358 148 402 148 H677 C721 148 737 96 787 96 C737 96 721 148 677 148 H402 C358 148 342 96 292 96 Z" fill="url(#msGWing)" opacity=".85" />

          <!-- 展翼双层亮线 -->
          <use href="#msWingPath" fill="none" stroke="#1f73b8" stroke-width="1" opacity=".5" />
          <use href="#msWingPath" fill="none" stroke="url(#msGWingLine)" stroke-width="1.8" opacity=".95" />

          <!-- 展翼流光 -->
          <use href="#msWingPath" class="ms-wing-flow" fill="none" stroke="#eaffff" stroke-width="2.6" opacity=".95" filter="url(#msFGold)" />
          <use href="#msWingPath" class="ms-wing-flow rev" fill="none" stroke="#bff4ff" stroke-width="1.2" opacity=".7" filter="url(#msFGold)" />

          <!-- 中心高光点 -->
          <ellipse class="ms-gold-pulse" cx="539" cy="147" rx="42" ry="6" fill="url(#msGHub)" filter="url(#msFSoft)" />
          <ellipse cx="539" cy="147" rx="16" ry="2.4" fill="#eaffff" opacity=".95" />
        </svg>
        <h1 class="ms-wing-title">{{ screenTitle }}</h1>
      </div>

      <div class="ms-head-right">
        <div class="ms-nav" role="tablist" aria-label="顶部导航">
          <button
            v-for="(n, i) in rightNav"
            :key="'rn' + i"
            type="button"
            role="tab"
            class="ms-nav-btn"
            :class="{ on: activeRight === i }"
            :aria-selected="activeRight === i"
            :title="n"
            @click="selectNav('right', i)"
          ><span>{{ n }}</span></button>
        </div>
        <span class="ms-date">{{ clockText }}</span>
        <label class="ms-enter-ctl" title="首次加载（含刷新）入场总时长（秒）：各模块按此时长分层入场">
          <span>首次</span>
          <select :value="enterFirstSeconds" @change="onEnterSecondsChange('first', $event)">
            <option v-for="s in enterSecondsOptions" :key="s" :value="s">{{ s }}s</option>
          </select>
        </label>
        <label class="ms-enter-ctl" title="切换地图（含下钻 / 返回）入场总时长（秒）：各模块按此时长分层入场">
          <span>切换</span>
          <select :value="enterSwitchSeconds" @change="onEnterSecondsChange('switch', $event)">
            <option v-for="s in enterSecondsOptions" :key="s" :value="s">{{ s }}s</option>
          </select>
        </label>
        <button type="button" class="ms-refresh-btn" title="刷新：重播地图与大屏入场动画（保留当前配置与角度）" @click="refreshScreen">↻ 刷新</button>
      </div>
    </header>

    <main class="ms-main" :class="{ 'ms-pulse': navPulse }">
      <!-- 左侧面板 -->
      <aside class="ms-col ms-col-left">
        <section class="ms-panel">
          <div class="ms-panel-title">大宗商品销售额</div>
          <svg class="ms-chart" viewBox="0 0 300 148" preserveAspectRatio="xMidYMid meet" role="img" aria-label="大宗商品销售额柱状图">
            <defs>
              <linearGradient id="msBarGrad" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stop-color="#1768a8" stop-opacity=".25" />
                <stop offset=".55" stop-color="#3ac8ff" />
                <stop offset="1" stop-color="#d8fbff" />
              </linearGradient>
              <filter id="msGlow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="2.2" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>
            <text x="4" y="14" class="ms-svg-unit">亿元</text>
            <g class="ms-svg-axis">
              <text x="20" y="30">150</text><text x="20" y="48">120</text><text x="20" y="66">90</text>
              <text x="20" y="84">60</text><text x="20" y="102">30</text><text x="20" y="120">0</text>
            </g>
            <g stroke="rgba(93,178,255,.16)" stroke-width="1">
              <line x1="38" y1="26" x2="292" y2="26" /><line x1="38" y1="44" x2="292" y2="44" />
              <line x1="38" y1="62" x2="292" y2="62" /><line x1="38" y1="80" x2="292" y2="80" />
              <line x1="38" y1="98" x2="292" y2="98" /><line x1="38" y1="115" x2="292" y2="115" />
            </g>
            <g v-for="b in commodityBars" :key="b.name">
              <rect class="ms-bar-grow" :x="b.x - 2.5" :y="b.y" width="5" :height="115 - b.y" rx="2.5" fill="url(#msBarGrad)" filter="url(#msGlow)" />
              <circle :cx="b.x" :cy="b.y" r="2.6" fill="#eaffff" filter="url(#msGlow)" />
              <text :x="b.x" :y="b.y - 7" text-anchor="middle" class="ms-svg-val">{{ b.value }}</text>
              <text :x="b.x" y="134" text-anchor="middle" class="ms-svg-cat">{{ b.name }}</text>
            </g>
          </svg>
        </section>

        <section class="ms-panel">
          <div class="ms-panel-title">年度经济增长点</div>
          <svg class="ms-chart" viewBox="0 0 300 148" preserveAspectRatio="xMidYMid meet" role="img" aria-label="年度经济增长点环形图">
            <defs>
              <filter id="msDonutGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="2.4" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>
            <g class="ms-donut-in">
            <g transform="translate(78,76)">
              <circle r="56" fill="rgba(8,34,62,.72)" stroke="rgba(73,170,255,.2)" stroke-width="1" />
              <circle r="44" fill="none" stroke="#0d2f50" stroke-width="11" />
              <g transform="rotate(-90)" filter="url(#msDonutGlow)">
                <circle v-for="s in economyDonut" :key="s.name" r="44" fill="none" :stroke="s.color" stroke-width="11"
                  :stroke-dasharray="s.dash" :stroke-dashoffset="s.off" stroke-linecap="butt" />
              </g>
              <circle r="31" fill="rgba(5,25,48,.85)" stroke="rgba(90,220,255,.28)" stroke-width="1" />
              <text x="0" y="-2" text-anchor="middle" class="ms-svg-big">{{ economyCenter.pct }}<tspan class="ms-svg-pct">%</tspan></text>
              <text x="0" y="16" text-anchor="middle" class="ms-svg-cat">{{ economyCenter.label }}</text>
            </g>
            </g>
            <g transform="translate(172,32)">
              <g v-for="(l, i) in economyLegend" :key="l.name" :transform="`translate(0, ${i * 27})`">
                <circle cx="6" cy="0" r="4.5" fill="none" :stroke="l.color" stroke-width="2" />
                <text x="18" y="4" class="ms-svg-cat">{{ l.name }}</text>
                <text x="86" y="4" text-anchor="end" class="ms-svg-val">{{ l.value }}</text>
                <text x="94" y="4" class="ms-svg-unit">亿</text>
              </g>
            </g>
          </svg>
        </section>

        <section class="ms-panel">
          <div class="ms-panel-title">近年经济情况</div>
          <svg class="ms-chart" viewBox="0 0 300 148" preserveAspectRatio="xMidYMid meet" role="img" aria-label="近年经济情况折线图">
            <defs>
              <linearGradient id="msAreaCyan" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#3bd4ff" stop-opacity=".38" />
                <stop offset="1" stop-color="#3bd4ff" stop-opacity="0" />
              </linearGradient>
              <filter id="msLineGlow" x="-20%" y="-40%" width="140%" height="180%">
                <feGaussianBlur stdDeviation="2.2" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>
            <text x="4" y="14" class="ms-svg-unit">亿元</text>
            <g class="ms-svg-axis">
              <text x="16" y="30">1,500</text><text x="16" y="50">1,200</text><text x="16" y="70">900</text>
              <text x="16" y="90">600</text><text x="16" y="110">300</text><text x="16" y="128">0</text>
            </g>
            <g stroke="rgba(93,178,255,.15)" stroke-width="1">
              <line x1="46" y1="26" x2="292" y2="26" /><line x1="46" y1="46" x2="292" y2="46" />
              <line x1="46" y1="66" x2="292" y2="66" /><line x1="46" y1="86" x2="292" y2="86" />
              <line x1="46" y1="106" x2="292" y2="106" /><line x1="46" y1="124" x2="292" y2="124" />
            </g>
            <path :d="`${economyLine} L 292 124 L 46 124 Z`" fill="url(#msAreaCyan)" />
            <path class="ms-line-draw" :d="economyLine" fill="none" stroke="#4fe3ff" stroke-width="2.2" stroke-linecap="round" filter="url(#msLineGlow)" />
            <g v-for="(lb, i) in monthLabels" :key="lb">
              <text :x="46 + i * 49.2" y="141" text-anchor="middle" class="ms-svg-axis">{{ lb }}</text>
            </g>
          </svg>
        </section>

        <section class="ms-panel">
          <div class="ms-panel-title">各区经济收益</div>
          <svg class="ms-chart" viewBox="0 0 300 148" preserveAspectRatio="xMidYMid meet" role="img" aria-label="各区经济收益图">
            <defs>
              <linearGradient id="msStemGrad" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stop-color="#1b78c9" stop-opacity=".15" />
                <stop offset=".65" stop-color="#3bcfff" stop-opacity=".8" />
                <stop offset="1" stop-color="#d6fcff" />
              </linearGradient>
              <filter id="msStemGlow" x="-80%" y="-30%" width="260%" height="160%">
                <feGaussianBlur stdDeviation="2" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>
            <text x="4" y="14" class="ms-svg-unit">亿元</text>
            <g class="ms-svg-axis">
              <text x="18" y="28">8,000</text><text x="18" y="48">6,000</text><text x="18" y="68">4,000</text>
              <text x="18" y="88">2,000</text><text x="18" y="110">0</text>
            </g>
            <g stroke="rgba(93,178,255,.15)" stroke-width="1">
              <line x1="48" y1="24" x2="292" y2="24" /><line x1="48" y1="44" x2="292" y2="44" />
              <line x1="48" y1="64" x2="292" y2="64" /><line x1="48" y1="84" x2="292" y2="84" />
              <line x1="48" y1="104" x2="292" y2="104" />
            </g>
            <g v-for="d in districtBars" :key="d.name">
              <path class="ms-stem-grow" :d="`M ${d.x - 3.5} 108 Q ${d.x - 1.2} ${d.y + 14} ${d.x} ${d.y} Q ${d.x + 1.2} ${d.y + 14} ${d.x + 3.5} 108 Z`" fill="url(#msStemGrad)" filter="url(#msStemGlow)" />
              <circle :cx="d.x" :cy="d.y" r="3.2" fill="#eaffff" filter="url(#msStemGlow)" />
              <text :x="d.x" :y="d.y - 7" text-anchor="middle" class="ms-svg-val">{{ d.value }}</text>
              <text :x="d.x" y="126" text-anchor="middle" class="ms-svg-cat">{{ d.name }}</text>
              <text :x="d.x" y="139" text-anchor="middle" class="ms-svg-axis">亿元</text>
            </g>
          </svg>
        </section>
      </aside>

      <!-- 中间：KPI + 地图 + 底部标签 -->
      <section class="ms-center">
        <div class="ms-kpis">
          <div class="ms-kpi">
            <span class="ms-kpi-ico" aria-hidden="true">
              <svg viewBox="0 0 32 32" width="28" height="28">
                <rect x="3" y="3" width="8" height="8" rx="1.5" fill="#5feaff" />
                <rect x="13" y="3" width="8" height="8" rx="1.5" fill="#2f9bff" />
                <rect x="23" y="3" width="6" height="8" rx="1.5" fill="#1b6fd0" />
                <rect x="3" y="13" width="8" height="8" rx="1.5" fill="#2f9bff" />
                <rect x="13" y="13" width="8" height="8" rx="1.5" fill="#5feaff" />
                <rect x="23" y="13" width="6" height="8" rx="1.5" fill="#2f9bff" />
                <circle cx="8" cy="25" r="3.2" fill="#5feaff" />
              </svg>
            </span>
            <div class="ms-kpi-text">
              <div class="ms-kpi-label"><b>2024年生产总值</b><span>GROSS DOMESTIC PRODUCT IN 2024</span></div>
            </div>
            <div class="ms-kpi-num">{{ screenData.gdp }}<em>亿元</em></div>
          </div>
          <div class="ms-kpi">
            <span class="ms-kpi-ico" aria-hidden="true">
              <svg viewBox="0 0 32 32" width="28" height="28">
                <rect x="3" y="4" width="26" height="24" rx="3" fill="none" stroke="#4fe3ff" stroke-width="2" />
                <circle cx="11" cy="13" r="3.5" fill="#5feaff" />
                <path d="M5.5 23c1-4 3.1-5.6 5.5-5.6S15.5 19 16.5 23" fill="#2f9bff" />
                <rect x="19" y="10" width="8" height="2" rx="1" fill="#7fefff" />
                <rect x="19" y="15" width="8" height="2" rx="1" fill="#2f9bff" />
                <rect x="19" y="20" width="5" height="2" rx="1" fill="#1b6fd0" />
              </svg>
            </span>
            <div class="ms-kpi-text">
              <div class="ms-kpi-label"><b>2024年常驻人数</b><span>RESIDENT POPULATION IN 2024</span></div>
            </div>
            <div class="ms-kpi-num">{{ screenData.population }}<em>万人</em></div>
          </div>
        </div>

        <div class="ms-map-stage">
          <region-map-3d
            ref="mapRef"
            class="ms-map"
            :path="path"
            :map-loader="loadMapData"
            @update:path="onPathUpdate"
            :default-pitch="anglePitch"
            :default-yaw="angleYaw"
            :drillable-levels="drillableLevels"
            :points="cityPoints"
            :markers="screenMarkers"
            :fly-lines="showFlyLines ? flyLines : []"
            :fly-line-size="flyLineSize"
            :region-data="activeRegionData"
            :region-color-scale="regionColorScale"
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
            :palette="basePalette"
            :map-texture="mapTexture"
            :show-pillars="showPillars"
            :show-region-labels="showRegionLabels"
            :region-label-style="regionLabelStyle"
            :text-color="mapTextColor"
            :text-stroke-color="mapTextStrokeColor"
            :show-pillar-labels="showPillarLabels"
            :show-marker-labels="showMarkerLabels"
            :marker-label-style="markerLabelStyle"
            :show-ripple-labels="showRippleLabels"
            :ripple-label-style="rippleLabelStyle"
            :show-tooltip="showTooltip"
            :lift-on-hover="liftOnHover"
            :hover-focus="hoverFocus"
            :show-background="showBackground"
            :show-hex="showHex"
            :show-compass="showCompass"
            :compass-style="compassStyle"
            :ring-textures="ringTextures"
            :static-background-style="staticBgStyle"
            :background-style="bgStyle"
            :decor-size="compassSize"
            :static-bg-size="staticBgSize"
            :dynamic-bg-size="dynamicBgSize"
            :show-edge-glow="showEdgeGlow"
            :scene-rain="sceneRain"
            :scene-snow="sceneSnow"
            :scene-wind="sceneWind"
            :scene-sun="sceneSun"
            :scene-cloud="sceneCloud"
            :scene-tech="sceneTech"
            :scene-particles="sceneParticles"
            :edge-glow-style="edgeGlowStyle"
            :pillar-style="pillarStyle"
            :marker-style="markerStyle"
            :ripple-style="rippleStyle"
            :fly-line-style="flyLineStyle"
            :pillar-size="pillarSize"
            :pillar-label-style="pillarLabelStyle"
            :pillar-label-color="pillarLabelColor"
            :pillar-label-light="pillarLabelLight"
            :text-size="textSize"
            :edge-glow-size="edgeGlowSize"
            :marker-size="markerSize"
            :ripple-size="rippleSize"
            marker-unit-name="万人"
          />

          <!-- 下钻返回上一级 -->
          <button v-if="path.length > 1" type="button" class="ms-back-btn" title="返回上一级地图" @click="goBack">← 返回上一级</button>

          <!-- 区域文字：地图下方正中，全部样式可在功能面板配置（默认纯白 / 无阴影 / 不显示辅助文字） -->
          <div v-if="regionTextCfg.show !== false" class="ms-region-text" :class="{ 'has-rt-shadow': !!regionTextCfg.shadow }" :style="regionTextStyle">
            <span v-if="regionTextCfg.auxText" class="ms-rt-aux">{{ regionTextCfg.auxText }}</span>
            <b v-if="regionTextCfg.showMain !== false">{{ regionTextCfg.text }}</b>
            <span v-if="regionTextCfg.showSub !== false && regionTextCfg.subText" class="ms-rt-sub">{{ regionTextCfg.subText }}</span>
          </div>

        </div>

        <div class="ms-bottom-tabs" role="tablist" aria-label="大屏底部导航">
          <button type="button" class="ms-tab-arrow" title="上一个" @click="shiftBottom(-1)">‹</button>
          <button
            v-for="(t, i) in bottomTabs"
            :key="t + i"
            type="button"
            role="tab"
            class="ms-tab"
            :class="{ on: activeBottom === i }"
            :aria-selected="activeBottom === i"
            :title="t"
            @click="selectBottom(i)"
          >{{ t }}</button>
          <button type="button" class="ms-tab-arrow" title="下一个" @click="shiftBottom(1)">›</button>
        </div>
      </section>

      <!-- 右侧面板 -->
      <aside class="ms-col ms-col-right">
        <section class="ms-panel">
          <div class="ms-panel-title">专项资金用途</div>
          <div class="ms-fund-list">
            <div v-for="f in funds" :key="f.name" class="ms-fund-row">
              <div class="ms-fund-head"><span>{{ f.name }}</span><b>{{ f.value }}<i>万元</i></b></div>
              <div class="ms-fund-bar"><em :style="{ width: f.pct + '%', background: f.color }" /></div>
            </div>
          </div>
        </section>

        <section class="ms-panel">
          <div class="ms-panel-title">人群消费占比</div>
          <svg class="ms-chart" viewBox="0 0 300 148" preserveAspectRatio="xMidYMid meet" role="img" aria-label="人群消费占比环形图">
            <g class="ms-donut-in">
            <g transform="translate(80,76)">
              <circle r="56" fill="rgba(8,34,62,.72)" stroke="rgba(73,170,255,.2)" stroke-width="1" />
              <circle r="44" fill="none" stroke="#0d2f50" stroke-width="11" />
              <g transform="rotate(-90)">
                <circle v-for="s in consumeDonut" :key="s.name" r="44" fill="none" :stroke="s.color" stroke-width="11"
                  :stroke-dasharray="s.dash" :stroke-dashoffset="s.off" />
              </g>
              <circle r="30" fill="rgba(5,25,48,.85)" stroke="rgba(90,220,255,.28)" stroke-width="1" />
              <text x="0" y="4" text-anchor="middle" class="ms-svg-cat strong">消费占比</text>
            </g>
            </g>
            <g transform="translate(172,32)">
              <g v-for="(l, i) in consumeLegend" :key="l.name" :transform="`translate(0, ${i * 27})`">
                <circle cx="6" cy="0" r="4.5" fill="none" :stroke="l.color" stroke-width="2" />
                <text x="18" y="4" class="ms-svg-cat">{{ l.name }}</text>
                <text x="86" y="4" text-anchor="end" class="ms-svg-val">{{ l.value }}</text>
                <text x="94" y="4" class="ms-svg-unit">%</text>
              </g>
            </g>
          </svg>
        </section>

        <section class="ms-panel">
          <div class="ms-panel-title">用电情况</div>
          <svg class="ms-chart" viewBox="0 0 300 148" preserveAspectRatio="xMidYMid meet" role="img" aria-label="用电情况折线图">
            <defs>
              <linearGradient id="msPowerBlue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#2f8cff" stop-opacity=".28" />
                <stop offset="1" stop-color="#2f8cff" stop-opacity="0" />
              </linearGradient>
              <linearGradient id="msPowerGreen" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#36e5a4" stop-opacity=".24" />
                <stop offset="1" stop-color="#36e5a4" stop-opacity="0" />
              </linearGradient>
            </defs>
            <text x="4" y="14" class="ms-svg-unit">万度</text>
            <g class="ms-svg-axis">
              <text x="24" y="30">1,500</text><text x="24" y="50">1,200</text><text x="24" y="70">900</text>
              <text x="24" y="90">600</text><text x="24" y="110">300</text><text x="24" y="128">0</text>
            </g>
            <g stroke="rgba(93,178,255,.15)" stroke-width="1">
              <line x1="52" y1="26" x2="292" y2="26" /><line x1="52" y1="46" x2="292" y2="46" />
              <line x1="52" y1="66" x2="292" y2="66" /><line x1="52" y1="86" x2="292" y2="86" />
              <line x1="52" y1="106" x2="292" y2="106" /><line x1="52" y1="124" x2="292" y2="124" />
            </g>
            <path :d="`${power2022Line} L 292 124 L 52 124 Z`" fill="url(#msPowerBlue)" />
            <path :d="`${power2023Line} L 292 124 L 52 124 Z`" fill="url(#msPowerGreen)" />
            <path class="ms-line-draw" :d="power2022Line" fill="none" stroke="#2f8cff" stroke-width="2.1" stroke-linecap="round" />
            <path class="ms-line-draw" :d="power2023Line" fill="none" stroke="#3ce7a6" stroke-width="2.1" stroke-linecap="round" />
            <g v-for="(lb, i) in monthLabels" :key="lb">
              <text :x="52 + i * 48" y="141" text-anchor="middle" class="ms-svg-axis">{{ lb }}</text>
            </g>
            <g transform="translate(120, 8)">
              <circle cx="0" cy="0" r="3" fill="#2f8cff" /><text x="7" y="3.5" class="ms-svg-axis">2022年</text>
              <circle cx="68" cy="0" r="3" fill="#3ce7a6" /><text x="75" y="3.5" class="ms-svg-axis">2023年</text>
            </g>
          </svg>
        </section>

        <section class="ms-panel">
          <div class="ms-panel-title">各季度增长情况</div>
          <svg class="ms-chart" viewBox="0 0 300 148" preserveAspectRatio="xMidYMid meet" role="img" aria-label="各季度增长情况柱状图">
            <defs>
              <linearGradient id="msQBlue" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stop-color="#1f6fd0" stop-opacity=".35" />
                <stop offset="1" stop-color="#61e9ff" />
              </linearGradient>
              <linearGradient id="msQGreen" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stop-color="#1f9e85" stop-opacity=".3" />
                <stop offset="1" stop-color="#67ffd0" />
              </linearGradient>
            </defs>
            <text x="4" y="14" class="ms-svg-unit">亿元</text>
            <g class="ms-svg-axis">
              <text x="20" y="30">150</text><text x="20" y="48">120</text><text x="20" y="66">90</text>
              <text x="20" y="84">60</text><text x="20" y="102">30</text><text x="20" y="120">0</text>
            </g>
            <g stroke="rgba(93,178,255,.16)" stroke-width="1">
              <line x1="38" y1="26" x2="292" y2="26" /><line x1="38" y1="44" x2="292" y2="44" />
              <line x1="38" y1="62" x2="292" y2="62" /><line x1="38" y1="80" x2="292" y2="80" />
              <line x1="38" y1="98" x2="292" y2="98" /><line x1="38" y1="115" x2="292" y2="115" />
            </g>
            <g v-for="q in quarterBars" :key="q.name">
              <rect class="ms-bar-grow" :x="q.x - 8" :y="q.y1" width="6" :height="115 - q.y1" rx="1.5" fill="url(#msQBlue)" />
              <rect class="ms-bar-grow" :x="q.x + 2" :y="q.y2" width="6" :height="115 - q.y2" rx="1.5" fill="url(#msQGreen)" />
              <text :x="q.x" y="134" text-anchor="middle" class="ms-svg-cat">{{ q.name }}</text>
            </g>
          </svg>
        </section>
      </aside>
    </main>

    <!-- 功能开关：复用演示页现有功能面板样式（md-panel / md-pcard） -->
    <button type="button" class="md-btn md-btn-primary ms-config-fab" title="打开功能面板：地图视角 / 区域文字 / 全部地图样式" @click="configOpen = true">功能开关</button>
    <map-feature-panel
      :visible="configOpen"
      :state="panelState"
      :texture-options="textures"
      :region-scale-default="regionScaleDefault"
      :palette="palette"
      @close="configOpen = false"
      @refresh="refreshScreen"
      @angle-change="applyAngle"
    >
    </map-feature-panel>

    <!-- 数据大屏示例 API 说明 -->
    <div v-if="apiOpen" class="ms-modal-mask" @click.self="apiOpen = false">
      <section class="ms-modal" role="dialog" aria-modal="true" aria-label="数据大屏示例 / API">
        <header>
          <h2>3D 地图 · 数据大屏示例 / API</h2>
          <button type="button" title="关闭" @click="apiOpen = false">✕</button>
        </header>
        <div class="ms-modal-body">
          <p>本页 1:1 复刻「广东省数据可视化平台」数据大屏：深色科技风大屏、左右 8 个 SVG 图表面板、顶部 KPI、中心 3D 广东省地图（<code>@graph/map-3d</code>）与底部标签。</p>
          <h3>中心地图使用的 Props</h3>
          <ul>
            <li><code>palette</code>：深色科技蓝主题色阶</li>
            <li><code>path</code> / <code>mapLoader</code>：广东省地图数据（440000）</li>
            <li><code>points</code>：城市光柱（万人数值）</li>
            <li><code>markers</code>：城市数据标签（SVG 图片标记）+ 扩散点</li>
            <li><code>regionData</code> / <code>regionColorScale</code>：各市板块渐变着色</li>
            <li><code>pillarStyle</code> / <code>markerStyle</code> / <code>rippleStyle</code>：光束 / 图片标记 / 波纹</li>
          </ul>
          <h3>数据格式（简，详见 docs/MAP3D.md「点位数据格式与坐标定位规则」）</h3>
          <ul>
            <li><code>points</code>（光柱）：<code>{ lng, lat, progress, label, name, group, color, colorLight, isNat, tipLines, tipHint, payload }</code>，也兼容 <code>longitude/latitude</code> 与 <code>value:[lng,lat,progress]</code></li>
            <li><code>markers</code>（标记点 / 图片标记 / 扩散点）：<code>{ type:'dot'|'image'|'ripple', lng, lat, label, color, size, image, duration, group, ... }</code>，坐标同光柱</li>
            <li><code>flyLines</code>：<code>{ from, to, color, width, height, speed, tail, style, group }</code>，两端都在当前地图板块内才绘制</li>
            <li><code>regionData</code>：<code>[{ adcode, name, value, color, label, unit }]</code>，value 按 min~max 映射到 <code>regionColorScale</code></li>
            <li><b>定位</b>：经纬度按当前地图包围盒等距圆柱投影到世界平面（经度乘 cos 中心纬度，正北朝上），再经 yaw/pitch 旋转与正交投影到屏幕；只保留落在当前地图板块内的点；密集光柱（&lt;4.6 世界单位）会在原所属板块内自动散开防重叠，所以密集处会偏离经纬度原点；柱高由 progress 决定。</li>
          </ul>
          <h3>进场顺序（默认严格串行）</h3>
          <ol>
            <li>地图淡入（560ms）→ 静态背景展开淡入 → 环形样式（罗盘）缩放 / 旋转收束</li>
            <li>板块文字与光柱依次生长</li>
            <li>标记点 / 扩散点弹出 → 光柱标签弹出 → 轨迹飞线绘制</li>
            <li>最后动态背景淡入</li>
          </ol>
          <p>默认 <code>mapRevealInstant: false</code> 且 <code>mapOnlyInstant: false</code>（地图淡入）；「快速入场」（<code>mapRevealInstant: true</code>）跳过前奏快速入场；「纯地图快入场」（<code>mapOnlyInstant: true</code>）仅地图本体不淡入立即出现，其余图层仍按顺序依次入场。</p>
          <h3>页面模块</h3>
          <ul>
            <li>顶部：标题、天气、导航按钮、日期时间</li>
            <li>左侧：大宗商品销售额、年度经济增长点、近年经济情况、各区经济收益</li>
            <li>右侧：专项资金用途、人群消费占比、用电情况、各季度增长情况</li>
            <li>中间：2024 年生产总值 / 常驻人数 KPI、3D 地图、监测点浮卡、省份标题、底部标签</li>
          </ul>
        </div>
      </section>
    </div>
  </div>
</template>

<script>
import RegionMap3D from '@graph/map-3d';
import { publicAsset } from '@graph/shared';
import MapFeaturePanel from '../components/MapFeaturePanel.vue';
import { applyPaletteAlpha, applyColorsAlpha } from '../utils/color';

const EXTENT = 116;

// 深色科技蓝地图色阶（贴合参考大屏的青蓝色调）
const SCREEN_PALETTE = {
  c1: '#041a30', c2: '#06233f', c3: '#0a365a', c4: '#0f547c',
  c5: '#167fa8', c6: '#22b7dd', c7: '#4fe0ff', c8: '#1796bd', c9: '#0b5c80'
};

const CITY_COORDS = {
  guangzhou: [113.28, 23.13], shenzhen: [114.09, 22.55], foshan: [113.12, 23.03],
  dongguan: [113.75, 23.05], shaoguan: [113.59, 24.80], zhanjiang: [110.36, 21.27],
  maoming: [110.92, 21.66], yunfu: [112.04, 22.93], shantou: [116.70, 23.37],
  huizhou: [114.41, 23.08], zhuhai: [113.55, 22.23], zhongshan: [113.38, 22.52],
  jiangmen: [113.09, 22.59], zhaoqing: [112.47, 23.05], qingyuan: [113.05, 23.68],
  heyuan: [114.70, 23.75], meizhou: [116.12, 24.30], shanwei: [115.36, 22.77],
  yangjiang: [111.98, 21.86], chaozhou: [116.63, 23.66], jieyang: [116.36, 23.54]
};

const REGION_VALUES = [
  ['广州市', 100], ['深圳市', 95], ['佛山市', 82], ['东莞市', 78], ['惠州市', 68],
  ['珠海市', 64], ['中山市', 62], ['江门市', 58], ['肇庆市', 54], ['茂名市', 52],
  ['湛江市', 50], ['汕头市', 48], ['揭阳市', 45], ['汕尾市', 42], ['清远市', 40],
  ['韶关市', 39], ['梅州市', 37], ['阳江市', 36], ['河源市', 34], ['云浮市', 32], ['潮州市', 31]
];

// 生成城市数据标签（图片标记 SVG：数值 + 万人 + 城市名 + 底部指针）
const calloutSvg = (value, name) => {
  const w = 196
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="196" height="58" viewBox="0 0 196 58">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#5feaff" stop-opacity=".9"/><stop offset="1" stop-color="#2f9bff" stop-opacity=".6"/>' +
    '</linearGradient></defs>' +
    '<rect x="2" y="2" width="192" height="40" rx="9" fill="#04182e" fill-opacity=".9" stroke="url(#g)" stroke-width="1.4"/>' +
    '<circle cx="17" cy="22" r="4.5" fill="#6ff2ff"/>' +
    '<circle cx="17" cy="22" r="8" fill="none" stroke="#6ff2ff" stroke-opacity=".35" stroke-width="1"/>' +
    `<text x="29" y="28" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="18" font-weight="700" fill="#f0fdff">${value}</text>` +
    '<text x="' + (29 + String(value).length * 11 + 4) + '" y="28" font-family="Microsoft YaHei, sans-serif" font-size="10" fill="#8ec8e6">万人</text>' +
    '<line x1="94" y1="11" x2="94" y2="33" stroke="#4fd4ff" stroke-opacity=".35" stroke-width="1"/>' +
    `<text x="103" y="27" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="13" fill="#c9f1ff">${name}</text>` +
    '<path d="M 91 42 L 98 51 L 105 42 Z" fill="#04182e" fill-opacity=".9" stroke="url(#g)" stroke-width="1.2"/>' +
    '<circle cx="98" cy="53" r="3" fill="#8ff5ff"/>' +
    '</svg>'
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

const CALLOUT_CITIES = [
  { name: '广州市', value: 100, key: 'guangzhou' },
  { name: '深圳市', value: 79, key: 'shenzhen' },
  { name: '佛山市', value: 52, key: 'foshan' },
  { name: '东莞市', value: 68, key: 'dongguan' },
  { name: '韶关市', value: 56, key: 'shaoguan' },
  { name: '湛江市', value: 48, key: 'zhanjiang' },
  { name: '茂名市', value: 51, key: 'maoming' },
  { name: '云浮市', value: 52, key: 'yunfu' },
  { name: '汕头市', value: 56, key: 'shantou' },
  { name: '惠州市', value: 52, key: 'huizhou' }
]

// 轨迹飞线（城市间连线）
const SCREEN_FLY_LINES = [
  { from: CITY_COORDS.guangzhou, to: CITY_COORDS.zhanjiang, color: '#5feaff', height: 13, speed: 0.28, tail: 0.26 },
  { from: CITY_COORDS.guangzhou, to: CITY_COORDS.shantou, color: '#5feaff', height: 16, speed: 0.24, tail: 0.26, phase: 0.15 },
  { from: CITY_COORDS.guangzhou, to: CITY_COORDS.shaoguan, color: '#3aa8ff', height: 10, speed: 0.3, tail: 0.24, phase: 0.3 },
  { from: CITY_COORDS.shenzhen, to: CITY_COORDS.meizhou, color: '#7feeff', height: 15, speed: 0.26, tail: 0.24, phase: 0.45 },
  { from: CITY_COORDS.guangzhou, to: CITY_COORDS.huizhou, color: '#5feaff', height: 9, speed: 0.32, tail: 0.24, phase: 0.6 },
  { from: CITY_COORDS.foshan, to: CITY_COORDS.maoming, color: '#3aa8ff', height: 12, speed: 0.25, tail: 0.26, phase: 0.75 }
]

// 地图角度预设（pitch 俯仰 / yaw 水平旋转，单位 rad）
const SCREEN_PALETTES = {
  techBlue: SCREEN_PALETTE,
  partyRed: {
    c1: '#26060a', c2: '#36090f', c3: '#551018', c4: '#7a1824', c5: '#a6222f',
    c6: '#e04a52', c7: '#ff8a8a', c8: '#b52d38', c9: '#6d121a'
  },
  jade: {
    c1: '#042019', c2: '#062d24', c3: '#0a4234', c4: '#0e5c46', c5: '#137a5c',
    c6: '#27c69b', c7: '#5df0c4', c8: '#1a8f6c', c9: '#0a5440'
  }
}
const SCREEN_REGION_SCALES = {
  techBlue: ['#0b4a72', '#127aa4', '#1cabcf', '#55e5ff'],
  partyRed: ['#5a0d17', '#8f1a26', '#c7303c', '#ff7a80'],
  jade: ['#0a4535', '#0f6e56', '#18a07d', '#55efc8']
}
const SCREEN_THEMES = [
  { key: 'techBlue', label: '深色科技蓝' },
  { key: 'partyRed', label: '党中央红' },
  { key: 'jade', label: '青绿' }
]
const GD_SCREEN_BOUNDS = [109.654937, 20.211718, 117.192935, 25.516771]
const SCREEN_TEXTURES = [
  { key: 'satellite', label: '卫星地貌', file: 'map3d/textures/guangdong-satellite.jpg', opacity: 0.78, bounds: GD_SCREEN_BOUNDS },
  { key: 'relief', label: '高程晕渲', file: 'map3d/textures/guangdong-relief.jpg', opacity: 0.74, bounds: GD_SCREEN_BOUNDS },
  { key: 'night', label: '夜间灯光', file: 'map3d/textures/guangdong-night.jpg', opacity: 0.95, bounds: GD_SCREEN_BOUNDS, blend: 'screen' }
]

// 中文地名 → 英文（城市 / 区县下钻时区域文字自动带英文）
const REGION_PINYIN = {
  三: 'san', 东: 'dong', 中: 'zhong', 丰: 'feng', 乐: 'le', 乳: 'ru', 云: 'yun', 五: 'wu',
  仁: 'ren', 从: 'cong', 会: 'hui', 佛: 'fo', 信: 'xin', 光: 'guang', 关: 'guan', 兴: 'xing',
  冈: 'gang', 化: 'hua', 区: 'qu', 华: 'hua', 南: 'nan', 博: 'bo', 县: 'xian', 台: 'tai',
  名: 'ming', 吴: 'wu', 和: 'he', 四: 'si', 圳: 'zhen', 坎: 'kan', 坡: 'po', 坪: 'ping',
  城: 'cheng', 埔: 'pu', 增: 'zeng', 壮: 'zhuang', 大: 'da', 天: 'tian', 头: 'tou', 始: 'shi',
  宁: 'ning', 安: 'an', 定: 'ding', 宜: 'yi', 宝: 'bao', 封: 'feng', 尾: 'wei', 山: 'shan',
  岗: 'gang', 岭: 'ling', 川: 'chuan', 州: 'zhou', 市: 'shi', 平: 'ping', 广: 'guang', 庆: 'qing',
  廉: 'lian', 开: 'kai', 徐: 'xu', 德: 'de', 怀: 'huai', 恩: 'en', 惠: 'hui', 揭: 'jie',
  斗: 'dou', 新: 'xin', 族: 'zu', 昌: 'chang', 明: 'ming', 春: 'chun', 普: 'pu', 曲: 'qu',
  来: 'lai', 桥: 'qiao', 梅: 'mei', 榕: 'rong', 武: 'wu', 水: 'shui', 汕: 'shan', 江: 'jiang',
  沙: 'sha', 河: 'he', 治: 'zhi', 洲: 'zhou', 浈: 'zhen', 浮: 'fu', 海: 'hai', 深: 'shen',
  清: 'qing', 湖: 'hu', 湘: 'xiang', 湛: 'zhan', 湾: 'wan', 源: 'yuan', 溪: 'xi', 潮: 'chao',
  澄: 'cheng', 澳: 'ao', 濠: 'hao', 珠: 'zhu', 瑶: 'yao', 田: 'tian', 电: 'dian', 番: 'pan',
  白: 'bai', 盐: 'yan', 禅: 'chan', 福: 'fu', 禺: 'yu', 秀: 'xiu', 章: 'zhang', 端: 'duan',
  紫: 'zi', 罗: 'luo', 翁: 'weng', 肇: 'zhao', 自: 'zi', 花: 'hua', 英: 'ying', 茂: 'mao',
  荔: 'li', 莞: 'guan', 蓬: 'peng', 蕉: 'jiao', 西: 'xi', 要: 'yao', 赤: 'chi', 越: 'yue',
  远: 'yuan', 连: 'lian', 遂: 'sui', 郁: 'yu', 都: 'du', 金: 'jin', 门: 'men', 闻: 'wen',
  阳: 'yang', 陆: 'lu', 雄: 'xiong', 集: 'ji', 雷: 'lei', 霞: 'xia', 韶: 'shao', 顺: 'shun',
  饶: 'rao', 香: 'xiang', 高: 'gao', 鹤: 'he', 麻: 'ma', 黄: 'huang', 鼎: 'ding', 龙: 'long',
  省: 'sheng'
}
const REGION_EN_SPECIAL = {
  广东省: 'Guangdong Province',
  乳源瑶族自治县: 'Ruyuan Yao Autonomous County',
  连山壮族瑶族自治县: 'Lianshan Zhuang and Yao Autonomous County',
  连南瑶族自治县: 'Liannan Yao Autonomous County'
}
const pinyinWord = (text) => {
  const arr = []
  for (const ch of String(text || '')) {
    if (REGION_PINYIN[ch]) arr.push(REGION_PINYIN[ch])
    else if (/[a-zA-Z]/.test(ch)) arr.push(ch)
  }
  const joined = arr.join('')
  return joined ? joined.charAt(0).toUpperCase() + joined.slice(1) : ''
}
const regionEnglishName = (name) => {
  const nm = String(name || '')
  if (!nm) return ''
  if (REGION_EN_SPECIAL[nm]) return REGION_EN_SPECIAL[nm]
  if (nm.endsWith('自治县')) {
    let base = nm.slice(0, -3)
    let eth = ''
    if (base.endsWith('族')) { eth = pinyinWord(base.slice(-2, -1)); base = base.slice(0, -2) }
    return `${pinyinWord(base)}${eth ? ' ' + eth : ''} Autonomous County`.trim()
  }
  if (nm.endsWith('省')) return pinyinWord(nm.slice(0, -1)) + ' Province'
  if (nm.endsWith('市')) return pinyinWord(nm.slice(0, -1)) + ' City'
  if (nm.endsWith('区')) return pinyinWord(nm.slice(0, -1)) + ' District'
  if (nm.endsWith('县')) return pinyinWord(nm.slice(0, -1)) + ' County'
  return pinyinWord(nm)
}

// 大屏底部导航地图切换：广东 / 福建 / 海南 / 武汉
const REGION_MAPS = [
  {
    key: 'guangdong', label: '广东', adcode: '440000', name: '广东省',
    rootFile: 'map3d/provinces/440000.json', outlineFile: 'map3d/outline/440000.json',
    coords: CITY_COORDS,
    callouts: CALLOUT_CITIES,
    flows: [
      { from: 'guangzhou', to: 'zhanjiang', color: '#5feaff', height: 13, speed: 0.28, tail: 0.26 },
      { from: 'guangzhou', to: 'shantou', color: '#5feaff', height: 16, speed: 0.24, tail: 0.26, phase: 0.15 },
      { from: 'guangzhou', to: 'shaoguan', color: '#3aa8ff', height: 10, speed: 0.3, tail: 0.24, phase: 0.3 },
      { from: 'shenzhen', to: 'meizhou', color: '#7feeff', height: 15, speed: 0.26, tail: 0.24, phase: 0.45 },
      { from: 'guangzhou', to: 'huizhou', color: '#5feaff', height: 9, speed: 0.32, tail: 0.24, phase: 0.6 },
      { from: 'foshan', to: 'maoming', color: '#3aa8ff', height: 12, speed: 0.25, tail: 0.26, phase: 0.75 }
    ]
  },
  {
    key: 'fujian', label: '福建', adcode: '350000', name: '福建省',
    rootFile: 'map3d/provinces/350000.json', outlineFile: 'map3d/outline/350000.json',
    coords: {
      fuzhou: [119.30, 26.08], xiamen: [118.09, 24.48], quanzhou: [118.59, 24.87], zhangzhou: [117.65, 24.51],
      putian: [119.01, 25.45], sanming: [117.64, 26.26], nanping: [118.18, 26.64], longyan: [117.02, 25.08], ningde: [119.55, 26.67]
    },
    callouts: [
      { key: 'fuzhou', name: '福州市', value: 96 }, { key: 'xiamen', name: '厦门市', value: 88 },
      { key: 'quanzhou', name: '泉州市', value: 82 }, { key: 'zhangzhou', name: '漳州市', value: 70 },
      { key: 'putian', name: '莆田市', value: 58 }, { key: 'ningde', name: '宁德市', value: 52 },
      { key: 'sanming', name: '三明市', value: 46 }, { key: 'nanping', name: '南平市', value: 44 },
      { key: 'longyan', name: '龙岩市', value: 42 }
    ],
    flows: [
      { from: 'fuzhou', to: 'xiamen', color: '#5feaff', height: 13, speed: 0.28, tail: 0.26 },
      { from: 'fuzhou', to: 'quanzhou', color: '#7feeff', height: 10, speed: 0.3, tail: 0.24, phase: 0.15 },
      { from: 'fuzhou', to: 'nanping', color: '#3aa8ff', height: 11, speed: 0.26, tail: 0.24, phase: 0.3 },
      { from: 'fuzhou', to: 'longyan', color: '#3aa8ff', height: 14, speed: 0.24, tail: 0.26, phase: 0.45 },
      { from: 'xiamen', to: 'zhangzhou', color: '#5feaff', height: 8, speed: 0.32, tail: 0.24, phase: 0.6 },
      { from: 'quanzhou', to: 'putian', color: '#7feeff', height: 8, speed: 0.3, tail: 0.24, phase: 0.75 }
    ]
  },
  {
    key: 'hainan', label: '海南', adcode: '460000', name: '海南省',
    rootFile: 'map3d/provinces/460000.json', outlineFile: 'map3d/outline/460000.json',
    coords: {
      haikou: [110.35, 20.02], sanya: [109.51, 18.25], danzhou: [109.58, 19.52], qionghai: [110.47, 19.26],
      wanning: [110.39, 18.80], wenchang: [110.75, 19.55], dongfang: [108.65, 19.10], wuzhishan: [109.52, 18.78]
    },
    callouts: [
      { key: 'haikou', name: '海口市', value: 88 }, { key: 'sanya', name: '三亚市', value: 72 },
      { key: 'danzhou', name: '儋州市', value: 56 }, { key: 'qionghai', name: '琼海市', value: 46 },
      { key: 'wanning', name: '万宁市', value: 42 }, { key: 'wenchang', name: '文昌市', value: 40 },
      { key: 'dongfang', name: '东方市', value: 36 }, { key: 'wuzhishan', name: '五指山市', value: 30 }
    ],
    flows: [
      { from: 'haikou', to: 'sanya', color: '#5feaff', height: 14, speed: 0.26, tail: 0.26 },
      { from: 'haikou', to: 'danzhou', color: '#7feeff', height: 10, speed: 0.3, tail: 0.24, phase: 0.15 },
      { from: 'haikou', to: 'wenchang', color: '#3aa8ff', height: 8, speed: 0.32, tail: 0.24, phase: 0.3 },
      { from: 'haikou', to: 'qionghai', color: '#5feaff', height: 9, speed: 0.3, tail: 0.24, phase: 0.45 },
      { from: 'sanya', to: 'dongfang', color: '#3aa8ff', height: 11, speed: 0.25, tail: 0.26, phase: 0.6 },
      { from: 'sanya', to: 'wanning', color: '#7feeff', height: 8, speed: 0.32, tail: 0.24, phase: 0.75 }
    ]
  },
  {
    key: 'wuhan', label: '武汉', adcode: '420100', name: '武汉市',
    rootFile: 'map3d/cities/420100.json', outlineFile: 'map3d/outline/420100.json',
    coords: {
      wuchang: [114.31, 30.55], jianghan: [114.27, 30.60], jiangan: [114.30, 30.65], hanyang: [114.22, 30.55],
      hongshan: [114.34, 30.50], qiaokou: [114.22, 30.58], qingshan: [114.40, 30.63], dongxihu: [114.14, 30.65],
      jiangxia: [114.32, 30.38], huangpi: [114.38, 30.88], xinzhou: [114.80, 30.84], caidian: [114.03, 30.58]
    },
    callouts: [
      { key: 'wuchang', name: '武昌区', value: 96 }, { key: 'jianghan', name: '江汉区', value: 90 },
      { key: 'jiangan', name: '江岸区', value: 84 }, { key: 'hongshan', name: '洪山区', value: 86 },
      { key: 'hanyang', name: '汉阳区', value: 78 }, { key: 'qiaokou', name: '硚口区', value: 74 },
      { key: 'qingshan', name: '青山区', value: 62 }, { key: 'dongxihu', name: '东西湖区', value: 58 },
      { key: 'jiangxia', name: '江夏区', value: 54 }, { key: 'huangpi', name: '黄陂区', value: 50 },
      { key: 'xinzhou', name: '新洲区', value: 46 }, { key: 'caidian', name: '蔡甸区', value: 42 }
    ],
    flows: [
      { from: 'wuchang', to: 'jianghan', color: '#5feaff', height: 10, speed: 0.3, tail: 0.24 },
      { from: 'wuchang', to: 'hongshan', color: '#7feeff', height: 8, speed: 0.32, tail: 0.24, phase: 0.15 },
      { from: 'jianghan', to: 'huangpi', color: '#3aa8ff', height: 12, speed: 0.26, tail: 0.26, phase: 0.3 },
      { from: 'jianghan', to: 'xinzhou', color: '#5feaff', height: 14, speed: 0.24, tail: 0.26, phase: 0.45 },
      { from: 'hanyang', to: 'caidian', color: '#3aa8ff', height: 10, speed: 0.3, tail: 0.24, phase: 0.6 },
      { from: 'wuchang', to: 'jiangxia', color: '#7feeff', height: 11, speed: 0.28, tail: 0.24, phase: 0.75 }
    ]
  }
]

// 大屏各模块数据（按地图区域切换：顶部文案 / KPI / 左右面板数据一起更新）
const REGION_SCREEN_DATA = {
  guangdong: {
    weather: '小雨 27℃',
    navLeft: ['经济概览', '湾区建设', '外贸经济'],
    navRight: ['产业发展', '科技创新', '民生保障'],
    gdp: 31500,
    population: 15000,
    commodity: [
      { name: '农产品', value: 100 }, { name: '能源', value: 120 }, { name: '金属', value: 150 },
      { name: '化工', value: 110 }, { name: '木材', value: 100 }
    ],
    economyDonut: [
      { name: '先进制造', value: 400, pct: 36.51, color: '#5feaff' },
      { name: '现代服务', value: 250, pct: 26, color: '#2f8cff' },
      { name: '数字经济', value: 200, pct: 22, color: '#ffbf5a' },
      { name: '海洋经济', value: 150, pct: 15.49, color: '#9b8cff' }
    ],
    economySeries: [520, 930, 440, 1180, 560, 880, 420, 960, 1200, 640, 980, 560],
    districts: [
      { name: '南山区', value: 8000 }, { name: '天河区', value: 7500 }, { name: '福田区', value: 6000 },
      { name: '龙岗区', value: 5800 }, { name: '宝安区', value: 5000 }
    ],
    funds: [
      { name: '获客资金', value: 100, pct: 100, color: 'linear-gradient(90deg, #1f7fd0, #6fefff)' },
      { name: '医疗卫生', value: 80, pct: 80, color: 'linear-gradient(90deg, #1e9c7a, #5df0b6)' },
      { name: '就业资金', value: 60, pct: 60, color: 'linear-gradient(90deg, #7a9cc4, #d9efff)' },
      { name: '社区改造', value: 50, pct: 50, color: 'linear-gradient(90deg, #b47b2b, #ffd36a)' }
    ],
    consumeDonut: [
      { name: '日常消费', value: 40, pct: 40, color: '#ffbf5a' },
      { name: '教育文化', value: 25, pct: 25, color: '#2f8cff' },
      { name: '医疗保健', value: 20, pct: 20, color: '#3ce7a6' },
      { name: '住房支出', value: 15, pct: 15, color: '#5feaff' }
    ],
    power2022: [620, 1080, 560, 1180, 640, 1010, 500, 900, 1240, 620, 960, 560],
    power2023: [860, 1250, 700, 1320, 760, 1120, 620, 1040, 1360, 740, 1080, 700],
    quarters: [
      { name: '一季度', a: 90, b: 120 }, { name: '二季度', a: 105, b: 132 },
      { name: '三季度', a: 82, b: 108 }, { name: '四季度', a: 70, b: 96 }
    ]
  },
  fujian: {
    weather: '多云 25℃',
    navLeft: ['经济概览', '海丝核心区', '闽台合作'],
    navRight: ['产业发展', '生态建设', '民生保障'],
    gdp: 54300,
    population: 4183,
    commodity: [
      { name: '农产品', value: 95 }, { name: '能源', value: 108 }, { name: '金属', value: 120 },
      { name: '化工', value: 132 }, { name: '木材', value: 100 }
    ],
    economyDonut: [
      { name: '先进制造', value: 360, pct: 34.2, color: '#5feaff' },
      { name: '现代服务', value: 240, pct: 22.8, color: '#2f8cff' },
      { name: '数字经济', value: 230, pct: 21.8, color: '#ffbf5a' },
      { name: '海洋经济', value: 220, pct: 21.2, color: '#9b8cff' }
    ],
    economySeries: [480, 860, 520, 1040, 600, 920, 460, 1020, 1120, 680, 940, 620],
    districts: [
      { name: '鼓楼区', value: 6800 }, { name: '思明区', value: 6400 }, { name: '晋安区', value: 5200 },
      { name: '湖里区', value: 5000 }, { name: '仓山区', value: 4600 }
    ],
    funds: [
      { name: '产业扶持', value: 100, pct: 100, color: 'linear-gradient(90deg, #1f7fd0, #6fefff)' },
      { name: '医疗卫生', value: 85, pct: 85, color: 'linear-gradient(90deg, #1e9c7a, #5df0b6)' },
      { name: '教育投入', value: 70, pct: 70, color: 'linear-gradient(90deg, #7a9cc4, #d9efff)' },
      { name: '社区改造', value: 55, pct: 55, color: 'linear-gradient(90deg, #b47b2b, #ffd36a)' }
    ],
    consumeDonut: [
      { name: '日常消费', value: 38, pct: 38, color: '#ffbf5a' },
      { name: '教育文化', value: 24, pct: 24, color: '#2f8cff' },
      { name: '医疗保健', value: 22, pct: 22, color: '#3ce7a6' },
      { name: '住房支出', value: 16, pct: 16, color: '#5feaff' }
    ],
    power2022: [560, 980, 540, 1080, 600, 960, 480, 860, 1160, 600, 900, 540],
    power2023: [800, 1180, 680, 1240, 720, 1060, 580, 980, 1280, 700, 1020, 660],
    quarters: [
      { name: '一季度', a: 86, b: 114 }, { name: '二季度', a: 100, b: 128 },
      { name: '三季度', a: 80, b: 104 }, { name: '四季度', a: 68, b: 92 }
    ]
  },
  hainan: {
    weather: '晴 29℃',
    navLeft: ['经济概览', '自贸港建设', '旅游消费'],
    navRight: ['产业发展', '生态环保', '民生保障'],
    gdp: 7935,
    population: 1043,
    commodity: [
      { name: '农产品', value: 88 }, { name: '能源', value: 102 }, { name: '金属', value: 96 },
      { name: '化工', value: 118 }, { name: '木材', value: 92 }
    ],
    economyDonut: [
      { name: '旅游消费', value: 320, pct: 38.55, color: '#5feaff' },
      { name: '现代服务', value: 210, pct: 25.3, color: '#2f8cff' },
      { name: '热带农业', value: 160, pct: 19.28, color: '#ffbf5a' },
      { name: '高新产业', value: 140, pct: 16.87, color: '#9b8cff' }
    ],
    economySeries: [320, 560, 380, 680, 420, 600, 360, 720, 780, 460, 640, 520],
    districts: [
      { name: '美兰区', value: 4200 }, { name: '龙华区', value: 3900 }, { name: '吉阳区', value: 3600 },
      { name: '秀英区', value: 3200 }, { name: '海棠区', value: 2800 }
    ],
    funds: [
      { name: '旅游推广', value: 100, pct: 100, color: 'linear-gradient(90deg, #1f7fd0, #6fefff)' },
      { name: '医疗健康', value: 78, pct: 78, color: 'linear-gradient(90deg, #1e9c7a, #5df0b6)' },
      { name: '生态保护', value: 66, pct: 66, color: 'linear-gradient(90deg, #7a9cc4, #d9efff)' },
      { name: '社区改造', value: 50, pct: 50, color: 'linear-gradient(90deg, #b47b2b, #ffd36a)' }
    ],
    consumeDonut: [
      { name: '日常消费', value: 42, pct: 42, color: '#ffbf5a' },
      { name: '旅游休闲', value: 26, pct: 26, color: '#2f8cff' },
      { name: '医疗保健', value: 18, pct: 18, color: '#3ce7a6' },
      { name: '住房支出', value: 14, pct: 14, color: '#5feaff' }
    ],
    power2022: [380, 640, 420, 720, 460, 680, 400, 600, 760, 480, 620, 440],
    power2023: [520, 780, 540, 860, 560, 760, 480, 700, 880, 560, 720, 520],
    quarters: [
      { name: '一季度', a: 72, b: 96 }, { name: '二季度', a: 86, b: 110 },
      { name: '三季度', a: 74, b: 98 }, { name: '四季度', a: 66, b: 88 }
    ]
  },
  wuhan: {
    weather: '阴 22℃',
    navLeft: ['经济概览', '光谷创新', '长江经济带'],
    navRight: ['产业发展', '科教资源', '民生保障'],
    gdp: 21106,
    population: 1380,
    commodity: [
      { name: '农产品', value: 90 }, { name: '能源', value: 115 }, { name: '金属', value: 140 },
      { name: '化工', value: 126 }, { name: '木材', value: 106 }
    ],
    economyDonut: [
      { name: '光电子', value: 380, pct: 35.5, color: '#5feaff' },
      { name: '汽车制造', value: 260, pct: 24.3, color: '#2f8cff' },
      { name: '生物医药', value: 220, pct: 20.6, color: '#ffbf5a' },
      { name: '现代服务', value: 210, pct: 19.6, color: '#9b8cff' }
    ],
    economySeries: [560, 1020, 600, 1240, 680, 1080, 540, 1120, 1280, 720, 1040, 640],
    districts: [
      { name: '武昌区', value: 7200 }, { name: '江汉区', value: 6900 }, { name: '江岸区', value: 6200 },
      { name: '洪山区', value: 5800 }, { name: '汉阳区', value: 5200 }
    ],
    funds: [
      { name: '科技创新', value: 100, pct: 100, color: 'linear-gradient(90deg, #1f7fd0, #6fefff)' },
      { name: '医疗卫生', value: 82, pct: 82, color: 'linear-gradient(90deg, #1e9c7a, #5df0b6)' },
      { name: '人才引进', value: 72, pct: 72, color: 'linear-gradient(90deg, #7a9cc4, #d9efff)' },
      { name: '社区改造', value: 56, pct: 56, color: 'linear-gradient(90deg, #b47b2b, #ffd36a)' }
    ],
    consumeDonut: [
      { name: '日常消费', value: 36, pct: 36, color: '#ffbf5a' },
      { name: '教育文化', value: 28, pct: 28, color: '#2f8cff' },
      { name: '医疗保健', value: 21, pct: 21, color: '#3ce7a6' },
      { name: '住房支出', value: 15, pct: 15, color: '#5feaff' }
    ],
    power2022: [600, 1040, 560, 1160, 620, 980, 500, 900, 1200, 640, 920, 580],
    power2023: [840, 1240, 700, 1300, 760, 1100, 620, 1020, 1340, 720, 1060, 680],
    quarters: [
      { name: '一季度', a: 94, b: 126 }, { name: '二季度', a: 110, b: 138 },
      { name: '三季度', a: 88, b: 116 }, { name: '四季度', a: 76, b: 102 }
    ]
  }
}
const DEFAULT_SCREEN_DATA = REGION_SCREEN_DATA.guangdong

// 追加福建 / 海南 / 武汉地区地名用字拼音
Object.assign(REGION_PINYIN, {
  万: 'wan', 上: 'shang', 临: 'lin', 亚: 'ya', 亭: 'ting', 仓: 'cang', 仙: 'xian', 侯: 'hou',
  保: 'bao', 儋: 'dan', 元: 'yuan', 厢: 'xiang', 厦: 'xia', 口: 'kou', 古: 'gu', 同: 'tong',
  周: 'zhou', 夏: 'xia', 夷: 'yi', 寿: 'shou', 将: 'jiang', 尤: 'you', 屏: 'ping', 屯: 'tun',
  屿: 'yu', 岩: 'yan', 岸: 'an', 延: 'yan', 建: 'jian', 思: 'si', 指: 'zhi', 政: 'zheng',
  文: 'wen', 方: 'fang', 晋: 'jin', 杭: 'hang', 松: 'song', 柘: 'zhe', 楼: 'lou', 武: 'wu',
  永: 'yong', 汀: 'ting', 汉: 'han', 沧: 'cang', 泉: 'quan', 泰: 'tai', 泽: 'ze', 洛: 'luo',
  洪: 'hong', 流: 'liu', 浦: 'pu', 涵: 'han', 港: 'gang', 游: 'you', 漳: 'zhang', 潭: 'tan',
  狮: 'shi', 琼: 'qiong', 瓯: 'ou', 甸: 'dian', 石: 'shi', 硚: 'qiao', 福: 'fu', 美: 'mei',
  翔: 'xiang', 芗: 'xiang', 苗: 'miao', 荣: 'rong', 莆: 'pu', 蔡: 'cai', 诏: 'zhao', 迈: 'mai',
  邵: 'shao', 里: 'li', 长: 'chang', 闽: 'min', 陂: 'pi', 陵: 'ling', 集: 'ji', 霄: 'xiao',
  靖: 'jing', 马: 'ma', 鲤: 'li', 黎: 'li', 鼓: 'gu'
})

const REGION_TEXT_DEFAULTS = {
  show: true,
  showMain: true,
  showSub: true,
  auxText: '',
  text: '',
  subText: '',
  posX: 50,
  posY: 100,
  size: 46,
  subSize: 13,
  auxSize: 13,
  color: '#ffffff',
  subColor: '#ffffff',
  auxColor: '#ffffff',
  letterSpacing: 8,
  subLetterSpacing: 2.4,
  weight: 800,
  shadow: false,
  shadowColor: '#031a30',
  shadowBlur: 12
}

const ANGLE_PRESETS = [
  { key: 'default', label: '默认', pitch: 0.92, yaw: 0 },
  { key: 'top', label: '俯视', pitch: 1.32, yaw: 0 },
  { key: 'tilt', label: '斜视', pitch: 0.68, yaw: 0 },
  { key: 'low', label: '低视角', pitch: 0.48, yaw: 0 },
  { key: 'side', label: '侧视', pitch: 0.85, yaw: 0.55 }
]

const MAP_CACHE = {}
const loadJson = async (path) => {
  try {
    const r = await fetch(publicAsset(path));
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  }
};

export default {
  name: 'MapScreen',
  props: {
    /** 地图下方正中区域文字配置：{ show, auxText, text, subText, size, subSize, auxSize, color, subColor, auxColor, letterSpacing } */
    regionText: { type: Object, default: () => ({}) },
    /** 地图角度配置：{ preset?: 'default'|'top'|'tilt'|'low'|'side', pitch?, yaw? } */
    angleConfig: { type: Object, default: () => ({}) }
  },
  components: { RegionMap3D, 'region-map-3d': RegionMap3D, MapFeaturePanel },
  data() {
    return {
      apiOpen: false,
      regionTextDefaults: { ...REGION_TEXT_DEFAULTS },
      regionTextState: { ...REGION_TEXT_DEFAULTS, subText: null },
      regionTextPositions: [
        { key: 'bottom', label: '下居中', x: 50, y: 90 }, { key: 'top', label: '上居中', x: 50, y: 12 },
        { key: 'center', label: '居中', x: 50, y: 55 }, { key: 'bl', label: '左下', x: 18, y: 88 },
        { key: 'br', label: '右下', x: 82, y: 88 }, { key: 'tl', label: '左上', x: 18, y: 12 },
        { key: 'tr', label: '右上', x: 82, y: 12 }
      ],
      configOpen: false,
      staticBgSize: 1.8,
      dynamicBgSize: 1.15,
      compassSize: 0.9,
      pillarStyle: 'beam',
      pillarLabelStyle: 'tech',
      pillarLabelColor: '',
      pillarLabelLight: '',
      pillarSize: 0.92,
      pillarSizeExtra: 0,
      textSize: 1,
      showRegionLabels: true,
      regionLabelStyle: 'plain',
      mapTextColor: '#ffffff',
      mapTextStrokeColor: '',
      labelStyles: [
        { key: 'plain', label: '纯文字' }, { key: 'pill', label: '胶囊' }, { key: 'tech', label: '科技框' }
      ],
      markerStyle: 'dot',
      markerSize: 0.92,
      rippleStyle: 'wave',
      rippleSize: 1.35,
      flyLineStyle: 'comet',
      flyLineSize: 1.05,
      compassStyle: 'hud',
      ringTextures: {
        border1: publicAsset('map3d/rings/rotation-border-1.png'),
        border2: publicAsset('map3d/rings/rotation-border-2.png')
      },
      staticBgStyle: 'dotGrid',
      bgStyle: 'hex',
      edgeGlowStyle: 'flow',
      edgeGlowSize: 1,
      showPillars: true,
      showMarkers: false,
      showRipples: false,
      showLegend: false,
      showFlyLines: true,
      showRegionColors: true,
      showPillarLabels: true,
      showMarkerLabels: false,
      showRippleLabels: false,
      showTooltip: true,
      liftOnHover: true,
      hoverFocus: true,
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
      markerLabelStyle: 'plain',
      rippleLabelStyle: 'plain',
      themeName: 'techBlue',
      customPalette: { ...SCREEN_PALETTES.techBlue },
      themeAlpha: 1,
      customRegionScale: null,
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
      texMode: 'off',
      themes: SCREEN_THEMES,
      textures: SCREEN_TEXTURES,
      markerStyles: [
        { key: 'dot', label: '光点' }, { key: 'pin', label: '图钉' }, { key: 'image', label: '图片标记' }
      ],
      rippleStyles: [
        { key: 'wave', label: '波纹' }, { key: 'radar', label: '雷达' }
      ],
      pillarStyles: [
        { key: 'beam', label: '光束' }, { key: 'stardust', label: '星尘光柱' }, { key: 'cone', label: '光锥' }
      ],
      pillarLabelStyles: [
        { key: 'pill', label: '胶囊' }, { key: 'tech', label: '科技框' }, { key: 'pointer', label: '气泡' }
      ],
      flyStyles: [
        { key: 'comet', label: '流星' }, { key: 'dash', label: '虚线' }, { key: 'pulse', label: '光点' },
        { key: 'plane', label: '飞机' }, { key: 'double', label: '双向' }
      ],
      compassStyles: [
        { key: 'hud', label: '科技罗盘' }, { key: 'rotate', label: '旋转光环' }, { key: 'none', label: '无' }
      ],
      edgeStyles: [
        { key: 'flow', label: '流光' }, { key: 'breath', label: '呼吸' }, { key: 'dash', label: '虚线' }, { key: 'none', label: '无' }
      ],
      staticBgStyles: [
        { key: 'grid', label: '网格' }, { key: 'dotGrid', label: '点阵网格' }, { key: 'none', label: '无' }
      ],
      bgStyles: [
        { key: 'hex', label: '蜂窝' }, { key: 'dots', label: '星点' }, { key: 'pulse', label: '脉冲' }, { key: 'rings', label: '波纹' }, { key: 'none', label: '无' }
      ],
      anglePresets: ANGLE_PRESETS,
      anglePanelOpen: false,
      anglePreset: (this.angleConfig && this.angleConfig.preset) || 'tilt',
      anglePitch: (() => {
        const cfg = this.angleConfig || {};
        const key = cfg.preset || 'tilt';
        const p = ANGLE_PRESETS.find((x) => x.key === key) || ANGLE_PRESETS.find((x) => x.key === 'tilt') || ANGLE_PRESETS[0];
        return cfg.pitch != null && Number.isFinite(Number(cfg.pitch)) ? Math.max(0.22, Math.min(1.42, Number(cfg.pitch))) : p.pitch;
      })(),
      angleYaw: (() => {
        const cfg = this.angleConfig || {};
        const key = cfg.preset || 'tilt';
        const p = ANGLE_PRESETS.find((x) => x.key === key) || ANGLE_PRESETS.find((x) => x.key === 'tilt') || ANGLE_PRESETS[0];
        return cfg.yaw != null && Number.isFinite(Number(cfg.yaw)) ? Number(cfg.yaw) : p.yaw;
      })(),
      bottomTabs: ['广东', '福建', '海南', '武汉'],
      currentRegionKey: 'guangdong',
      loadedRegionData: [],
      activeLeft: 0,
      activeRight: 0,
      activeBottom: 0,
      navPulse: false,
      /** 大屏入场总时长（秒），首次加载与切换地图分别控制；currentEnterSeconds 为当前生效值 */
      enterFirstSeconds: 8,
      enterSwitchSeconds: 3,
      currentEnterSeconds: 8,
      enterSecondsOptions: [0.5, 0.8, 1, 1.2, 1.5, 2, 3, 5, 8],
      clockText: '2024-07-15 16:38:13',
      clockBase: null,
      clockTimer: null,
      pulseTimer: null,
      path: [{ adcode: '440000', name: '广东省' }],
      monthLabels: ['2023/04', '2023/06', '2023/08', '2023/10', '2023/12', '2024/02']
    };
  },
  computed: {
    /** 当前地图区域对应的大屏数据（顶部文案 / KPI / 左右面板） */
    screenData() {
      return REGION_SCREEN_DATA[this.currentRegionKey] || DEFAULT_SCREEN_DATA;
    },
    screenTitle() {
      return `${this.currentRegion.name}数据可视化平台`;
    },
    leftNav() { return this.screenData.navLeft; },
    rightNav() { return this.screenData.navRight; },
    commodityBarsRaw() { return this.screenData.commodity; },
    economyDonutRaw() { return this.screenData.economyDonut; },
    economyCenter() {
      const first = this.screenData.economyDonut[0] || { pct: 0, name: '' };
      return { pct: first.pct, label: first.name };
    },
    economySeries() { return this.screenData.economySeries; },
    districtRaw() { return this.screenData.districts; },
    funds() { return this.screenData.funds; },
    consumeDonutRaw() { return this.screenData.consumeDonut; },
    power2022() { return this.screenData.power2022; },
    power2023() { return this.screenData.power2023; },
    quarterRaw() { return this.screenData.quarters; },
    commodityBars() {
      const max = 150
      const x0 = 62, dx = 51, bottom = 115, top = 26
      return this.commodityBarsRaw.map((d, i) => {
        const h = (d.value / max) * (bottom - top)
        return { ...d, x: x0 + i * dx, y: bottom - h }
      })
    },
    economyDonut() {
      return this.donutSegments(this.economyDonutRaw, 44)
    },
    economyLegend() {
      return this.economyDonutRaw
    },
    consumeDonut() {
      return this.donutSegments(this.consumeDonutRaw, 44)
    },
    consumeLegend() {
      return this.consumeDonutRaw
    },
    economyLine() {
      const pts = this.economySeries.map((v, i) => [46 + i * (246 / 11), 124 - (v / 1500) * 98])
      return this.smoothPath(pts)
    },
    districtBars() {
      const x0 = 78, dx = 47, bottom = 108
      return this.districtRaw.map((d, i) => {
        const y = bottom - (d.value / 8000) * 82
        return { ...d, x: x0 + i * dx, y: Math.max(26, y) }
      })
    },
    power2022Line() {
      const pts = this.power2022.map((v, i) => [52 + i * (240 / 11), 124 - (v / 1500) * 98])
      return this.smoothPath(pts)
    },
    power2023Line() {
      const pts = this.power2023.map((v, i) => [52 + i * (240 / 11), 124 - (v / 1500) * 98])
      return this.smoothPath(pts)
    },
    quarterBars() {
      const max = 150
      const x0 = 79, dx = 56, bottom = 115, top = 26
      return this.quarterRaw.map((q, i) => {
        const y1 = bottom - (q.a / max) * (bottom - top)
        const y2 = bottom - (q.b / max) * (bottom - top)
        return { ...q, x: x0 + i * dx, y1, y2 }
      })
    },
    basePalette() {
      if (this.themeName === 'custom') return { ...this.customPalette }
      return SCREEN_PALETTES[this.themeName] || SCREEN_PALETTES.techBlue
    },
    palette() {
      return applyPaletteAlpha(this.basePalette, this.themeAlpha)
    },
    regionColorScale() {
      const base = this.customRegionScale || SCREEN_REGION_SCALES[this.themeName] || SCREEN_REGION_SCALES.techBlue
      return applyColorsAlpha(base, this.themeAlpha)
    },
    regionScaleDefault() {
      return SCREEN_REGION_SCALES[this.themeName] || SCREEN_REGION_SCALES.techBlue
    },
    activeRegionData() {
      return this.showRegionColors ? this.regionData : []
    },
    mapTexture() {
      const t = SCREEN_TEXTURES.find((x) => x.key === this.texMode)
      if (!t) return null
      return { url: publicAsset(t.file), opacity: t.opacity, bounds: t.bounds, blend: t.blend }
    },
    regionData() {
      if (this.loadedRegionData && this.loadedRegionData.length) {
        const overrides = REGION_VALUES.reduce((m, [n, v]) => { m[n] = v; return m }, {})
        return this.loadedRegionData.map((item) => ({
          ...item,
          value: overrides[item.name] != null ? overrides[item.name] : item.value,
          label: '人口', unit: '万人'
        }))
      }
      return REGION_VALUES.map(([name, value]) => ({ name, value, label: '人口', unit: '万人' }))
    },
    drillableLevels() {
      // 武汉为区县级地图，没有下一级数据，不显示下钻提示；广东 / 福建 / 海南仅城市级可下钻
      return this.currentRegionKey === 'wuhan' ? [] : ['city']
    },
    panelState() {
      const obj = {};
      const map = {
        regionText: 'regionTextState',
        staticBackgroundStyle: 'staticBgStyle',
        backgroundStyle: 'bgStyle',
        textColor: 'mapTextColor',
        textStrokeColor: 'mapTextStrokeColor',
        theme: 'themeName',
        decorSize: 'compassSize',
        viewPreset: 'anglePreset',
        viewPitch: 'anglePitch',
        viewYaw: 'angleYaw',
      };
      const parent = this;
      const keys = ['backgroundStyle','compassStyle','customPalette','decorSize','dynamicBgSize','edgeGlowSize','edgeGlowStyle','flyLineSize','flyLineStyle','hoverFocus','liftOnHover','markerLabelStyle','markerSize','markerStyle','pillarLabelColor','pillarLabelLight','pillarLabelStyle','pillarSize','pillarStyle','regionColorScale','regionLabelStyle','rippleLabelStyle','rippleSize','rippleStyle','showFlyLines','showLegend','showMarkerLabels','showMarkers','showPillarLabels','showPillars','showRegionColors','showRegionLabels','showRippleLabels','showRipples','showTooltip','staticBackgroundStyle','staticBgSize','texMode','textColor','textSize','textStrokeColor','theme','themeAlpha','toolbarFollowTheme','mapGradient','mapGradientColors','innerWall','baseColor','showBase','baseOpacity','mapRevealInstant','mapOnlyInstant','regionBorderColor','liftBorderColor','outerBorderWidth','outerBorderColor','viewPitch','viewPreset','viewYaw','regionText','sceneRain','sceneSnow','sceneWind','sceneSun','sceneCloud','sceneTech','sceneParticles'];
      keys.forEach((k) => {
        const target = map[k] || k;
        Object.defineProperty(obj, k, {
          enumerable: true,
          get: () => (k === 'regionColorScale' ? parent.customRegionScale : parent[target]),
          set: (v) => { if (k === 'regionColorScale') parent.customRegionScale = v; else parent[target] = v; }
        });
      });
      return obj;
    },
    currentRegion() {
      return REGION_MAPS.find((r) => r.key === this.currentRegionKey) || REGION_MAPS[0]
    },
    flyLines() {
      const r = this.currentRegion
      return (r.flows || []).map((f) => ({
        from: r.coords[f.from], to: r.coords[f.to],
        color: f.color || '#5feaff', height: f.height || 12, speed: f.speed || 0.28,
        tail: f.tail || 0.25, phase: f.phase || 0
      })).filter((l) => l.from && l.to)
    },
    cityPoints() {
      const col = '#5feaff'
      const r = this.currentRegion
      return r.callouts.map((c) => {
        const [lng, lat] = r.coords[c.key] || [0, 0]
        return {
          name: c.name, short: c.name, label: `${c.value} 万人 ${c.name}`, group: 'city', color: col, colorLight: '#dffcff',
          value: [lng, lat, Math.min(100, c.value)], tipLines: [`${c.value} 万人`]
        }
      })
    },
    screenMarkers() {
      // 扩散点已移除，仅保留城市光柱与轨迹飞线
      return []
    },
    regionTextCfg() {
      const cur = (this.path && this.path[this.path.length - 1]) || { name: '广东省' }
      const name = cur.name || '广东省'
      const custom = { ...(this.regionText || {}), ...(this.regionTextState || {}) }
      const merged = { ...this.regionTextDefaults, ...custom }
      return {
        ...merged,
        text: custom.text || name,
        subText: custom.subText != null ? custom.subText : regionEnglishName(name).toUpperCase(),
        auxText: custom.auxText != null ? custom.auxText : merged.auxText
      }
    },
    regionTextStyle() {
      const c = this.regionTextCfg
      const gap = 24
      const px = Number(c.posX ?? 50), py = Number(c.posY ?? 100)
      let ax, tx, align, ta
      if (px <= 20) { ax = `${gap}px`; tx = '0%'; align = 'flex-start'; ta = 'left' }
      else if (px >= 80) { ax = `calc(100% - ${gap}px)`; tx = '-100%'; align = 'flex-end'; ta = 'right' }
      else { ax = `${px}%`; tx = '-50%'; align = 'center'; ta = 'center' }
      let ay, ty
      if (py <= 20) { ay = `${gap}px`; ty = '0%' }
      else if (py >= 80) { ay = `calc(100% - ${gap}px)`; ty = '-100%' }
      else { ay = `${py}%`; ty = '-50%' }
      return {
        '--rt-x': ax,
        '--rt-y': ay,
        '--rt-tx': tx,
        '--rt-ty': ty,
        '--rt-align': align,
        '--rt-text-align': ta,
        '--rt-size': `${Number(c.size) || 46}px`,
        '--rt-sub-size': `${Number(c.subSize) || 13}px`,
        '--rt-aux-size': `${Number(c.auxSize) || 13}px`,
        '--rt-ls': `${Number(c.letterSpacing ?? 8)}px`,
        '--rt-sub-ls': `${Number(c.subLetterSpacing ?? 2.4)}px`,
        '--rt-weight': `${Number(c.weight) || 800}`,
        '--rt-color': c.color || '#ffffff',
        '--rt-sub-color': c.subColor || this.palette.c7,
        '--rt-aux-color': c.auxColor || '#ffffff',
        '--rt-shadow-color': c.shadowColor || '#031a30',
        '--rt-shadow-blur': `${Number(c.shadowBlur ?? 12)}px`
      }
    },
    currentAngleLabel() {
      const p = ANGLE_PRESETS.find((x) => x.key === this.anglePreset)
      return p ? p.label : '自定义'
    },
  },
  methods: {
    smoothPath(pts) {
      if (!pts.length) return ''
      let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i]
        const p1 = pts[i]
        const p2 = pts[i + 1]
        const p3 = pts[i + 2] || p2
        const c1x = p1[0] + (p2[0] - p0[0]) / 6
        const c1y = p1[1] + (p2[1] - p0[1]) / 6
        const c2x = p2[0] - (p3[0] - p1[0]) / 6
        const c2y = p2[1] - (p3[1] - p1[1]) / 6
        d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
      }
      return d
    },
    donutSegments(list, r) {
      const C = 2 * Math.PI * r
      let acc = 0
      return list.map((it) => {
        const len = Math.max(0, (C * it.pct) / 100 - 2)
        const seg = { name: it.name, color: it.color, dash: `${len.toFixed(2)} ${C.toFixed(2)}`, off: (-acc).toFixed(2) }
        acc += (C * it.pct) / 100
        return seg
      })
    },
    async loadMapData(adcode) {
      const code = String(adcode || '')
      if (!code) return Promise.resolve(null)
      const rootRegion = REGION_MAPS.find((r) => String(r.adcode) === code)
      const cacheKey = (rootRegion ? 'root-' : 'sub-') + code
      if (!MAP_CACHE[cacheKey]) {
        MAP_CACHE[cacheKey] = (async () => {
          if (rootRegion) {
            const [geo, outline] = await Promise.all([
              loadJson(rootRegion.rootFile),
              loadJson(rootRegion.outlineFile)
            ])
            return geo ? { geo, outline: outline || geo } : null
          }
          const [prov, city, county, outline] = await Promise.all([
            loadJson(`map3d/provinces/${code}.json`),
            loadJson(`map3d/cities/${code}.json`),
            loadJson(`map3d/counties/${code}.json`),
            loadJson(`map3d/outline/${code}.json`)
          ])
          if (prov) return { geo: prov, outline: outline || prov }
          if (city) return { geo: city, outline: outline || city }
          if (county) return { geo: county, outline: outline || county }
          return null
        })()
      }
      const data = await MAP_CACHE[cacheKey]
      if (data && data.geo && data.geo.features && data.geo.features.length) {
        // 依据当前地图要素生成各板块着色数据（广东使用预设数值，其它地图按名称生成）
        const hashVal = (text) => {
          let h = 0
          for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0
          return 42 + (h % 52)
        }
        this.loadedRegionData = data.geo.features
          .filter((f) => f && f.properties && f.properties.name)
          .map((f) => ({
            adcode: f.properties.adcode != null ? String(f.properties.adcode) : '',
            name: f.properties.name,
            value: hashVal(f.properties.name)
          }))
      }
      return data
    },
    switchRegion(key) {
      const idx = REGION_MAPS.findIndex((r) => r.key === key)
      if (idx < 0) return
      this.activeBottom = idx
      if (this.currentRegionKey === key && this.path.length === 1) {
        this.triggerPulse()
        return
      }
      this.currentRegionKey = REGION_MAPS[idx].key
      // 不清空 loadedRegionData：新地图数据到达前保留旧地图配色，避免切换瞬间旧地图褪色闪一下
      this.path = [{ adcode: REGION_MAPS[idx].adcode, name: REGION_MAPS[idx].name }]
      // 切换地图后区域文字恢复为新区域名 + 自动英文（保留其它样式配置）
      this.regionTextState = { ...this.regionTextState, text: '', subText: null }
      // 切换地图时整套大屏模块（左右面板 / 导航栏 / KPI / 底部标签 / 区域文字）随地图一起快速入场
      this.replaySwitchEntrance()
    },
    onPathUpdate(next) {
      if (Array.isArray(next) && next.length) {
        this.path = next
        this.replaySwitchEntrance()
      }
    },
    goBack() {
      if (!Array.isArray(this.path) || this.path.length <= 1) return
      this.path = this.path.slice(0, -1)
      this.replaySwitchEntrance()
    },
    applyAngle() {
      const ref = this.$refs.mapRef
      if (ref && ref.setViewAngle) ref.setViewAngle({ pitch: this.anglePitch, yaw: this.angleYaw })
    },
    applyAnglePreset(key) {
      const p = ANGLE_PRESETS.find((x) => x.key === key)
      if (!p) return
      this.anglePreset = key
      this.anglePitch = p.pitch
      this.angleYaw = p.yaw
      this.applyAngle()
    },
    onAngleInput(type, val) {
      const n = Number(val)
      if (!Number.isFinite(n)) return
      if (type === 'pitch') this.anglePitch = Math.max(0.22, Math.min(1.42, n))
      else this.angleYaw = Math.max(-1.57, Math.min(1.57, n))
      this.anglePreset = 'custom'
      this.applyAngle()
    },
    /** 重播大屏各模块（左右面板 / 导航栏 / KPI / 底部标签 / 区域文字等）的分层入场动画（约 1.2s 完成） */
    replayEntrance() {
      this.$nextTick(() => {
        const root = this.$el
        if (!root || !root.querySelectorAll) return
        const els = root.querySelectorAll('.ms-header, .ms-kpis, .ms-map-stage, .ms-panel, .ms-bottom-tabs, .ms-wing-title, .ms-nav-btn, .ms-head-left, .ms-head-right, .ms-weather, .ms-date, .ms-chart, .ms-bar-grow, .ms-stem-grow, .ms-line-draw, .ms-donut-in, .ms-fund-bar em, .ms-region-text')
        els.forEach((el) => {
          el.style.animation = 'none'
          void el.offsetWidth
          el.style.animation = ''
        })
      })
    },
    /** 切换地图（下钻 / 返回 / 切换区域）入场：使用「切换」时长 */
    replaySwitchEntrance() {
      this.currentEnterSeconds = this.enterSwitchSeconds
      this.replayEntrance()
    },
    refreshScreen() {
      this.currentEnterSeconds = this.enterFirstSeconds
      this.replayEntrance()
      if (this.$refs.mapRef && this.$refs.mapRef.refresh) this.$refs.mapRef.refresh()
      else this.applyAngle()
    },
    onEnterSecondsChange(kind, e) {
      const v = Number(e.target.value)
      if (!Number.isFinite(v) || v <= 0) return
      if (kind === 'first') this.enterFirstSeconds = v
      else this.enterSwitchSeconds = v
      this.currentEnterSeconds = v
      // 立即按新时长重播一遍当前模式的入场动画，方便预览
      this.replayEntrance()
    },
    toggleAuxText() {
      const cur = this.regionTextCfg.auxText
      this.setRegionText('auxText', cur ? '' : '所在区域')
    },
    setRegionTextPos(x, y) {
      this.regionTextState = { ...this.regionTextState, posX: x, posY: y }
    },
    setRegionText(key, val) {
      this.regionTextState = { ...this.regionTextState, [key]: val }
    },
    openApi() {
      this.apiOpen = true;
    },
    selectNav(side, idx) {
      if (side === 'left') this.activeLeft = idx;
      else this.activeRight = idx;
      this.triggerPulse();
    },
    selectBottom(idx) {
      this.activeBottom = idx;
      if (REGION_MAPS[idx]) this.switchRegion(REGION_MAPS[idx].key);
      else this.triggerPulse();
    },
    shiftBottom(delta) {
      const n = this.bottomTabs.length;
      const next = (this.activeBottom + delta + n) % n;
      this.selectBottom(next);
    },
    triggerPulse() {
      this.navPulse = false;
      if (this.pulseTimer) clearTimeout(this.pulseTimer);
      this.$nextTick(() => {
        this.navPulse = true;
        this.pulseTimer = setTimeout(() => { this.navPulse = false; this.pulseTimer = null; }, 620);
      });
    },
    pad2(n) {
      return String(n).padStart(2, '0');
    },
    updateClock() {
      const base = this.clockBase != null ? this.clockBase : Date.now();
      const d = new Date(base);
      this.clockText = `${d.getFullYear()}-${this.pad2(d.getMonth() + 1)}-${this.pad2(d.getDate())} ${this.pad2(d.getHours())}:${this.pad2(d.getMinutes())}:${this.pad2(d.getSeconds())}`;
    }
  },
  mounted() {
    // 时钟从参考图时间开始走动
    const start = new Date(2024, 6, 15, 16, 38, 13).getTime();
    this.clockBase = start;
    this.updateClock();
    const baseTime = Date.now();
    this.clockTimer = setInterval(() => {
      this.clockBase = start + (Date.now() - baseTime);
      this.updateClock();
    }, 1000);
  },
  beforeDestroy() {
    if (this.clockTimer) clearInterval(this.clockTimer);
    if (this.pulseTimer) clearTimeout(this.pulseTimer);
  },
  beforeUnmount() {
    if (this.clockTimer) clearInterval(this.clockTimer);
    if (this.pulseTimer) clearTimeout(this.pulseTimer);
  }
};
</script>

<style>
/* 数据大屏示例（唯一 .ms- 前缀，非 scoped 以便覆盖地图组件内部容器背景） */
.ms-screen {
  position: relative;
  height: 100%;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: #d6f1ff;
  font-family: 'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', sans-serif;
  background:
    radial-gradient(900px 520px at 50% 58%, rgba(20, 108, 168, .42) 0%, rgba(8, 43, 80, .18) 45%, transparent 72%),
    radial-gradient(700px 400px at 12% 10%, rgba(20, 96, 170, .22), transparent 70%),
    radial-gradient(700px 400px at 88% 12%, rgba(20, 96, 170, .2), transparent 70%),
    linear-gradient(180deg, #05192f 0%, #041427 42%, #031021 100%);
}
.ms-bg-grid {
  position: absolute; inset: 0; pointer-events: none;
  background-image:
    radial-gradient(rgba(80, 170, 235, .22) 1px, transparent 1.2px),
    linear-gradient(rgba(38, 112, 172, .08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(38, 112, 172, .08) 1px, transparent 1px);
  background-size: 26px 26px, 130px 130px, 130px 130px;
  mask-image: linear-gradient(180deg, rgba(0,0,0,.8), rgba(0,0,0,.35) 55%, rgba(0,0,0,.75));
}
/* 顶部栏 */
.ms-header {
  position: relative; z-index: 3; flex: none; height: 62px;
  display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
  padding: 0 26px; gap: 12px;
  background: linear-gradient(180deg, rgba(7, 40, 74, .94) 0%, rgba(5, 28, 54, .55) 68%, rgba(4, 22, 44, 0) 100%);
}
.ms-header::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: 10px; height: 1px;
  background: linear-gradient(90deg, transparent, rgba(74, 188, 255, .5) 18%, rgba(127, 236, 255, .85) 50%, rgba(74, 188, 255, .5) 82%, transparent);
  box-shadow: 0 0 12px rgba(74, 200, 255, .45);
}
.ms-head-left, .ms-head-right { display: flex; align-items: center; gap: 18px; min-width: 0; }
.ms-head-right { justify-content: flex-end; }
.ms-weather { font-size: 12px; color: #bfe6ff; letter-spacing: 1px; white-space: nowrap; }
.ms-nav { display: flex; align-items: center; gap: 8px; }
.ms-nav-btn {
  height: 26px; padding: 0 16px; border-radius: 999px;
  border: 1px solid rgba(78, 174, 255, .48);
  background: linear-gradient(180deg, rgba(17, 71, 122, .55), rgba(8, 40, 76, .5));
  color: #a9d9f6; font: inherit; font-size: 11.5px; letter-spacing: 1px; cursor: pointer;
  box-shadow: inset 0 0 10px rgba(52, 166, 255, .15);
  transition: all .15s;
}
.ms-nav-btn:hover { color: #e9fbff; border-color: rgba(110, 226, 255, .8); }
.ms-nav-btn.on {
  color: #f2fdff; border-color: rgba(120, 236, 255, .9);
  background: linear-gradient(180deg, rgba(38, 160, 224, .72), rgba(15, 94, 154, .72));
  box-shadow: 0 0 14px rgba(66, 196, 255, .45), inset 0 0 10px rgba(150, 240, 255, .3);
}
.ms-date { font-size: 12px; color: #d6efff; letter-spacing: 1px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ms-head-center { position: relative; display: flex; align-items: center; justify-content: center; min-width: 360px; }
.ms-title {
  margin: 0; font-size: 27px; font-weight: 800; letter-spacing: 5px; white-space: nowrap;
  color: #f0fdff;
  text-shadow: 0 0 10px rgba(86, 214, 255, .95), 0 0 26px rgba(43, 154, 255, .7), 0 2px 0 rgba(10, 48, 88, .8);
}
.ms-title-wing {
  position: absolute; top: 55%; width: 130px; height: 14px;
  border-top: 1px solid rgba(95, 210, 255, .65);
  box-shadow: 0 -2px 10px rgba(63, 188, 255, .35);
}
.ms-title-wing.left { right: calc(50% + 220px); transform: skewX(-32deg); border-left: 1px solid rgba(120, 230, 255, .75); }
.ms-title-wing.right { left: calc(50% + 220px); transform: skewX(32deg); border-right: 1px solid rgba(120, 230, 255, .75); }

/* 主区域 */
.ms-main {
  position: relative; z-index: 2; flex: 1; min-height: 0;
  display: grid; grid-template-columns: 310px minmax(0, 1fr) 310px;
  gap: 14px; padding: 4px 18px 10px;
}
.ms-col { display: flex; flex-direction: column; gap: 12px; min-height: 0; }

/* 面板 */
.ms-panel {
  position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column;
  padding: 9px 12px 8px;
  background: linear-gradient(180deg, rgba(9, 42, 76, .74) 0%, rgba(5, 25, 50, .72) 100%);
  border: 1px solid rgba(47, 150, 226, .34);
  box-shadow: inset 0 0 24px rgba(24, 124, 200, .14), 0 4px 18px rgba(0, 10, 28, .35);
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%);
}
.ms-panel::before, .ms-panel::after {
  content: ''; position: absolute; width: 16px; height: 16px; pointer-events: none;
}
.ms-panel::before { left: -1px; top: -1px; border-left: 2px solid #62e6ff; border-top: 2px solid #62e6ff; }
.ms-panel::after { right: 0; bottom: 0; border-right: 2px solid rgba(98, 230, 255, .75); border-bottom: 2px solid rgba(98, 230, 255, .75); }
.ms-panel-title {
  position: relative; flex: none; margin: 0 0 5px; padding: 0 0 5px 2px;
  font-size: 13.5px; font-weight: 700; letter-spacing: 1px; color: #e2f7ff;
  border-bottom: 1px solid rgba(74, 190, 255, .25);
}
.ms-panel-title::after {
  content: ''; position: absolute; left: 0; bottom: -1px; width: 58px; height: 2px;
  background: linear-gradient(90deg, #8ff4ff, rgba(60, 190, 255, 0));
  box-shadow: 0 0 8px rgba(100, 232, 255, .55);
}
.ms-chart { width: 100%; flex: 1; min-height: 0; display: block; overflow: visible; }
.ms-svg-axis { fill: #7fb6d4; font-size: 8px; }
.ms-svg-cat { fill: #aee2fb; font-size: 9px; }
.ms-svg-cat.strong { font-size: 11px; font-weight: 700; fill: #dff8ff; }
.ms-svg-val { fill: #ecfdff; font-size: 9px; font-weight: 700; }
.ms-svg-big { fill: #f0feff; font-size: 16px; font-weight: 800; }
.ms-svg-pct { fill: #70eeff; font-size: 10px; }
.ms-svg-unit { fill: #7fb6d4; font-size: 8px; }

/* 专项资金用途 */
.ms-fund-list { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: space-around; gap: 6px; padding: 2px 2px 2px; }
.ms-fund-head { display: flex; align-items: baseline; justify-content: space-between; font-size: 11px; color: #bfe8ff; margin-bottom: 3px; }
.ms-fund-head b { font-size: 13px; font-weight: 800; color: #6fefff; font-variant-numeric: tabular-nums; }
.ms-fund-head b i { font-style: normal; font-size: 9.5px; font-weight: 500; color: #8cc3e0; margin-left: 3px; }
.ms-fund-bar {
  height: 4px; border-radius: 999px; background: rgba(100, 160, 210, .16);
  box-shadow: inset 0 0 4px rgba(0, 0, 0, .45); overflow: hidden;
}
.ms-fund-bar em { display: block; height: 100%; border-radius: 999px; box-shadow: 0 0 8px rgba(95, 230, 255, .55); }

/* 中间区域 */
.ms-center { min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.ms-kpis { flex: none; display: flex; align-items: center; justify-content: center; gap: 54px; padding: 2px 0 0; height: 54px; }
.ms-kpi { display: flex; align-items: center; gap: 10px; }
.ms-kpi-ico { width: 38px; height: 38px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; background: rgba(18, 76, 126, .35); box-shadow: inset 0 0 12px rgba(64, 190, 255, .25); }
.ms-kpi-label { display: flex; flex-direction: column; line-height: 1.25; }
.ms-kpi-label b { font-size: 12px; color: #e6f9ff; font-weight: 700; white-space: nowrap; }
.ms-kpi-label span { font-size: 7.5px; color: #78b5d8; letter-spacing: .3px; white-space: nowrap; }
.ms-kpi-num { font-size: 27px; font-weight: 800; color: #eafcff; letter-spacing: 1px; text-shadow: 0 0 12px rgba(74, 206, 255, .55); font-variant-numeric: tabular-nums; white-space: nowrap; }
.ms-kpi-num em { font-style: normal; font-size: 11px; font-weight: 500; color: #8ecae9; margin-left: 5px; letter-spacing: 0; }

.ms-map-stage { position: relative; flex: 1; min-height: 0; }
.ms-map-stage .ms-map { position: absolute; inset: 0; width: 100%; height: 100%; }
/* 地图组件深色大屏适配：去掉默认浅色背景 */
.ms-map-stage .c3-root {
  background: transparent !important;
  border-radius: 0 !important;
}
.ms-map-stage .c3-canvas { cursor: grab; }
.ms-map-deco { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }

.ms-monitor {
  position: absolute; left: 33%; top: 21%; z-index: 3; pointer-events: none;
  min-width: 148px; padding: 8px 11px 9px; border-radius: 4px;
  background: rgba(6, 33, 60, .92);
  border: 1px solid rgba(82, 190, 255, .42);
  box-shadow: 0 8px 22px rgba(0, 8, 24, .55), inset 0 0 12px rgba(40, 150, 230, .2);
}
.ms-monitor-row { display: flex; justify-content: space-between; gap: 14px; font-size: 10.5px; line-height: 1.75; color: #8fc5e2; white-space: nowrap; }
.ms-monitor-row b { font-weight: 700; color: #e3f8ff; }
.ms-monitor-row b small { font-size: 8.5px; font-weight: 500; color: #8fc5e2; margin-left: 2px; }
.ms-monitor-tail {
  position: absolute; left: 18px; bottom: -7px; width: 12px; height: 12px;
  background: rgba(6, 33, 60, .94); border-right: 1px solid rgba(82, 190, 255, .42); border-bottom: 1px solid rgba(82, 190, 255, .42);
  transform: rotate(45deg);
}

.ms-province {
  position: absolute; left: 50%; top: 57%; transform: translateX(-50%); z-index: 4;
  display: flex; flex-direction: column; align-items: center; pointer-events: none;
  text-shadow: 0 2px 14px rgba(4, 20, 42, .95), 0 0 18px rgba(65, 190, 255, .45);
}
.ms-province b { font-size: 25px; font-weight: 800; letter-spacing: 6px; color: #f2fdff; text-indent: 6px; }
.ms-province span { margin-top: 2px; font-size: 9px; letter-spacing: 1.8px; color: #9fd8f2; }

.ms-bottom-tabs {
  flex: none; display: flex; align-items: center; justify-content: center; gap: 9px; height: 38px;
}
.ms-tab {
  height: 25px; padding: 0 18px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(81, 175, 255, .45);
  background: linear-gradient(180deg, rgba(19, 74, 124, .55), rgba(8, 40, 74, .55));
  color: #b6dff7; font: inherit; font-size: 11px; letter-spacing: 1px;
}
.ms-tab.on {
  color: #041a30; font-weight: 800; border-color: #8ff4ff;
  background: linear-gradient(180deg, #a7f3ff, #4bc6f2);
  box-shadow: 0 0 14px rgba(90, 225, 255, .55);
}
.ms-tab:hover { color: #f0fdff; }
.ms-tab-arrow {
  width: 22px; height: 22px; border-radius: 50%; cursor: pointer;
  border: 1px solid rgba(100, 190, 255, .4); background: rgba(8, 36, 66, .65);
  color: #9fe8ff; font: inherit; font-size: 14px; line-height: 1;
}

/* 弹窗 */
.ms-modal-mask {
  position: fixed; inset: 0; z-index: 4500; display: flex; align-items: center; justify-content: center;
  padding: 24px; background: rgba(2, 12, 24, .6); backdrop-filter: blur(2px);
}
.ms-modal {
  width: min(620px, 100%); max-height: 82vh; display: flex; flex-direction: column;
  border-radius: 14px; overflow: hidden; background: #07233f; color: #cfeaff;
  border: 1px solid rgba(82, 190, 255, .45); box-shadow: 0 24px 60px rgba(0, 8, 24, .65);
}
.ms-modal header { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px; border-bottom: 1px solid rgba(82, 190, 255, .25); }
.ms-modal header h2 { margin: 0; font-size: 16px; color: #eafcff; }
.ms-modal header button { border: none; background: transparent; color: #9fd8f2; font-size: 16px; cursor: pointer; }
.ms-modal-body { padding: 14px 18px 20px; overflow: auto; font-size: 13px; line-height: 1.7; }
.ms-modal-body h3 { margin: 14px 0 6px; font-size: 13.5px; color: #7feeff; }
.ms-modal-body p { margin: 0 0 8px; }
.ms-modal-body ul { margin: 0; padding-left: 18px; }
.ms-modal-body code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; padding: 1px 4px; border-radius: 4px; background: rgba(64, 160, 230, .2); color: #9ff3ff; }

@media (max-width: 1280px) {
  .ms-main { grid-template-columns: 270px minmax(0, 1fr) 270px; gap: 10px; padding: 4px 10px 8px; }
  .ms-title { font-size: 23px; letter-spacing: 3px; }
  .ms-kpis { gap: 26px; }
  .ms-kpi-num { font-size: 22px; }
}
@media (max-width: 1000px) {
  .ms-screen { min-height: 0; height: auto; overflow: auto; }
  .ms-main { grid-template-columns: 1fr; }
  .ms-col { flex-direction: row; flex-wrap: wrap; }
  .ms-panel { min-height: 190px; flex: 1 1 46%; }
  .ms-map-stage { min-height: 420px; }
  .ms-header { height: auto; padding: 10px 12px; grid-template-columns: 1fr; justify-items: center; gap: 8px; }
}

/* ================= 1:1 复刻增强：标题栏 / 倾斜卡片 / 导航交互 ================= */
.ms-header {
  height: 76px;
  padding: 0 22px;
  overflow: visible;
  background:
    linear-gradient(180deg, rgba(10, 51, 94, .96) 0%, rgba(6, 32, 62, .72) 54%, rgba(4, 22, 44, 0) 100%);
}
.ms-header::after {
  bottom: 16px; height: 1px;
  background: linear-gradient(90deg, transparent 0%, rgba(62, 168, 255, .55) 10%, rgba(121, 236, 255, .95) 50%, rgba(62, 168, 255, .55) 90%, transparent 100%);
}
.ms-head-line {
  position: absolute; left: 50%; top: 0; transform: translateX(-50%);
  width: 70%; height: 46px; pointer-events: none;
  border-left: 1px solid rgba(108, 226, 255, .55);
  border-right: 1px solid rgba(108, 226, 255, .55);
  clip-path: polygon(0 0, 100% 0, 97% 100%, 3% 100%);
  background: linear-gradient(180deg, rgba(37, 139, 214, .22), rgba(9, 48, 88, .05));
  opacity: .9;
}
.ms-head-line::before, .ms-head-line::after {
  content: ''; position: absolute; top: 6px; bottom: 6px; width: 1px;
  background: linear-gradient(180deg, transparent, rgba(112, 230, 255, .85), transparent);
}
.ms-head-line::before { left: 6%; transform: skewX(-24deg); }
.ms-head-line::after { right: 6%; transform: skewX(24deg); }
.ms-corner {
  position: absolute; width: 26px; height: 26px; pointer-events: none;
  border-top: 2px solid rgba(118, 232, 255, .85);
}
.ms-corner.tl { left: 10px; top: 6px; border-left: 2px solid rgba(118, 232, 255, .85); clip-path: polygon(0 0, 100% 0, 100% 18%, 18% 18%, 18% 100%, 0 100%); }
.ms-corner.tr { right: 10px; top: 6px; border-right: 2px solid rgba(118, 232, 255, .85); clip-path: polygon(0 0, 100% 0, 100% 100%, 82% 100%, 82% 18%, 0 18%); }
.ms-weather { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #c8ecff; letter-spacing: 1.5px; }
.ms-weather-dot { width: 6px; height: 6px; border-radius: 50%; background: #73eeff; box-shadow: 0 0 8px #54dcff; animation: msDotBlink 2.4s ease-in-out infinite; }
@keyframes msDotBlink { 0%, 100% { opacity: .45; transform: scale(.85); } 50% { opacity: 1; transform: scale(1.15); } }

.ms-head-center { min-width: 420px; height: 70px; display: flex; align-items: center; justify-content: center; }
.ms-title-plate {
  position: relative; display: flex; align-items: center; justify-content: center;
  height: 56px; padding: 0 76px; margin-top: 4px;
  background: linear-gradient(180deg, rgba(19, 82, 138, .58) 0%, rgba(7, 40, 76, .28) 100%);
  clip-path: polygon(0 100%, 7% 0, 93% 0, 100% 100%);
  border-bottom: 2px solid rgba(116, 234, 255, .9);
  box-shadow: 0 6px 18px rgba(29, 143, 221, .35);
}
.ms-title-plate::before {
  content: ''; position: absolute; left: 5%; right: 5%; bottom: 0; height: 3px;
  background: linear-gradient(90deg, transparent, rgba(92, 224, 255, .95), rgba(220, 250, 255, .98), rgba(92, 224, 255, .95), transparent);
  filter: blur(.4px);
  box-shadow: 0 0 16px rgba(92, 224, 255, .95);
}
.ms-title-plate::after {
  content: ''; position: absolute; left: 8%; right: 8%; top: 2px; height: 1px;
  background: linear-gradient(90deg, transparent, rgba(92, 194, 255, .7), transparent);
}
.ms-title {
  font-size: 29px; letter-spacing: 7px; text-indent: 7px; white-space: nowrap;
  background: linear-gradient(180deg, #ffffff 0%, #d9fbff 48%, #8feeff 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 0 8px rgba(95, 226, 255, .85)) drop-shadow(0 0 18px rgba(40, 150, 255, .55));
  animation: msTitleBreath 3.8s ease-in-out infinite;
}
@keyframes msTitleBreath { 0%, 100% { filter: drop-shadow(0 0 7px rgba(95, 226, 255, .78)) drop-shadow(0 0 16px rgba(40, 150, 255, .45)); } 50% { filter: drop-shadow(0 0 12px rgba(130, 242, 255, 1)) drop-shadow(0 0 24px rgba(45, 165, 255, .75)); } }
.ms-title-wing { position: absolute; top: 50%; width: 170px; height: 10px; border: none; box-shadow: none; }
.ms-title-wing.left { right: calc(100% - 20px); transform: none; border-top: 1px solid rgba(100, 218, 255, .65); }
.ms-title-wing.right { left: calc(100% - 20px); transform: none; border-top: 1px solid rgba(100, 218, 255, .65); }
.ms-title-wing.left::before, .ms-title-wing.right::before {
  content: ''; position: absolute; top: -7px; width: 40px; height: 14px;
  border-top: 1px solid rgba(100, 218, 255, .55);
}
.ms-title-wing.left::before { left: 0; transform: skewX(-38deg); border-left: 1px solid rgba(100, 218, 255, .55); }
.ms-title-wing.right::before { right: 0; transform: skewX(38deg); border-right: 1px solid rgba(100, 218, 255, .55); }
.ms-title-scan {
  position: absolute; top: 4px; bottom: 4px; width: 70px; pointer-events: none;
  background: linear-gradient(100deg, transparent, rgba(170, 244, 255, .22), transparent);
  transform: skewX(-22deg);
  animation: msTitleScan 4.6s ease-in-out infinite;
}
@keyframes msTitleScan { 0% { left: 6%; opacity: 0; } 15% { opacity: 1; } 60% { left: 78%; opacity: 1; } 75%, 100% { left: 82%; opacity: 0; } }

/* 顶部导航胶囊：悬停扫光 + 点击切换动画 */
.ms-nav { gap: 10px; position: relative; z-index: 2; }
.ms-nav-btn {
  position: relative; overflow: hidden; height: 28px; min-width: 68px; padding: 0 16px;
  border-radius: 999px; border: 1px solid rgba(82, 178, 255, .52);
  background: linear-gradient(180deg, rgba(20, 82, 142, .62), rgba(9, 42, 82, .58));
  color: #a9d9f6; font-size: 11.5px; letter-spacing: 1.2px;
  transition: transform .2s ease, color .2s ease, border-color .2s ease, box-shadow .25s ease, background .25s ease;
}
.ms-nav-btn span { position: relative; z-index: 2; display: inline-block; }
.ms-nav-btn::before {
  content: ''; position: absolute; top: -20%; bottom: -20%; left: -80%; width: 55%;
  background: linear-gradient(100deg, transparent, rgba(175, 245, 255, .55), transparent);
  transform: skewX(-24deg); transition: left .48s ease;
}
.ms-nav-btn::after {
  content: ''; position: absolute; left: 18%; right: 18%; bottom: 2px; height: 1px;
  background: linear-gradient(90deg, transparent, rgba(130, 238, 255, .9), transparent);
  opacity: 0; transition: opacity .25s ease, transform .25s ease; transform: scaleX(.4);
}
.ms-nav-btn:hover { transform: translateY(-1.5px); color: #f2fdff; border-color: rgba(120, 236, 255, .95); box-shadow: 0 0 14px rgba(70, 200, 255, .5), inset 0 0 12px rgba(94, 214, 255, .25); }
.ms-nav-btn:hover::before { left: 130%; }
.ms-nav-btn:hover::after { opacity: 1; transform: scaleX(1); }
.ms-nav-btn.on {
  color: #f4feff; border-color: rgba(140, 242, 255, 1);
  background: linear-gradient(180deg, rgba(46, 174, 238, .82), rgba(17, 103, 168, .78));
  box-shadow: 0 0 16px rgba(75, 209, 255, .62), inset 0 0 12px rgba(180, 246, 255, .42);
  animation: msNavPop .38s cubic-bezier(.2, 1.4, .5, 1);
}
.ms-nav-btn.on span { text-shadow: 0 0 8px rgba(220, 252, 255, .95); }
.ms-nav-btn.on::after { opacity: 1; transform: scaleX(1); }
@keyframes msNavPop { 0% { transform: scale(.92); } 58% { transform: scale(1.07); } 100% { transform: scale(1); } }

/* 四周卡片倾斜：左右两面朝中心贴合的大屏透视 */
.ms-col-left { perspective: 1500px; perspective-origin: 100% 50%; }
.ms-col-right { perspective: 1500px; perspective-origin: 0% 50%; }
.ms-col-left .ms-panel {
  transform: rotateY(7.5deg) skewY(-0.6deg); transform-origin: right center;
  clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 0 100%);
  transition: transform .35s ease, filter .35s ease;
}
.ms-col-right .ms-panel {
  transform: rotateY(-7.5deg) skewY(0.6deg); transform-origin: left center;
  clip-path: polygon(10px 0, 100% 0, 100% 100%, 0 100%, 0 10px);
  transition: transform .35s ease, filter .35s ease;
}
.ms-col-left .ms-panel:hover { transform: rotateY(4deg) skewY(-0.3deg) translateZ(8px); filter: brightness(1.12); }
.ms-col-right .ms-panel:hover { transform: rotateY(-4deg) skewY(0.3deg) translateZ(8px); filter: brightness(1.12); }
.ms-col-left .ms-panel:nth-child(1) { margin-right: 6px; }
.ms-col-left .ms-panel:nth-child(2) { margin-right: 2px; }
.ms-col-right .ms-panel:nth-child(1) { margin-left: 6px; }
.ms-col-right .ms-panel:nth-child(2) { margin-left: 2px; }
/* 卡片内图表微动效 */
.ms-panel .ms-chart { animation: msChartIn .8s ease both; }
@keyframes msChartIn { 0% { opacity: 0; transform: translateY(6px) scale(.98); } 100% { opacity: 1; transform: none; } }

/* 导航点击后整套大屏面板高亮反馈：用 filter 过渡实现，不切换 animation-name
   （切换 animation-name 会让面板入场动画按原 delay 重播，面板会空白好几秒、地图也会闪两次） */
.ms-col .ms-panel, .ms-kpis { transition: filter .28s ease; }
.ms-pulse .ms-panel, .ms-pulse .ms-kpis { filter: brightness(1.24); }

/* 底部标签交互动画 */
.ms-tab { position: relative; overflow: hidden; transition: all .2s ease; }
.ms-tab::before {
  content: ''; position: absolute; inset: 0; background: linear-gradient(100deg, transparent, rgba(180, 244, 255, .45), transparent);
  transform: translateX(-110%) skewX(-20deg);
}
.ms-tab:hover { transform: translateY(-1px); border-color: rgba(125, 236, 255, .9); color: #f2fdff; box-shadow: 0 0 12px rgba(70, 200, 255, .38); }
.ms-tab:hover::before { animation: msTabShine .6s ease; }
.ms-tab.on { transform: translateY(-1px); animation: msNavPop .35s ease; }
.ms-tab-arrow { transition: all .2s ease; }
.ms-tab-arrow:hover { background: rgba(46, 150, 224, .5); color: #fff; border-color: rgba(130, 236, 255, .85); transform: scale(1.08); }
@keyframes msTabShine { 0% { transform: translateX(-110%) skewX(-20deg); } 100% { transform: translateX(130%) skewX(-20deg); } }


/* 柱状图文字标签：复用组件已有三种样式（胶囊 / 科技框 / 气泡），只隐藏多余的百分比 */
.ms-screen .ms-map-stage .c3-labels { z-index: 5; pointer-events: none; }
.ms-screen .ms-map-stage .c3-labels .c3-label em { display: none !important; }
/* 悬停 tooltip 适配大屏深色科技风 */
.ms-screen .c3-tip {
  background: linear-gradient(158deg, rgba(8, 42, 78, .97) 0%, rgba(4, 23, 46, .97) 100%) !important;
  border: 1px solid rgba(92, 208, 255, .5) !important;
  box-shadow: 0 14px 32px -10px rgba(0, 6, 20, .75), 0 0 18px rgba(60, 188, 255, .22), inset 0 1px 0 rgba(160, 236, 255, .18) !important;
  color: rgba(214, 243, 255, .88) !important;
}
.ms-screen .c3-tip-title { color: #f0fdff !important; }
.ms-screen .c3-tip-hint { color: #7feeff !important; border-top-color: rgba(92, 208, 255, .25) !important; }
.ms-screen .c3-tip-item-h em { color: #8ff3ff !important; }


/* ================= 顶部金色展翼标题栏（样式 1 复刻） ================= */
.ms-screen .ms-header {
  height: 98px; padding: 0 20px;
  background: linear-gradient(180deg, rgba(5, 20, 38, .96) 0%, rgba(3, 14, 28, .62) 66%, rgba(3, 14, 28, 0) 100%);
  overflow: visible;
}
.ms-screen .ms-header::after { display: none; }
.ms-screen .ms-head-center { min-width: 0; height: 98px; display: flex; align-items: center; justify-content: center; }
.ms-gold-banner {
  display: block; height: 96px; width: auto; max-width: 58vw; overflow: visible;
  filter: drop-shadow(0 6px 18px rgba(0, 0, 0, .35));
}
/* 金色展翼动效 */
.ms-wing-flow { stroke-dasharray: 90 1400; stroke-dashoffset: 0; animation: msWingFlow 2.6s linear infinite; }
.ms-wing-flow.rev { animation-direction: reverse; animation-duration: 3.2s; }
@keyframes msWingFlow { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -1490; } }
.ms-gold-pulse { transform-box: fill-box; transform-origin: center; animation: msGoldPulse 2.6s ease-in-out infinite; }
@keyframes msGoldPulse { 0%, 100% { opacity: .55; transform: scaleX(.8); } 50% { opacity: 1; transform: scaleX(1.25); } }
.ms-gold-sweep { animation: msGoldSweep 2.6s cubic-bezier(.4, 0, .2, 1) infinite; }
@keyframes msGoldSweep { 0% { transform: translateX(-420px); } 55%, 100% { transform: translateX(1120px); } }
.ms-wing-echo { animation: msWingEcho 2.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
@keyframes msWingEcho {
  0% { opacity: 0; transform: translateY(0) scaleX(.3); }
  35% { opacity: .9; }
  70%, 100% { opacity: 0; transform: translateY(14px) scaleX(1); }
}
/* 金色导航胶囊 */
.ms-screen .ms-weather { color: #ffe8b5; letter-spacing: 1.5px; text-shadow: 0 0 8px rgba(255, 207, 90, .35); }
.ms-screen .ms-weather-dot { background: #ffcf5a; box-shadow: 0 0 10px #ffcf5a; }
.ms-screen .ms-date { color: #ffe9b8; text-shadow: 0 0 8px rgba(255, 196, 70, .35); }
.ms-screen .ms-nav { gap: 10px; }
.ms-screen .ms-nav-btn {
  min-width: 68px; padding: 0 15px; border-radius: 4px;
  border: 1px solid rgba(200, 137, 28, .68);
  background: linear-gradient(180deg, rgba(62, 36, 4, .58), rgba(24, 14, 3, .62));
  color: #ffe1a1; font-weight: 700; letter-spacing: 1.4px;
  box-shadow: inset 0 0 10px rgba(255, 190, 70, .14);
  transition: transform .2s ease, color .2s ease, border-color .2s ease, box-shadow .25s ease, background .25s ease;
}
.ms-screen .ms-nav-btn::before {
  background: linear-gradient(100deg, transparent, rgba(255, 243, 200, .65), transparent);
}
.ms-screen .ms-nav-btn::after {
  background: linear-gradient(90deg, transparent, #ffe6a1, transparent);
}
.ms-screen .ms-nav-btn:hover {
  color: #fff8dc; border-color: rgba(255, 217, 122, .98);
  box-shadow: 0 0 15px rgba(255, 190, 70, .52), inset 0 0 12px rgba(255, 210, 110, .28);
  transform: translateY(-1.5px);
}
.ms-screen .ms-nav-btn.on {
  color: #2b1800; border-color: #ffe9a8;
  background: linear-gradient(180deg, #ffe089 0%, #d99a2b 52%, #a8650c 100%);
  box-shadow: 0 0 18px rgba(255, 190, 70, .72), inset 0 1px 0 rgba(255, 249, 220, .85), inset 0 0 10px rgba(255, 240, 190, .5);
}
.ms-screen .ms-nav-btn.on span { text-shadow: 0 1px 0 rgba(255, 248, 220, .65); }
@media (max-width: 1280px) {
  .ms-gold-banner { height: 84px; }
  .ms-screen .ms-header { height: 88px; }
  .ms-screen .ms-head-center { height: 88px; }
}


/* ================= 顶部展翼标题栏：当前青蓝配色 / 撑满整行 / 去掉竖向装饰与浅色线 ================= */
.ms-screen .ms-header {
  position: relative; height: 98px; padding: 0 20px;
  background: linear-gradient(180deg, rgba(5, 20, 38, .96) 0%, rgba(3, 14, 28, .6) 68%, rgba(3, 14, 28, 0) 100%);
  overflow: hidden;
}
.ms-gold-banner.ms-wing-banner {
  position: absolute; left: 0; right: 0; top: 0; bottom: 0;
  width: 100%; height: 100%; max-width: none; display: block; z-index: 0;
  filter: drop-shadow(0 6px 16px rgba(0, 12, 30, .45));
}
.ms-screen .ms-head-left, .ms-screen .ms-head-right { position: relative; z-index: 3; }
.ms-screen .ms-head-center { position: relative; z-index: 2; min-width: 0; height: 98px; display: flex; align-items: center; justify-content: center; pointer-events: none; }
.ms-wing-title {
  margin: 0; white-space: nowrap; pointer-events: none;
  font-size: 30px; font-weight: 900; letter-spacing: 4px; text-indent: 4px;
  transform: skewX(-6deg) translateY(-4px);
  font-family: 'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', sans-serif;
  background: linear-gradient(100deg, #c9f6ff 0%, #ffffff 16%, #8feeff 28%, #ffffff 38%, #6fe6ff 55%, #45c9ff 72%, #d8fbff 100%);
  background-size: 220% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 0 8px rgba(95, 226, 255, .85)) drop-shadow(0 0 20px rgba(40, 150, 255, .55));
  animation: msWingTitleShine 2.8s linear infinite, msTitleBreath 3.8s ease-in-out infinite;
}
@keyframes msWingTitleShine { 0% { background-position: 130% 0; } 100% { background-position: -90% 0; } }
/* 顶部导航/天气/时间统一回当前青蓝配色 */
.ms-screen .ms-weather { color: #c8ecff; text-shadow: 0 0 8px rgba(95, 226, 255, .35); }
.ms-screen .ms-weather-dot { background: #73eeff; box-shadow: 0 0 10px #54dcff; }
.ms-screen .ms-date { color: #d6efff; text-shadow: 0 0 8px rgba(95, 226, 255, .3); }
.ms-screen .ms-nav-btn {
  border-radius: 999px; border: 1px solid rgba(82, 178, 255, .55);
  background: linear-gradient(180deg, rgba(20, 82, 142, .66), rgba(9, 42, 82, .62));
  color: #a9d9f6; box-shadow: inset 0 0 10px rgba(52, 166, 255, .15);
}
.ms-screen .ms-nav-btn::before { background: linear-gradient(100deg, transparent, rgba(175, 245, 255, .55), transparent); }
.ms-screen .ms-nav-btn::after { background: linear-gradient(90deg, transparent, rgba(130, 238, 255, .9), transparent); }
.ms-screen .ms-nav-btn:hover {
  color: #f2fdff; border-color: rgba(120, 236, 255, .95);
  box-shadow: 0 0 14px rgba(70, 200, 255, .5), inset 0 0 12px rgba(94, 214, 255, .25);
}
.ms-screen .ms-nav-btn.on {
  color: #f4feff; border-color: rgba(140, 242, 255, 1);
  background: linear-gradient(180deg, rgba(46, 174, 238, .86), rgba(17, 103, 168, .82));
  box-shadow: 0 0 16px rgba(75, 209, 255, .62), inset 0 0 12px rgba(180, 246, 255, .42);
}
.ms-screen .ms-nav-btn.on span { text-shadow: 0 0 8px rgba(220, 252, 255, .95); }
@media (max-width: 1280px) {
  .ms-wing-title { font-size: 25px; letter-spacing: 3px; }
}


/* 关键修复：让展翼 SVG 相对整个 header 铺满整行，而不是被居中标题容器缩成一团 */
.ms-screen .ms-head-center { position: static !important; width: 100%; }
.ms-screen .ms-gold-banner.ms-wing-banner { position: absolute !important; left: 0; right: 0; top: 0; bottom: 0; width: 100% !important; height: 100% !important; }


/* ================= 大屏分层入场动画 =================
   顺序：地图模块出现 → 导航栏从上滑入（内部文字 / 按钮淡入）→ 两侧模块左右交替滑入（图表同步入场） */
/* 1) 地图模块先出现 */
.ms-kpis { animation: msKpiEnter calc(var(--ms-enter, 1.2s) * .3) cubic-bezier(.2,.8,.2,1) calc(var(--ms-enter, 1.2s) * .37) backwards; }
.ms-map-stage { animation: msMapEnter calc(var(--ms-enter, 1.2s) * .3) cubic-bezier(.2,.8,.2,1) backwards; }
@keyframes msKpiEnter { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: none; } }
@keyframes msMapEnter { from { opacity: 0; transform: scale(.965); filter: brightness(.65); } to { opacity: 1; transform: none; filter: brightness(1); } }

/* 2) 导航栏从上向下滑入，内部元素再淡入 */
.ms-screen .ms-header { animation: msHeaderDown calc(var(--ms-enter, 1.2s) * .32) cubic-bezier(.2,.8,.2,1) calc(var(--ms-enter, 1.2s) * .09) backwards; }
@keyframes msHeaderDown { from { opacity: 0; transform: translateY(-100%); } to { opacity: 1; transform: translateY(0); } }
.ms-screen .ms-head-left { animation: msFadeIn calc(var(--ms-enter, 1.2s) * .25) ease calc(var(--ms-enter, 1.2s) * .16) backwards; }
.ms-screen .ms-head-right { animation: msFadeIn calc(var(--ms-enter, 1.2s) * .25) ease calc(var(--ms-enter, 1.2s) * .17) backwards; }
.ms-screen .ms-weather { animation: msFadeIn calc(var(--ms-enter, 1.2s) * .21) ease calc(var(--ms-enter, 1.2s) * .2) backwards; }
.ms-screen .ms-date { animation: msFadeIn calc(var(--ms-enter, 1.2s) * .21) ease calc(var(--ms-enter, 1.2s) * .23) backwards; }
.ms-screen .ms-head-left .ms-nav-btn:nth-child(1) { animation: msNavDrop calc(var(--ms-enter, 1.2s) * .24) cubic-bezier(.2,.8,.2,1) calc(var(--ms-enter, 1.2s) * .2) backwards; }
.ms-screen .ms-head-left .ms-nav-btn:nth-child(2) { animation: msNavDrop calc(var(--ms-enter, 1.2s) * .24) cubic-bezier(.2,.8,.2,1) calc(var(--ms-enter, 1.2s) * .23) backwards; }
.ms-screen .ms-head-left .ms-nav-btn:nth-child(3) { animation: msNavDrop calc(var(--ms-enter, 1.2s) * .24) cubic-bezier(.2,.8,.2,1) calc(var(--ms-enter, 1.2s) * .27) backwards; }
.ms-screen .ms-head-right .ms-nav-btn:nth-child(1) { animation: msNavDrop calc(var(--ms-enter, 1.2s) * .24) cubic-bezier(.2,.8,.2,1) calc(var(--ms-enter, 1.2s) * .21) backwards; }
.ms-screen .ms-head-right .ms-nav-btn:nth-child(2) { animation: msNavDrop calc(var(--ms-enter, 1.2s) * .24) cubic-bezier(.2,.8,.2,1) calc(var(--ms-enter, 1.2s) * .25) backwards; }
.ms-screen .ms-head-right .ms-nav-btn:nth-child(3) { animation: msNavDrop calc(var(--ms-enter, 1.2s) * .24) cubic-bezier(.2,.8,.2,1) calc(var(--ms-enter, 1.2s) * .28) backwards; }
.ms-wing-title { animation: msWingTitleShine 2.8s linear infinite, msTitleBreath 3.8s ease-in-out infinite, msTitleFade calc(var(--ms-enter, 1.2s) * .28) ease calc(var(--ms-enter, 1.2s) * .14) backwards; }
@keyframes msFadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes msNavDrop { from { opacity: 0; transform: translateY(-10px) scale(.92); } to { opacity: 1; transform: none; } }
@keyframes msTitleFade { from { opacity: 0; } to { opacity: 1; } }

/* 3) 两侧模块按「左一 → 右一 → 左二 → 右二…」交替滑入 */
.ms-col-left .ms-panel { opacity: 1; animation: msSlideInLeft calc(var(--ms-enter, 1.2s) * .3) cubic-bezier(.2,.8,.2,1) backwards; }
.ms-col-right .ms-panel { opacity: 1; animation: msSlideInRight calc(var(--ms-enter, 1.2s) * .3) cubic-bezier(.2,.8,.2,1) backwards; }
@keyframes msSlideInLeft {
  0% { opacity: 0; transform: translateX(-95px) rotateY(15deg) skewY(-0.6deg); }
  100% { opacity: 1; transform: translateX(0) rotateY(7.5deg) skewY(-0.6deg); }
}
@keyframes msSlideInRight {
  0% { opacity: 0; transform: translateX(95px) rotateY(-15deg) skewY(0.6deg); }
  100% { opacity: 1; transform: translateX(0) rotateY(-7.5deg) skewY(0.6deg); }
}
.ms-col-left .ms-panel:nth-child(1) { animation-delay: calc(var(--ms-enter, 1.2s) * .16); --chart-delay: calc(var(--ms-enter, 1.2s) * .24); }
.ms-col-right .ms-panel:nth-child(1) { animation-delay: calc(var(--ms-enter, 1.2s) * .2); --chart-delay: calc(var(--ms-enter, 1.2s) * .28); }
.ms-col-left .ms-panel:nth-child(2) { animation-delay: calc(var(--ms-enter, 1.2s) * .24); --chart-delay: calc(var(--ms-enter, 1.2s) * .32); }
.ms-col-right .ms-panel:nth-child(2) { animation-delay: calc(var(--ms-enter, 1.2s) * .28); --chart-delay: calc(var(--ms-enter, 1.2s) * .36); }
.ms-col-left .ms-panel:nth-child(3) { animation-delay: calc(var(--ms-enter, 1.2s) * .32); --chart-delay: calc(var(--ms-enter, 1.2s) * .40); }
.ms-col-right .ms-panel:nth-child(3) { animation-delay: calc(var(--ms-enter, 1.2s) * .37); --chart-delay: calc(var(--ms-enter, 1.2s) * .45); }
.ms-col-left .ms-panel:nth-child(4) { animation-delay: calc(var(--ms-enter, 1.2s) * .41); --chart-delay: calc(var(--ms-enter, 1.2s) * .49); }
.ms-col-right .ms-panel:nth-child(4) { animation-delay: calc(var(--ms-enter, 1.2s) * .45); --chart-delay: calc(var(--ms-enter, 1.2s) * .53); }

/* 4) 图表入场动画 */
.ms-panel .ms-chart { animation: msChartFade calc(var(--ms-enter, 1.2s) * .24) ease var(--chart-delay, .2s) backwards; }
@keyframes msChartFade { from { opacity: 0; } to { opacity: 1; } }
.ms-panel .ms-bar-grow {
  transform-box: fill-box; transform-origin: bottom center;
  animation: msBarGrow calc(var(--ms-enter, 1.2s) * .3) cubic-bezier(.2,.8,.2,1) calc(var(--chart-delay, .2s) + var(--ms-enter, 1.2s) * .04) backwards;
}
@keyframes msBarGrow { from { transform: scaleY(0); opacity: .2; } to { transform: scaleY(1); opacity: 1; } }
.ms-panel .ms-stem-grow {
  transform-box: fill-box; transform-origin: bottom center;
  animation: msStemGrow calc(var(--ms-enter, 1.2s) * .32) cubic-bezier(.2,.8,.2,1) calc(var(--chart-delay, .2s) + var(--ms-enter, 1.2s) * .04) backwards;
}
@keyframes msStemGrow { from { transform: scaleY(0); opacity: 0; } to { transform: scaleY(1); opacity: 1; } }
.ms-panel .ms-line-draw { animation: msLineDraw calc(var(--ms-enter, 1.2s) * .42) ease calc(var(--chart-delay, .2s) + var(--ms-enter, 1.2s) * .06) backwards; }
@keyframes msLineDraw {
  0% { stroke-dasharray: 1200; stroke-dashoffset: 1200; opacity: .25; }
  100% { stroke-dasharray: 1200; stroke-dashoffset: 0; opacity: 1; }
}
.ms-panel .ms-donut-in {
  transform-box: fill-box; transform-origin: center;
  animation: msDonutIn calc(var(--ms-enter, 1.2s) * .36) cubic-bezier(.2,.8,.2,1) calc(var(--chart-delay, .2s) + var(--ms-enter, 1.2s) * .04) backwards;
}
@keyframes msDonutIn { from { opacity: 0; transform: scale(.76) rotate(-24deg); } to { opacity: 1; transform: scale(1) rotate(0deg); } }
.ms-panel .ms-fund-bar em {
  transform-origin: left center !important;
  animation: msFundGrow calc(var(--ms-enter, 1.2s) * .36) cubic-bezier(.2,.8,.2,1) calc(var(--chart-delay, .2s) + var(--ms-enter, 1.2s) * .06) backwards;
}
@keyframes msFundGrow { from { transform: scaleX(0); opacity: .3; } to { transform: scaleX(1); opacity: 1; } }

/* 5) 底部标签最后淡入 */
.ms-bottom-tabs { animation: msFadeIn calc(var(--ms-enter, 1.2s) * .26) ease calc(var(--ms-enter, 1.2s) * .34) backwards; }

/* 导航点击后的高亮反馈（filter 过渡，见上） */
@media (prefers-reduced-motion: reduce) {
  .ms-screen *, .ms-screen *::before, .ms-screen *::after { animation-duration: .01ms !important; animation-delay: 0s !important; }
}


/* 去掉卡片两个彩色角标 */
.ms-screen .ms-panel::before,
.ms-screen .ms-panel::after { display: none !important; content: none !important; }

.ms-screen .ms-panel { clip-path: none !important; }


/* 区域文字：地图下方正中，可配置 */
.ms-region-text {
  position: absolute; left: 50%; bottom: 2px; transform: translateX(-50%); z-index: 4;
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  pointer-events: none; text-align: center; line-height: 1.12;
  text-shadow: 0 2px 14px rgba(4, 20, 42, .95), 0 0 18px rgba(65, 190, 255, .45);
  animation: msRegionTextIn calc(var(--ms-enter, 1.2s) * .27) cubic-bezier(.2,.8,.2,1) calc(var(--ms-enter, 1.2s) * .09) backwards;
}
.ms-region-text b {
  font-size: var(--rt-size, 30px); font-weight: 800; letter-spacing: var(--rt-ls, 6px); text-indent: var(--rt-ls, 6px);
  color: var(--rt-color, #f2fdff);
}
.ms-region-text span {
  font-size: var(--rt-sub-size, 10px); letter-spacing: 1.8px; color: var(--rt-sub-color, #9fd8f2);
}
@keyframes msRegionTextIn { from { opacity: 0; transform: translateX(-50%) translateY(10px); } to { opacity: 1; transform: translateX(-50%) translateY(0); } }


/* 地图角度配置面板 */
.ms-angle-ctl { position: absolute; right: 10px; top: 10px; z-index: 8; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
.ms-angle-toggle {
  height: 28px; padding: 0 13px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(82, 178, 255, .55);
  background: linear-gradient(180deg, rgba(20, 82, 142, .7), rgba(9, 42, 82, .68));
  color: #bfe9ff; font: inherit; font-size: 11.5px; font-weight: 700; letter-spacing: 1px;
  box-shadow: 0 4px 12px rgba(0, 8, 24, .35);
  transition: all .2s ease;
}
.ms-angle-toggle:hover, .ms-angle-toggle.on {
  color: #f2fdff; border-color: rgba(130, 238, 255, .95);
  box-shadow: 0 0 12px rgba(70, 200, 255, .45);
}
.ms-angle-panel {
  width: 228px; padding: 10px 12px 11px; border-radius: 10px;
  background: rgba(5, 28, 54, .94);
  border: 1px solid rgba(82, 190, 255, .42);
  box-shadow: 0 12px 28px rgba(0, 8, 24, .55), inset 0 0 14px rgba(40, 150, 230, .16);
  backdrop-filter: blur(6px);
}
.ms-angle-title { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; font-size: 12px; font-weight: 700; color: #e4f9ff; }
.ms-angle-title span { font-size: 10.5px; font-weight: 500; color: #7feeff; }
.ms-angle-presets { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 8px; }
.ms-angle-btn {
  height: 25px; padding: 0 9px; border-radius: 6px; cursor: pointer;
  border: 1px solid rgba(82, 178, 255, .4); background: rgba(12, 52, 92, .6);
  color: #a9d9f6; font: inherit; font-size: 11px; font-weight: 600;
  transition: all .16s ease;
}
.ms-angle-btn:hover { color: #f2fdff; border-color: rgba(120, 236, 255, .85); }
.ms-angle-btn.on { color: #051a30; font-weight: 800; border-color: #bff6ff; background: linear-gradient(180deg, #c8f8ff, #5fe3ff); }
.ms-angle-row { display: flex; align-items: center; gap: 7px; margin-top: 5px; font-size: 11px; color: #9fd4ef; }
.ms-angle-row span { flex: none; width: 28px; }
.ms-angle-row input[type="range"] { flex: 1; min-width: 0; accent-color: #5fe3ff; cursor: pointer; }
.ms-angle-row b { flex: none; width: 34px; text-align: right; color: #dffaff; font-variant-numeric: tabular-nums; }
.ms-angle-hint { margin: 7px 0 0; font-size: 10px; line-height: 1.5; color: #7fa9c8; }


/* 区域文字放大 & 辅助文字 / 中英文自定义 */
.ms-screen .ms-region-text { bottom: 0; gap: 3px; }
.ms-screen .ms-region-text b {
  font-size: var(--rt-size, 46px); letter-spacing: var(--rt-ls, 8px); text-indent: var(--rt-ls, 8px);
  line-height: 1.05;
  background: linear-gradient(180deg, #ffffff 0%, #e6fcff 52%, #9fefff 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 3px 12px rgba(4, 20, 42, .95)) drop-shadow(0 0 16px rgba(65, 190, 255, .5));
}
.ms-screen .ms-region-text .ms-rt-sub {
  font-size: var(--rt-sub-size, 13px); letter-spacing: 2.4px; color: var(--rt-sub-color, #9fd8f2);
  text-shadow: 0 2px 10px rgba(4, 20, 42, .95), 0 0 12px rgba(65, 190, 255, .35);
}
.ms-screen .ms-region-text .ms-rt-aux {
  display: inline-flex; align-items: center; gap: 6px;
  margin-bottom: 4px; padding: 2px 13px; border-radius: 999px;
  font-size: var(--rt-aux-size, 13px); font-weight: 600; letter-spacing: 3px; text-indent: 3px;
  color: var(--rt-aux-color, #9fe8ff);
  background: linear-gradient(180deg, rgba(15, 66, 112, .72), rgba(6, 34, 64, .72));
  border: 1px solid rgba(95, 227, 255, .48);
  box-shadow: 0 4px 12px rgba(0, 8, 24, .35), 0 0 12px rgba(65, 190, 255, .18);
  text-shadow: none; line-height: 1.5;
}
.ms-screen .ms-region-text .ms-rt-aux::before {
  content: ''; width: 5px; height: 5px; border-radius: 50%; background: #7feeff; box-shadow: 0 0 7px #5fe3ff;
}

.ms-screen .ms-region-text.has-rt-color b {
  background: none; -webkit-background-clip: border-box; background-clip: border-box;
  color: var(--rt-color, #f2fdff); -webkit-text-fill-color: var(--rt-color, #f2fdff);
  filter: drop-shadow(0 3px 12px rgba(4, 20, 42, .95)) drop-shadow(0 0 14px rgba(65, 190, 255, .4));
}

/* 区域文字：默认纯白无阴影（阴影由功能面板 shadow 配置控制） */
.ms-screen .ms-region-text b {
  font-size: var(--rt-size, 46px); font-weight: var(--rt-weight, 800);
  letter-spacing: var(--rt-ls, 8px); text-indent: var(--rt-ls, 8px); line-height: 1.05;
  background: none !important; -webkit-background-clip: border-box !important; background-clip: border-box !important;
  -webkit-text-fill-color: var(--rt-color, #ffffff) !important; color: var(--rt-color, #ffffff) !important;
  filter: none !important; text-shadow: none !important;
}
.ms-screen .ms-region-text.has-rt-shadow b {
  text-shadow: 0 2px var(--rt-shadow-blur, 12px) var(--rt-shadow-color, #031a30) !important;
}
.ms-screen .ms-region-text .ms-rt-sub {
  font-size: var(--rt-sub-size, 13px); letter-spacing: var(--rt-sub-ls, 2.4px);
  color: var(--rt-sub-color, #ffffff); text-shadow: none !important;
}
.ms-screen .ms-region-text.has-rt-shadow .ms-rt-sub {
  text-shadow: 0 2px var(--rt-shadow-blur, 12px) var(--rt-shadow-color, #031a30) !important;
}
.ms-screen .ms-region-text .ms-rt-aux { color: var(--rt-aux-color, #ffffff); }

/* 功能开关悬浮按钮 & 功能面板（深色大屏） */
.ms-config-fab {
  position: fixed; right: 18px; bottom: 16px; z-index: 30;
  height: 38px; padding: 0 20px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(120, 232, 255, .8);
  background: linear-gradient(135deg, rgba(38, 160, 224, .92), rgba(15, 94, 154, .92));
  color: #f2fdff; font: inherit; font-size: 13px; font-weight: 800; letter-spacing: .5px;
  box-shadow: 0 10px 24px -12px rgba(0, 10, 30, .75), 0 0 16px rgba(66, 196, 255, .35), inset 0 1px 0 rgba(190, 246, 255, .45);
  transition: transform .15s ease, filter .15s ease;
}
.ms-config-fab:hover { filter: brightness(1.08); transform: translateY(-2px); }
.ms-form-mask, .ms-cfg-mask { z-index: 4600; }
.ms-cfg { width: min(720px, 100%); }
.ms-cfg header { align-items: flex-start; }
.ms-cfg-sub { margin: 3px 0 0; font-size: 11.5px; color: #8fc2dd; }
.ms-cfg-body { display: flex; flex-direction: column; gap: 12px; padding: 14px 18px 16px; }
.ms-cfg-card {
  border: 1px solid rgba(82, 190, 255, .28); border-radius: 10px; padding: 10px 12px 12px;
  background: rgba(8, 38, 68, .55);
}
.ms-cfg-title { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; font-size: 12.5px; font-weight: 800; color: #e4f9ff; letter-spacing: .4px; }
.ms-cfg-title span { font-size: 10.5px; font-weight: 500; color: #86b7d4; letter-spacing: 0; }
.ms-cfg-row { display: flex; align-items: center; gap: 8px; margin-top: 7px; font-size: 12px; color: #b9e2f8; }
.ms-cfg-row:first-of-type { margin-top: 0; }
.ms-cfg-label { flex: none; width: 76px; font-weight: 600; color: #9fd4ef; }
.ms-cfg-label-inline { width: auto; margin-left: 10px; }
.ms-cfg-row input[type="range"] { flex: 1; min-width: 0; accent-color: #5fe3ff; cursor: pointer; }
.ms-cfg-row b { flex: none; min-width: 42px; text-align: right; color: #e2fbff; font-variant-numeric: tabular-nums; }
.ms-cfg-input {
  flex: 1; min-width: 0; height: 30px; padding: 0 9px; border-radius: 7px;
  border: 1px solid rgba(82, 178, 255, .38); background: rgba(4, 24, 48, .8); color: #e8fbff;
  font: inherit; font-size: 12px; box-sizing: border-box;
}
.ms-cfg-input:focus { outline: none; border-color: #79ebff; }
.ms-cfg-input::placeholder { color: #5f88a6; }
.ms-cfg-btns { display: flex; flex-wrap: wrap; gap: 5px; flex: 1; }
.ms-cfg-btn {
  height: 26px; padding: 0 10px; border-radius: 6px; cursor: pointer;
  border: 1px solid rgba(82, 178, 255, .42); background: rgba(12, 52, 92, .6);
  color: #a9d9f6; font: inherit; font-size: 11.5px; font-weight: 600; transition: all .15s ease;
}
.ms-cfg-btn:hover { color: #f2fdff; border-color: rgba(120, 236, 255, .85); }
.ms-cfg-btn.on { color: #051a30; font-weight: 800; border-color: #bff6ff; background: linear-gradient(180deg, #c8f8ff, #5fe3ff); }
.ms-cfg-colors { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; flex: 1; }
.ms-cfg-color { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: #9fd4ef; }
.ms-cfg-color input[type="color"] { width: 28px; height: 22px; padding: 0; border: 1px solid rgba(82, 178, 255, .45); border-radius: 5px; background: transparent; cursor: pointer; }
.ms-cfg-foot { display: flex; justify-content: flex-end; padding: 10px 18px; border-top: 1px solid rgba(82, 190, 255, .22); }
.ms-cfg-close-btn {
  height: 32px; padding: 0 18px; border-radius: 8px; cursor: pointer; border: 1px solid rgba(120, 232, 255, .75);
  background: linear-gradient(135deg, rgba(38, 160, 224, .85), rgba(15, 94, 154, .85)); color: #f2fdff; font: inherit; font-size: 12.5px; font-weight: 700;
}
@media (max-width: 720px) { .ms-cfg-label { width: 64px; } .ms-config-fab { right: 10px; bottom: 10px; } }


/* 下钻返回上一级按钮 */
.ms-back-btn {
  position: absolute; left: 10px; top: 10px; z-index: 9;
  height: 30px; padding: 0 14px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(120, 232, 255, .72);
  background: linear-gradient(180deg, rgba(20, 82, 142, .82), rgba(8, 40, 78, .82));
  color: #e9fcff; font: inherit; font-size: 12px; font-weight: 700; letter-spacing: .5px;
  box-shadow: 0 6px 16px rgba(0, 8, 24, .45), 0 0 12px rgba(70, 200, 255, .25);
  transition: all .18s ease; backdrop-filter: blur(4px);
}
.ms-back-btn:hover { border-color: #bff6ff; color: #fff; transform: translateX(-2px); box-shadow: 0 0 16px rgba(90, 225, 255, .5); }


/* 导航栏右侧刷新按钮 */
.ms-refresh-btn {
  height: 26px; padding: 0 14px; border-radius: 999px; cursor: pointer; flex: none;
  border: 1px solid rgba(82, 178, 255, .55);
  background: linear-gradient(180deg, rgba(20, 82, 142, .68), rgba(9, 42, 82, .64));
  color: #bfe9ff; font: inherit; font-size: 11.5px; font-weight: 700; letter-spacing: .8px;
  box-shadow: inset 0 0 10px rgba(52, 166, 255, .15);
  transition: all .18s ease;
}
/* 导航栏：入场总时长选择（控制大屏各模块分层入场总秒数） */
.ms-enter-ctl {
  display: inline-flex; align-items: center; gap: 5px; flex: none;
  height: 26px; padding: 0 4px 0 10px; border-radius: 999px;
  border: 1px solid rgba(82, 178, 255, .55);
  background: linear-gradient(180deg, rgba(20, 82, 142, .68), rgba(9, 42, 82, .64));
  color: #bfe9ff; font-size: 11.5px; font-weight: 700; letter-spacing: .8px;
  box-shadow: inset 0 0 10px rgba(52, 166, 255, .15);
}
.ms-enter-ctl select {
  height: 20px; padding: 0 4px; border: none; outline: none; cursor: pointer; border-radius: 999px;
  background: rgba(4, 24, 48, .72); color: #d9f6ff; font: inherit; font-size: 11.5px; letter-spacing: .4px;
}
.ms-enter-ctl select option { background: #0a2540; color: #d9f6ff; }
.ms-refresh-btn:hover { color: #f2fdff; border-color: rgba(120, 236, 255, .95); box-shadow: 0 0 12px rgba(70, 200, 255, .48); transform: translateY(-1px); }
.ms-refresh-btn:active { transform: translateY(0) scale(.96); }


.ms-screen { --md-brand-1: #f5fbff; --md-brand-2: #eaf6ff; --md-brand-3: #d7efff; --md-brand-4: #bfe4ff; --md-brand-5: #a3d8ff; --md-brand-6: #84ccff; --md-brand-7: #6fbdf5; --md-brand-8: #5faeee; --md-brand-9: #4f9de0; }

/* 复用演示页功能面板样式（浅色弹窗） */
.md-panel-mask {
  position: fixed; inset: 0; z-index: 4000; display: flex; align-items: center; justify-content: center;
  padding: 24px; background: rgba(12, 28, 42, .42); backdrop-filter: blur(2px); box-sizing: border-box;
}
.md-panel {
  width: min(980px, 100%); max-height: 88vh; display: flex; flex-direction: column;
  background: #fff; border-radius: 18px; overflow: hidden; box-shadow: 0 30px 70px -20px rgba(12, 28, 42, .5);
  color: #1f2d3d;
}
.md-panel-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 16px 20px 13px; border-bottom: 1px solid #eef2f7; }
.md-panel-head h2 { margin: 0 0 3px; font-size: 17px; }
.md-panel-head p { margin: 0; font-size: 12px; color: #7b8a9a; }
.md-panel-close { border: none; background: transparent; font-size: 16px; color: #6b7a90; cursor: pointer; padding: 2px 4px; line-height: 1; }
.md-panel-body { padding: 14px 20px 18px; overflow: auto; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; align-content: start; }
.md-pcard { border: 1px solid #e8eff5; border-radius: 12px; padding: 10px 12px 12px; background: #fbfdff; min-width: 0; }
.md-pcard--wide { grid-column: 1 / -1; }
.md-pcard-title { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; font-size: 12.5px; font-weight: 800; color: #33495c; letter-spacing: .4px; }
.md-pcard-title span { font-size: 11px; font-weight: 500; color: #93a1af; letter-spacing: 0; }
.md-prow { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.md-prow + .md-prow { margin-top: 7px; }
.md-flabel { margin-right: 2px; font-size: 12px; font-weight: 800; color: #6b7a90; letter-spacing: .5px; }
.md-fbtn {
  display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 11px; border-radius: 9px;
  border: 1px solid #dbe7ee; background: #fff; color: #48606d;
  font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; transition: all .15s;
}
.md-fbtn:hover { border-color: var(--md-brand-4, #9de8d9); color: var(--md-brand-8, #0e8b74); background: #f2fbf8; }
.md-fbtn.on {
  background: linear-gradient(180deg, var(--md-brand-6, #84ccff), var(--md-brand-7, #6fbdf5));
  border-color: var(--md-brand-7, #6fbdf5); color: #0a4d8f;
  box-shadow: 0 5px 12px -6px color-mix(in srgb, var(--md-brand-7, #6fbdf5) 70%, transparent);
}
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
.md-input {
  height: 30px; min-width: 140px; flex: 1; padding: 0 9px; border-radius: 9px; border: 1px solid #dbe7ee;
  background: #fff; font: inherit; font-size: 12px; color: #33495c; box-sizing: border-box;
}
.md-input:focus { outline: none; border-color: var(--md-brand-6, #84ccff); }
.md-panel-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 20px; border-top: 1px solid #eef2f7; background: #fff; }
.md-btn {
  padding: 7px 14px; border-radius: 999px; border: 1px solid rgba(47, 111, 228, .22);
  background: #fff; color: #2f6fe4; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
  box-shadow: 0 6px 16px -10px rgba(45, 80, 140, .35);
}
.md-btn-primary {
  background: linear-gradient(135deg, var(--md-brand-6, #84ccff), var(--md-brand-7, #6fbdf5));
  border-color: var(--md-brand-7, #6fbdf5); color: #0a4d8f;
}
.ms-config-fab { position: fixed; right: 18px; bottom: 16px; z-index: 30; }
.ms-screen .md-btn-primary { color: #0a4d8f; }
@media (max-width: 720px) { .md-panel-body { grid-template-columns: 1fr; } .md-panel-mask { padding: 12px; } }


/* 区域文字位置可通过功能面板配置（默认底部居中） */
.ms-screen .ms-region-text {
  left: var(--rt-x, 50%); top: var(--rt-y, calc(100% - 24px)); bottom: auto;
  transform: translate(var(--rt-tx, -50%), var(--rt-ty, -100%));
  align-items: var(--rt-align, center); text-align: var(--rt-text-align, center);
  animation: msRegionTextPosIn calc(var(--ms-enter, 1.2s) * .27) cubic-bezier(.2,.8,.2,1) calc(var(--ms-enter, 1.2s) * .09) backwards;
}
@keyframes msRegionTextPosIn {
  from { opacity: 0; transform: translate(var(--rt-tx, -50%), var(--rt-ty, -100%)) translateY(10px); }
  to { opacity: 1; transform: translate(var(--rt-tx, -50%), var(--rt-ty, -100%)); }
}


/* 右上 / 右下等位置：禁止收缩换行成竖排，保持水平排版 */
.ms-screen .ms-region-text {
  width: max-content; max-width: calc(100% - 48px); white-space: nowrap;
}
.ms-screen .ms-region-text > * { white-space: nowrap; }

</style>
