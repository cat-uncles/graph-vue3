<template>
  <!-- 首页不显示左侧悬浮导航，正常内边距即可 -->
  <div class="home">
    <header class="home-head">
      <h1>图谱展示</h1>
      <p>一个图谱一张卡片，选择演示模式开始预览</p>
    </header>

    <section class="cards">
      <!-- 一个图谱 = 一张卡片：新增图谱时往 graphs 里加一项即可 -->
      <article v-for="g in graphs" :key="g.key" class="card">
        <div class="card-visual" :style="{ background: g.visual }">
          <span class="card-tag">{{ g.tag }}</span>
          <span class="card-mark">{{ g.short }}</span>
        </div>
        <div class="card-body">
          <h2>{{ g.name }}</h2>
          <p class="card-desc">{{ g.desc }}</p>
          <div class="card-actions">
            <router-link v-for="m in g.modes" :key="m.to" :to="m.to" class="mode-btn">
              {{ m.label }}
            </router-link>
          </div>
          <div v-if="g.stressModes && g.stressModes.length" class="card-actions card-actions-sub">
            <router-link v-for="m in g.stressModes" :key="m.to" :to="m.to" class="mode-btn ghost">
              {{ m.label }}
            </router-link>
          </div>
        </div>
      </article>
    </section>
  </div>
</template>

<script>
export default {
  name: 'Home',
  data() {
    return {
      graphs: [
        {
          key: 'radial',
          short: 'R',
          name: '径向关系图谱',
          tag: 'Canvas 2D',
          desc: '分组 → 主题 → 事项 → 资源 → 结果的多列关系图谱；支持搜索、连线、拖拽、导出、鸟瞰图。',
          visual: 'linear-gradient(135deg,#eaf2ff 0%,#c9ddff 100%)',
          modes: [
            { label: '固定高度', to: '/fixed' },
            { label: '固定高度 · 圆心', to: '/fixed-core' },
            { label: '全量展开', to: '/list' },
            { label: '异形节点 · 固定', to: '/skin-graph/fixed' },
            { label: '异形节点 · 全量', to: '/skin-graph/list' },
            { label: '异形卡片', to: '/skins' },
            { label: '外框画册', to: '/skins-framed' }
          ],
          stressModes: [
            { label: '压测 · 固定高度', to: '/stress/fixed' },
            { label: '压测 · 全量展开', to: '/stress/list' }
          ]
        },
        {
          key: 'map3d',
          short: '3D',
          name: '3D 区域地图',
          tag: 'Canvas 2D',
          desc: '软件 3D 渲染的行政区划地图：立体顶面 + 挤出侧墙、真实材质贴图、光柱 / 标记 / 飞线、多级下钻、360° 旋转与缩放；含广东、全国两张地图、1000 条数据压测、1:1 复刻的数据大屏示例及参考双高平台 /#/admin/board 的双高院校地图案例。',
          visual: 'linear-gradient(135deg,#e9faf5 0%,#9de8d9 100%)',
          modes: [
            { label: '广东地图', to: '/map-3d' },
            { label: '中国地图', to: '/map-3d/china' },
            { label: '大数据测试', to: '/map-3d/bigdata' },
            { label: '数据大屏', to: '/map-3d/screen' },
            { label: '双高地图', to: '/map-3d/board' }
          ]
        }
        ,
        {
          key: 'org',
          short: 'ORG',
          name: '组织架构图谱',
          tag: 'Canvas 2D',
          desc: '照搬双高平台管理端 /admin/graph：院校 → 一级建设任务 → 二级任务点 → 目标（要点 / 成果 / 绩效 / 资金）→ 佐证材料的树形组织架构图谱；支持多视图分组、筛选、展开收起动画、鸟瞰图、详情抽屉与导出。',
          visual: 'linear-gradient(135deg,#e9faf5 0%,#9de8d9 100%)',
          modes: [
            { label: '全省 20 所', to: '/org-graph' },
            { label: '单校图谱', to: '/org-graph/school' },
            { label: '性能压测', to: '/org-graph/stress' }
          ]
        }
        /* 新图谱在这里追加一张卡片，例如：
        {
          key: 'three',
          short: '3D',
          name: '三维图谱',
          tag: 'Three.js',
          desc: '……',
          visual: 'linear-gradient(135deg,#e8fff4 0%,#c4f0dc 100%)',
          modes: [{ label: '进入', to: '/three' }]
        }
        */
      ]
    };
  }
};
</script>

<style scoped>
.home {
  height: 100%;
  overflow: auto;
  /* 左内边距见模板内联样式（避开 px→vw 转换） */
  padding: 64px clamp(20px, 6vw, 96px);
  box-sizing: border-box;
  background: radial-gradient(1200px 600px at 15% 0%, #f2f7ff 0%, #e9eef7 55%, #eef2f7 100%);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  color: #1f2d3d;
}

.home-head {
  margin-bottom: 40px;
}

.home-head h1 {
  margin: 0 0 10px;
  font-size: clamp(26px, 3vw, 36px);
  letter-spacing: 2px;
}

.home-head p {
  margin: 0;
  color: #6b7a90;
  font-size: 14px;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 360px));
  gap: clamp(18px, 2vw, 28px);
}

.card {
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  overflow: hidden;
  background: #fff;
  box-shadow: 0 10px 30px rgba(45, 80, 140, 0.12);
  border: 1px solid rgba(75, 129, 255, 0.12);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.card:hover {
  transform: translateY(-4px);
  box-shadow: 0 18px 44px rgba(45, 80, 140, 0.2);
}

.card-visual {
  position: relative;
  height: 132px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.card-tag {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.8);
  color: #2f6fe4;
  font-size: 11px;
  font-weight: 700;
}

.card-mark {
  font-size: 42px;
  font-weight: 800;
  color: rgba(47, 111, 228, 0.35);
  letter-spacing: 2px;
}

.card-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: 18px 18px 16px;
}

.card-body h2 {
  margin: 0 0 8px;
  font-size: 18px;
}

.card-desc {
  flex: 1;
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 1.7;
  color: #6b7a90;
}

.card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.mode-btn {
  padding: 8px 16px;
  border-radius: 10px;
  background: linear-gradient(180deg, #7aa3ff, #3a6fe6);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
  box-shadow: 0 6px 16px rgba(58, 111, 230, 0.28);
  transition: filter 0.16s ease;
}

.mode-btn:hover {
  filter: brightness(1.06);
}

/* 压测入口：同样用按钮，弱化为描边样式，与主演示按钮区分 */
.card-actions-sub {
  margin-top: 10px;
}

.mode-btn.ghost {
  background: #eef4ff;
  color: #2f6fe4;
  box-shadow: none;
  border: 1px solid rgba(75, 129, 255, 0.28);
}

.mode-btn.ghost:hover {
  background: #e2edff;
}
</style>
