import { publicAsset } from '@graph/shared';
import { BIGDATA_RAW_POINTS } from './mapDemoBigData';

/** 标记图片资源（公共） */
const MARKER_ICON = publicAsset('map3d/markers/campus-pin.svg');
const MARKER_BADGE = publicAsset('map3d/markers/campus-badge.svg');

/* ======================= 广东省示例 ======================= */
const buildLayerGroups = (groups) => {
  const out = [];
  ['marker', 'ripple', 'fly'].forEach((kind) => {
    groups.forEach((g) => out.push({ key: `${kind}-${g.key}`, label: g.label, kind, color: g.color, light: g.light }));
  });
  return out;
};

const GD_GROUPS = [
  { key: 'undergrad', label: '本科院校', color: '#0a6f5d', light: '#37cbae' },
  { key: 'vocational', label: '高职院校', color: '#2f6fe4', light: '#8fb3ff' },
  { key: 'technician', label: '技师学院', color: '#7a5af8', light: '#b9a8ff' },
  { key: 'secondary', label: '中职学校', color: '#d27458', light: '#f0b09c' },
  { key: 'integration', label: '产教融合', color: '#d99a1e', light: '#f6cf7a' },
  { key: 'base', label: '实训基地', color: '#b23a6b', light: '#e39bb9' }
];
const GD_SCHOOLS = [
  { name: '中山大学', short: '中大', group: 'undergrad', area: '广州市', xy: [113.2806, 23.1252], progress: 92 },
  { name: '华南理工大学', short: '华工', group: 'undergrad', area: '广州市', xy: [113.3056, 23.1432], progress: 88 },
  { name: '深圳大学', short: '深大', group: 'undergrad', area: '深圳市', xy: [114.0859, 22.547], progress: 86 },
  { name: '韶关学院', short: '韶关学院', group: 'undergrad', area: '韶关市', xy: [113.5915, 24.8013], progress: 74 },
  { name: '惠州学院', short: '惠州学院', group: 'undergrad', area: '惠州市', xy: [114.4126, 23.0794], progress: 78 },
  { name: '岭南师范学院', short: '岭南师范', group: 'undergrad', area: '湛江市', xy: [110.365, 21.2749], progress: 71 },
  { name: '韩山师范学院', short: '韩山师范', group: 'undergrad', area: '潮州市', xy: [116.6323, 23.6617], progress: 69 },
  { name: '深圳职业技术大学', short: '深职大', group: 'vocational', area: '深圳市', xy: [114.1109, 22.565], progress: 94 },
  { name: '广东轻工职业技术大学', short: '广东轻工', group: 'vocational', area: '广州市', xy: [113.2586, 23.1452], progress: 87 },
  { name: '广州番禺职业技术学院', short: '广州番禺', group: 'vocational', area: '广州市', xy: [113.3006, 23.1032], progress: 83 },
  { name: '顺德职业技术学院', short: '顺德职院', group: 'vocational', area: '佛山市', xy: [113.1227, 23.0288], progress: 85 },
  { name: '珠海城市职业技术学院', short: '珠海城职', group: 'vocational', area: '珠海市', xy: [113.554, 22.225], progress: 76 },
  { name: '东莞职业技术学院', short: '东莞职院', group: 'vocational', area: '东莞市', xy: [113.7463, 23.0462], progress: 81 },
  { name: '汕尾职业技术学院', short: '汕尾职院', group: 'vocational', area: '汕尾市', xy: [115.3642, 22.7745], progress: 68 },
  { name: '广东省技师学院', short: '广东技师', group: 'technician', area: '惠州市', xy: [114.4376, 23.0974], progress: 73 },
  { name: '广州市技师学院', short: '广州技师', group: 'technician', area: '广州市', xy: [113.2566, 23.1092], progress: 70 },
  { name: '深圳技师学院', short: '深圳技师', group: 'technician', area: '深圳市', xy: [114.0639, 22.567], progress: 89 },
  { name: '东莞市技师学院', short: '东莞技师', group: 'technician', area: '东莞市', xy: [113.7713, 23.0642], progress: 77 },
  { name: '佛山市技师学院', short: '佛山技师', group: 'technician', area: '佛山市', xy: [113.1477, 23.0468], progress: 72 },
  { name: '广东省石油化工职业技术学校', short: '广东化工', group: 'secondary', area: '广州市', xy: [113.3126, 23.1252], progress: 64 },
  { name: '汕头市林百欣科技中专', short: '汕头林百欣', group: 'secondary', area: '汕头市', xy: [116.7085, 23.371], progress: 66 },
  { name: '中山市中等专业学校', short: '中山中专', group: 'secondary', area: '中山市', xy: [113.3824, 22.5211], progress: 75 },
  { name: '江门市第一职业技术学校', short: '江门一职', group: 'secondary', area: '江门市', xy: [113.0949, 22.5904], progress: 67 },
  { name: '广东机电职业技术学院', short: '广东机电', group: 'integration', area: '广州市', xy: [113.2806, 23.1552], progress: 82 },
  { name: '广东交通职业技术学院', short: '广东交通', group: 'integration', area: '广州市', xy: [113.2506, 23.1292], progress: 79 },
  { name: '清远职业技术学院', short: '清远职院', group: 'integration', area: '清远市', xy: [113.0512, 23.685], progress: 70 },
  { name: '河源职业技术学院', short: '河源职院', group: 'integration', area: '河源市', xy: [114.6978, 23.7463], progress: 65 },
  { name: '肇庆学院', short: '肇庆学院', group: 'integration', area: '肇庆市', xy: [112.4725, 23.0515], progress: 74 },
  { name: '广东海洋大学', short: '广东海洋', group: 'base', area: '湛江市', xy: [110.39, 21.2929], progress: 84 },
  { name: '嘉应学院', short: '嘉应学院', group: 'base', area: '梅州市', xy: [116.1176, 24.2991], progress: 71 },
  { name: '阳江职业技术学院', short: '阳江职院', group: 'base', area: '阳江市', xy: [111.9751, 21.8592], progress: 68 },
  { name: '茂名职业技术学院', short: '茂名职院', group: 'base', area: '茂名市', xy: [110.9192, 21.6598], progress: 66 },
  { name: '揭阳职业技术学院', short: '揭阳职院', group: 'base', area: '揭阳市', xy: [116.3557, 23.5438], progress: 63 },
  { name: '罗定职业技术学院', short: '罗定职院', group: 'base', area: '云浮市', xy: [112.0444, 22.9298], progress: 62 }
];

