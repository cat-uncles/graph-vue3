// 中文地名 → 英文（城市 / 区县下钻时区域文字自动带英文）
const REGION_PINYIN = {
  三: 'san', 东: 'dong', 中: 'zhong', 丰: 'feng', 乐: 'le', 乳: 'ru', 云: 'yun', 五: 'wu',
  仁: 'ren', 从: 'cong', 会: 'hui', 佛: 'fo', 信: 'xin', 光: 'guang', 关: 'guan', 兴: 'xing',
  冈: 'gang', 化: 'hua', 区: 'qu', 华: 'hua', 南: 'nan', 博: 'bo', 县: 'xian', 台: 'tai',
  名: 'ming', 吴: 'wu', 和: 'he', 四: 'si', 圳: 'zhen', 坎: 'kan', 坡: 'po', 坪: 'ping',
  城: 'cheng', 埔: 'pu', 增: 'zeng', 壮: 'zhuang', 大: 'da', 天: 'tian', 头: 'tou', 始: 'shi',
  宁: 'ning', 安: 'an', 定: 'ding', 宜: 'yi', 宝: 'bao', 封: 'feng', 尾: 'wei', 山: 'shan',
  岗: 'gang', 岭: 'ling', 川: 'chuan', 州: 'zhou', 市: 'shi', 平: 'ping', 广: 'guang', 庆: 'qing',
  廉: 'lian', 开: 'kai', 徐: 'xu', 德: 'de', 怀: 'huai', 恩: 'en', 惠: 'hui', 揭: 'jie',
  斗: 'dou', 新: 'xin', 族: 'zu', 昌: 'chang', 明: 'ming', 春: 'chun', 普: 'pu', 曲: 'qu',
  来: 'lai', 桥: 'qiao', 梅: 'mei', 榕: 'rong', 武: 'wu', 水: 'shui', 汕: 'shan', 江: 'jiang',
  沙: 'sha', 河: 'he', 治: 'zhi', 洲: 'zhou', 浈: 'zhen', 浮: 'fu', 海: 'hai', 深: 'shen',
  清: 'qing', 湖: 'hu', 湘: 'xiang', 湛: 'zhan', 湾: 'wan', 源: 'yuan', 溪: 'xi', 潮: 'chao',
  澄: 'cheng', 澳: 'ao', 濠: 'hao', 珠: 'zhu', 瑶: 'yao', 田: 'tian', 电: 'dian', 番: 'pan',
  白: 'bai', 盐: 'yan', 禅: 'chan', 福: 'fu', 禺: 'yu', 秀: 'xiu', 章: 'zhang', 端: 'duan',
  紫: 'zi', 罗: 'luo', 翁: 'weng', 肇: 'zhao', 自: 'zi', 花: 'hua', 英: 'ying', 茂: 'mao',
  荔: 'li', 莞: 'guan', 蓬: 'peng', 蕉: 'jiao', 西: 'xi', 要: 'yao', 赤: 'chi', 越: 'yue',
  远: 'yuan', 连: 'lian', 遂: 'sui', 郁: 'yu', 都: 'du', 金: 'jin', 门: 'men', 闻: 'wen',
  阳: 'yang', 陆: 'lu', 雄: 'xiong', 集: 'ji', 雷: 'lei', 霞: 'xia', 韶: 'shao', 顺: 'shun',
  饶: 'rao', 香: 'xiang', 高: 'gao', 鹤: 'he', 麻: 'ma', 黄: 'huang', 鼎: 'ding', 龙: 'long',
  省: 'sheng'
}
Object.assign(REGION_PINYIN, {
  万: 'wan', 上: 'shang', 临: 'lin', 亚: 'ya', 亭: 'ting', 仓: 'cang', 仙: 'xian', 侯: 'hou',
  保: 'bao', 儋: 'dan', 元: 'yuan', 厢: 'xiang', 厦: 'xia', 口: 'kou', 古: 'gu', 同: 'tong',
  周: 'zhou', 夏: 'xia', 夷: 'yi', 寿: 'shou', 将: 'jiang', 尤: 'you', 屏: 'ping', 屯: 'tun',
  屿: 'yu', 岩: 'yan', 岸: 'an', 延: 'yan', 建: 'jian', 思: 'si', 指: 'zhi', 政: 'zheng',
  文: 'wen', 方: 'fang', 晋: 'jin', 杭: 'hang', 松: 'song', 柘: 'zhe', 楼: 'lou', 武: 'wu',
  永: 'yong', 汀: 'ting', 汉: 'han', 沧: 'cang', 泉: 'quan', 泰: 'tai', 泽: 'ze', 洛: 'luo',
  洪: 'hong', 流: 'liu', 浦: 'pu', 涵: 'han', 港: 'gang', 游: 'you', 漳: 'zhang', 潭: 'tan',
  狮: 'shi', 琼: 'qiong', 瓯: 'ou', 甸: 'dian', 石: 'shi', 硚: 'qiao', 福: 'fu', 美: 'mei',
  翔: 'xiang', 芗: 'xiang', 苗: 'miao', 荣: 'rong', 莆: 'pu', 蔡: 'cai', 诏: 'zhao', 迈: 'mai',
  邵: 'shao', 里: 'li', 长: 'chang', 闽: 'min', 陂: 'pi', 陵: 'ling', 集: 'ji', 霄: 'xiao',
  靖: 'jing', 马: 'ma', 鲤: 'li', 黎: 'li', 鼓: 'gu'
})
const REGION_EN_SPECIAL = {
  中国: 'China',
  北京市: 'Beijing', 天津市: 'Tianjin', 上海市: 'Shanghai', 重庆市: 'Chongqing',
  河北省: 'Hebei', 山西省: 'Shanxi', 辽宁省: 'Liaoning', 吉林省: 'Jilin', 黑龙江省: 'Heilongjiang',
  江苏省: 'Jiangsu', 浙江省: 'Zhejiang', 安徽省: 'Anhui', 福建省: 'Fujian', 江西省: 'Jiangxi',
  山东省: 'Shandong', 河南省: 'Henan', 湖北省: 'Hubei', 湖南省: 'Hunan', 海南省: 'Hainan',
  四川省: 'Sichuan', 贵州省: 'Guizhou', 云南省: 'Yunnan', 陕西省: 'Shaanxi', 甘肃省: 'Gansu',
  青海省: 'Qinghai', 台湾省: 'Taiwan', 内蒙古自治区: 'Inner Mongolia', 广西壮族自治区: 'Guangxi',
  西藏自治区: 'Tibet', 宁夏回族自治区: 'Ningxia', 新疆维吾尔自治区: 'Xinjiang',
  香港特别行政区: 'Hong Kong', 澳门特别行政区: 'Macao',
  广东省: 'Guangdong Province',
  乳源瑶族自治县: 'Ruyuan Yao Autonomous County',
  连山壮族瑶族自治县: 'Lianshan Zhuang and Yao Autonomous County',
  连南瑶族自治县: 'Liannan Yao Autonomous County'
}
const pinyinWord = (text) => {
  const arr = []
  for (const ch of String(text || '')) {
    if (REGION_PINYIN[ch]) arr.push(REGION_PINYIN[ch])
    else if (/[a-zA-Z]/.test(ch)) arr.push(ch)
  }
  const joined = arr.join('')
  return joined ? joined.charAt(0).toUpperCase() + joined.slice(1) : ''
}
const regionEnglishName = (name) => {
  const nm = String(name || '')
  if (!nm) return ''
  if (REGION_EN_SPECIAL[nm]) return REGION_EN_SPECIAL[nm]
  if (nm.endsWith('自治县')) {
    let base = nm.slice(0, -3)
    let eth = ''
    if (base.endsWith('族')) { eth = pinyinWord(base.slice(-2, -1)); base = base.slice(0, -2) }
    return `${pinyinWord(base)}${eth ? ' ' + eth : ''} Autonomous County`.trim()
  }
  if (nm.endsWith('省')) return pinyinWord(nm.slice(0, -1)) + ' Province'
  if (nm.endsWith('市')) return pinyinWord(nm.slice(0, -1)) + ' City'
  if (nm.endsWith('区')) return pinyinWord(nm.slice(0, -1)) + ' District'
  if (nm.endsWith('县')) return pinyinWord(nm.slice(0, -1)) + ' County'
  return pinyinWord(nm)
}
export { regionEnglishName };
