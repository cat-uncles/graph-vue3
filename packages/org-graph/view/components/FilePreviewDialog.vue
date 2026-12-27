<script>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { fmtDateTime } from '../utils/maps'
import { message } from '../utils/message'
import AppIcon from './AppIcon.vue'
import SgDialog from './SgDialog.vue'
import ElButton from './ui/ElButton.vue'
import ElIcon from './ui/ElIcon.vue'
import { Document, InfoFilled } from './ui/icons.js'

/**
 * 文件在线预览（Vue 3 版）。
 * 原平台通过 fileApi.preview(id) 取预览信息（kkFileView + 浏览器原生降级）；
 * 独立包中通过 `resolver(file) => Promise<{ mode, url, rawUrl, native }>` 注入，
 * 未提供 resolver 时展示占位说明（演示数据没有实体文件）。
 */
export default {
  name: 'FilePreviewDialog',
  components: { AppIcon, SgDialog, ElButton, ElIcon, Document, InfoFilled },
  props: {
    modelValue: { type: Boolean, default: false },
    file: { type: Object, default: null },
    resolver: { type: Function, default: null }
  },
  setup(props, { emit }) {
    const loading = ref(false)
    const info = ref(null)
    const error = ref('')
    const textContent = ref('')
    const textLoading = ref(false)
    const textError = ref(false)
    const kkDegraded = ref(false)
    const kkReason = ref('') // timeout | error | manual
    const kkLoaded = ref(false)
    const kkKey = ref(0)
    let kkTimer = null
    const KK_WAIT_MS = 15000

    const visible = computed({
      get: () => props.modelValue,
      set: (v) => emit('update:modelValue', v)
    })
    const extLabel = computed(() => ((props.file?.ext || 'file') + '').toUpperCase())
    const nativeKind = computed(() => info.value?.native || 'none')
    const hasNative = computed(() => !!info.value?.rawUrl && nativeKind.value !== 'none')
    const viewMode = computed(() => {
      if (!info.value) return ''
      if (info.value.mode === 'placeholder') return 'placeholder'
      if (info.value.mode === 'kkfileview' && !kkDegraded.value) return 'kk'
      if (hasNative.value) return 'native'
      return 'download'
    })
    const nativeFootText = computed(() => {
      const support = '支持图片 / PDF / 视频 / 音频 / 文本'
      if (info.value?.mode !== 'kkfileview') {
        return `在线预览服务（kkFileView）未连接，已自动切换为浏览器原生预览（${support}）。Word / Excel / PPT 等格式请下载后查看。`
      }
      if (kkReason.value === 'manual') return `已切换为浏览器原生预览（${support}），可点击上方「在线预览」切回。`
      return `在线预览加载失败或超时，已自动切换为浏览器原生预览（${support}）。可点击上方「重试在线预览」，或直接下载后查看。`
    })
    const kkRetryLabel = computed(() => (kkReason.value === 'manual' ? '在线预览' : '重试在线预览'))

    const clearKkTimer = () => {
      if (kkTimer) { clearTimeout(kkTimer); kkTimer = null }
    }
    const startKkTimer = () => {
      clearKkTimer()
      kkLoaded.value = false
      kkTimer = setTimeout(() => {
        if (!kkLoaded.value && viewMode.value === 'kk') degradeKk('timeout')
      }, KK_WAIT_MS)
    }
    const degradeKk = (reason = 'error') => {
      if (kkDegraded.value) return
      kkDegraded.value = true
      kkReason.value = reason
      textError.value = false
      if (nativeKind.value === 'text' && !textContent.value && !textError.value) loadText()
    }
    const onKkLoad = () => {
      kkLoaded.value = true
      clearKkTimer()
    }
    const retryKk = () => {
      kkDegraded.value = false
      kkReason.value = ''
      kkLoaded.value = false
      kkKey.value++
      if (info.value?.mode === 'kkfileview') startKkTimer()
    }
    const loadText = async () => {
      if (!info.value?.rawUrl) return
      textLoading.value = true
      textError.value = false
      try {
        const res = await fetch(info.value.rawUrl)
        if (!res.ok) throw new Error('HTTP ' + res.status)
        textContent.value = await res.text()
      } catch {
        textError.value = true
      } finally {
        textLoading.value = false
      }
    }
    const load = async () => {
      info.value = null
      error.value = ''
      textContent.value = ''
      textError.value = false
      kkDegraded.value = false
      kkReason.value = ''
      kkLoaded.value = false
      clearKkTimer()
      if (!props.file?.id) return
      loading.value = true
      try {
        info.value = props.resolver ? await props.resolver(props.file) : { mode: 'placeholder' }
        info.value = info.value || { mode: 'placeholder' }
        if (info.value.mode === 'kkfileview') startKkTimer()
        if (viewMode.value === 'native' && nativeKind.value === 'text') loadText()
      } catch (e) {
        error.value = e?.message || '预览信息加载失败'
      } finally {
        loading.value = false
      }
    }
    const download = () => {
      const url = info.value?.rawUrl || props.file?.url
      if (url) { window.open(url, '_blank'); return }
      message.info('演示数据未包含实体文件，仅展示文件信息')
    }
    const openNew = () => {
      if (info.value?.url) window.open(info.value.url, '_blank')
    }

    watch(
      () => [props.modelValue, props.file?.id],
      ([open]) => {
        if (open) load()
        else { clearKkTimer(); kkDegraded.value = false }
      },
      { immediate: true }
    )
    onBeforeUnmount(clearKkTimer)

    return {
      visible, loading, info, error, textContent, textLoading, textError, fmtDateTime,
      extLabel, nativeKind, hasNative, viewMode, nativeFootText, kkRetryLabel,
      kkDegraded, kkKey, degradeKk, onKkLoad, retryKk, load, download, openNew
    }
  }
}
</script>
<template>
  <SgDialog v-model="visible" title="文件在线预览" width="1277px" top="4vh" destroy-on-close append-to-body>
    <template v-if="file">
      <div class="fp-head">
        <div class="file-ico"><el-icon><Document /></el-icon></div>
        <div class="grow">
          <div class="fp-name">{{ file.name }}</div>
          <div class="muted">{{ file.type || '文件' }} · {{ file.sizeText || '—' }} · 上传人 {{ file.uploaderName || '—' }} · {{ fmtDateTime(file.uploadedAt) }}</div>
        </div>
        <span class="fp-ext">{{ extLabel }}</span>
        <el-button v-if="viewMode === 'kk' && info.url" :icon="'TopRight'" @click="openNew">新窗口打开</el-button>
        <el-button v-if="viewMode === 'kk' && hasNative" :icon="'Monitor'" @click="degradeKk('manual')">浏览器预览</el-button>
        <el-button v-if="info?.mode === 'kkfileview' && viewMode === 'native'" :icon="'Refresh'" @click="retryKk">{{ kkRetryLabel }}</el-button>
        <el-button type="primary" plain :icon="'Download'" @click="download">下载</el-button>
      </div>

      <div class="fp-body">
        <div v-if="loading" class="fp-placeholder">
          <div class="t">正在加载预览信息…</div>
        </div>
        <template v-if="!loading && info">
          <!-- 无实体文件的演示占位 -->
          <div v-if="viewMode === 'placeholder'" class="fp-placeholder">
            <AppIcon name="document-analytics" :size="64" />
            <div class="t">{{ file.name }}</div>
            <div class="d">当前为图谱演示环境，未接入文件服务（kkFileView / 文件存储），此处展示文件元信息；接入后可在线预览并下载原始文件。</div>
            <div class="fp-actions">
              <el-button :icon="'Refresh'" @click="load">重新加载</el-button>
              <el-button type="primary" :icon="'Download'" @click="download">下载文件</el-button>
            </div>
          </div>

          <!-- kkFileView 在线预览 -->
          <template v-else-if="viewMode === 'kk'">
            <iframe :key="kkKey" :src="info.url" class="fp-frame" allowfullscreen title="kkFileView 在线预览" @load="onKkLoad" @error="degradeKk('error')" />
            <div class="fp-foot">
              <el-icon><InfoFilled /></el-icon>
              <span>在线预览由 kkFileView 提供，支持 Word / Excel / PPT / PDF / 图片 / 视频 / 压缩包等格式；如加载较慢请稍候，或点击右上角下载查看。</span>
            </div>
          </template>

          <!-- 浏览器原生预览 -->
          <template v-else-if="viewMode === 'native'">
            <div v-if="nativeKind === 'image'" class="fp-media"><img :src="info.rawUrl" :alt="file.name" class="fp-img" /></div>
            <div v-else-if="nativeKind === 'pdf'" class="fp-media"><iframe :src="info.rawUrl" class="fp-frame" title="PDF 预览" /></div>
            <div v-else-if="nativeKind === 'video'" class="fp-video-wrap"><video :src="info.rawUrl" controls class="fp-video" /></div>
            <div v-else-if="nativeKind === 'audio'" class="fp-audio-wrap"><audio :src="info.rawUrl" controls class="fp-audio" /></div>
            <template v-else-if="nativeKind === 'text'">
              <pre v-if="!textLoading && !textError" class="fp-text">{{ textContent }}</pre>
              <div v-else-if="textLoading" class="fp-placeholder"><div class="t">正在加载文本内容…</div></div>
              <div v-else class="fp-placeholder">
                <div class="t">文本内容加载失败</div>
                <div class="fp-actions">
                  <el-button type="primary" :icon="'Download'" @click="download">下载文件</el-button>
                </div>
              </div>
            </template>
            <div class="fp-foot fp-foot--warn">
              <el-icon><InfoFilled /></el-icon>
              <span>{{ nativeFootText }}</span>
            </div>
          </template>

          <!-- 无法预览：提示下载 -->
          <template v-else>
            <div class="fp-placeholder">
              <AppIcon name="document-analytics" :size="64" />
              <div class="t">该文件暂不支持在线预览</div>
              <div class="d">请下载文件后使用本地软件打开查看。</div>
              <div class="fp-actions">
                <el-button type="primary" :icon="'Download'" @click="download">下载文件</el-button>
              </div>
            </div>
          </template>
        </template>

        <div v-if="error" class="fp-placeholder">
          <AppIcon name="document-analytics" :size="64" />
          <div class="t">预览信息加载失败</div>
          <div class="d">{{ error }}，可重试或直接下载后用本地软件查看。</div>
          <div class="fp-actions">
            <el-button :icon="'Refresh'" @click="load">重试</el-button>
            <el-button type="primary" :icon="'Download'" @click="download">下载文件</el-button>
          </div>
        </div>
      </div>
    </template>
  </SgDialog>