/** 广东省 21 地市板块数据（用于板块数据着色 + 悬浮提示） */
const GD_REGION_DATA = [
  { name: '广州市', value: 92, label: '任务完成率', unit: '%' },
  { name: '深圳市', value: 94, label: '任务完成率', unit: '%' },
  { name: '珠海市', value: 76, label: '任务完成率', unit: '%' },
  { name: '汕头市', value: 66, label: '任务完成率', unit: '%' },
  { name: '佛山市', value: 85, label: '任务完成率', unit: '%' },
  { name: '韶关市', value: 74, label: '任务完成率', unit: '%' },
  { name: '河源市', value: 65, label: '任务完成率', unit: '%' },
  { name: '梅州市', value: 71, label: '任务完成率', unit: '%' },
  { name: '惠州市', value: 78, label: '任务完成率', unit: '%' },
  { name: '汕尾市', value: 68, label: '任务完成率', unit: '%' },
  { name: '东莞市', value: 81, label: '任务完成率', unit: '%' },
  { name: '中山市', value: 75, label: '任务完成率', unit: '%' },
  { name: '江门市', value: 67, label: '任务完成率', unit: '%' },
  { name: '阳江市', value: 68, label: '任务完成率', unit: '%' },
  { name: '湛江市', value: 71, label: '任务完成率', unit: '%' },
  { name: '茂名市', value: 66, label: '任务完成率', unit: '%' },
  { name: '肇庆市', value: 74, label: '任务完成率', unit: '%' },
  { name: '清远市', value: 70, label: '任务完成率', unit: '%' },
  { name: '潮州市', value: 69, label: '任务完成率', unit: '%' },
  { name: '揭阳市', value: 63, label: '任务完成率', unit: '%' },
  { name: '云浮市', value: 62, label: '任务完成率', unit: '%' }
];

