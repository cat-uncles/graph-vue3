<template>
  <div class="skin-gallery" :class="{ framed }">
    <div class="grid">
      <!-- ① 票券齿孔 -->
      <article class="frame">
        <div class="card">
          <svg class="shape" viewBox="0 0 340 168" aria-hidden="true">
            <defs>
              <linearGradient id="ticketBg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#f9eed4" />
                <stop offset="1" stop-color="#f1dcb4" />
              </linearGradient>
              <clipPath id="ticketClip">
                <path d="M22,0L318,0Q340,0,340,22L340,39.04Q332,39.04,332,47.04Q332,55.04,340,55.04L340,112.96Q332,112.96,332,120.96Q332,128.96,340,128.96L340,146Q340,168,318,168L22,168Q0,168,0,146L0,128.96Q8,128.96,8,120.96Q8,112.96,0,112.96L0,55.04Q8,55.04,8,47.04Q8,39.04,0,39.04L0,22Q0,0,22,0Z" />
              </clipPath>
            </defs>
            <path d="M22,0L318,0Q340,0,340,22L340,39.04Q332,39.04,332,47.04Q332,55.04,340,55.04L340,112.96Q332,112.96,332,120.96Q332,128.96,340,128.96L340,146Q340,168,318,168L22,168Q0,168,0,146L0,128.96Q8,128.96,8,120.96Q8,112.96,0,112.96L0,55.04Q8,55.04,8,47.04Q8,39.04,0,39.04L0,22Q0,0,22,0Z" fill="url(#ticketBg)" />
            <rect x="217.6" y="0" width="122.4" height="168" fill="#eecf92" opacity="0.22" clip-path="url(#ticketClip)" />
            <path d="M217.6,7L217.6,161" stroke="#c9a86a" stroke-width="1.4" stroke-dasharray="3 4" />
            <circle cx="218" cy="3.5" r="1.6" fill="#c9a86a" />
            <circle cx="218" cy="164.5" r="1.6" fill="#c9a86a" />
          </svg>
          <div class="content content-ticket">
            <div class="eyebrow" style="color:#8a6a30">WEEKEND PASS</div>
            <h2 style="color:#33291d">Your weekend pass</h2>
            <p style="color:#7b6747">Make room for a little discovery.</p>
            <button class="btn" style="background:#8a5a2b;color:#fff7e8">Explore more</button>
            <div class="foot" style="color:#8a7350">11:34 SAT / 14:00—18:00</div>
          </div>
          <img class="art art-ticket" :src="art.ticket" alt="" />
        </div>
      </article>

      <!-- ② 柔和层叠 -->
      <article class="frame">
        <div class="card">
          <svg class="shape" viewBox="0 0 340 168" aria-hidden="true">
            <defs>
              <linearGradient id="stackBg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#f0f7f1" />
                <stop offset="1" stop-color="#dcebe0" />
              </linearGradient>
            </defs>
            <path d="M32.2,10.2L307.8,10.2Q329.8,10.2,329.8,32.2L329.8,146Q329.8,168,307.8,168L32.2,168Q10.2,168,10.2,146L10.2,32.2Q10.2,10.2,32.2,10.2Z" fill="#9fc9b2" stroke="#86b49a" stroke-width="1.5" />
            <path d="M22,0L318,0Q340,0,340,22L340,135.8Q340,157.8,318,157.8L22,157.8Q0,157.8,0,135.8L0,22Q0,0,22,0Z" fill="url(#stackBg)" />
          </svg>
          <div class="content">
            <div class="eyebrow" style="color:#4d7a62">TODAY / FOCUS</div>
            <h2 style="color:#1f3a2e">Find your focus</h2>
            <p style="color:#6b8577">One task. A little room to think.</p>
            <button class="btn" style="background:#4d7a62;color:#f4fbf7">Start focus</button>
          </div>
          <img class="art art-stack" :src="art.stack" alt="" />
        </div>
      </article>

      <!-- ③ 标签凸起 -->
      <article class="frame">
        <div class="card">
          <svg class="shape" viewBox="0 0 340 168" aria-hidden="true">
            <defs>
              <linearGradient id="tabBg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#eee5fa" />
                <stop offset="1" stop-color="#ddccf2" />
              </linearGradient>
            </defs>
            <path d="M0,146Q0,168,22,168L318,168Q340,168,340,146L340,52.6Q340,30.6,318,30.6L144.5,30.6C132.87,30.6,125.53,0,113.9,0L12,0Q0,0,0,12L0,146Z" fill="url(#tabBg)" />
          </svg>
          <div class="content content-tab">
            <div class="eyebrow" style="color:#6b46a0">DESIGN NOTES</div>
            <h2 style="color:#34204f">Keep a little wonder</h2>
            <p style="color:#74608f">Save a thought. Start something new.</p>
            <button class="btn" style="background:#5b3a8e;color:#f7f1ff">Open notebook</button>
          </div>
          <img class="art art-tab" :src="art.tab" alt="" />
        </div>
      </article>

      <!-- ④ 切角折页 -->
      <article class="frame">
        <div class="card">
          <svg class="shape" viewBox="0 0 340 168" aria-hidden="true">
            <defs>
              <linearGradient id="foldBg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#223349" />
                <stop offset="1" stop-color="#182331" />
              </linearGradient>
            </defs>
            <path d="M22,0L296.32,0L340,43.68L340,146Q340,168,318,168L22,168Q0,168,0,146L0,22Q0,0,22,0Z" fill="url(#foldBg)" />
            <path d="M296.32,0L340,43.68L296.32,43.68Z" fill="#2f4f74" stroke="#a9c6e8" stroke-width="1.5" stroke-linejoin="round" />
          </svg>
          <div class="content">
            <div class="eyebrow" style="color:#9fb0c4">FIELD REPORT</div>
            <h2 style="color:#eaf1f8">Turn notes into ideas</h2>
            <p style="color:#9fb0c4">Design observations / 08 articles</p>
            <button class="btn" style="background:#cfe3d1;color:#1e2a3b">Read report</button>
          </div>
          <img class="art art-fold" :src="art.fold" alt="" />
        </div>
      </article>

      <!-- ⑤ 有机软边 -->
      <article class="frame">
        <div class="card">
          <svg class="shape" viewBox="0 0 340 168" aria-hidden="true">
            <defs>
              <linearGradient id="organicBg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#f7d9cd" />
                <stop offset="1" stop-color="#f1cabc" />
              </linearGradient>
            </defs>
            <path d="M23.83,3.5Q12.65,7.01,9.98,10.5Q7.31,13.99,5.12,17.5Q2.92,21,1.7,24.5Q0.48,28.01,0.24,31.5Q0,34.99,0,38.5Q0,42,0,45.5Q0,49.01,0.73,52.5Q1.46,55.99,2.19,59.5Q2.92,63,3.89,66.5Q4.86,70.01,5.36,73.5Q5.85,76.99,6.32,80.5Q6.8,84,6.8,87.5Q6.8,91.01,6.32,94.5Q5.85,97.99,5.59,101.5Q5.34,105,4.13,108.5Q2.92,112.01,2.43,115.5Q1.94,118.99,1.21,122.5Q0.48,126,0.24,129.5Q0,133.01,0,136.5Q0,139.99,0.49,143.5Q0.99,147,2.19,150.5Q3.4,154.01,6.09,157.5Q8.77,160.99,15.33,164.5Q21.9,168,170,168Q318.1,168,324.67,164.5Q331.23,160.99,333.91,157.5Q336.6,154.01,337.81,150.5Q339.01,147,339.51,143.5Q340,139.99,340,136.5Q340,133.01,339.76,129.5Q339.52,126,338.79,122.5Q338.06,118.99,337.57,115.5Q337.08,112.01,335.87,108.5Q334.66,105,334.41,101.5Q334.15,97.99,333.68,94.5Q333.2,91.01,333.2,87.5Q333.2,84,333.68,80.5Q334.15,76.99,334.65,73.5Q335.14,70.01,336.11,66.5Q337.08,63,337.81,59.5Q338.54,55.99,339.27,52.5Q340,49.01,340,45.5Q340,42,340,38.5Q340,34.99,339.76,31.5Q339.52,28.01,338.3,24.5Q337.08,21,334.88,17.5Q332.69,13.99,330.02,10.5Q327.35,7.01,316.17,3.5Q304.98,0,170,0Q35.02,0,23.83,3.5Z" fill="url(#organicBg)" />
          </svg>
          <div class="content">
            <div class="eyebrow" style="color:#9a5c53">A LITTLE BREAK</div>
            <h2 style="color:#4a241f">A moment to unwind</h2>
            <p style="color:#966054">Breathe in. Let the day slow down.</p>
            <button class="btn" style="background:#aa6a52;color:#fff7f2">Take a break</button>
          </div>
          <img class="art art-organic" :src="art.organic" alt="" />
        </div>
      </article>

      <!-- ⑥ 列车 -->
      <article class="frame">
        <div class="card card-train">
          <svg class="shape" viewBox="0 0 340 160" aria-hidden="true">
            <defs>
              <linearGradient id="trainBg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#fbfdff" />
                <stop offset="1" stop-color="#e4ebf2" />
              </linearGradient>
            </defs>
            <path d="M18,57.4L322,57.4Q340,57.4,340,75.4L340,142Q340,160,322,160L18,160Q0,160,0,142L0,75.4Q0,57.4,18,57.4Z" fill="url(#trainBg)" />
          </svg>
          <img class="art-train" :src="art.train" alt="" />
          <div class="content content-train">
            <div class="eyebrow" style="color:#2a6db5">INTERIOR</div>
            <h2 style="color:#0f1a26">Next-gen rail</h2>
            <p style="color:#66788d">Faster, quieter journeys.</p>
            <button class="btn" style="background:#14212f;color:#f3f7fb">Explore</button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<script>