</template>

<style scoped>
.fp-head { display: flex; align-items: center; gap: 14px; padding-bottom: 14px; }
.fp-name { font-size: 17px; font-weight: 600; word-break: break-all; line-height: 1.5; }
.fp-ext { flex: none; height: 30px; padding: 0 11px; border-radius: 8px; background: var(--td-brand-color-1); color: var(--td-brand-color-8); font-size: 14px; font-weight: 700; display: inline-grid; place-items: center; }
.fp-body { border: 1px solid var(--app-line); border-radius: 14px; overflow: hidden; background: var(--app-surface-2); min-height: 60vh; display: flex; flex-direction: column; }
.fp-frame { width: 100%; height: 72vh; border: none; display: block; background: #fff; }
.fp-img { display: block; max-width: 100%; max-height: 72vh; margin: 0 auto; background: #fff; }
.fp-video-wrap { display: flex; align-items: center; justify-content: center; background: #0f1720; min-height: 60vh; }
.fp-video { max-width: 100%; max-height: 72vh; display: block; }
.fp-audio-wrap { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 21px; padding: 52px 23px; min-height: 46vh; }
.fp-audio { width: min(638px, 90%); }
.fp-text { margin: 0; padding: 21px 25px; font-size: 15px; line-height: 1.75; font-family: Consolas, Menlo, monospace; white-space: pre-wrap; word-break: break-word; max-height: 72vh; overflow: auto; background: #fff; color: var(--ink); }
.fp-foot { display: flex; align-items: flex-start; gap: 7px; padding: 10px 16px; font-size: 15px; color: var(--ink-3); line-height: 1.6; background: #fff; border-top: 1px solid var(--app-line-soft); }
.fp-foot .el-icon { margin-top: 2px; flex: none; }
.fp-foot--warn { color: var(--td-warning-color-active); background: var(--td-warning-color-light); border-top-color: transparent; }
.fp-placeholder { padding: 52px 27px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 9px; }
.fp-placeholder .t { font-size: 18px; font-weight: 600; color: var(--td-text-color-primary); margin-top: 4px; }
.fp-placeholder .d { font-size: 16px; color: var(--td-text-color-placeholder); line-height: 1.7; max-width: 593px; }
.fp-placeholder .fp-tip { margin-top: 7px; font-size: 14px; color: var(--ink-3); }
.fp-actions { display: flex; gap: 11px; margin-top: 7px; }
</style>