const GUANGDONG_BOUNDS = [109.654937, 20.211718, 117.192935, 25.516771];
const GD_TEXTURES = [
  { key: 'satellite', label: '卫星地貌', file: 'map3d/textures/guangdong-satellite.jpg', opacity: 0.78, bounds: GUANGDONG_BOUNDS, source: 'BlueMarble_ShadedRelief_Bathymetry' },
  { key: 'relief', label: '高程晕渲', file: 'map3d/textures/guangdong-relief.jpg', opacity: 0.74, bounds: GUANGDONG_BOUNDS, source: 'ASTER_GDEM_Color_Shaded_Relief' },
  { key: 'night', label: '夜间灯光', file: 'map3d/textures/guangdong-night.jpg', opacity: 0.95, bounds: GUANGDONG_BOUNDS, blend: 'screen', source: 'VIIRS_CityLights_2012' }
];
const GD_MARKERS = [
  { group: 'marker-undergrad', type: 'dot', style: 'halo', lng: 113.2806, lat: 23.1252, name: '广州 · 天河', label: '广州', color: '#0a6f5d', tipLines: ['普通标记点', '粤港澳大湾区核心城市'], tipHint: '点击查看标记', payload: { name: '广州 · 天河', kind: 'dot', tipLines: ['普通标记点', '粤港澳大湾区核心城市'] } },
  { group: 'marker-vocational', type: 'dot', style: 'pin', lng: 114.0859, lat: 22.547, name: '深圳 · 南山', label: '深圳', color: '#2f6fe4', tipLines: ['普通标记点', '高新技术产业集聚区'], tipHint: '点击查看标记', payload: { name: '深圳 · 南山', kind: 'dot', tipLines: ['普通标记点', '高新技术产业集聚区'] } },
  { group: 'marker-technician', type: 'dot', style: 'ring', lng: 116.7085, lat: 23.371, name: '汕头 · 龙湖', label: '汕头', color: '#7a5af8', tipLines: ['普通标记点', '粤东中心城市'], tipHint: '点击查看标记', payload: { name: '汕头 · 龙湖', kind: 'dot', tipLines: ['普通标记点', '粤东中心城市'] } },
  { group: 'marker-secondary', type: 'dot', style: 'pin', lng: 110.365, lat: 21.2749, name: '湛江 · 赤坎', label: '湛江', color: '#d27458', tipLines: ['普通标记点', '粤西副中心城市'], tipHint: '点击查看标记', payload: { name: '湛江 · 赤坎', kind: 'dot', tipLines: ['普通标记点', '粤西副中心城市'] } },
  { group: 'ripple-undergrad', type: 'ripple', style: 'wave', lng: 113.7463, lat: 23.0462, name: '东莞 · 松山湖', label: '松山湖', color: '#0a6f5d', size: 11, tipLines: ['扩散点', '产教融合示范区'], payload: { name: '东莞 · 松山湖', kind: 'ripple', tipLines: ['扩散点', '产教融合示范区'] } },
  { group: 'ripple-vocational', type: 'ripple', style: 'radar', lng: 114.4376, lat: 23.0974, name: '惠州 · 仲恺', label: '仲恺', color: '#2f6fe4', size: 11, tipLines: ['扩散点', '电子信息产业基地'], payload: { name: '惠州 · 仲恺', kind: 'ripple', tipLines: ['扩散点', '电子信息产业基地'] } },
  { group: 'ripple-technician', type: 'ripple', style: 'pulse', lng: 113.3824, lat: 22.5211, name: '中山 · 火炬', label: '火炬', color: '#7a5af8', size: 11, tipLines: ['扩散点', '先进制造业基地'], payload: { name: '中山 · 火炬', kind: 'ripple', tipLines: ['扩散点', '先进制造业基地'] } },
  { group: 'ripple-secondary', type: 'ripple', style: 'radar', lng: 110.9192, lat: 21.6598, name: '茂名 · 高新区', label: '茂名', color: '#d27458', size: 11, tipLines: ['扩散点', '绿色化工基地'], payload: { name: '茂名 · 高新区', kind: 'ripple', tipLines: ['扩散点', '绿色化工基地'] } },
  { group: 'marker-integration', color: '#d99a1e', type: 'image', style: 'plain', lng: 113.1227, lat: 23.0288, image: MARKER_ICON, size: 40, name: '佛山 · 产教融合示范区', label: '佛山园区', tipLines: ['图片标记', '产教融合示范园区'], tipHint: '点击查看标记', payload: { name: '佛山 · 产教融合示范区', kind: 'image', tipLines: ['图片标记', '产教融合示范园区'] } },
  { group: 'marker-base', color: '#b23a6b', type: 'image', style: 'circle', lng: 113.554, lat: 22.225, image: MARKER_BADGE, size: 36, name: '珠海 · 横琴合作区', label: '横琴', tipLines: ['图片标记', '粤澳深度合作区'], tipHint: '点击查看标记', payload: { name: '珠海 · 横琴合作区', kind: 'image', tipLines: ['图片标记', '粤澳深度合作区'] } },
  { group: 'marker-undergrad', color: '#0a6f5d', type: 'image', style: 'square', lng: 116.1176, lat: 24.2991, image: MARKER_BADGE, size: 34, name: '梅州 · 粤北实训基地', label: '梅州基地', tipLines: ['图片标记', '粤北实训基地'], tipHint: '点击查看标记', payload: { name: '梅州 · 粤北实训基地', kind: 'image', tipLines: ['图片标记', '粤北实训基地'] } },
  { group: 'ripple-integration', color: '#d99a1e', type: 'ripple', style: 'wave', lng: 112.4725, lat: 23.0515, name: '肇庆 · 高新区', label: '肇庆', size: 11, tipLines: ['扩散点', '大湾区西部制造新城'], payload: { name: '肇庆 · 高新区', kind: 'ripple', tipLines: ['扩散点', '大湾区西部制造新城'] } },
  { group: 'ripple-base', color: '#b23a6b', type: 'ripple', style: 'pulse', lng: 116.68, lat: 23.36, name: '汕头 · 高新区', label: '汕头', size: 11, tipLines: ['扩散点', '粤东科技创新基地'], payload: { name: '汕头 · 高新区', kind: 'ripple', tipLines: ['扩散点', '粤东科技创新基地'] } },
];

