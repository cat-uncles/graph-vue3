<template>
  <div v-if="visible" class="map-feature-mask" @click.self="close">
    <section class="mf-panel" role="dialog" aria-modal="true" aria-label="功能面板">
      <header class="mf-head">
        <div>
          <h2>功能面板</h2>
          <p>开关与样式即时生效；出场动画点「刷新重播」</p>
        </div>
        <button type="button" class="mf-close" title="关闭功能面板" @click="close">✕</button>
      </header>
      <div class="mf-body">

          <div class="md-pcard md-pcard--wide">
            <div class="md-pcard-title">图层与板块文字<span>地图元素显隐 / 区域着色 / 板块文字与颜色</span></div>
            <div class="md-prow">
              <button type="button" class="md-fbtn" :class="{ on: state.showPillars }" :aria-pressed="state.showPillars" @click="state.showPillars = !state.showPillars" title="显示 / 隐藏柱状图（光柱及标签）">柱状图</button>
              <button type="button" class="md-fbtn" :class="{ on: state.showMarkers }" :aria-pressed="state.showMarkers" @click="state.showMarkers = !state.showMarkers" title="显示 / 隐藏标记点（样式：光点 / 图钉 / 图片标记）">标记点</button>
              <button type="button" class="md-fbtn" :class="{ on: state.showRipples }" :aria-pressed="state.showRipples" @click="state.showRipples = !state.showRipples" title="显示 / 隐藏扩散点（样式：波纹 / 雷达）">扩散点</button>
              <button type="button" class="md-fbtn" :class="{ on: state.showFlyLines }" :aria-pressed="state.showFlyLines" @click="state.showFlyLines = !state.showFlyLines" title="显示 / 隐藏轨迹飞线">轨迹飞线</button>
              <button type="button" class="md-fbtn" :class="{ on: state.showRegionColors }" :aria-pressed="state.showRegionColors" @click="state.showRegionColors = !state.showRegionColors" title="按 regionData 数据为地图板块着色 / 恢复默认单色">板块着色</button>
              <button type="button" class="md-fbtn" :class="{ on: state.innerWall !== false }" :aria-pressed="state.innerWall !== false" title="内部板块分界线围墙效果：开启为分界线向下挤出立体侧壁，关闭为原先的纯顶面分界线" @click="state.innerWall = state.innerWall === false">围墙效果</button>
            </div>
            <div class="md-prow">
              <span class="md-flabel">板块色阶</span>
              <label v-for="(c, i) in regionScaleSwatches" :key="'rsc' + i" class="md-color" :title="`板块着色色阶第 ${i + 1} 档（低 → 高）`">
                <input type="color" :value="c" @input="setRegionScaleColor(i, $event.target.value)" />
              </label>
              <button type="button" class="md-fbtn" :class="{ on: !state.regionColorScale }" title="板块色阶跟随当前主题色（c3 → c5 → c7 → c9）" @click="state.regionColorScale = null">跟随主题</button>
              <span class="md-flabel" style="font-weight:500;color:#93a1af;">{{ state.regionColorScale ? '自定义板块色组' : '默认主题色阶' }}</span>
            </div>
            <div class="md-prow">
              <span class="md-flabel">板块文字</span>
              <button type="button" class="md-fbtn" :class="{ on: state.showRegionLabels }" :aria-pressed="state.showRegionLabels" @click="state.showRegionLabels = !state.showRegionLabels" title="显示 / 隐藏板块名称文字">板块文字</button>
              <label class="md-range" title="地图文字大小倍率（板块 / 柱状图 / 标记 / 扩散点文字）">文字大小
                <input v-model.number="state.textSize" type="range" min="0.5" max="3" step="0.1" />
                <b>{{ state.textSize.toFixed(1) }}×</b>
              </label>
            </div>
            <div class="md-prow">
              <span class="md-flabel">板块文字样式</span>
              <button v-for="st in LABEL_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.regionLabelStyle === st.key }" :aria-pressed="state.regionLabelStyle === st.key" @click="state.regionLabelStyle = st.key" :title="`切换板块文字样式：${st.label}`">{{ st.label }}</button>
              <label class="md-color" title="地图文字颜色（板块名称 / 标记文字）">文字
                <input type="color" :value="state.textColor" @input="state.textColor = $event.target.value" />
              </label>
              <label class="md-color" title="地图文字描边颜色（可跟随主题色）">描边
                <input type="color" :value="state.textStrokeColor || '#4f9de0'" @input="state.textStrokeColor = $event.target.value" />
              </label>
              <button type="button" class="md-fbtn" :class="{ on: !state.textStrokeColor }" title="描边颜色跟随当前主题色" @click="state.textStrokeColor = ''">描边跟随主题</button>
            </div>
            <div class="md-prow">
              <span class="md-flabel">分块线</span>
              <label class="md-color" title="地图内部板块分块线颜色（支持自定义）">
                <input type="color" :value="toHex6(state.regionBorderColor || '#ffffff')" @input="state.regionBorderColor = $event.target.value" />
              </label>
              <button type="button" class="md-fbtn" :class="{ on: !state.regionBorderColor }" title="恢复默认白色分块线" @click="state.regionBorderColor = ''">默认白</button>
              <span class="md-flabel" style="font-weight:500;color:#93a1af;">{{ state.regionBorderColor ? '自定义分块线颜色' : '默认白色分块线' }}</span>
              <span class="md-flabel">浮起线</span>
              <label class="md-color" title="悬停浮起板块的描边颜色（与分块线分开控制）">
                <input type="color" :value="toHex6(state.liftBorderColor || '#ffffff')" @input="state.liftBorderColor = $event.target.value" />
              </label>
              <button type="button" class="md-fbtn" :class="{ on: !state.liftBorderColor }" title="恢复浮起板块默认白色描边" @click="state.liftBorderColor = ''">默认白</button>
              <span class="md-flabel" style="font-weight:500;color:#93a1af;">{{ state.liftBorderColor ? '自定义浮起线颜色' : '默认浮起描边' }}</span>
              <label class="md-color" title="最外层地图轮廓线 / 边流光颜色（支持自定义）">
                <input type="color" :value="toHex6(state.outerBorderColor || '#ffffff')" @input="state.outerBorderColor = $event.target.value" />
              </label>
              <button type="button" class="md-fbtn" :class="{ on: !state.outerBorderColor }" title="恢复默认主题外框线颜色" @click="state.outerBorderColor = ''">默认</button>
              <label class="md-range" title="最外层地图轮廓线 / 边流光粗细（0.5 ~ 6，默认 2.2）">外框线
                <input type="range" min="0.5" max="6" step="0.1" :value="state.outerBorderWidth == null ? 2.2 : state.outerBorderWidth" @input="state.outerBorderWidth = Number($event.target.value)" />
                <b>{{ Number(state.outerBorderWidth == null ? 2.2 : state.outerBorderWidth).toFixed(1) }}</b>
              </label>
            </div>
          </div>

          <div class="md-pcard">
            <div class="md-pcard-title">交互<span>悬停与提示</span></div>
            <div class="md-prow">
              <button type="button" class="md-fbtn" :class="{ on: state.showTooltip }" :aria-pressed="state.showTooltip" @click="state.showTooltip = !state.showTooltip" title="显示 / 隐藏悬停提示框 tooltip">提示框</button>
              <button type="button" class="md-fbtn" :class="{ on: state.liftOnHover }" :aria-pressed="state.liftOnHover" @click="state.liftOnHover = !state.liftOnHover" title="悬停板块时是否抬升浮起">地图浮起</button>
              <button type="button" class="md-fbtn" :class="{ on: state.hoverFocus }" :aria-pressed="state.hoverFocus" @click="state.hoverFocus = !state.hoverFocus" title="聚焦模式：悬停板块时只显示当前板块的柱状、散点等内容，其它板块淡出并隐藏">聚焦</button>
              <button type="button" class="md-fbtn" :class="{ on: state.showLegend }" :aria-pressed="state.showLegend" @click="state.showLegend = !state.showLegend" title="显示 / 隐藏右下角图例">图例</button>
              <button type="button" class="md-fbtn" :class="{ on: state.mapRevealInstant === true }" :aria-pressed="state.mapRevealInstant === true" title="快速入场：开启后跳过地图 / 背景 / 罗盘前奏，地图立即呈现并快速依次弹出光柱 / 标签 / 飞线；默认关闭为严格串行出场（切换后可点「刷新重播」查看）" @click="state.mapRevealInstant = state.mapRevealInstant !== true">快速入场</button>
              <button type="button" class="md-fbtn" :class="{ on: state.mapOnlyInstant === true }" :aria-pressed="state.mapOnlyInstant === true" title="纯地图快入场：开启后仅地图本体立即出现（不淡入），静态背景 / 罗盘 / 光柱 / 标记 / 标签 / 飞线 / 动态背景仍按顺序依次入场；默认关闭时地图也淡入（切换后可点「刷新重播」查看）" @click="state.mapOnlyInstant = state.mapOnlyInstant !== true">纯地图快入场</button>
            </div>
          </div>

          <div class="md-pcard md-pcard--wide">
            <div class="md-pcard-title">背景与环形样式<span>静态背景 / 动态背景 / 环形样式 / 统一大小</span></div>
            <div class="md-prow">
              <span class="md-flabel">静态背景</span>
              <button v-for="st in STATIC_BACKGROUND_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.staticBackgroundStyle === st.key }" :aria-pressed="state.staticBackgroundStyle === st.key" @click="state.staticBackgroundStyle = st.key" :title="`切换静态背景样式：${st.label}`">{{ st.label }}</button>
            </div>
            <div class="md-prow">
              <span class="md-flabel">动态背景</span>
              <button v-for="st in BACKGROUND_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.backgroundStyle === st.key }" :aria-pressed="state.backgroundStyle === st.key" @click="state.backgroundStyle = st.key" :title="`切换动态背景样式：${st.label}`">{{ st.label }}</button>
            </div>
            <div class="md-prow">
              <span class="md-flabel">环形样式</span>
              <button v-for="st in COMPASS_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.compassStyle === st.key }" :aria-pressed="state.compassStyle === st.key" @click="state.compassStyle = st.key" :title="`切换环形样式：${st.label}`">{{ st.label }}</button>
            </div>
            <div class="md-prow">
              <label class="md-range" title="环形样式大小（0.5 ~ 10×；控制科技罗盘 / 旋转光环半径与离地图距离）">环形大小
                <input v-model.number="state.decorSize" type="range" min="0.5" max="10" step="0.1" />
                <b>{{ state.decorSize.toFixed(1) }}×</b>
              </label>
              <label class="md-range" title="静态背景（网格 / 点阵网格）大小倍率（0.4 ~ 4×；与动态背景分开控制）">静态背景
                <input v-model.number="state.staticBgSize" type="range" min="0.4" max="4" step="0.05" />
                <b>{{ state.staticBgSize.toFixed(2) }}×</b>
              </label>
              <label class="md-range" title="动态背景（蜂窝 / 星点 / 脉冲 / 波纹）大小倍率（0.4 ~ 4×；与静态背景分开控制）">动态背景
                <input v-model.number="state.dynamicBgSize" type="range" min="0.4" max="4" step="0.05" />
                <b>{{ state.dynamicBgSize.toFixed(2) }}×</b>
              </label>
            </div>
          </div>

          <div class="md-pcard md-pcard--wide">
            <div class="md-pcard-title">场景特效<span>与地图同一 3D 空间，随旋转 / 倾斜 / 缩放同步</span></div>
            <div class="md-prow">
              <button type="button" class="md-fbtn" :class="{ on: state.sceneRain }" :aria-pressed="state.sceneRain" title="3D 场景下雨：世界空间内的斜向雨丝，随视角旋转 / 倾斜 / 缩放" @click="state.sceneRain = !state.sceneRain">下雨</button>
              <button type="button" class="md-fbtn" :class="{ on: state.sceneSnow }" :aria-pressed="state.sceneSnow" title="3D 场景下雪：世界空间内飘落的雪花" @click="state.sceneSnow = !state.sceneSnow">下雪</button>
              <button type="button" class="md-fbtn" :class="{ on: state.sceneWind }" :aria-pressed="state.sceneWind" title="3D 场景刮风：地图上方流动的风带" @click="state.sceneWind = !state.sceneWind">刮风</button>
              <button type="button" class="md-fbtn" :class="{ on: state.sceneSun }" :aria-pressed="state.sceneSun" title="3D 场景太阳：世界空间固定方位的高空太阳" @click="state.sceneSun = !state.sceneSun">太阳</button>
              <button type="button" class="md-fbtn" :class="{ on: state.sceneCloud }" :aria-pressed="state.sceneCloud" title="3D 场景多云：高空云团缓慢飘移" @click="state.sceneCloud = !state.sceneCloud">多云</button>
              <button type="button" class="md-fbtn" :class="{ on: state.sceneTech }" :aria-pressed="state.sceneTech" title="3D 场景科技数字：环绕地图的全息数字流" @click="state.sceneTech = !state.sceneTech">科技数字</button>
              <button type="button" class="md-fbtn" :class="{ on: state.sceneParticles }" :aria-pressed="state.sceneParticles" title="3D 场景上升粒子：从地图顶面升起的发光粒子" @click="state.sceneParticles = !state.sceneParticles">上升粒子</button>
            </div>
          </div>

          <div class="md-pcard md-pcard--wide">
            <div class="md-pcard-title">地图视角<span>预设角度 / 自定义俯仰与旋转（下钻 / 重置后保持）</span></div>
            <div class="md-prow">
              <span class="md-flabel">预设角度</span>
              <button v-for="p in VIEW_PRESETS" :key="p.key" type="button" class="md-fbtn" :class="{ on: state.viewPreset === p.key }" :aria-pressed="state.viewPreset === p.key" :title="`切换地图视角：${p.label}（俯仰 ${p.pitch} / 旋转 ${p.yaw}）`" @click="applyAnglePreset(p.key)">{{ p.label }}</button>
            </div>
            <div class="md-prow">
              <label class="md-range" title="俯仰角：0.22 ~ 1.42 rad（越大越接近俯视，越小越接近平视）">俯仰
                <input type="range" min="0.22" max="1.42" step="0.02" :value="state.viewPitch" @input="onAngleInput('pitch', $event.target.value)" />
                <b>{{ Number(state.viewPitch).toFixed(2) }}</b>
              </label>
              <label class="md-range" title="水平旋转角：-1.57 ~ 1.57 rad">旋转
                <input type="range" min="-1.57" max="1.57" step="0.02" :value="state.viewYaw" @input="onAngleInput('yaw', $event.target.value)" />
                <b>{{ Number(state.viewYaw).toFixed(2) }}</b>
              </label>
              <span v-if="state.viewPreset === 'custom'" class="md-flabel">自定义</span>
            </div>
          </div>

          <div class="md-pcard">
            <div class="md-pcard-title">标记点样式<span>点 / 图钉 / 图片</span></div>
            <div class="md-prow">
              <button v-for="st in MARKER_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.markerStyle === st.key }" :aria-pressed="state.markerStyle === st.key" @click="state.markerStyle = st.key" :title="`切换标记点样式：${st.label}`">{{ st.label }}</button>
            </div>
            <div class="md-prow">
              <button type="button" class="md-fbtn" :class="{ on: state.showMarkerLabels }" :aria-pressed="state.showMarkerLabels" @click="state.showMarkerLabels = !state.showMarkerLabels" title="显示 / 隐藏标记点 / 图片标记文字">标记文字</button>
              <button v-for="st in LABEL_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.markerLabelStyle === st.key }" :aria-pressed="state.markerLabelStyle === st.key" @click="state.markerLabelStyle = st.key" :title="`切换标记文字样式：${st.label}`">{{ st.label }}</button>
              <label class="md-range" title="调整标记点大小（光点 / 图钉 / 图片标记）">大小
                <input v-model.number="state.markerSize" type="range" min="0.5" max="4" step="0.1" />
                <b>{{ state.markerSize.toFixed(1) }}×</b>
              </label>
            </div>
          </div>

          <div class="md-pcard">
            <div class="md-pcard-title">扩散点样式<span>波纹 / 雷达</span></div>
            <div class="md-prow">
              <button v-for="st in RIPPLE_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.rippleStyle === st.key }" :aria-pressed="state.rippleStyle === st.key" @click="state.rippleStyle = st.key" :title="`切换扩散点样式：${st.label}`">{{ st.label }}</button>
            </div>
            <div class="md-prow">
              <button type="button" class="md-fbtn" :class="{ on: state.showRippleLabels }" :aria-pressed="state.showRippleLabels" @click="state.showRippleLabels = !state.showRippleLabels" title="显示 / 隐藏扩散点文字">扩散点文字</button>
              <button v-for="st in LABEL_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.rippleLabelStyle === st.key }" :aria-pressed="state.rippleLabelStyle === st.key" @click="state.rippleLabelStyle = st.key" :title="`切换扩散点文字样式：${st.label}`">{{ st.label }}</button>
              <label class="md-range" title="调整扩散点大小（波纹 / 雷达 / 脉冲）">大小
                <input v-model.number="state.rippleSize" type="range" min="0.5" max="4" step="0.1" />
                <b>{{ state.rippleSize.toFixed(1) }}×</b>
              </label>
            </div>
          </div>

          <div class="md-pcard">
            <div class="md-pcard-title">光柱样式<span>光束 / 星尘光柱 / 光锥</span></div>
            <div class="md-prow">
              <button v-for="st in PILLAR_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.pillarStyle === st.key }" :aria-pressed="state.pillarStyle === st.key" @click="state.pillarStyle = st.key" :title="`切换光柱样式：${st.label}`">{{ st.label }}</button>
            </div>
            <div class="md-prow">
              <span class="md-flabel">柱状图文字</span>
              <button type="button" class="md-fbtn" :class="{ on: state.showPillarLabels }" :aria-pressed="state.showPillarLabels" @click="state.showPillarLabels = !state.showPillarLabels" title="显示 / 隐藏柱状图（光柱）文字">显示标签</button>
              <button v-for="st in PILLAR_LABEL_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.pillarLabelStyle === st.key }" :aria-pressed="state.pillarLabelStyle === st.key" @click="state.pillarLabelStyle = st.key" :title="`切换柱状图文字标签样式：${st.label}（颜色跟随分组颜色）`">{{ st.label }}</button>
              <label class="md-color" title="柱状图文字标签主色（留空跟随分组颜色）">标签色
                <input type="color" :value="state.pillarLabelColor || '#5faeee'" @input="state.pillarLabelColor = $event.target.value" />
              </label>
              <button type="button" class="md-fbtn" :class="{ on: !state.pillarLabelColor }" title="柱状图文字标签颜色跟随分组颜色" @click="state.pillarLabelColor = ''; state.pillarLabelLight = ''">跟随分组</button>
            </div>
            <div class="md-prow">
              <label class="md-range" title="调整柱状图（光柱）大小：高度与落点尺寸">大小
                <input v-model.number="state.pillarSize" type="range" min="0.5" max="3" step="0.1" />
                <b>{{ state.pillarSize.toFixed(1) }}×</b>
              </label>
            </div>
          </div>

          <div class="md-pcard">
            <div class="md-pcard-title">飞线样式<span>轨迹飞线形态</span></div>
            <div class="md-prow">
              <button v-for="st in FLY_LINE_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.flyLineStyle === st.key }" :aria-pressed="state.flyLineStyle === st.key" @click="state.flyLineStyle = st.key" :title="`切换飞线样式：${st.label}`">{{ st.label }}</button>
            </div>
            <div class="md-prow">
              <label class="md-range" title="调整轨迹飞线大小：弧高 / 线宽 / 图标 / 光晕">大小
                <input v-model.number="state.flyLineSize" type="range" min="0.5" max="3" step="0.1" />
                <b>{{ state.flyLineSize.toFixed(1) }}×</b>
              </label>
            </div>
          </div>

          <div class="md-pcard">
            <div class="md-pcard-title">边流光样式<span>板块边缘流光</span></div>
            <div class="md-prow">
              <button v-for="st in EDGE_GLOW_STYLES" :key="st.key" type="button" class="md-fbtn" :class="{ on: state.edgeGlowStyle === st.key }" :aria-pressed="state.edgeGlowStyle === st.key" @click="state.edgeGlowStyle = st.key" :title="`切换边流光样式：${st.label}`">{{ st.label }}</button>
            </div>
            <div class="md-prow">
              <label class="md-range" title="调整边界流光大小：流光宽度与头部光晕">大小
                <input v-model.number="state.edgeGlowSize" type="range" min="0.5" max="3" step="0.1" />
                <b>{{ state.edgeGlowSize.toFixed(1) }}×</b>
              </label>
            </div>
          </div>

          <div class="md-pcard">
            <div class="md-pcard-title">材质贴图<span>NASA GIBS 真实地貌</span></div>
            <div class="md-prow">
              <button
                v-for="t in textureOptions"
                :key="t.key"
                type="button"
                class="md-fbtn"
                :class="{ on: state.texMode === t.key }"
                :aria-pressed="state.texMode === t.key"
                :title="t.source ? `来源：NASA GIBS · ${t.source}` : undefined"
                @click="state.texMode = t.key"
              >{{ t.label }}</button>
              <button type="button" class="md-fbtn" :class="{ on: state.texMode === 'off' }" :aria-pressed="state.texMode === 'off'" title="不使用材质贴图" @click="state.texMode = 'off'">无贴图</button>
            </div>
          </div>

          <div class="md-pcard md-pcard--wide">
            <div class="md-pcard-title">主题色<span>预设 / 自定义主色（自动生成明暗色阶）</span></div>
            <div class="md-prow">
              <button v-for="t in THEME_OPTIONS" :key="t.key" type="button" class="md-fbtn md-theme-btn" :class="{ on: state.theme === t.key }" :aria-pressed="state.theme === t.key" :title="`切换主题色：${t.label}`" @click="state.theme = t.key">
                <i class="md-theme-dot" :class="t.dot" />{{ t.label }}
              </button>
              <button type="button" class="md-fbtn md-theme-btn" :class="{ on: state.theme === 'custom' }" :aria-pressed="state.theme === 'custom'" title="自定义主题色（选主色自动生成整组色阶）" @click="state.theme = 'custom'">
                <i class="md-theme-dot" :style="customDotStyle" />自定义
              </button>
              <label v-if="state.theme === 'custom' && state.customPalette" class="md-color" title="选择主色后自动生成整组明暗色阶 c1 ~ c9">
                <input type="color" :value="state.customPalette.c6 || '#84ccff'" aria-label="自定义主题主色" @input="applyCustomBase($event.target.value)" />
              </label>
            </div>
            <div class="md-prow">
              <span class="md-flabel">工具栏</span>
              <button type="button" class="md-fbtn" :class="{ on: state.toolbarFollowTheme !== false }" :aria-pressed="state.toolbarFollowTheme !== false" title="右上角工具栏是否跟随主题色（关闭后使用固定默认配色）" @click="state.toolbarFollowTheme = state.toolbarFollowTheme === false">跟随主题</button>
              <span class="md-flabel" style="font-weight:500;color:#93a1af;">{{ state.toolbarFollowTheme === false ? '固定默认配色' : '工具栏随主题色变化' }}</span>
            </div>
            <div class="md-prow">
              <span class="md-flabel">底座</span>
              <button type="button" class="md-fbtn" :class="{ on: state.showBase !== false }" :aria-pressed="state.showBase !== false" title="显示 / 隐藏地图底部底座（无底座）" @click="state.showBase = state.showBase === false">显示底座</button>
              <template v-if="state.showBase !== false">
                <label class="md-color" title="地图底部深色底座颜色（支持自定义）">
                  <input type="color" :value="baseColorHex" @input="state.baseColor = $event.target.value" />
                </label>
                <button type="button" class="md-fbtn" :class="{ on: !state.baseColor }" title="底座颜色跟随主题深色自动推导" @click="state.baseColor = ''">跟随主题</button>
                <label class="md-range" title="底座透明度（0% 全透明 → 100% 不透明）">透明
                  <input type="range" min="0.1" max="1" step="0.05" :value="state.baseOpacity == null ? 1 : state.baseOpacity" @input="state.baseOpacity = Number($event.target.value)" />
                  <b>{{ Math.round((state.baseOpacity == null ? 1 : state.baseOpacity) * 100) }}%</b>
                </label>
              </template>
              <span class="md-flabel" style="font-weight:500;color:#93a1af;">{{ state.showBase === false ? '无底座' : (state.baseColor ? '自定义底座颜色' : '主题深色底座') }}</span>
            </div>
            <div class="md-prow">
              <span class="md-flabel">透明度</span>
              <label class="md-range" title="主题色透明度（0% 全透明 → 100% 不透明），作用于地图面色 / 侧墙 / 悬停 / 阴影 / 背景与组件 DOM 样式">
                <input type="range" min="0.1" max="1" step="0.05" :value="state.themeAlpha == null ? 1 : state.themeAlpha" @input="state.themeAlpha = Number($event.target.value)" />
                <b>{{ Math.round((state.themeAlpha == null ? 1 : state.themeAlpha) * 100) }}%</b>
              </label>
              <span class="md-flabel" style="font-weight:500;color:#93a1af;">{{ state.themeAlpha == null || Number(state.themeAlpha) >= 1 ? '不透明' : '主题色带透明度（地图面色 / 侧墙 / 阴影 / 背景同透）' }}</span>
            </div>
            <div class="md-prow">
              <span class="md-flabel">地图</span>
              <button type="button" class="md-fbtn" :class="{ on: state.mapGradient !== false }" :aria-pressed="state.mapGradient !== false" title="地图顶面使用渐变色（关闭为单色底色）" @click="state.mapGradient = state.mapGradient === false">渐变色</button>
              <template v-if="state.mapGradient !== false">
                <label class="md-color" title="地图渐变起点颜色">起
                  <input type="color" :value="gradientColorAt(0)" @input="setGradientStop(0, $event.target.value)" />
                </label>
                <label class="md-color" title="地图渐变终点颜色">止
                  <input type="color" :value="gradientColorAt(1)" @input="setGradientStop(1, $event.target.value)" />
                </label>
                <button type="button" class="md-fbtn" :class="{ on: !state.mapGradientColors }" title="地图渐变色跟随主题色（c4 → 底色 → c7）" @click="state.mapGradientColors = null">跟随主题</button>
                <button type="button" class="md-fbtn" title="快速设置 黄 → 蓝 渐变" @click="state.mapGradientColors = ['#f7d94c', '#2f6fe4']">黄 → 蓝</button>
                <button type="button" class="md-fbtn" title="快速设置 青 → 紫 渐变" @click="state.mapGradientColors = ['#4fe0ff', '#7a5af8']">青 → 紫</button>
              </template>
              <span class="md-flabel" style="font-weight:500;color:#93a1af;">{{ state.mapGradient === false ? '单色底色' : (state.mapGradientColors ? '自定义渐变色' : '主题渐变（c4 → 底色 → c7）') }}</span>
            </div>
          </div>
          <div class="md-pcard md-pcard--wide">
            <div class="md-pcard-title">当前区域文字<span>显隐 / 中文 / 英文 / 辅助文字（所在区域）/ 样式 / 位置</span></div>
            <div class="md-prow">
              <button type="button" class="md-fbtn" :class="{ on: state.regionText.show !== false }" @click="state.regionText.show = state.regionText.show === false">显示 / 隐藏</button>
              <button type="button" class="md-fbtn" :class="{ on: state.regionText.showMain !== false }" title="显示 / 隐藏中文主标题" @click="state.regionText.showMain = state.regionText.showMain === false">中文主标题</button>
              <button type="button" class="md-fbtn" :class="{ on: state.regionText.showSub !== false }" title="显示 / 隐藏英文副标题" @click="state.regionText.showSub = state.regionText.showSub === false">英文副标题</button>
              <button type="button" class="md-fbtn" :class="{ on: !!state.regionText.auxText }" title="显示 / 隐藏辅助文字（所在区域）" @click="toggleRegionAux">所在区域（辅助文字）</button>
              <button type="button" class="md-fbtn" :class="{ on: !!state.regionText.shadow }" title="区域文字阴影开关（默认关闭）" @click="state.regionText.shadow = !state.regionText.shadow">阴影：{{ state.regionText.shadow ? '开' : '关' }}</button>
            </div>
            <div class="md-prow">
              <span class="md-flabel">文字位置</span>
              <button v-for="p in regionPositions" :key="p.key" type="button" class="md-fbtn" :class="{ on: Number(state.regionText.posX) === p.x && Number(state.regionText.posY) === p.y }" :title="`移动区域文字到${p.label}`" @click="setRegionPos(p.x, p.y)">{{ p.label }}</button>
            </div>
            <div class="md-prow">
              <label class="md-range" title="水平位置 X（0 ~ 100%）">X
                <input type="range" min="0" max="100" step="1" :value="state.regionText.posX" @input="state.regionText.posX = $event.target.value" />
                <b>{{ state.regionText.posX }}%</b>
              </label>
              <label class="md-range" title="垂直位置 Y（0 ~ 100%）">Y
                <input type="range" min="0" max="100" step="1" :value="state.regionText.posY" @input="state.regionText.posY = $event.target.value" />
                <b>{{ state.regionText.posY }}%</b>
              </label>
            </div>
            <div class="md-prow">
              <span class="md-flabel">内容与显示项</span>
              <span class="md-flabel" style="font-weight:500;color:#93a1af;">中文主标题 / 英文副标题 / 辅助文字内容均可自定义</span>
            </div>
            <div class="md-prow">
              <span class="md-flabel">辅助文字（所在区域）</span>
              <input class="md-input" type="text" :value="state.regionText.auxText" placeholder="如：所在区域（留空不显示）" @input="state.regionText.auxText = $event.target.value" />
              <span class="md-flabel">中文主标题</span>
              <input class="md-input" type="text" :value="state.regionText.text" placeholder="留空自动显示当前区域名" @input="state.regionText.text = $event.target.value" />
              <span class="md-flabel">英文副标题</span>
              <input class="md-input" type="text" :value="state.regionText.subText" placeholder="留空自动生成英文 / 不显示" @input="state.regionText.subText = $event.target.value" />
            </div>
            <div class="md-prow">
              <label class="md-range" title="主标题大小">主标题
                <input type="range" min="18" max="100" step="1" :value="state.regionText.size" @input="state.regionText.size = $event.target.value" />
                <b>{{ state.regionText.size }}px</b>
              </label>
              <label class="md-range" title="主标题字重">字重
                <input type="range" min="400" max="900" step="50" :value="state.regionText.weight" @input="state.regionText.weight = $event.target.value" />
                <b>{{ state.regionText.weight }}</b>
              </label>
              <label class="md-range" title="主标题字距">字距
                <input type="range" min="0" max="20" step="0.5" :value="state.regionText.letterSpacing" @input="state.regionText.letterSpacing = $event.target.value" />
                <b>{{ state.regionText.letterSpacing }}px</b>
              </label>
              <label class="md-range" title="英文副标题大小">英文大小
                <input type="range" min="8" max="30" step="1" :value="state.regionText.subSize" @input="state.regionText.subSize = $event.target.value" />
                <b>{{ state.regionText.subSize }}px</b>
              </label>
              <label class="md-range" title="英文字距">英文字距
                <input type="range" min="0" max="10" step="0.2" :value="state.regionText.subLetterSpacing" @input="state.regionText.subLetterSpacing = $event.target.value" />
                <b>{{ state.regionText.subLetterSpacing }}px</b>
              </label>
              <label class="md-range" title="辅助文字大小">辅助大小
                <input type="range" min="8" max="28" step="1" :value="state.regionText.auxSize" @input="state.regionText.auxSize = $event.target.value" />
                <b>{{ state.regionText.auxSize }}px</b>
              </label>
            </div>
            <div class="md-prow">
              <label class="md-color" title="主标题颜色">主色
                <input type="color" :value="state.regionText.color || '#ffffff'" @input="state.regionText.color = $event.target.value" />
              </label>
              <label class="md-color" title="英文副标题颜色">英色
                <input type="color" :value="state.regionText.subColor || '#ffffff'" @input="state.regionText.subColor = $event.target.value" />
              </label>
              <label class="md-color" title="辅助文字颜色">辅色
                <input type="color" :value="state.regionText.auxColor || '#ffffff'" @input="state.regionText.auxColor = $event.target.value" />
              </label>
              <button type="button" class="md-fbtn" title="恢复默认白色" @click="state.regionText.color = '#ffffff'; state.regionText.subColor = '#ffffff'; state.regionText.auxColor = '#ffffff'">默认白</button>
              <label class="md-color" title="主标题颜色留空跟随主题色" style="gap:4px;">主题色
                <button type="button" class="md-fbtn" :class="{ on: !state.regionText.color }" title="主标题颜色跟随当前主题色" @click="state.regionText.color = ''">跟随主题</button>
              </label>
              <template v-if="state.regionText.shadow">
                <label class="md-range" title="阴影模糊">阴影模糊
                  <input type="range" min="0" max="30" step="1" :value="state.regionText.shadowBlur" @input="state.regionText.shadowBlur = $event.target.value" />
                  <b>{{ state.regionText.shadowBlur }}px</b>
                </label>
                <label class="md-color" title="阴影颜色">阴影色
                  <input type="color" :value="state.regionText.shadowColor || '#031a30'" @input="state.regionText.shadowColor = $event.target.value" />
                </label>
              </template>
            </div>
          </div>
      </div>
      <footer class="mf-foot">
        <button type="button" class="mf-btn" title="关闭功能面板" @click="close">关闭</button>
        <button type="button" class="mf-btn mf-btn-primary" title="按当前开关与样式重播整套出场动画（不清空按钮状态）" @click="$emit('refresh'); close()">刷新重播</button>
      </footer>
    </section>
  </div>
