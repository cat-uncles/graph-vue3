/**
 * public/ 静态资源的运行时基准路径（Vite 版，以 `/` 结尾）。
 *
 * Vite 用 `base` 控制部署路径：默认 `/`，子路径部署时在 vite.config 里设 base，
 * `import.meta.env.BASE_URL` 会同步。宿主若需要完全自定义（比如 CDN），
 * 调用 `setPublicBase('https://cdn.example.com/graph/')` 覆盖即可。
 */
let override = null;

/** 覆盖资源基准路径（null = 恢复按 BASE_URL 推导）。 */
export function setPublicBase(base) {
  if (base == null || base === '') {
    override = null;
    return;
  }
  const s = String(base);
  override = s.endsWith('/') ? s : s + '/';
}

export function publicBase() {
  if (override != null) return override;
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) {
      const b = import.meta.env.BASE_URL;
      return b.endsWith('/') ? b : b + '/';
    }
  } catch (e) {
    /* 非 Vite 环境继续兜底 */
  }
  if (typeof document !== 'undefined') {
    try {
      return new URL('.', document.baseURI).href;
    } catch (e) {
      /* fallthrough */
    }
  }
  return '/';
}

/** 拼 public/ 下的资源地址：publicAsset('bigscreen/home/x.png') */
export function publicAsset(path) {
  return publicBase() + String(path || '').replace(/^\/+/, '');
}