const GD_FLY_LINES = [
  { group: 'fly-undergrad', from: [113.2806, 23.1252], to: [114.0859, 22.547], color: '#0a6f5d', speed: 0.32, tail: 0.26 },
  { group: 'fly-vocational', from: [113.2806, 23.1252], to: [116.7085, 23.371], color: '#2f6fe4', speed: 0.26, phase: 0.15 },
  { group: 'fly-technician', from: [113.2806, 23.1252], to: [110.365, 21.2749], color: '#7a5af8', speed: 0.24, phase: 0.35 },
  { group: 'fly-secondary', from: [113.2806, 23.1252], to: [113.5915, 24.8013], color: '#d27458', speed: 0.3, tail: 0.22, phase: 0.55 },
  { group: 'fly-integration', from: [113.2806, 23.1252], to: [116.1176, 24.2991], color: '#d99a1e', speed: 0.25, phase: 0.72 },
  { group: 'fly-base', from: [113.2806, 23.1252], to: [113.554, 22.225], color: '#b23a6b', speed: 0.34, phase: 0.4 },
  { group: 'fly-undergrad', from: [113.2806, 23.1252], to: [114.4376, 23.0974], color: '#0a6f5d', speed: 0.36, tail: 0.22, phase: 0.2 },
  { group: 'fly-vocational', from: [113.2806, 23.1252], to: [113.3056, 23.1432], color: '#2f6fe4', height: 9, speed: 0.4, tail: 0.3 },
  { group: 'fly-technician', from: [114.0859, 22.547], to: [114.1109, 22.565], color: '#7a5af8', height: 8, speed: 0.4 }
];


