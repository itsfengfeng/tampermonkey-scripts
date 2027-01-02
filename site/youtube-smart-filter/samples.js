const SVG_NS = 'http://www.w3.org/2000/svg';

export const DEMO_SAMPLES = [
  {
    videoId: 'ysf_cn_deep_01',
    kind: 'video',
    scenarioLabel: '高播深看',
    title: '从零拆解本地大模型推理优化：KV Cache 与量化实测全流程',
    channelName: '代码工坊 Lab',
    channelId: 'UC_CODE_LAB_01',
    description:
      '对比 4bit 与 8bit 量化在消费级显卡上的吞吐与显存占用，附完整测试脚本和参数记录。',
    viewText: '28.6万次观看',
    ageText: '4天前',
    durationText: '26:18',
    percentWatched: 0,
    thumb: { bg: '#1e293b', fg: '#f8fafc', accent: '#38bdf8', motif: 'chart' },
  },
  {
    videoId: 'ysf_cn_no_02',
    kind: 'video',
    scenarioLabel: '单个「の」防误杀',
    title: '秋日京都の慢节奏手冲咖啡Vlog｜老店探访记录',
    channelName: '林间食记',
    channelId: 'UC_LINJIAN_02',
    description:
      '沿着鸭川走访三家经营超过二十年的独立咖啡馆，记录烘焙度、水温与冲煮手法。',
    viewText: '6.4万次观看',
    ageText: '9天前',
    durationText: '14:25',
    percentWatched: 18,
    thumb: { bg: '#44403c', fg: '#fafaf9', accent: '#fbbf24', motif: 'ring' },
  },
  {
    videoId: 'ysf_autotrans_03',
    kind: 'video',
    scenarioLabel: '自动机翻识破',
    title: '我花了三十天只用开源硬件组装掌机，结果完全超出预期',
    channelName: 'MakerBench Studio',
    channelId: 'UC_MAKER_03',
    description:
      'In this build log we design a custom PCB, mill an aluminum shell, and benchmark battery life under sustained emulation load.',
    viewText: '94万次观看',
    ageText: '6天前',
    durationText: '19:40',
    percentWatched: 0,
    thumb: { bg: '#3f1d2e', fg: '#fdf2f8', accent: '#fb7185', motif: 'grid' },
  },
  {
    videoId: 'ysf_ja_kanji_04',
    kind: 'video',
    scenarioLabel: '纯汉字日语补救',
    title: '東京深夜食堂 職人密着取材',
    channelName: '和食と暮らしチャンネル',
    channelId: 'UC_WASHOKU_04',
    description:
      '東京の路地裏にある老舗食堂を取材しました。仕込みから開店までの様子をお届けします。',
    viewText: '12.3万回視聴',
    ageText: '12日前',
    durationText: '16:08',
    percentWatched: 0,
    thumb: { bg: '#292524', fg: '#fef3c7', accent: '#f59e0b', motif: 'lantern' },
  },
  {
    videoId: 'ysf_ja_native_05',
    kind: 'video',
    scenarioLabel: '原生日语',
    title: 'ミニマルなデスク環境を徹底紹介｜ケーブル配線のコツと照明設計',
    channelName: 'タクミの道具箱',
    channelId: 'UC_TAKUMI_05',
    description:
      '在宅ワークを快適にするモニターアーム選びと間接照明の配置を詳しく解説します。',
    viewText: '8.5万回視聴',
    ageText: '5日前',
    durationText: '11:52',
    percentWatched: 0,
    thumb: { bg: '#14532d', fg: '#f0fdf4', accent: '#86efac', motif: 'desk' },
  },
  {
    videoId: 'ysf_short_06',
    kind: 'short',
    isShort: true,
    scenarioLabel: 'Shorts 短视频',
    title: '15 秒学会机械键盘润滑技巧 #Shorts',
    channelName: '外设速递',
    channelId: 'UC_GEAR_06',
    description: '快速涂抹卫星轴润滑脂的小窍门。',
    viewText: '41万次观看',
    ageText: '2天前',
    durationText: 'SHORTS',
    percentWatched: 0,
    thumb: { bg: '#4c1d95', fg: '#f5f3ff', accent: '#c4b5fd', motif: 'vertical' },
  },
  {
    videoId: 'ysf_ad_07',
    kind: 'ad',
    scenarioLabel: '广告位',
    title: '云端协作文档限时五折，立即开箱团队空间',
    channelName: '赞助商 · CloudNote',
    channelId: 'UC_SPONSOR_07',
    description: '跨平台实时同步，免费试用 30 天。',
    viewText: '',
    ageText: '',
    durationText: '0:30',
    percentWatched: 0,
    thumb: { bg: '#78350f', fg: '#fffbeb', accent: '#fde047', motif: 'ad' },
  },
  {
    videoId: 'ysf_watched_08',
    kind: 'video',
    scenarioLabel: '已看 92%',
    title: '摄影构图实战：城市夜景如何控制高光与色温层次',
    channelName: '光影笔记',
    channelId: 'UC_PHOTO_08',
    description: '用三组实拍对比讲清慢门曝光参数和后期曲线微调方法。',
    viewText: '5.2万次观看',
    ageText: '14天前',
    durationText: '12:15',
    percentWatched: 92,
    thumb: { bg: '#0f172a', fg: '#e2e8f0', accent: '#60a5fa', motif: 'horizon' },
  },
  {
    videoId: 'ysf_old_low_09',
    kind: 'video',
    scenarioLabel: '低播老视频',
    title: '家用 NAS 硬盘阵列入门配置记录（旧版固件）',
    channelName: '折腾日记',
    channelId: 'UC_NAS_09',
    description: '随手记录一下第一次装双盘位存储盒的踩坑步骤。',
    viewText: '320次观看',
    ageText: '2年前',
    durationText: '3:20',
    percentWatched: 0,
    thumb: { bg: '#3f3f46', fg: '#e4e4e7', accent: '#a1a1aa', motif: 'stack' },
  },
  {
    videoId: 'ysf_en_vip_10',
    kind: 'video',
    scenarioLabel: 'VIP 频道示例',
    title: 'Inside Apple M4 GPU Architecture: Real Benchmarks & Thermal Limits',
    channelName: 'Silicon DeepDive',
    channelId: 'UC_SILICON_10',
    description:
      'We measure sustained shader throughput, memory bandwidth, and power efficiency across desktop workloads.',
    viewText: '1.2M views',
    ageText: '3 days ago',
    durationText: '22:45',
    percentWatched: 0,
    thumb: { bg: '#1e1b4b', fg: '#eef2ff', accent: '#818cf8', motif: 'chip' },
  },
  {
    videoId: 'ysf_ko_11',
    kind: 'video',
    scenarioLabel: '韩语视频',
    title: '서울 성수동 작업실 투어｜개발자의 하루 루틴과 장비 추천',
    channelName: '민수의 워크스페이스',
    channelId: 'UC_MINSU_11',
    description: '성수동 작은 오피스에서 사용하는 키보드와 모니터 세팅을 정리해 봤습니다.',
    viewText: '4.8만회',
    ageText: '8일 전',
    durationText: '10:34',
    percentWatched: 0,
    thumb: { bg: '#134e4a', fg: '#f0fdfa', accent: '#5eead4', motif: 'wave' },
  },
  {
    videoId: 'ysf_ru_12',
    kind: 'video',
    scenarioLabel: '俄语视频',
    title: 'Обзор механических клавиатур 2027: сравнение свитчей и звука',
    channelName: 'ТехноРазбор',
    channelId: 'UC_TECHRU_12',
    description:
      'Подробный тест линейных и тактильных переключателей с записью звука в студии.',
    viewText: '36 тыс. просмотров',
    ageText: '5 дней назад',
    durationText: '15:10',
    percentWatched: 0,
    thumb: { bg: '#312e81', fg: '#eef2ff', accent: '#a5b4fc', motif: 'keys' },
  },
];

