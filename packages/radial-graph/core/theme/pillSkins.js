/**
 * 节点「胶囊操作栏」皮肤（hover 时浮在卡片上方 / 下方的分段按钮）。
 * 供 engine/nodes.js 的 getPillTexture 使用；每段文字仍来自 DISPLAY_TEXTS.nodeActions。
 *
 * 设计口径（2026-11-26 调大 + 对齐节点卡片视觉）：
 *   - 尺寸：height 30 / fontSize 12 / iconW 11 / 段内边距 pad 10 / 圆角 radius 13，
 *     比旧版（22 / 11.5 / 9 / 9 / 10）明显更好点按；
 *   - 视觉：白→淡蓝竖向渐变 + 淡蓝描边 + 柔和投影，和 glass / light 节点卡片同一套语言；
 *   - bg / bgTop / bgBottom：给了渐变两端就用渐变，否则用纯色 bg。
 *
 * 字段：
 *   bg / bgTop / bgBottom : 底色（渐变优先）
 *   border / borderWidth / radius : 描边色、线宽、圆角
 *   divider / dividerInset : 段间分隔线颜色、上下内缩（逻辑 px）
 *   hoverBg : 悬停段的高亮底色
 *   text / danger : 段名颜色（删除段用 danger）
 *   icon / iconDanger : 线条图标颜色
 *   pad / gap / fontSize / height / iconW / iconGap : 关键尺寸（逻辑 px）
 *   shadowColor / shadowBlur / shadowOffsetX / shadowOffsetY : 投影（烘焙进贴图）
 */
export const PILL_SKINS = {
  light: {
    bgTop: 0xfbfdff,
    bgBottom: 0xe7f1ff,
    border: 0xbfd8f7,
    borderWidth: 1,
    divider: 0xd6e5f7,
    dividerInset: 8,
    hoverBg: 0xe3efff,
    text: 0x1d56c8,
    danger: 0xe0434f,
    icon: 0x2f6fe4,
    iconDanger: 0xe0434f,
    radius: 13,
    pad: 10,
    gap: 4,
    fontSize: 12,
    height: 30,
    iconW: 11,
    iconGap: 3,
    shadowColor: 'rgba(29,86,200,0.20)',
    shadowBlur: 7,
    shadowOffsetX: 0,
    shadowOffsetY: 2
  },

  dark: {
    bgTop: 0x2a4268,
    bgBottom: 0x1a2a45,
    border: 0x3f5f8c,
    borderWidth: 1,
    divider: 0x33507a,
    dividerInset: 8,
    hoverBg: 0x35567f,
    text: 0xdbe9ff,
    danger: 0xff8b94,
    icon: 0xdbe9ff,
    iconDanger: 0xff8b94,
    radius: 13,
    pad: 10,
    gap: 4,
    fontSize: 12,
    height: 30,
    iconW: 11,
    iconGap: 3,
    shadowColor: 'rgba(0,0,0,0.40)',
    shadowBlur: 8,
    shadowOffsetX: 0,
    shadowOffsetY: 2
  }
};
