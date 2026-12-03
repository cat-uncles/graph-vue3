// 与 aigc-mount 保持同一套 1920 设计稿 px→vw 缩放（保留图谱原始视觉尺寸）
module.exports = {
  plugins: {
    autoprefixer: {},
    'postcss-px-to-viewport-8-plugin': {
      unitToConvert: 'px',
      viewportWidth: 1920,
      viewportHeight: 1080,
      unitPrecision: 6,
      propList: ['*'],
      viewportUnit: 'vw',
      fontViewportUnit: 'vw',
      minPixelValue: 1,
      mediaQuery: true,
      replace: true,
      landscape: false,
      /*
       * 悬浮窗 / 压测面板用「真实 px + 内联宽度」定位：如果内部 px 也被转成 vw，
       * 内联 width（不转换）与内边距 / 字号（转换成 vw）会在非 1920 宽度下比例不一致，导致排版发挤。
       * 这几个文件保持 px 原样。
       */
      exclude: [/FloatPanel\.vue$/, /FloatingDock\.vue$/, /Stress\.vue$/]
    }
  }
};