</template>

<script>
import { toHex6 } from '../utils/color';
const LABEL_STYLES = [
  { key: 'plain', label: '纯文字' }, { key: 'pill', label: '胶囊' }, { key: 'tech', label: '科技' }
];
const PILLAR_LABEL_STYLES = [
  { key: 'pill', label: '胶囊' }, { key: 'tech', label: '科技' }, { key: 'pointer', label: '气泡' }
];
const MARKER_STYLES = [
  { key: 'dot', label: '光点' }, { key: 'pin', label: '图钉' }, { key: 'image', label: '图片标记' }
];
const RIPPLE_STYLES = [
  { key: 'wave', label: '波纹' }, { key: 'radar', label: '雷达' }
];
const PILLAR_STYLES = [
  { key: 'beam', label: '光束' }, { key: 'stardust', label: '星尘光柱' }, { key: 'cone', label: '光锥' }
];
const FLY_LINE_STYLES = [
  { key: 'comet', label: '流星' }, { key: 'dash', label: '虚线' }, { key: 'pulse', label: '光点' },
  { key: 'plane', label: '飞机' }, { key: 'double', label: '双向流星' }
];
const EDGE_GLOW_STYLES = [
  { key: 'flow', label: '流光' }, { key: 'breath', label: '呼吸' }, { key: 'dash', label: '虚线' }, { key: 'none', label: '无' }
];
const BACKGROUND_STYLES = [
  { key: 'hex', label: '蜂窝' }, { key: 'dots', label: '星点' }, { key: 'pulse', label: '脉冲' }, { key: 'rings', label: '波纹' }, { key: 'none', label: '无' }
];
const STATIC_BACKGROUND_STYLES = [
  { key: 'grid', label: '网格' }, { key: 'dotGrid', label: '点阵网格' }, { key: 'none', label: '无' }
];
const COMPASS_STYLES = [
  { key: 'hud', label: '科技罗盘' }, { key: 'rotate', label: '旋转光环' }, { key: 'none', label: '无' }
];
const VIEW_PRESETS = [
  { key: 'default', label: '默认', pitch: 0.92, yaw: 0 },
  { key: 'top', label: '俯视', pitch: 1.32, yaw: 0 },
  { key: 'tilt', label: '斜视', pitch: 0.68, yaw: 0 },
  { key: 'low', label: '低视角', pitch: 0.48, yaw: 0 },
  { key: 'side', label: '侧视', pitch: 0.85, yaw: 0.55 }
];
const THEME_OPTIONS = [
  { key: 'techBlue', label: '科技浅蓝', dot: 'tech-blue' },
  { key: 'partyRed', label: '党中央红', dot: 'party-red' },
  { key: 'jade', label: '青绿', dot: 'jade' }
];
const parseHex = (hex) => {
  const h = String(hex || '').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mixHex = (a, b, t) => {
  const A = parseHex(a), B = parseHex(b);
  const m = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return '#' + m.map((v) => v.toString(16).padStart(2, '0')).join('');
};
const luminance = (hex) => {
  const [r, g, b] = parseHex(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
};
// 由主色生成整组色阶：浅色主题 c1 最浅 → c9 最深；深色主题（c1 比 c9 暗）反向生成深色面板 + 亮色点缀
const buildPaletteFromBase = (base, cur) => {
  const dark = cur && cur.c1 && cur.c9 && luminance(cur.c1) < luminance(cur.c9);
  if (dark) {
    return {
      c1: mixHex(base, '#000000', 0.88), c2: mixHex(base, '#000000', 0.80),
      c3: mixHex(base, '#000000', 0.68), c4: mixHex(base, '#000000', 0.55),
      c5: mixHex(base, '#000000', 0.38), c6: base,
      c7: mixHex(base, '#ffffff', 0.38), c8: mixHex(base, '#000000', 0.12),
      c9: mixHex(base, '#000000', 0.32)
    };
  }
  return {
    c1: mixHex(base, '#ffffff', 0.92), c2: mixHex(base, '#ffffff', 0.82),
    c3: mixHex(base, '#ffffff', 0.68), c4: mixHex(base, '#ffffff', 0.50),
    c5: mixHex(base, '#ffffff', 0.32), c6: base,
    c7: mixHex(base, '#000000', 0.12), c8: mixHex(base, '#000000', 0.28),
    c9: mixHex(base, '#000000', 0.45)
  };
};

export default {
  name: 'MapFeaturePanel',
  props: {
    visible: { type: Boolean, default: false },
    state: { type: Object, required: true },
    textureOptions: { type: Array, default: () => [] },
    /** 板块着色默认色阶（未自定义时显示的色组，如主题 c3 → c5 → c7 → c9） */
    regionScaleDefault: { type: Array, default: () => ['#d7efff', '#a3d8ff', '#84ccff', '#4f9de0'] },
    /** 当前主题色阶（用于地图渐变默认起止色显示） */
    palette: { type: Object, default: null }
  },
  computed: {
    regionScaleSwatches() {
      const cur = this.state.regionColorScale;
      if (Array.isArray(cur) && cur.length) return cur;
      const def = Array.isArray(this.regionScaleDefault) ? this.regionScaleDefault : [];
      return def.length ? def : ['#d7efff', '#a3d8ff', '#84ccff', '#4f9de0'];
    },
    baseColorHex() {
      if (this.state.baseColor) return toHex6(this.state.baseColor, '#102a36');
      const p = this.palette || {};
      return toHex6(mixHex(p.c9 || '#0a7a66', '#041018', 0.55), '#102a36');
    },
    customDotStyle() {
      const p = this.state.customPalette || {};
      return { background: `linear-gradient(135deg, ${p.c3 || '#c7e7ff'}, ${p.c7 || '#4f9de0'})` };
    }
  },
  data() {
    return {
      LABEL_STYLES, PILLAR_LABEL_STYLES, MARKER_STYLES, RIPPLE_STYLES,
      PILLAR_STYLES, FLY_LINE_STYLES, EDGE_GLOW_STYLES,
      BACKGROUND_STYLES, STATIC_BACKGROUND_STYLES, COMPASS_STYLES,
      VIEW_PRESETS, THEME_OPTIONS,
      regionPositions: [
        { key: 'bl', label: '左下角', x: 0, y: 100 },
        { key: 'tl', label: '左上角', x: 0, y: 0 },
        { key: 'tc', label: '中间上', x: 50, y: 0 },
        { key: 'tr', label: '右上角', x: 100, y: 0 },
        { key: 'bc', label: '中间下', x: 50, y: 100 },
        { key: 'br', label: '右下角', x: 100, y: 100 }
      ]
    };
  },
  methods: {
    close() { this.$emit('close'); },
    toHex6(c) { return toHex6(c, '#ffffff'); },
    gradientColorAt(i) {
      const cur = this.state.mapGradientColors;
      if (Array.isArray(cur) && cur.length >= 2) return toHex6(cur[Math.min(i, cur.length - 1)]);
      const p = this.palette || {};
      if (i === 0) return toHex6(p.c4, '#d3eaff');
      return toHex6(p.c7, '#6fbdf5');
    },
    setGradientStop(i, val) {
      const cur = Array.isArray(this.state.mapGradientColors) && this.state.mapGradientColors.length >= 2
        ? this.state.mapGradientColors.slice()
        : [this.gradientColorAt(0), this.gradientColorAt(1)];
      cur[i] = val;
      this.state.mapGradientColors = cur;
    },
    applyCustomBase(val) {
      const next = buildPaletteFromBase(val, this.state.customPalette);
      this.state.customPalette = next;
    },
    setRegionScaleColor(index, val) {
      const base = this.regionScaleSwatches.slice();
      base[index] = val;
      this.state.regionColorScale = base;
    },
    toggleRegionAux() {
      const rt = this.state.regionText;
      rt.auxText = rt.auxText ? '' : '所在区域';
    },
    setRegionPos(x, y) {
      const rt = this.state.regionText;
      rt.posX = x;
      rt.posY = y;
    },
    applyAnglePreset(key) {
      const p = VIEW_PRESETS.find((x) => x.key === key);
      if (!p) return;
      this.state.viewPreset = key;
      this.state.viewPitch = p.pitch;
      this.state.viewYaw = p.yaw;
      this.$emit('angle-change');
    },
    onAngleInput(type, val) {
      const n = Number(val);
      if (!Number.isFinite(n)) return;
      if (type === 'pitch') this.state.viewPitch = Math.max(0.22, Math.min(1.42, n));
      else this.state.viewYaw = Math.max(-1.57, Math.min(1.57, n));
      this.state.viewPreset = 'custom';
      this.$emit('angle-change');
    }
  }
};
</script>

<style>
.map-feature-mask {
  position: fixed; inset: 0; z-index: 4000; display: flex; align-items: center; justify-content: center;
  padding: 24px; background: rgba(12, 28, 42, .46); box-sizing: border-box;
}
.mf-panel {
  width: min(980px, 100%); max-height: 88vh; display: flex; flex-direction: column;
  background: #fff; border-radius: 18px; overflow: hidden; box-shadow: 0 30px 70px -20px rgba(12, 28, 42, .5);
  color: #1f2d3d; font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
}
.mf-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 16px 20px 13px; border-bottom: 1px solid #eef2f7; }
.mf-head h2 { margin: 0 0 3px; font-size: 17px; }
.mf-head p { margin: 0; font-size: 12px; color: #7b8a9a; }
.mf-close { border: none; background: transparent; font-size: 16px; color: #6b7a90; cursor: pointer; padding: 2px 4px; line-height: 1; }
.mf-body { padding: 14px 20px 18px; overflow: auto; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; align-content: start; }
.mf-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 20px; border-top: 1px solid #eef2f7; background: #fff; }
/* map DOM classes used inside slot/body to shared light style */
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
.md-fbtn:hover { border-color: #bfe4ff; color: #5faeee; background: #f2fbff; }
.md-fbtn.on { background: linear-gradient(180deg, #84ccff, #6fbdf5); border-color: #6fbdf5; color: #0a4d8f; box-shadow: 0 5px 12px -6px rgba(111, 189, 245, .7); }
.md-range {
  display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 8px;
  border-radius: 9px; border: 1px solid #dbe7ee; background: #fff;
  font-size: 12px; font-weight: 700; color: #48606d; white-space: nowrap;
}
.md-range input[type="range"] { width: 72px; margin: 0; accent-color: #84ccff; cursor: pointer; }
.md-range b { min-width: 34px; text-align: right; font-weight: 800; color: #5faeee; font-variant-numeric: tabular-nums; }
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
.md-input:focus { outline: none; border-color: #84ccff; }
.mf-btn {
  padding: 7px 14px; border-radius: 999px; border: 1px solid rgba(47, 111, 228, .22);
  background: #fff; color: #2f6fe4; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
  box-shadow: 0 6px 16px -10px rgba(45, 80, 140, .35);
}
.mf-btn-primary { background: linear-gradient(135deg, #84ccff, #6fbdf5); border-color: #6fbdf5; color: #0a4d8f; }

.md-theme-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; border: 1px solid rgba(0, 0, 0, .08); }
.md-theme-dot.tech-blue { background: linear-gradient(135deg, #c7e7ff, #4f9de0); }
.md-theme-dot.party-red { background: linear-gradient(135deg, #ff8884, #8a0d14); }
.md-theme-dot.jade { background: linear-gradient(135deg, #bff7ea, #16c2a3); }
@media (max-width: 720px) { .mf-body { grid-template-columns: 1fr; } .map-feature-mask { padding: 12px; } }
</style>
