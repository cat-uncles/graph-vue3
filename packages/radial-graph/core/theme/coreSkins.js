/**
 * 圆心区域皮肤：中心镂空底色、环形轨道各层配色、校徽尺寸、校名文案框配色。
 * 供 engine/core.js 使用；校徽尺寸 = CTRL.coreEmblemScale × skin.emblemScale。
 */
export const CORE_SKINS = {
  light: {
    emblemScale: 1,
    /** 中心镂空（校徽底）径向渐变三档颜色 */
    hole: ['#ffffff', '#f0f5ff', '#e6eefb'],
    ring: {
      dark: 0x060e18,
      steel: 0x8fa1b0,
      hi: 0xe6f0f8,
      hotA: 0x1d56c8,
      hotB: 0x4b81ff,
      hotHi: 0xf0f5ff,
      line: 0x2f6fe4
    },
    title: {
      bg: 'rgba(255,255,255,.96)',
      border: 'rgba(75,129,255,.42)',
      text: '#2158c4',
      hotBorder: 'rgba(29,86,200,1)',
      hotText: '#1d56c8'
    }
  },

  dark: {
    emblemScale: 1,
    hole: ['#101c30', '#16233a', '#1b2b46'],
    ring: {
      dark: 0x02060c,
      steel: 0x51637a,
      hi: 0xa9bdd4,
      hotA: 0x2f6fe4,
      hotB: 0x7aa3ff,
      hotHi: 0xdbe9ff,
      line: 0x4b81ff
    },
    title: {
      bg: 'rgba(27,43,70,.96)',
      border: 'rgba(75,129,255,.6)',
      text: '#dbe9ff',
      hotBorder: 'rgba(122,163,255,1)',
      hotText: '#ffffff'
    }
  }
};