import { publicAsset } from '@graph/radial-graph/core';

export default {
  name: 'SkinGallery',
  props: {
    // true = 参考图的白色外框画册；false = 只展示异形卡片本身
    framed: { type: Boolean, default: false }
  },
  data() {
    return {
      art: {
        ticket: publicAsset('bigscreen/skins/stamp.svg'),
        stack: publicAsset('bigscreen/skins/stopwatch.svg'),
        tab: publicAsset('bigscreen/skins/notebook.svg'),
        fold: publicAsset('bigscreen/skins/document.svg'),
        organic: publicAsset('bigscreen/skins/coffee.svg'),
        train: publicAsset('bigscreen/skins/train.png')
      }
    };
  }
};
</script>

<style scoped>
.skin-gallery {
  min-height: 100%;
  box-sizing: border-box;
  padding: 48px 24px 64px;
  background: #ffffff;
  font-family: "Inter", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif;
  color: #1f2937;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, 340px);
  gap: 40px 32px;
  justify-content: center;
  align-items: start;
}

.frame {
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
}

/* 参考图的白色外框画册（/skins-framed） */
.skin-gallery.framed .grid {
  grid-template-columns: repeat(2, 380px);
  gap: 30px 28px;
}

.skin-gallery.framed .frame {
  padding: 20px;
  border-radius: 22px;
  background: #ffffff;
  border: 1px solid #edf0f4;
  box-shadow: 0 2px 10px rgba(20, 40, 80, 0.05);
}