export const INITIAL_VIP_CHANNELS = ['Silicon DeepDive'];

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export function createThumbnailSvg(sample) {
  const { bg, fg, accent, motif } = sample.thumb || {
    bg: '#27272a',
    fg: '#f4f4f5',
    accent: '#fde047',
    motif: 'chart',
  };

  const svg = svgEl('svg', {
    viewBox: '0 0 320 180',
    preserveAspectRatio: 'xMidYMid slice',
    'aria-hidden': 'true',
    class: 'demo-thumb-svg',
  });

  svg.appendChild(svgEl('rect', { width: 320, height: 180, fill: bg }));

  // Subtle decorative glow circle
  svg.appendChild(svgEl('circle', { cx: 268, cy: 36, r: 78, fill: accent, opacity: '0.16' }));
  svg.appendChild(svgEl('circle', { cx: 48, cy: 162, r: 58, fill: fg, opacity: '0.07' }));

  switch (motif) {
    case 'chart': {
      const bars = [44, 72, 60, 96, 118, 134];
      bars.forEach((h, i) => {
        svg.appendChild(
          svgEl('rect', {
            x: 52 + i * 38,
            y: 146 - h,
            width: 24,
            height: h,
            rx: 5,
            fill: i === bars.length - 1 ? accent : fg,
            opacity: i === bars.length - 1 ? '0.92' : '0.28',
          })
        );
      });
      svg.appendChild(
        svgEl('path', {
          d: 'M48 110 L96 86 L138 94 L182 54 L230 42 L268 28',
          fill: 'none',
          stroke: accent,
          'stroke-width': 3.5,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        })
      );
      break;
    }
    case 'ring': {
      svg.appendChild(svgEl('circle', { cx: 160, cy: 90, r: 44, fill: 'none', stroke: accent, 'stroke-width': 6, opacity: '0.88' }));
      svg.appendChild(svgEl('circle', { cx: 160, cy: 90, r: 24, fill: fg, opacity: '0.18' }));
      svg.appendChild(svgEl('rect', { x: 144, y: 128, width: 32, height: 6, rx: 3, fill: fg, opacity: '0.45' }));
      break;
    }
    case 'grid': {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          svg.appendChild(
            svgEl('rect', {
              x: 68 + c * 48,
              y: 40 + r * 36,
              width: 36,
              height: 24,
              rx: 6,
              fill: (r + c) % 3 === 0 ? accent : fg,
              opacity: (r + c) % 3 === 0 ? '0.82' : '0.18',
            })
          );
        }
      }
      break;
    }
    case 'lantern': {
      svg.appendChild(svgEl('line', { x1: 160, y1: 18, x2: 160, y2: 46, stroke: fg, 'stroke-width': 3, opacity: '0.5' }));
      svg.appendChild(svgEl('rect', { x: 122, y: 46, width: 76, height: 88, rx: 28, fill: accent, opacity: '0.88' }));
      svg.appendChild(svgEl('line', { x1: 126, y1: 72, x2: 194, y2: 72, stroke: bg, 'stroke-width': 2.5, opacity: '0.35' }));
      svg.appendChild(svgEl('line', { x1: 126, y1: 108, x2: 194, y2: 108, stroke: bg, 'stroke-width': 2.5, opacity: '0.35' }));
      break;
    }
    case 'desk': {
      svg.appendChild(svgEl('rect', { x: 96, y: 38, width: 128, height: 74, rx: 8, fill: 'none', stroke: fg, 'stroke-width': 4, opacity: '0.82' }));
      svg.appendChild(svgEl('rect', { x: 112, y: 52, width: 58, height: 10, rx: 5, fill: accent, opacity: '0.88' }));
      svg.appendChild(svgEl('rect', { x: 112, y: 70, width: 96, height: 8, rx: 4, fill: fg, opacity: '0.28' }));
      svg.appendChild(svgEl('rect', { x: 60, y: 130, width: 200, height: 8, rx: 4, fill: fg, opacity: '0.42' }));
      svg.appendChild(svgEl('rect', { x: 148, y: 112, width: 24, height: 18, rx: 2, fill: fg, opacity: '0.5' }));
      break;
    }
    case 'vertical': {
      svg.appendChild(svgEl('rect', { x: 118, y: 20, width: 84, height: 140, rx: 14, fill: fg, opacity: '0.14', stroke: accent, 'stroke-width': 3 }));
      svg.appendChild(svgEl('path', { d: 'M148 70 L182 90 L148 110 Z', fill: accent }));
      break;
    }
    case 'ad': {
      svg.appendChild(svgEl('rect', { x: 74, y: 44, width: 172, height: 92, rx: 14, fill: fg, opacity: '0.14', stroke: accent, 'stroke-width': 2.5, 'stroke-dasharray': '7 5' }));
      svg.appendChild(svgEl('rect', { x: 96, y: 66, width: 72, height: 22, rx: 11, fill: accent }));
      const tag = svgEl('text', {
        x: 132,
        y: 82,
        'text-anchor': 'middle',
        'font-family': 'sans-serif',
        'font-size': 12,
        'font-weight': 700,
        fill: bg,
      });
      tag.textContent = 'AD';
      svg.appendChild(tag);
      svg.appendChild(svgEl('rect', { x: 96, y: 100, width: 122, height: 10, rx: 5, fill: fg, opacity: '0.5' }));
      break;
    }
    case 'horizon': {
      svg.appendChild(svgEl('path', { d: 'M0 128 Q90 88 180 116 T320 96 L320 180 L0 180 Z', fill: accent, opacity: '0.32' }));
      svg.appendChild(svgEl('circle', { cx: 222, cy: 64, r: 22, fill: fg, opacity: '0.88' }));
      svg.appendChild(svgEl('rect', { x: 46, y: 106, width: 22, height: 48, rx: 2, fill: fg, opacity: '0.35' }));
      svg.appendChild(svgEl('rect', { x: 76, y: 86, width: 26, height: 68, rx: 2, fill: fg, opacity: '0.5' }));
      svg.appendChild(svgEl('rect', { x: 110, y: 98, width: 20, height: 56, rx: 2, fill: fg, opacity: '0.3' }));
      break;
    }
    case 'stack': {
      for (let i = 0; i < 3; i++) {
        svg.appendChild(
          svgEl('rect', {
            x: 82,
            y: 44 + i * 32,
            width: 156,
            height: 22,
            rx: 6,
            fill: fg,
            opacity: String(0.18 + i * 0.14),
          })
        );
        svg.appendChild(svgEl('circle', { cx: 100, cy: 55 + i * 32, r: 4, fill: i === 2 ? accent : fg, opacity: '0.8' }));
      }
      break;
    }
    case 'chip': {
      svg.appendChild(svgEl('rect', { x: 108, y: 38, width: 104, height: 104, rx: 16, fill: fg, opacity: '0.12', stroke: accent, 'stroke-width': 3 }));
      svg.appendChild(svgEl('rect', { x: 128, y: 58, width: 64, height: 64, rx: 10, fill: accent, opacity: '0.85' }));
      for (let i = 0; i < 4; i++) {
        const offset = 60 + i * 20;
        svg.appendChild(svgEl('line', { x1: 88, y1: offset, x2: 108, y2: offset, stroke: fg, 'stroke-width': 3, opacity: '0.5' }));
        svg.appendChild(svgEl('line', { x1: 212, y1: offset, x2: 232, y2: offset, stroke: fg, 'stroke-width': 3, opacity: '0.5' }));
      }
      break;
    }
    case 'wave': {
      svg.appendChild(
        svgEl('path', {
          d: 'M24 106 Q72 48 120 96 T216 86 T296 74',
          fill: 'none',
          stroke: accent,
          'stroke-width': 6,
          'stroke-linecap': 'round',
        })
      );
      svg.appendChild(
        svgEl('path', {
          d: 'M24 130 Q72 72 120 120 T216 110 T296 98',
          fill: 'none',
          stroke: fg,
          'stroke-width': 4,
          'stroke-linecap': 'round',
          opacity: '0.35',
        })
      );
      break;
    }
    case 'keys': {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6; c++) {
          svg.appendChild(
            svgEl('rect', {
              x: 56 + c * 36 + (r % 2) * 8,
              y: 48 + r * 30,
              width: 28,
              height: 22,
              rx: 5,
              fill: r === 1 && c === 3 ? accent : fg,
              opacity: r === 1 && c === 3 ? '0.92' : '0.26',
            })
          );
        }
      }
      break;
    }
    default:
      break;
  }

  return svg;
}