/* ======================= 中国示例 ======================= */
const CN_GROUPS = [
  { key: 'north', label: '华北地区', color: '#1677ff', light: '#8fc4ff' },
  { key: 'northeast', label: '东北地区', color: '#0e9e85', light: '#6bd9c5' },
  { key: 'east', label: '华东地区', color: '#7a5af8', light: '#b9a8ff' },
  { key: 'central', label: '华中地区', color: '#d27458', light: '#f0b09c' },
  { key: 'south', label: '华南地区', color: '#d99a1e', light: '#f6cf7a' },
  { key: 'west', label: '西部地区', color: '#b23a6b', light: '#e39bb9' }
];
const CN_POINTS = [
  { adcode: '110000', name: '北京', short: '北京', area: '北京', group: 'north', xy: [116.42, 40.1899], progress: 60 },
  { adcode: '120000', name: '天津', short: '天津', area: '天津', group: 'north', xy: [117.347, 39.288], progress: 67 },
  { adcode: '130000', name: '河北', short: '河北', area: '河北', group: 'north', xy: [114.5025, 38.0455], progress: 74 },
  { adcode: '140000', name: '山西', short: '山西', area: '山西', group: 'north', xy: [112.3044, 37.6182], progress: 81 },
  { adcode: '150000', name: '内蒙古', short: '内蒙古', area: '内蒙古', group: 'north', xy: [114.0774, 44.3311], progress: 88 },
  { adcode: '210000', name: '辽宁', short: '辽宁', area: '辽宁', group: 'northeast', xy: [122.605, 41.2997], progress: 60 },
  { adcode: '220000', name: '吉林', short: '吉林', area: '吉林', group: 'northeast', xy: [126.1712, 43.704], progress: 67 },
  { adcode: '230000', name: '黑龙江', short: '黑龙江', area: '黑龙江', group: 'northeast', xy: [127.693, 48.0405], progress: 74 },
  { adcode: '310000', name: '上海', short: '上海', area: '上海', group: 'east', xy: [121.4387, 31.0726], progress: 81 },
  { adcode: '320000', name: '江苏', short: '江苏', area: '江苏', group: 'east', xy: [119.4865, 32.984], progress: 88 },
  { adcode: '330000', name: '浙江', short: '浙江', area: '浙江', group: 'east', xy: [120.1099, 29.1815], progress: 60 },
  { adcode: '340000', name: '安徽', short: '安徽', area: '安徽', group: 'east', xy: [117.2269, 31.8493], progress: 67 },
  { adcode: '350000', name: '福建', short: '福建', area: '福建', group: 'east', xy: [118.0065, 26.0699], progress: 74 },
  { adcode: '360000', name: '江西', short: '江西', area: '江西', group: 'east', xy: [115.733, 27.6361], progress: 81 },
  { adcode: '370000', name: '山东', short: '山东', area: '山东', group: 'east', xy: [118.1878, 36.3761], progress: 88 },
  { adcode: '410000', name: '河南', short: '河南', area: '河南', group: 'central', xy: [113.6197, 33.9026], progress: 60 },
  { adcode: '420000', name: '湖北', short: '湖北', area: '湖北', group: 'central', xy: [112.2713, 30.9875], progress: 67 },
  { adcode: '430000', name: '湖南', short: '湖南', area: '湖南', group: 'central', xy: [111.7116, 27.6292], progress: 74 },
  { adcode: '440000', name: '广东', short: '广东', area: '广东', group: 'south', xy: [113.4299, 23.3346], progress: 81 },
  { adcode: '450000', name: '广西', short: '广西', area: '广西', group: 'south', xy: [108.7944, 23.8334], progress: 88 },
  { adcode: '460000', name: '海南', short: '海南', area: '海南', group: 'south', xy: [109.7549, 19.1898], progress: 60 },
  { adcode: '500000', name: '重庆', short: '重庆', area: '重庆', group: 'west', xy: [107.8839, 30.0673], progress: 67 },
  { adcode: '510000', name: '四川', short: '四川', area: '四川', group: 'west', xy: [102.6935, 30.6745], progress: 74 },
  { adcode: '520000', name: '贵州', short: '贵州', area: '贵州', group: 'west', xy: [106.8805, 26.8264], progress: 81 },
  { adcode: '530000', name: '云南', short: '云南', area: '云南', group: 'west', xy: [101.4851, 25.0086], progress: 88 },
  { adcode: '540000', name: '西藏', short: '西藏', area: '西藏', group: 'west', xy: [88.3883, 31.5637], progress: 60 },
  { adcode: '610000', name: '陕西', short: '陕西', area: '陕西', group: 'west', xy: [108.8871, 35.2637], progress: 67 },
  { adcode: '620000', name: '甘肃', short: '甘肃', area: '甘肃', group: 'west', xy: [103.8236, 36.058], progress: 74 },
  { adcode: '630000', name: '青海', short: '青海', area: '青海', group: 'west', xy: [96.0435, 35.7264], progress: 81 },
  { adcode: '640000', name: '宁夏', short: '宁夏', area: '宁夏', group: 'west', xy: [106.1699, 37.2913], progress: 88 },
  { adcode: '650000', name: '新疆', short: '新疆', area: '新疆', group: 'west', xy: [85.2947, 41.3718], progress: 60 },
  { adcode: '710000', name: '台湾', short: '台湾', area: '台湾', group: 'east', xy: [120.9715, 23.7495], progress: 67 },
  { adcode: '810000', name: '香港', short: '香港', area: '香港', group: 'south', xy: [114.1344, 22.3774], progress: 74 },
  { adcode: '820000', name: '澳门', short: '澳门', area: '澳门', group: 'south', xy: [113.567, 22.1593], progress: 81 }
];
const CN_REGION_DATA = CN_POINTS.map((p) => ({ adcode: p.adcode, name: p.name, value: p.progress, label: '任务完成率', unit: '%' }));
const CHINA_BOUNDS = [73.502355, 3.39716187, 135.09567, 53.563269];
const CN_TEXTURES = [
  { key: 'satellite', label: '卫星地貌', file: 'map3d/textures/china-satellite.jpg', opacity: 0.78, bounds: CHINA_BOUNDS, source: 'BlueMarble_ShadedRelief_Bathymetry' },
  { key: 'relief', label: '高程晕渲', file: 'map3d/textures/china-relief.jpg', opacity: 0.74, bounds: CHINA_BOUNDS, source: 'ASTER_GDEM_Color_Shaded_Relief' },
  { key: 'night', label: '夜间灯光', file: 'map3d/textures/china-night.jpg', opacity: 0.95, bounds: CHINA_BOUNDS, blend: 'screen', source: 'VIIRS_CityLights_2012' }
];
const CN_MARKERS = [
  { group: 'marker-north', type: 'dot', style: 'halo', lng: 116.42, lat: 40.1899, name: '北京 · 首都', label: '北京', color: '#1677ff', tipLines: ['普通标记点', '首都核心区'], tipHint: '点击查看标记', payload: { name: '北京 · 首都', kind: 'dot', tipLines: ['普通标记点', '首都核心区'] } },
  { group: 'marker-east', type: 'dot', style: 'pin', lng: 121.4387, lat: 31.0726, name: '上海 · 浦东', label: '上海', color: '#7a5af8', tipLines: ['普通标记点', '国际金融中心'], tipHint: '点击查看标记', payload: { name: '上海 · 浦东', kind: 'dot', tipLines: ['普通标记点', '国际金融中心'] } },
  { group: 'marker-south', type: 'dot', style: 'ring', lng: 113.4299, lat: 23.3346, name: '广州 · 天河', label: '广州', color: '#d99a1e', tipLines: ['普通标记点', '粤港澳大湾区核心'], tipHint: '点击查看标记', payload: { name: '广州 · 天河', kind: 'dot', tipLines: ['普通标记点', '粤港澳大湾区核心'] } },
  { group: 'marker-west', type: 'dot', style: 'pin', lng: 102.6935, lat: 30.6745, name: '成都 · 天府', label: '成都', color: '#b23a6b', tipLines: ['普通标记点', '成渝地区双城经济圈'], tipHint: '点击查看标记', payload: { name: '成都 · 天府', kind: 'dot', tipLines: ['普通标记点', '成渝地区双城经济圈'] } },
  { group: 'ripple-central', type: 'ripple', style: 'wave', lng: 112.2713, lat: 30.9875, name: '武汉 · 光谷', label: '武汉', color: '#d27458', size: 11, tipLines: ['扩散点', '中部科教中心'], payload: { name: '武汉 · 光谷', kind: 'ripple', tipLines: ['扩散点', '中部科教中心'] } },
  { group: 'ripple-north', type: 'ripple', style: 'radar', lng: 117.347, lat: 39.288, name: '天津 · 滨海', label: '天津', color: '#1677ff', size: 11, tipLines: ['扩散点', '北方航运中心'], payload: { name: '天津 · 滨海', kind: 'ripple', tipLines: ['扩散点', '北方航运中心'] } },
  { group: 'ripple-west', type: 'ripple', style: 'pulse', lng: 108.8871, lat: 35.2637, name: '西安 · 高新区', label: '西安', color: '#b23a6b', size: 11, tipLines: ['扩散点', '西部科创中心'], payload: { name: '西安 · 高新区', kind: 'ripple', tipLines: ['扩散点', '西部科创中心'] } },
  { group: 'ripple-east', type: 'ripple', style: 'radar', lng: 120.1099, lat: 29.1815, name: '杭州 · 未来科技城', label: '杭州', color: '#7a5af8', size: 11, tipLines: ['扩散点', '数字经济高地'], payload: { name: '杭州 · 未来科技城', kind: 'ripple', tipLines: ['扩散点', '数字经济高地'] } },
  { group: 'marker-west', color: '#b23a6b', type: 'image', style: 'plain', lng: 88.3883, lat: 31.5637, image: MARKER_ICON, size: 40, name: '拉萨 · 高原基地', label: '拉萨', tipLines: ['图片标记', '高原实训基地'], tipHint: '点击查看标记', payload: { name: '拉萨 · 高原基地', kind: 'image', tipLines: ['图片标记', '高原实训基地'] } },
  { group: 'marker-west', color: '#b23a6b', type: 'image', style: 'circle', lng: 107.8839, lat: 30.0673, image: MARKER_BADGE, size: 36, name: '重庆 · 两江新区', label: '重庆', tipLines: ['图片标记', '成渝协同创新区'], tipHint: '点击查看标记', payload: { name: '重庆 · 两江新区', kind: 'image', tipLines: ['图片标记', '成渝协同创新区'] } },
  { group: 'marker-northeast', color: '#0e9e85', type: 'image', style: 'square', lng: 127.693, lat: 48.0405, image: MARKER_BADGE, size: 34, name: '哈尔滨 · 东北基地', label: '哈尔滨', tipLines: ['图片标记', '东北振兴基地'], tipHint: '点击查看标记', payload: { name: '哈尔滨 · 东北基地', kind: 'image', tipLines: ['图片标记', '东北振兴基地'] } },
  { group: 'marker-central', color: '#d27458', type: 'dot', style: 'ring', lng: 113.6197, lat: 34.7466, name: '郑州 · 中原', label: '郑州', tipLines: ['普通标记点', '中原城市群核心'], tipHint: '点击查看标记', payload: { name: '郑州 · 中原', kind: 'dot', tipLines: ['普通标记点', '中原城市群核心'] } },
  { group: 'ripple-south', color: '#d99a1e', type: 'ripple', style: 'wave', lng: 113.53, lat: 22.8, name: '广州 · 南沙', label: '南沙', size: 11, tipLines: ['扩散点', '粤港澳全面合作示范区'], payload: { name: '广州 · 南沙', kind: 'ripple', tipLines: ['扩散点', '粤港澳全面合作示范区'] } },
  { group: 'ripple-northeast', color: '#0e9e85', type: 'ripple', style: 'pulse', lng: 123.43, lat: 41.68, name: '沈阳 · 浑南', label: '沈阳', size: 11, tipLines: ['扩散点', '东北科创走廊'], payload: { name: '沈阳 · 浑南', kind: 'ripple', tipLines: ['扩散点', '东北科创走廊'] } },
];
const CN_FLY_LINES = [
  { group: 'fly-north', from: [116.42, 40.1899], to: [121.4387, 31.0726], color: '#1677ff', speed: 0.3, tail: 0.26 },
  { group: 'fly-northeast', from: [116.42, 40.1899], to: [113.4299, 23.3346], color: '#0e9e85', speed: 0.26, phase: 0.15 },
  { group: 'fly-east', from: [116.42, 40.1899], to: [102.6935, 30.6745], color: '#7a5af8', speed: 0.24, phase: 0.35 },
  { group: 'fly-central', from: [116.42, 40.1899], to: [108.8871, 35.2637], color: '#d27458', speed: 0.32, tail: 0.22, phase: 0.55 },
  { group: 'fly-south', from: [116.42, 40.1899], to: [112.2713, 30.9875], color: '#d99a1e', speed: 0.28, phase: 0.72 },
  { group: 'fly-west', from: [116.42, 40.1899], to: [127.693, 48.0405], color: '#b23a6b', speed: 0.25, phase: 0.4 },
  { group: 'fly-north', from: [116.42, 40.1899], to: [85.2947, 41.3718], color: '#1677ff', speed: 0.22, tail: 0.24, phase: 0.2 },
  { group: 'fly-northeast', from: [116.42, 40.1899], to: [88.3883, 31.5637], color: '#0e9e85', speed: 0.22, phase: 0.65 },
  { group: 'fly-east', from: [113.4299, 23.3346], to: [114.0859, 22.547], color: '#7a5af8', height: 10, speed: 0.4, tail: 0.3 }
];

