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
          </div>

          <div class="md-pcard">
            <div class="md-pcard-title">交互<span>悬停与提示</span></div>
            <div class="md-prow">
              <button type="button" class="md-fbtn" :class="{ on: state.showTooltip }" :aria-pressed="state.showTooltip" @click="state.showTooltip = !state.showTooltip" title="显示 / 隐藏悬停提示框 tooltip">提示框</button>
              <button type="button" class="md-fbtn" :class="{ on: state.liftOnHover }" :aria-pressed="state.liftOnHover" @click="state.liftOnHover = !state.liftOnHover" title="悬停板块时是否抬升浮起">地图浮起</button>
              <button type="button" class="md-fbtn" :class="{ on: state.hoverFocus }" :aria-pressed="state.hoverFocus" @click="state.hoverFocus = !state.hoverFocus" title="聚焦模式：悬停板块时只显示当前板块的柱状、散点等内容，其它板块淡出并隐藏">聚焦</button>
              <button type="button" class="md-fbtn" :class="{ on: state.showLegend }" :aria-pressed="state.showLegend" @click="state.showLegend = !state.showLegend" title="显示 / 隐藏右下角图例">图例</button>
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

          <div class="md-pcard">
            <div class="md-pcard-title">主题色<span>品牌色阶</span></div>
            <div class="md-prow">
              <button type="button" class="md-fbtn md-theme-btn" :class="{ on: state.theme === 'techBlue' }" :aria-pressed="state.theme === 'techBlue'" title="切换主题色：科技浅蓝" @click="state.theme = 'techBlue'"><i class="md-theme-dot tech-blue" />科技浅蓝</button>
              <button type="button" class="md-fbtn md-theme-btn" :class="{ on: state.theme === 'partyRed' }" :aria-pressed="state.theme === 'partyRed'" title="切换主题色：党中央红" @click="state.theme = 'partyRed'"><i class="md-theme-dot party-red" />党中央红</button>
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
  { key: 'techBlue', label: '科技浅蓝' }, { key: 'partyRed', label: '党中央红' }, { key: 'jade', label: '青绿' }
];

export default {
  name: 'MapFeaturePanel',
  props: {
    visible: { type: Boolean, default: false },
    state: { type: Object, required: true },
    textureOptions: { type: Array, default: () => [] }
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
  padding: 24px; background: rgba(12, 28, 42, .42); backdrop-filter: blur(2px); box-sizing: border-box;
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
