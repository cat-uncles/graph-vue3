/**
 * 3D 地图主题色阶（与宿主设计 Token --td-brand-color-1..9 同名同序）。
 * 未传 palette 且宿主未定义 --td-brand-color-* 时回退到 DEFAULT_PALETTE（科技浅蓝）。
 */
export const PALETTE_KEYS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9'];

export const DEFAULT_PALETTE = {
  c1: '#f5fbff',
  c2: '#eaf6ff',
  c3: '#d7efff',
  c4: '#bfe4ff',
  c5: '#a3d8ff',
  c6: '#84ccff',
  c7: '#6fbdf5',
  c8: '#5faeee',
  c9: '#4f9de0'
};

/** 品牌预设：科技浅蓝 / 党中央红（保留青绿 / 丹霞红兼容旧配置） */
export const BRAND_PALETTES = {
  techBlue: {
    c1: '#f5fbff',
    c2: '#eaf6ff',
    c3: '#d7efff',
    c4: '#bfe4ff',
    c5: '#a3d8ff',
    c6: '#84ccff',
    c7: '#6fbdf5',
    c8: '#5faeee',
    c9: '#4f9de0'
  },
  partyRed: {
    c1: '#fff1f0',
    c2: '#ffd8d6',
    c3: '#ffb3b0',
    c4: '#ff8884',
    c5: '#f04a48',
    c6: '#d81e23',
    c7: '#b3141b',
    c8: '#8a0d14',
    c9: '#62070d'
  },
  jade: {
    c1: '#e9faf5',
    c2: '#c9f3e8',
    c3: '#9de8d9',
    c4: '#6bd9c5',
    c5: '#37cbae',
    c6: '#16c2a3',
    c7: '#12a98d',
    c8: '#0e8b74',
    c9: '#0a6f5d'
  },
  danxia: {
    c1: '#fbede8',
    c2: '#f6d8cd',
    c3: '#edb6a1',
    c4: '#e09177',
    c5: '#d27458',
    c6: '#c05a3d',
    c7: '#a94a2f',
    c8: '#8f3c25',
    c9: '#742e1b'
  }
};