export const DATASETS = {
  guangdong: {
    key: 'guangdong',
    pageTitle: '广东省',
    pageSubtitle: '立体顶面 + 挤出侧墙 · 材质贴图 / 标记点 / 图片标记 / 扩散点 / 柱状图 / 轨迹飞线 · 左键平移 / 右键或 Shift 旋转 / 滚轮缩放 · 点击板块下钻 · 示例：广东省 21 地市',
    rootRegion: { adcode: '440000', name: '广东省' },
    rootFile: 'map3d/provinces/440000.json',
    rootOutlineFile: 'map3d/outline/440000.json',
    backRootLabel: '返回全省',
    drillableAdcodes: null,
    drillableLevels: null,
    defaultTexture: 'satellite',
    textures: GD_TEXTURES,
    groups: GD_GROUPS,
    layerGroups: buildLayerGroups(GD_GROUPS),
    rawPoints: GD_SCHOOLS,
    regionData: GD_REGION_DATA,
    markers: GD_MARKERS,
    flyLines: GD_FLY_LINES
  },
  china: {
    key: 'china',
    pageTitle: '中国',
    pageSubtitle: '立体顶面 + 挤出侧墙 · 材质贴图 / 标记点 / 图片标记 / 扩散点 / 柱状图 / 轨迹飞线 · 左键平移 / 右键或 Shift 旋转 / 滚轮缩放 · 示例：全国 34 省级行政区 · 支持省、市两级下钻 · 6 大区域图例',
    rootRegion: { adcode: '100000', name: '中国' },
    rootFile: 'map3d/china.json',
    rootOutlineFile: 'map3d/outline/100000.json',
    backRootLabel: '返回全国',
    drillableAdcodes: null,
    drillableLevels: ['province', 'city'],
    defaultTexture: 'satellite',
    textures: CN_TEXTURES,
    groups: CN_GROUPS,
    layerGroups: buildLayerGroups(CN_GROUPS),
    rawPoints: CN_POINTS,
    regionData: CN_REGION_DATA,
    markers: CN_MARKERS,
    flyLines: CN_FLY_LINES
  },
  bigdata: {
    key: 'bigdata',
    pageTitle: '广东 · 大数据压测',
    pageSubtitle: '大数据测试：1000 个柱状图数据点（6 个分组均匀分布，颜色区分）· 用于验证大数据量下的标注 / 光柱 / 图例筛选性能 · 示例：广东省 21 地市',
    rootRegion: { adcode: '440000', name: '广东省' },
    rootFile: 'map3d/provinces/440000.json',
    rootOutlineFile: 'map3d/outline/440000.json',
    backRootLabel: '返回全省',
    drillableAdcodes: null,
    drillableLevels: null,
    defaultTexture: 'satellite',
    textures: GD_TEXTURES,
    groups: GD_GROUPS,
    layerGroups: buildLayerGroups(GD_GROUPS),
    rawPoints: BIGDATA_RAW_POINTS,
    regionData: GD_REGION_DATA,
    markers: GD_MARKERS,
    flyLines: GD_FLY_LINES
  }
};
