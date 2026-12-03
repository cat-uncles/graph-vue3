/**
 * @graph/shared 公共出口：跨图谱（radial / three / …）共用的框架无关工具。
 *
 * 只放「与具体图谱渲染方式无关」的东西：资源基准路径、全屏、toast、主线程让出等。
 * 子路径也可按需直接引：`@graph/shared/utils/publicAsset`。
 */
export { isApiFullscreen, isFullscreenActive, toggleElementFullscreen, togglePageFullscreen, onFullscreenChange } from './utils/fullscreen';
export { publicAsset, publicBase, setPublicBase } from './utils/publicAsset';
export { toast } from './utils/toast';
export { yieldMain } from './utils/yieldMain';
