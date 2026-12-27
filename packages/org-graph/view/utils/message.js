/**
 * 轻量消息提示（替代 Element Plus 的 ElMessage），
 * 用法与原来一致：message.success('已导出…')。
 */
let seq = 0
const show = (type, text, duration = 2600) => {
  if (typeof document === 'undefined') return
  const el = document.createElement('div')
  el.className = `og-message og-message--${type}`
  el.setAttribute('role', 'status')
  el.dataset.msgId = String(++seq)
  el.textContent = text
  document.body.appendChild(el)
  setTimeout(() => {
    el.classList.add('is-leave')
    setTimeout(() => el.remove(), 220)
  }, duration)
}

export const message = {
  success: (text, duration) => show('success', text, duration),
  info: (text, duration) => show('info', text, duration),
  warning: (text, duration) => show('warning', text, duration),
  error: (text, duration) => show('error', text, duration)
}

export default message
