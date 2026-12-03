/**
 * 轨道皮肤（三列轨道）：道砟 / 枕木 / 钢轨各层配色 + 线宽倍率。
 * 供 engine/rails.js 的 drawRails 使用。`widthScale` 会乘到所有线宽上（不改变轨道中心线）。
 */
export const TRACK_SKINS = {
  light: {
    widthScale: 1,
    bed: [0x0a1522, 0x27405a, 0x35516c], // 道砟三层（外→内）
    bedAlpha: [0.5, 0.85, 0.7],
    gravel: [0x5e7a90, 0x12263a], // 道砟颗粒两色
    sleeper: [0x140f0c, 0x756352], // 枕木阴影 / 木色
    rail: [0x060e18, 0x8fa1b0, 0xe6f0f8, 0xf2f8ff], // 钢轨：底座 / 轨腰 / 轨头高光 / 顶面
    pure: [0x060e18, 0x8fa1b0, 0xe6f0f8], // 纯线：深描边 / 银白线 / 高光
    line: 0x2f6fe4 // 单线：纯色
  },

  dark: {
    widthScale: 1,
    bed: [0x02060c, 0x14243a, 0x1f3550],
    bedAlpha: [0.6, 0.9, 0.75],
    gravel: [0x40566e, 0x0a1522],
    sleeper: [0x08050a, 0x5a4c3e],
    rail: [0x02060c, 0x6f8296, 0xc9dcef, 0xeaf2ff],
    pure: [0x02060c, 0x6f8296, 0xc9dcef],
    line: 0x4b81ff
  }
};