.frame:nth-child(5):last-child {
  grid-column: 1 / -1;
  justify-self: center;
}

.card {
  position: relative;
  width: 340px;
  height: 168px;
}

.shape {
  position: absolute;
  inset: 0;
  width: 340px;
  height: 168px;
  filter: drop-shadow(0 6px 10px rgba(30, 40, 60, 0.10));
}

.content {
  position: absolute;
  left: 22px;
  top: 22px;
  width: 195px;
}

.content-ticket {
  width: 190px;
}

.content-tab {
  top: 46px;
}

.content-train {
  top: 68px;
  width: 296px;
}

.card-train {
  height: 160px;
}

.card-train .shape {
  height: 160px;
}

.art-train {
  position: absolute;
  left: 10px;
  top: 0;
  width: 320px;
  height: 73.4px;
  object-fit: contain;
}

.card-train h2 {
  white-space: normal;
}

.eyebrow {
  font-size: 9px;
  line-height: 1.2;
  font-weight: 700;
  letter-spacing: 0.12em;
}

h2 {
  margin: 6px 0 5px;
  font-size: 18px;
  line-height: 1.2;
  font-weight: 800;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

p {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  font-weight: 400;
}

.btn {
  margin-top: 12px;
  padding: 7px 13px;
  border: 0;
  border-radius: 999px;
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1;
  cursor: default;
}

.foot {
  margin-top: 7px;
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.02em;
}

.art {
  position: absolute;
  pointer-events: none;
}

.art-ticket {
  left: 220px;
  top: 30px;
  width: 112px;
}

.art-stack {
  right: 8px;
  bottom: 4px;
  width: 120px;
}

.art-tab {
  right: 0;
  top: -14px;
  width: 120px;
}

.art-fold {
  right: 10px;
  top: 42px;
  width: 116px;
}

.art-organic {
  right: -6px;
  top: 30px;
  width: 128px;
}


@media (max-width: 840px) {
  .grid,
  .skin-gallery.framed .grid {
    grid-template-columns: 340px;
  }

  .frame:nth-child(5) {
    grid-column: auto;
  }
}
</style>
