/* ==========================================================================
   花粉レーダー (Pollen Radar Japan) — Regional, Botanical & Medication Data
   ========================================================================== */

window.POLLEN_DATA = (function () {
  "use strict";

  // --------------------------------------------------------------------------
  // 1. 5-Level Severity Scale
  // --------------------------------------------------------------------------
  const RISK_LEVELS = [
    {
      level: 0,
      id: "none",
      label: "ほぼなし",
      shortLabel: "極少",
      en: "Minimal",
      rangeLabel: "0〜4 個/cm²目安",
      color: "#2E8B67",
      bg: "rgba(46, 139, 103, 0.12)",
      summary: "飛散は極めて少なく、通常の外出や換気がしやすい状態です。",
      laundry: "外干しOK（通常の洗濯で問題ありません）",
      ventilation: "通常通り換気OK",
      mask: "敏感な方のみ念のため携帯",
      outing: "快適な外出日和です。オフシーズンなら来春の初期療法や舌下免疫療法の相談にも適した時期です。"
    },
    {
      level: 1,
      id: "low",
      label: "少ない",
      shortLabel: "少ない",
      en: "Low",
      rangeLabel: "5〜15 個/cm²目安",
      color: "#5E9E3C",
      bg: "rgba(94, 158, 60, 0.13)",
      summary: "わずかに飛散が見られます。敏感な方は軽いムズムズを感じ始める頃です。",
      laundry: "外干しOK（取り込み時に軽く払うと安心）",
      ventilation: "朝夕の静穏時に短時間の換気がおすすめ",
      mask: "花粉症の方は不織布マスクを用意",
      outing: "軽症の方も早めの初期療法（内服薬の開始）を検討するとピーク時の症状を抑えやすくなります。"
    },
    {
      level: 2,
      id: "moderate",
      label: "やや多い",
      shortLabel: "やや多い",
      en: "Moderate",
      rangeLabel: "16〜35 個/cm²目安",
      color: "#C88918",
      bg: "rgba(200, 137, 24, 0.14)",
      summary: "多くの花粉症の方に症状が出やすい飛散量です。昼前後と夕方に注意が必要です。",
      laundry: "外干しは午前中まで、または部屋干し推奨",
      ventilation: "窓は10cm程度・レースカーテン越しに短時間",
      mask: "不織布マスク＋メガネの併用を推奨",
      outing: "ツルツルした素材の上着を選び、帰宅時は玄関前で髪や衣類の花粉をしっかり払いましょう。"
    },
    {
      level: 3,
      id: "high",
      label: "多い",
      shortLabel: "多い",
      en: "High",
      rangeLabel: "36〜70 個/cm²目安",
      color: "#D96226",
      bg: "rgba(217, 98, 38, 0.14)",
      summary: "飛散が多く、くしゃみ・鼻水・目のかゆみが強く出やすいコンディションです。",
      laundry: "部屋干し・浴室乾燥を強く推奨",
      ventilation: "最小限にとどめ、空気清浄機を強運転",
      mask: "隙間なくフィットするマスク＋花粉対策メガネ必須",
      outing: "昼（11〜14時）と夕方（17〜19時）の長時間外出を避け、内服薬＋点鼻/点眼薬の併用を検討してください。"
    },
    {
      level: 4,
      id: "very-high",
      label: "非常に多い",
      shortLabel: "非常に多い",
      en: "Very High",
      rangeLabel: "71+ 個/cm²目安",
      color: "#B8293D",
      bg: "rgba(184, 41, 61, 0.14)",
      summary: "極めて大量に飛散しやすい警戒レベルです。普段軽症の方も発症・悪化に要注意です。",
      laundry: "外干し厳禁（完全部屋干し・乾燥機を使用）",
      ventilation: "極力控え、帰宅後すぐ洗顔・うがい・入浴",
      mask: "高密着マスク＋フード付き防花粉メガネ＋帽子",
      outing: "不要不急の屋外活動を控え、つらい症状が続く場合は耳鼻咽喉科・眼科への受診をおすすめします。"
    }
  ];

  // --------------------------------------------------------------------------
  // 2. Japan Regions & 47 Prefectures
  // --------------------------------------------------------------------------
  const REGIONS = {
    hokkaido: { id: "hokkaido", name: "北海道", note: "スギ・ヒノキは極めて少なく、4〜6月のシラカバと初夏のイネ科が中心です。" },
    tohoku: { id: "tohoku", name: "東北", note: "3〜4月のスギが主力。北部ではシラカバも混在し、初夏はイネ科に注意が必要です。" },
    kanto: { id: "kanto", name: "関東", note: "2月中旬〜4月のスギ・ヒノキが大量飛散。冬場のハンノキや秋のブタクサ・ヨモギにも注意。" },
    koshinetsu: { id: "koshinetsu", name: "甲信越・北陸", note: "山間部のスギ林が多く、3〜5月にスギ・ヒノキが集中。長野等ではシラカバも飛散します。" },
    tokai: { id: "tokai", name: "東海", note: "温暖な気候により2月上旬からスギが本格化。ヒノキ林も多く5月まで長引く傾向があります。" },
    kansai: { id: "kansai", name: "関西", note: "スギとヒノキの両方が多く、特に3月下旬〜4月のヒノキ比率が高い地域です。" },
    chugoku_shikoku: { id: "chugoku_shikoku", name: "中国・四国", note: "2月上旬からスギ、3〜5月にヒノキが飛散。黄砂と重なる春先は症状悪化に注意。" },
    kyushu: { id: "kyushu", name: "九州", note: "全国で最も早く2月初旬からスギ飛散が開始。ヒノキや黄砂・PM2.5の影響も受けやすい地域です。" },
    okinawa: { id: "okinawa", name: "沖縄", note: "スギ・ヒノキは自生がほぼなく飛散は極少。通年のイネ科・サトウキビ周辺雑草・ヨモギ等が中心です。" },
    overseas: { id: "overseas", name: "海外エリア", note: "欧州圏ではOpen-Meteo CAMS実測花粉データを、その他地域では気象条件からの飛散リスク目安を表示します。" }
  };

  const PREFECTURES = [
    { code: "01", name: "北海道", city: "札幌市", lat: 43.0621, lon: 141.3544, region: "hokkaido", forestFactor: 0.92 },
    { code: "02", name: "青森県", city: "青森市", lat: 40.8244, lon: 140.74, region: "tohoku", forestFactor: 0.95 },
    { code: "03", name: "岩手県", city: "盛岡市", lat: 39.7036, lon: 141.1527, region: "tohoku", forestFactor: 1.02 },
    { code: "04", name: "宮城県", city: "仙台市", lat: 38.2682, lon: 140.8694, region: "tohoku", forestFactor: 1.05 },
    { code: "05", name: "秋田県", city: "秋田市", lat: 39.7186, lon: 140.1024, region: "tohoku", forestFactor: 1.08 },
    { code: "06", name: "山形県", city: "山形市", lat: 38.2404, lon: 140.3633, region: "tohoku", forestFactor: 1.06 },
    { code: "07", name: "福島県", city: "福島市", lat: 37.75, lon: 140.4678, region: "tohoku", forestFactor: 1.1 },
    { code: "08", name: "茨城県", city: "水戸市", lat: 36.3418, lon: 140.4468, region: "kanto", forestFactor: 1.06 },
    { code: "09", name: "栃木県", city: "宇都宮市", lat: 36.5658, lon: 139.8836, region: "kanto", forestFactor: 1.14 },
    { code: "10", name: "群馬県", city: "前橋市", lat: 36.3911, lon: 139.0608, region: "kanto", forestFactor: 1.14 },
    { code: "11", name: "埼玉県", city: "さいたま市", lat: 35.8617, lon: 139.6455, region: "kanto", forestFactor: 1.1 },
    { code: "12", name: "千葉県", city: "千葉市", lat: 35.6074, lon: 140.1065, region: "kanto", forestFactor: 1.04 },
    { code: "13", name: "東京都", city: "千代田区", lat: 35.6812, lon: 139.7671, region: "kanto", forestFactor: 1.12 },
    { code: "14", name: "神奈川県", city: "横浜市", lat: 35.4437, lon: 139.638, region: "kanto", forestFactor: 1.09 },
    { code: "15", name: "新潟県", city: "新潟市", lat: 37.9026, lon: 139.0232, region: "koshinetsu", forestFactor: 1.02 },
    { code: "16", name: "富山県", city: "富山市", lat: 36.6953, lon: 137.2113, region: "koshinetsu", forestFactor: 1.05 },
    { code: "17", name: "石川県", city: "金沢市", lat: 36.5947, lon: 136.6256, region: "koshinetsu", forestFactor: 1.04 },
    { code: "18", name: "福井県", city: "福井市", lat: 36.0652, lon: 136.2216, region: "koshinetsu", forestFactor: 1.06 },
    { code: "19", name: "山梨県", city: "甲府市", lat: 35.6642, lon: 138.5684, region: "koshinetsu", forestFactor: 1.16 },
    { code: "20", name: "長野県", city: "長野市", lat: 36.6513, lon: 138.181, region: "koshinetsu", forestFactor: 1.12 },
    { code: "21", name: "岐阜県", city: "岐阜市", lat: 35.3912, lon: 136.7223, region: "tokai", forestFactor: 1.15 },
    { code: "22", name: "静岡県", city: "静岡市", lat: 34.9769, lon: 138.3831, region: "tokai", forestFactor: 1.14 },
    { code: "23", name: "愛知県", city: "名古屋市", lat: 35.1815, lon: 136.9066, region: "tokai", forestFactor: 1.11 },
    { code: "24", name: "三重県", city: "津市", lat: 34.7303, lon: 136.5086, region: "tokai", forestFactor: 1.12 },
    { code: "25", name: "滋賀県", city: "大津市", lat: 35.0045, lon: 135.8686, region: "kansai", forestFactor: 1.08 },
    { code: "26", name: "京都府", city: "京都市", lat: 35.0116, lon: 135.7681, region: "kansai", forestFactor: 1.12 },
    { code: "27", name: "大阪府", city: "大阪市", lat: 34.6937, lon: 135.5023, region: "kansai", forestFactor: 1.08 },
    { code: "28", name: "兵庫県", city: "神戸市", lat: 34.6901, lon: 135.1955, region: "kansai", forestFactor: 1.06 },
    { code: "29", name: "奈良県", city: "奈良市", lat: 34.6851, lon: 135.8048, region: "kansai", forestFactor: 1.14 },
    { code: "30", name: "和歌山県", city: "和歌山市", lat: 34.226, lon: 135.1675, region: "kansai", forestFactor: 1.12 },
    { code: "31", name: "鳥取県", city: "鳥取市", lat: 35.5039, lon: 134.2383, region: "chugoku_shikoku", forestFactor: 1.05 },
    { code: "32", name: "島根県", city: "松江市", lat: 35.4723, lon: 133.0505, region: "chugoku_shikoku", forestFactor: 1.04 },
    { code: "33", name: "岡山県", city: "岡山市", lat: 34.6618, lon: 133.9344, region: "chugoku_shikoku", forestFactor: 1.08 },
    { code: "34", name: "広島県", city: "広島市", lat: 34.3853, lon: 132.4553, region: "chugoku_shikoku", forestFactor: 1.1 },
    { code: "35", name: "山口県", city: "山口市", lat: 34.1859, lon: 131.4706, region: "chugoku_shikoku", forestFactor: 1.08 },
    { code: "36", name: "徳島県", city: "徳島市", lat: 34.0658, lon: 134.5593, region: "chugoku_shikoku", forestFactor: 1.08 },
    { code: "37", name: "香川県", city: "高松市", lat: 34.3401, lon: 134.0434, region: "chugoku_shikoku", forestFactor: 1.04 },
    { code: "38", name: "愛媛県", city: "松山市", lat: 33.8416, lon: 132.7657, region: "chugoku_shikoku", forestFactor: 1.08 },
    { code: "39", name: "高知県", city: "高知市", lat: 33.5597, lon: 133.5311, region: "chugoku_shikoku", forestFactor: 1.12 },
    { code: "40", name: "福岡県", city: "福岡市", lat: 33.5902, lon: 130.4017, region: "kyushu", forestFactor: 1.08 },
    { code: "41", name: "佐賀県", city: "佐賀市", lat: 33.2494, lon: 130.2988, region: "kyushu", forestFactor: 1.06 },
    { code: "42", name: "長崎県", city: "長崎市", lat: 32.7503, lon: 129.8777, region: "kyushu", forestFactor: 1.03 },
    { code: "43", name: "熊本県", city: "熊本市", lat: 32.8031, lon: 130.7079, region: "kyushu", forestFactor: 1.12 },
    { code: "44", name: "大分県", city: "大分市", lat: 33.2382, lon: 131.6126, region: "kyushu", forestFactor: 1.1 },
    { code: "45", name: "宮崎県", city: "宮崎市", lat: 31.9111, lon: 131.4239, region: "kyushu", forestFactor: 1.12 },
    { code: "46", name: "鹿児島県", city: "鹿児島市", lat: 31.5602, lon: 130.5581, region: "kyushu", forestFactor: 1.06 },
    { code: "47", name: "沖縄県", city: "那覇市", lat: 26.2124, lon: 127.6809, region: "okinawa", forestFactor: 0.55 }
  ];

  // --------------------------------------------------------------------------
  // 3. 10 Major Allergy-Causing Pollen Species in Japan
  // Monthly arrays: index 0 = Jan .. 11 = Dec, intensity 0..100
  // --------------------------------------------------------------------------
  const POLLEN_SPECIES = [
    {
      id: "sugi",
      name: "スギ（杉）",
      en: "Japanese Cedar",
      latin: "Cryptomeria japonica",
      family: "ヒノキ科（旧スギ科）",
      seasonTag: "spring",
      seasonLabel: "春（2月〜4月）",
      color: "#C96A2B",
      sizeUm: "約 30〜40 μm",
      flightRange: "数十〜100 km以上（強風時は遠距離飛来）",
      prevalence: "日本最大の原因花粉（患者の約7割が感作）",
      symptoms: "強いくしゃみ発作・水様性鼻水・鼻づまり・目のかゆみ・だるさ",
      habitat: "全国の山林（特に本州・四国・九州の人工林）。北海道道北〜道東・沖縄にはほぼ自生なし。",
      oasFoods: ["トマト（まれに交差反応）"],
      tip: "飛散開始1〜2週間前からの初期療法が最も有効。雨上がりの晴天＋南風の日は飛散量が急増します。根本治療として「舌下免疫療法（シダキュア）」も保険適用で受けられます。",
      svg: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 8L20 26h7L17 42h9l-4 10h20l-4-10h9L37 26h7L32 8z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M32 14v42" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="15" cy="18" r="2.2" fill="#D4941A"/><circle cx="49" cy="22" r="2.6" fill="#D4941A"/><circle cx="51" cy="36" r="1.8" fill="#D4941A"/></svg>`,
      regionalMonthly: {
        hokkaido:        [0, 0, 4, 8, 5, 0, 0, 0, 0, 0, 0, 0],
        tohoku:          [0, 12, 72, 92, 26, 0, 0, 0, 0, 2, 3, 0],
        kanto:           [8, 58, 100, 62, 10, 0, 0, 0, 0, 4, 5, 2],
        koshinetsu:      [3, 30, 88, 86, 18, 0, 0, 0, 0, 3, 4, 1],
        tokai:           [12, 68, 100, 56, 8, 0, 0, 0, 0, 4, 5, 2],
        kansai:          [8, 56, 98, 58, 8, 0, 0, 0, 0, 4, 5, 2],
        chugoku_shikoku: [10, 64, 96, 52, 6, 0, 0, 0, 0, 4, 5, 2],
        kyushu:          [16, 76, 96, 40, 4, 0, 0, 0, 0, 4, 5, 3],
        okinawa:         [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        overseas:        [4, 15, 35, 25, 8, 0, 0, 0, 0, 0, 0, 0]
      }
    },
    {
      id: "hinoki",
      name: "ヒノキ（檜）",
      en: "Japanese Cypress",
      latin: "Chamaecyparis obtusa",
      family: "ヒノキ科",
      seasonTag: "spring",
      seasonLabel: "春後半（3月〜5月）",
      color: "#A85E1E",
      sizeUm: "約 30〜35 μm",
      flightRange: "数十 km（スギと同様に広域飛散）",
      prevalence: "スギに次ぐ2大春花粉（スギ花粉症の約7割が重複反応）",
      symptoms: "スギと極めて似た症状に加え、のどのイガイガ・咳が長引きやすい",
      habitat: "関東以西（特に東海・関西・中国・九州）の山林に多く分布。",
      oasFoods: ["トマト（スギと共通抗原性あり）"],
      tip: "スギが落ち着いた4月に入っても症状が続く主因がヒノキです。スギと共通の抗原構造を持つため、薬はGW明け頃まで自己判断で中断しないのがコツです。",
      svg: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 54V14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M32 22c-6-6-13-4-15 2 6 3 11 2 15-2zm0 0c6-6 13-4 15 2-6 3-11 2-15-2z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M32 35c-7-6-15-3-17 3 7 3 13 2 17-3zm0 0c7-6 15-3 17 3-7 3-13 2-17-3z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="11" r="3" fill="#D4941A"/></svg>`,
      regionalMonthly: {
        hokkaido:        [0, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 0],
        tohoku:          [0, 0, 14, 46, 28, 4, 0, 0, 0, 0, 0, 0],
        kanto:           [0, 4, 46, 92, 34, 4, 0, 0, 0, 0, 0, 0],
        koshinetsu:      [0, 0, 28, 82, 42, 6, 0, 0, 0, 0, 0, 0],
        tokai:           [0, 6, 56, 98, 36, 4, 0, 0, 0, 0, 0, 0],
        kansai:          [0, 6, 62, 100, 38, 4, 0, 0, 0, 0, 0, 0],
        chugoku_shikoku: [0, 8, 64, 96, 32, 4, 0, 0, 0, 0, 0, 0],
        kyushu:          [0, 10, 68, 90, 26, 2, 0, 0, 0, 0, 0, 0],
        okinawa:         [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        overseas:        [0, 5, 22, 30, 12, 0, 0, 0, 0, 0, 0, 0]
      }
    },
    {
      id: "shirakaba",
      name: "シラカバ（白樺）",
      en: "Japanese White Birch",
      latin: "Betula platyphylla",
      family: "カバノキ科",
      seasonTag: "spring",
      seasonLabel: "春〜初夏（4月〜6月）",
      color: "#4F8A6E",
      sizeUm: "約 20〜25 μm",
      flightRange: "数 km〜十数 km",
      prevalence: "北海道の代表的な花粉症原因（東北・信州高原でも重要）",
      symptoms: "くしゃみ・鼻水・目のかゆみに加え、果物による口のかゆみ（OAS）合併率が高い",
      habitat: "北海道全域、東北・長野などの冷涼地や高原・公園の街路樹。",
      oasFoods: ["リンゴ", "モモ", "サクランボ", "ナシ", "キウイ", "イチゴ", "豆乳・大豆"],
      tip: "バラ科の果物を生で食べた時に口や喉がイガイガする場合は口腔アレルギー症候群（OAS）の可能性があります。加熱加工品なら食べられるケースが多いですが、症状が強い時は医師へ相談を。",
      svg: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 10C20 18 16 32 22 44c4 6 10 8 10 8s6-2 10-8c6-12 2-26-10-34z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M32 14v42M32 26l-8-4M32 34l9-5M32 42l-7-3" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
      regionalMonthly: {
        hokkaido:        [0, 0, 4, 52, 98, 42, 4, 0, 0, 0, 0, 0],
        tohoku:          [0, 0, 6, 38, 62, 18, 0, 0, 0, 0, 0, 0],
        kanto:           [0, 0, 4, 14, 18, 4, 0, 0, 0, 0, 0, 0],
        koshinetsu:      [0, 0, 4, 34, 56, 16, 0, 0, 0, 0, 0, 0],
        tokai:           [0, 0, 2, 10, 12, 2, 0, 0, 0, 0, 0, 0],
        kansai:          [0, 0, 2, 8, 10, 2, 0, 0, 0, 0, 0, 0],
        chugoku_shikoku: [0, 0, 2, 8, 8, 0, 0, 0, 0, 0, 0, 0],
        kyushu:          [0, 0, 0, 4, 4, 0, 0, 0, 0, 0, 0, 0],
        okinawa:         [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        overseas:        [0, 0, 18, 72, 60, 15, 0, 0, 0, 0, 0, 0]
      }
    },
    {
      id: "hannoki",
      name: "ハンノキ（榛の木）",
      en: "Japanese Alder",
      latin: "Alnus japonica",
      family: "カバノキ科",
      seasonTag: "spring",
      seasonLabel: "冬〜春（1月〜4月）",
      color: "#607D4B",
      sizeUm: "約 22〜27 μm",
      flightRange: "数 km（湿地・河川敷周辺で高濃度）",
      prevalence: "本州でのカバノキ科アレルギーの主犯・スギより早期に発症",
      symptoms: "1月頃から始まる早めの鼻炎症状・目のかゆみ・OAS合併",
      habitat: "全国の湿地、河川敷、公園の池の周辺、低山帯に広く分布。",
      oasFoods: ["リンゴ", "モモ", "ナシ", "ビワ", "サクランボ", "豆乳"],
      tip: "「1月なのにスギ花粉っぽい症状が出る」「春にリンゴや豆乳で口が痒くなる」方はハンノキ感作が隠れていることがあります。血液検査（特異的IgE）で判別できます。",
      svg: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M16 14c10 0 22 4 32 10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M24 16v18c0 5 4 9 4 14M38 20v16c0 5 3 8 3 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="26" cy="35" rx="4.5" ry="9" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8"/><ellipse cx="40" cy="37" rx="4" ry="8" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8"/></svg>`,
      regionalMonthly: {
        hokkaido:        [0, 4, 24, 52, 34, 6, 0, 0, 0, 0, 0, 0],
        tohoku:          [4, 18, 48, 46, 14, 0, 0, 0, 0, 0, 0, 0],
        kanto:           [20, 48, 56, 32, 6, 0, 0, 0, 0, 0, 2, 3],
        koshinetsu:      [8, 28, 52, 42, 10, 0, 0, 0, 0, 0, 0, 2],
        tokai:           [22, 52, 54, 26, 4, 0, 0, 0, 0, 0, 2, 3],
        kansai:          [20, 48, 52, 26, 4, 0, 0, 0, 0, 0, 2, 3],
        chugoku_shikoku: [20, 48, 48, 22, 4, 0, 0, 0, 0, 0, 2, 3],
        kyushu:          [24, 52, 44, 18, 2, 0, 0, 0, 0, 0, 2, 4],
        okinawa:         [2, 4, 4, 2, 0, 0, 0, 0, 0, 0, 0, 0],
        overseas:        [10, 38, 56, 24, 4, 0, 0, 0, 0, 0, 0, 0]
      }
    },
    {
      id: "kamogaya",
      name: "カモガヤ（イネ科）",
      en: "Orchard Grass",
      latin: "Dactylis glomerata",
      family: "イネ科",
      seasonTag: "summer",
      seasonLabel: "初夏〜夏（5月〜8月）",
      color: "#5D9238",
      sizeUm: "約 30〜40 μm",
      flightRange: "数十〜数百 m（背が低く局地的）",
      prevalence: "初夏の花粉症の代表格（GW明け〜梅雨前に急増）",
      symptoms: "強い鼻水・くしゃみに加え、皮膚のかゆみや強い眼症状が出やすい",
      habitat: "河川敷、公園の芝生脇、土手、道路沿いの空き地など身近な生活圏に群生。",
      oasFoods: ["メロン", "スイカ", "トマト", "オレンジ", "キウイ"],
      tip: "飛散距離が数十〜数百mと短いため、河川敷や草むらの散歩・ランニングを避けるだけでも曝露量を大幅に減らせます。",
      svg: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 54V14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M32 22L20 14M32 28L45 19M32 34L18 28M32 40L46 34" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><ellipse cx="19" cy="14" rx="4" ry="2.2" transform="rotate(-25 19 14)" fill="currentColor" fill-opacity="0.35"/><ellipse cx="46" cy="19" rx="4" ry="2.2" transform="rotate(25 46 19)" fill="currentColor" fill-opacity="0.35"/><ellipse cx="18" cy="28" rx="4.2" ry="2.2" transform="rotate(-15 18 28)" fill="currentColor" fill-opacity="0.35"/><ellipse cx="46" cy="34" rx="4.2" ry="2.2" transform="rotate(15 46 34)" fill="currentColor" fill-opacity="0.35"/></svg>`,
      regionalMonthly: {
        hokkaido:        [0, 0, 0, 4, 34, 82, 72, 34, 14, 4, 0, 0],
        tohoku:          [0, 0, 0, 8, 56, 86, 62, 32, 18, 6, 0, 0],
        kanto:           [0, 0, 4, 24, 84, 80, 48, 28, 24, 14, 3, 0],
        koshinetsu:      [0, 0, 0, 14, 68, 84, 56, 30, 20, 8, 0, 0],
        tokai:           [0, 0, 4, 28, 86, 78, 46, 28, 24, 14, 3, 0],
        kansai:          [0, 0, 4, 28, 86, 76, 44, 28, 24, 14, 3, 0],
        chugoku_shikoku: [0, 0, 6, 32, 86, 74, 44, 28, 24, 14, 3, 0],
        kyushu:          [0, 0, 8, 36, 84, 70, 42, 30, 26, 16, 4, 1],
        okinawa:         [8, 10, 14, 22, 28, 24, 18, 16, 20, 18, 12, 8],
        overseas:        [0, 0, 4, 20, 68, 85, 62, 32, 14, 4, 0, 0]
      }
    },
    {
      id: "ooawagaeri",
      name: "オオアワガエリ（チモシー）",
      en: "Timothy Grass",
      latin: "Phleum pratense",
      family: "イネ科",
      seasonTag: "summer",
      seasonLabel: "初夏〜夏（5月〜8月）",
      color: "#739E3B",
      sizeUm: "約 30〜40 μm",
      flightRange: "数十〜数百 m",
      prevalence: "北海道〜東北で特に多いイネ科花粉（カモガヤと強い交差性）",
      symptoms: "くしゃみ・鼻水・目のかゆみ（牧草・うさぎ用牧草で通年発症することも）",
      habitat: "牧草地、河川敷、道端、公園周辺。ペット用乾草（チモシー）にも注意。",
      oasFoods: ["メロン", "スイカ", "トマト", "小麦（まれ）"],
      tip: "カモガヤと共通の抗原を持つため、イネ科花粉症の方は草刈り直後の土手や公園の風下に近づかないことが最大の予防になります。",
      svg: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 54V36" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><rect x="27" y="10" width="10" height="27" rx="5" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2"/><path d="M27 16h10M27 22h10M27 28h10M32 45c-6-4-11-3-14 0M32 48c6-4 11-3 14 0" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
      regionalMonthly: {
        hokkaido:        [0, 0, 0, 2, 26, 86, 78, 36, 12, 2, 0, 0],
        tohoku:          [0, 0, 0, 6, 46, 78, 60, 28, 12, 4, 0, 0],
        kanto:           [0, 0, 0, 14, 62, 68, 40, 20, 14, 6, 0, 0],
        koshinetsu:      [0, 0, 0, 10, 56, 74, 52, 24, 14, 4, 0, 0],
        tokai:           [0, 0, 0, 14, 60, 64, 36, 18, 12, 6, 0, 0],
        kansai:          [0, 0, 0, 14, 58, 62, 34, 18, 12, 6, 0, 0],
        chugoku_shikoku: [0, 0, 0, 14, 56, 58, 32, 18, 12, 6, 0, 0],
        kyushu:          [0, 0, 2, 16, 54, 54, 30, 18, 14, 6, 0, 0],
        okinawa:         [4, 6, 12, 18, 22, 20, 14, 12, 14, 12, 8, 4],
        overseas:        [0, 0, 0, 14, 58, 82, 58, 26, 10, 2, 0, 0]
      }
    },
    {
      id: "butakusa",
      name: "ブタクサ（キク科）",
      en: "Ragweed",
      latin: "Ambrosia artemisiifolia",
      family: "キク科",
      seasonTag: "autumn",
      seasonLabel: "秋（8月〜10月）",
      color: "#B68623",
      sizeUm: "約 18〜22 μm（スギの約半分！）",
      flightRange: "数十〜数百 m（背の低い草本）",
      prevalence: "秋花粉症の筆頭原因（粒子が小さく気管支刺激に注意）",
      symptoms: "鼻水・くしゃみ・目のかゆみに加え、粒子が細かいため咳・喘息様症状が出やすい",
      habitat: "全国の河川敷、空き地、畑の縁、道路脇など日当たりの良い荒れ地。",
      oasFoods: ["メロン", "スイカ", "バナナ", "キュウリ", "ズッキーニ"],
      tip: "花粉粒子がスギの約半分と小さく気道深部に入り込みやすいため、秋の長引く咳は「秋風邪」と誤認されがちです。河川敷の雑草帯を避け、高密度マスクを活用しましょう。",
      svg: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 54V14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="32" cy="14" r="3" fill="currentColor"/><circle cx="28" cy="21" r="2.6" fill="currentColor" fill-opacity="0.75"/><circle cx="36" cy="21" r="2.6" fill="currentColor" fill-opacity="0.75"/><circle cx="27" cy="29" r="2.8" fill="currentColor" fill-opacity="0.6"/><circle cx="37" cy="29" r="2.8" fill="currentColor" fill-opacity="0.6"/><path d="M32 39l-12-5m12 9l12-5m-12 7l-10 3m10 0l10 3" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
      regionalMonthly: {
        hokkaido:        [0, 0, 0, 0, 0, 0, 4, 34, 52, 14, 0, 0],
        tohoku:          [0, 0, 0, 0, 0, 0, 4, 42, 74, 26, 0, 0],
        kanto:           [0, 0, 0, 0, 0, 0, 4, 48, 84, 40, 3, 0],
        koshinetsu:      [0, 0, 0, 0, 0, 0, 4, 44, 78, 30, 1, 0],
        tokai:           [0, 0, 0, 0, 0, 0, 4, 46, 82, 42, 4, 0],
        kansai:          [0, 0, 0, 0, 0, 0, 4, 44, 80, 42, 4, 0],
        chugoku_shikoku: [0, 0, 0, 0, 0, 0, 4, 42, 78, 42, 4, 0],
        kyushu:          [0, 0, 0, 0, 0, 0, 4, 40, 74, 44, 6, 0],
        okinawa:         [2, 2, 4, 4, 6, 6, 8, 16, 24, 22, 10, 4],
        overseas:        [0, 0, 0, 0, 0, 0, 6, 48, 76, 26, 2, 0]
      }
    },
    {
      id: "yomogi",
      name: "ヨモギ（キク科）",
      en: "Mugwort",
      latin: "Artemisia indica",
      family: "キク科",
      seasonTag: "autumn",
      seasonLabel: "秋（8月〜10月）",
      color: "#4A7C59",
      sizeUm: "約 20〜25 μm",
      flightRange: "数百 m（住宅街の空き地でも身近に飛散）",
      prevalence: "北海道〜沖縄まで全国分布する代表的な秋花粉",
      symptoms: "鼻水・くしゃみ・目のかゆみ・セリ科野菜やスパイスへのOAS交差反応",
      habitat: "全国の土手、公園、住宅地周辺の空き地、線路沿いなど極めて身近に自生。",
      oasFoods: ["セロリ", "ニンジン", "マンゴー", "キウイ", "スパイス類（コリアンダー・クミン等）"],
      tip: "ブタクサと飛散時期が完全に重なり、北海道でも秋花粉の主要因となります。午前中に飛散が増えやすいため、朝の草むら付近の換気・散歩に配慮すると楽になります。",
      svg: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 54V16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M32 16l-10 8 6 2-11 10 9 2-7 8h26l-7-8 9-2-11-10 6-2-10-8z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>`,
      regionalMonthly: {
        hokkaido:        [0, 0, 0, 0, 0, 0, 6, 46, 68, 16, 0, 0],
        tohoku:          [0, 0, 0, 0, 0, 0, 4, 42, 72, 24, 0, 0],
        kanto:           [0, 0, 0, 0, 0, 0, 4, 38, 74, 38, 4, 0],
        koshinetsu:      [0, 0, 0, 0, 0, 0, 4, 42, 74, 28, 2, 0],
        tokai:           [0, 0, 0, 0, 0, 0, 4, 38, 72, 40, 4, 0],
        kansai:          [0, 0, 0, 0, 0, 0, 4, 38, 72, 40, 4, 0],
        chugoku_shikoku: [0, 0, 0, 0, 0, 0, 4, 36, 70, 40, 4, 0],
        kyushu:          [0, 0, 0, 0, 0, 0, 4, 34, 66, 42, 6, 0],
        okinawa:         [2, 2, 4, 4, 6, 6, 8, 16, 26, 24, 12, 4],
        overseas:        [0, 0, 0, 0, 0, 0, 16, 64, 50, 12, 0, 0]
      }
    },
    {
      id: "kanamugura",
      name: "カナムグラ（アサ科）",
      en: "Japanese Hop",
      latin: "Humulus japonicus",
      family: "アサ科",
      seasonTag: "autumn",
      seasonLabel: "秋（8月〜10月）",
      color: "#7C8A38",
      sizeUm: "約 20〜24 μm",
      flightRange: "数百 m〜数 km",
      prevalence: "関東・関西の河川敷周辺で見落とされがちな秋花粉の強豪",
      symptoms: "強いくしゃみ・水様性鼻水・目のかゆみ（ブタクサ陰性でも秋につらい原因に）",
      habitat: "フェンスやガードレールに絡みつくつる植物。河川敷・空き地・駐車場周辺に多い。",
      oasFoods: ["特記すべき高頻度OASは少ない（他秋花粉との重複に注意）"],
      tip: "ブタクサ・ヨモギと同時期に飛散し、都市部のフェンス沿いでも大群落を作ります。10月後半まで症状が続く場合はカナムグラ感作のチェックも有効です。",
      svg: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M20 52c4-14 20-16 24-38" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><path d="M32 32l-13-4 4-8 9 5 9-5 4 8-13 4z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="43" cy="18" r="3" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="1.6"/><circle cx="22" cy="42" r="2.8" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="1.6"/></svg>`,
      regionalMonthly: {
        hokkaido:        [0, 0, 0, 0, 0, 0, 0, 12, 24, 6, 0, 0],
        tohoku:          [0, 0, 0, 0, 0, 0, 0, 22, 54, 22, 0, 0],
        kanto:           [0, 0, 0, 0, 0, 0, 0, 28, 72, 44, 4, 0],
        koshinetsu:      [0, 0, 0, 0, 0, 0, 0, 24, 60, 28, 2, 0],
        tokai:           [0, 0, 0, 0, 0, 0, 0, 26, 68, 44, 5, 0],
        kansai:          [0, 0, 0, 0, 0, 0, 0, 26, 68, 44, 5, 0],
        chugoku_shikoku: [0, 0, 0, 0, 0, 0, 0, 24, 64, 42, 5, 0],
        kyushu:          [0, 0, 0, 0, 0, 0, 0, 22, 60, 44, 6, 0],
        okinawa:         [0, 0, 0, 0, 0, 0, 0, 6, 12, 12, 6, 2],
        overseas:        [0, 0, 0, 0, 0, 0, 0, 8, 18, 8, 0, 0]
      }
    },
    {
      id: "matsu_konara",
      name: "マツ・コナラ（ブナ科等）",
      en: "Pine & Oak",
      latin: "Pinus / Quercus serrata",
      family: "マツ科・ブナ科",
      seasonTag: "spring",
      seasonLabel: "春後半（4月〜5月）",
      color: "#3B6E5C",
      sizeUm: "マツ約 50〜70 μm / コナラ約 25〜30 μm",
      flightRange: "数 km（マツ花粉は車や水たまりに黄色い粉として見える）",
      prevalence: "アレルギー発症率はスギより低めだが、コナラはカバノキ科と交差反応あり",
      symptoms: "目や喉の物理的刺激・カバノキ科感作の方の鼻炎・OAS",
      habitat: "全国の里山・雑木林・海岸の松林・公園。",
      oasFoods: ["（コナラ・ブナ科感作時）リンゴ・モモ等のバラ科果物"],
      tip: "4〜5月に車のボンネットに積もる目立つ黄色い粉の多くはマツ花粉です。粒子が大きくアレルギー性は比較的弱めですが、目に入ると刺激になるため洗眼やメガネが有効です。",
      svg: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 52V28" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M32 30L16 14M32 30L23 11M32 30L32 9M32 30L41 11M32 30L48 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><ellipse cx="26" cy="36" rx="5" ry="3.5" fill="#D4941A" fill-opacity="0.4" stroke="currentColor" stroke-width="1.6"/><ellipse cx="38" cy="36" rx="5" ry="3.5" fill="#D4941A" fill-opacity="0.4" stroke="currentColor" stroke-width="1.6"/></svg>`,
      regionalMonthly: {
        hokkaido:        [0, 0, 0, 10, 42, 32, 4, 0, 0, 0, 0, 0],
        tohoku:          [0, 0, 2, 26, 52, 16, 0, 0, 0, 0, 0, 0],
        kanto:           [0, 0, 6, 44, 46, 8, 0, 0, 0, 0, 0, 0],
        koshinetsu:      [0, 0, 2, 34, 52, 12, 0, 0, 0, 0, 0, 0],
        tokai:           [0, 0, 8, 48, 42, 6, 0, 0, 0, 0, 0, 0],
        kansai:          [0, 0, 8, 48, 42, 6, 0, 0, 0, 0, 0, 0],
        chugoku_shikoku: [0, 0, 10, 48, 40, 6, 0, 0, 0, 0, 0, 0],
        kyushu:          [0, 0, 12, 46, 36, 4, 0, 0, 0, 0, 0, 0],
        okinawa:         [0, 4, 14, 16, 8, 0, 0, 0, 0, 0, 0, 0],
        overseas:        [0, 0, 8, 38, 44, 12, 0, 0, 0, 0, 0, 0]
      }
    }
  ];

  // --------------------------------------------------------------------------
  // 4. Medication Database (Oral, Congestion/Kampo, Nasal Spray, Eye Drops, Clinical)
  // --------------------------------------------------------------------------
  const ANTIHISTAMINES = [
    {
      id: "fexofenadine",
      generic: "フェキソフェナジン塩酸塩",
      rxName: "アレグラ",
      otcName: "アレグラFX / アレルビ 等",
      hasOtc: true,
      efficacy: 2.8,      // 1..5
      nonDrowsy: 4.9,     // 1..5 (higher = less drowsy)
      driving: "記載なし（制限なし）",
      drivingLevel: "safe",
      freq: "1日2回（朝・夕）",
      meal: "食事の影響ほぼなし",
      symptoms: ["sneeze", "runny", "itchy_eyes"],
      summary: "脳への移行が極めて少なく、眠気が出にくい定番薬。自動車運転や受験・デスクワーク中の服用に最も選ばれやすい市販薬の一つです。",
      caution: "効果はマイルドなため、重症の場合は点鼻薬との併用や医療機関での処方変更を検討します。"
    },
    {
      id: "loratadine",
      generic: "ロラタジン",
      rxName: "クラリチン",
      otcName: "クラリチンEX",
      hasOtc: true,
      efficacy: 2.7,
      nonDrowsy: 4.8,
      driving: "記載なし（制限なし）",
      drivingLevel: "safe",
      freq: "1日1回（食後）",
      meal: "食後服用",
      symptoms: ["sneeze", "runny", "itchy_eyes"],
      summary: "1日1回で効果が持続し、眠気が極めて少ない第2世代抗ヒスタミン薬。飲み忘れを防ぎつつ日中のパフォーマンスを保ちたい方に最適です。",
      caution: "肝機能に持病がある方や他の薬を服用中の方は薬剤師に相談してください。"
    },
    {
      id: "bilastine",
      generic: "ビラスチン",
      rxName: "ビラノア",
      otcName: "市販薬なし（処方専用）",
      hasOtc: false,
      efficacy: 4.2,
      nonDrowsy: 4.9,
      driving: "記載なし（制限なし）",
      drivingLevel: "safe",
      freq: "1日1回（空腹時）",
      meal: "必ず空腹時（食前1時間 or 食後2時間以降）",
      symptoms: ["sneeze", "runny", "congestion", "itchy_eyes"],
      summary: "「眠くなりにくさ」と「しっかりした効果・速効性」を高次元で両立する処方薬。運転が必要な仕事の方で強めの効果を求める際の有力候補です。",
      caution: "食事やグレープフルーツジュース等で吸収が大きく低下するため、就寝前など完全な空腹時に飲む必要があります。"
    },
    {
      id: "desloratadine",
      generic: "デスロラタジン",
      rxName: "デザレックス",
      otcName: "市販薬なし（処方専用）",
      hasOtc: false,
      efficacy: 3.4,
      nonDrowsy: 4.8,
      driving: "記載なし（制限なし）",
      drivingLevel: "safe",
      freq: "1日1回",
      meal: "食事の影響なし",
      symptoms: ["sneeze", "runny", "itchy_eyes"],
      summary: "ロラタジンの活性代謝物で、食事のタイミングを問わず1日1回で安定して効き、眠気・運転制限の記載がない使いやすい処方薬です。",
      caution: "重症の鼻づまり単独には、ステロイド点鼻薬や抗ロイコトリエン薬の併用が有効です。"
    },
    {
      id: "epinastine",
      generic: "エピナスチン塩酸塩",
      rxName: "アレジオン",
      otcName: "アレジオン20",
      hasOtc: true,
      efficacy: 3.5,
      nonDrowsy: 3.8,
      driving: "注意（運転等は慎重に）",
      drivingLevel: "caution",
      freq: "1日1回（就寝前）",
      meal: "就寝前が一般的",
      symptoms: ["sneeze", "runny", "itchy_eyes"],
      summary: "効果と眠気のバランスに優れた1日1回タイプ。市販薬（アレジオン20）でも購入でき、アレグラ等で少し物足りない方のステップアップ候補になります。",
      caution: "添付文書上は自動車運転等の危険を伴う機械操作に注意が必要です（就寝前服用で日中の影響を軽減）。"
    },
    {
      id: "bepotastine",
      generic: "ベポタスチンベシル酸塩",
      rxName: "タリオン",
      otcName: "タリオンAR",
      hasOtc: true,
      efficacy: 3.7,
      nonDrowsy: 3.5,
      driving: "注意（運転等は慎重に）",
      drivingLevel: "caution",
      freq: "1日2回（朝・夕）",
      meal: "食事の影響ほぼなし",
      symptoms: ["sneeze", "runny", "itchy_eyes"],
      summary: "血中濃度の立ち上がりが速く、くしゃみ・鼻水を素早く抑えやすい中〜高効力タイプ。スイッチOTC（タリオンAR）としても入手可能です。",
      caution: "体質によっては軽い眠気が出ることがあります。運転前は体調変化に注意してください。"
    },
    {
      id: "cetirizine",
      generic: "セチリジン塩酸塩",
      rxName: "ジルテック",
      otcName: "ストナリニZジェル / コンタック鼻炎Z",
      hasOtc: true,
      efficacy: 4.1,
      nonDrowsy: 2.7,
      driving: "避ける（運転不可）",
      drivingLevel: "avoid",
      freq: "1日1回（就寝前）",
      meal: "就寝前",
      symptoms: ["sneeze", "runny", "congestion", "itchy_eyes"],
      summary: "市販薬として買える第2世代の中でも効き目がしっかり強い部類。就寝前に1回飲むことで翌朝のモーニングアタック対策にも向きます。",
      caution: "眠気が出やすいため、服用後の自動車運転や危険な機械操作は避けてください。腎機能低下時は医師に相談を。"
    },
    {
      id: "levocetirizine",
      generic: "レボセチリジン塩酸塩",
      rxName: "ザイザル",
      otcName: "市販薬なし（処方専用）",
      hasOtc: false,
      efficacy: 4.5,
      nonDrowsy: 2.9,
      driving: "注意（運転等は避ける）",
      drivingLevel: "avoid",
      freq: "1日1回（就寝前）",
      meal: "就寝前",
      symptoms: ["sneeze", "runny", "congestion", "itchy_eyes"],
      summary: "セチリジンの有効成分（光学異性体）のみを取り出し、半量で高い効果を発揮する定番の強力処方薬。持続時間も長めです。",
      caution: "眠気が出やすい分類のため、原則就寝前に服用し、運転を伴う作業は避けてください。"
    },
    {
      id: "olopatadine",
      generic: "オロパタジン塩酸塩",
      rxName: "アレロック",
      otcName: "市販薬なし（処方専用）",
      hasOtc: false,
      efficacy: 4.8,
      nonDrowsy: 2.0,
      driving: "避ける（運転不可）",
      drivingLevel: "avoid",
      freq: "1日2回（朝・就寝前）",
      meal: "食事の影響ほぼなし",
      symptoms: ["sneeze", "runny", "congestion", "itchy_eyes"],
      summary: "第2世代抗ヒスタミン薬の中でもトップクラスの強い抗アレルギー作用と速効性を持ち、中等症〜重症の鼻水・くしゃみに広く処方されます。",
      caution: "眠気が比較的強く出やすいため、運転や高所作業には向きません。まずは休日などに試すことが推奨されます。"
    },
    {
      id: "rupatadine",
      generic: "ルパタジンフマル酸塩",
      rxName: "ルパフィン",
      otcName: "市販薬なし（処方専用）",
      hasOtc: false,
      efficacy: 4.6,
      nonDrowsy: 2.3,
      driving: "避ける（運転不可）",
      drivingLevel: "avoid",
      freq: "1日1回",
      meal: "グレープフルーツ不可",
      symptoms: ["sneeze", "runny", "congestion", "itchy_eyes"],
      summary: "抗ヒスタミン作用に加え「抗PAF（血小板活性化因子）作用」を併せ持ち、通常の抗ヒスタミン薬では取れにくい鼻づまりにも効果が期待できます。",
      caution: "眠気が出やすいため運転は避けてください。グレープフルーツジュースとの飲み合わせに注意が必要です。"
    }
  ];

  const SPECIAL_ORAL_MEDS = [
    {
      id: "ltra",
      category: "鼻づまり特化（処方薬）",
      name: "抗ロイコトリエン薬（モンテルカスト／プランルカスト）",
      examples: "シングレア / キプレス / オノン",
      otc: "処方専用",
      bestFor: "つらい鼻づまり（鼻閉型）・喘息合併",
      drowsiness: "眠気ほぼなし",
      desc: "鼻粘膜のむくみ・腫れを引き起こすロイコトリエンをブロックする薬。第2世代抗ヒスタミン薬やステロイド点鼻薬と併用することで、頑固な鼻づまりを大きく改善します。",
      caution: "即効性より継続効果型（1〜2週間ほどで安定）。稀に気分の変化や悪夢などの報告があるため異変時は医師へ相談を。"
    },
    {
      id: "dellegra",
      category: "鼻づまり配合薬（処方薬）",
      name: "フェキソフェナジン＋プソイドエフェドリン配合錠",
      examples: "ディレグラ配合錠",
      otc: "処方専用",
      bestFor: "強い鼻づまり＋くしゃみ・鼻水",
      drowsiness: "眠気ほぼなし",
      desc: "眠くなりにくいアレグラ成分に、鼻粘膜の血管を収縮させる成分を配合。鼻づまりへの即効性が高い処方薬です。",
      caution: "高血圧・心臓病・甲状腺機能亢進症・前立腺肥大・不眠傾向のある方は原則使用できません。空腹時服用・症状改善後は単剤へ切り替えが基本です。"
    },
    {
      id: "shoseiryuto",
      category: "漢方薬（市販・処方）",
      name: "小青竜湯（しょうせいりゅうとう）",
      examples: "ツムラ19番 / 市販の小青竜湯エキス錠・顆粒",
      otc: "市販・処方あり",
      bestFor: "透明でサラサラした大量の鼻水・くしゃみ・冷え",
      drowsiness: "眠気成分なし",
      desc: "抗ヒスタミン成分を含まないため眠くならず、水のような鼻水・くしゃみを素早く抑えたい時に選ばれます。花粉症の西洋薬と併用されることもあります。",
      caution: "麻黄（エフェドリン類）や甘草を含むため、高血圧・心疾患・胃腸が極端に弱い方、他の甘草含有漢方との重複（偽アルドステロン症）に注意してください。"
    },
    {
      id: "kakkontokasenkyushini",
      category: "漢方薬（市販・処方）",
      name: "葛根湯加川芎辛夷（かっこんとうかせんきゅうしんい）",
      examples: "ツムラ2番 / 市販エキス製剤",
      otc: "市販・処方あり",
      bestFor: "鼻づまり・粘り気のある鼻水・頭重感・肩こり",
      drowsiness: "眠気成分なし",
      desc: "鼻周囲の血流を促し炎症を鎮めることで、しつこい鼻づまりや副鼻腔の重だるさを和らげる漢方薬です。",
      caution: "麻黄・甘草を含むため、高血圧・心疾患・甲状腺疾患のある方や発汗過多の方は医師・薬剤師に相談してください。"
    }
  ];

  const NASAL_SPRAYS = [
    {
      id: "steroid-spray",
      badge: "鼻の3大症状に最有力",
      badgeType: "recommended",
      name: "鼻噴霧用ステロイド薬（ステロイド点鼻薬）",
      ingredients: "フルチカゾンプロピオン酸エステル / ベクロメタゾン / モメタゾン / フルチカゾンフランカルボン酸エステル",
      examples: "【市販】フルナーゼ点鼻薬〈季節性アレルギー専用〉、ナザールαAR0.1% 等 ／ 【処方】アラミスト、ナゾネックス、フルナーゼ",
      targets: ["くしゃみ", "鼻水", "つらい鼻づまり"],
      drowsiness: "眠気ほぼなし",
      desc: "鼻アレルギー診療ガイドラインでも高いエビデンスを持つ中心的な治療薬。鼻粘膜の炎症そのものを抑えるため、くしゃみ・鼻水だけでなく「鼻づまり」にも極めて高い効果を発揮します。局所作用型のため全身への副作用は極めて少ないのが特徴です。",
      usageTip: "1〜2日で効き始め、1〜2週間ほど毎日決まった回数継続すると最大効果が得られます。噴霧時は「鼻中隔（鼻の真ん中の壁）を避け、少し外側に向けて噴霧する」と鼻血予防になります。",
      warning: null
    },
    {
      id: "antiallergic-spray",
      badge: "マイルド・予防向き",
      badgeType: "neutral",
      name: "抗ヒスタミン／ケミカルメディエーター遊離抑制 点鼻薬",
      ingredients: "クロモグリク酸ナトリウム / ケトチフェン / レボカバスチン 等",
      examples: "【市販】エージーノーズ（血管収縮剤無配合タイプ）、ザジテンAL点鼻 等 ／ 【処方】リボスチン点鼻",
      targets: ["軽〜中等度のくしゃみ", "鼻水"],
      drowsiness: "少ない（一部軽度あり）",
      desc: "ステロイドに抵抗がある方や軽症の方の選択肢。血管収縮剤が入っていないタイプを選べば、連用によるリバウンドの心配が少なく安心して続けられます。",
      usageTip: "購入時はパッケージ裏の成分表で「ナファゾリン」「テトラヒドロゾリン」「オキシメタゾリン」などの血管収縮剤が入っていないか確認しましょう。",
      warning: null
    },
    {
      id: "vasoconstrictor-spray",
      badge: "⚠️ 連用注意（リバウンドリスク）",
      badgeType: "warning",
      name: "血管収縮剤入り点鼻薬",
      ingredients: "ナファゾリン塩酸塩 / オキシメタゾリン塩酸塩 / テトラヒドロゾリン 等",
      examples: "一般的な即効性市販点鼻スプレー（ナザールスプレー等の一部製品）",
      targets: ["一時的な極度の鼻づまり"],
      drowsiness: "眠気なし",
      desc: "鼻の血管を強制的に収縮させるため数分で劇的に鼻が通りますが、炎症そのものは治していません。",
      usageTip: "どうしても眠れない夜や大事な会議前など、1日1〜2回・最長でも数日〜1週間以内の「短期・頓用」にとどめるのが安全です。",
      warning: "毎日何度も長期連用すると、薬が切れた際に反動で鼻粘膜がさらに腫れ上がる『薬剤性鼻炎（点鼻薬依存）』を引き起こします。継続ケアには必ずステロイド点鼻薬を選んでください。"
    }
  ];

  const EYE_DROPS = [
    {
      id: "dual-action-eyedrop",
      badge: "目のかゆみの第一選択",
      badgeType: "recommended",
      name: "ダブルアクション抗アレルギー点眼薬（抗ヒスタミン＋遊離抑制）",
      ingredients: "エピナスチン / オロパタジン / ケトチフェン / クロモグリク酸＋クロルフェニラミン 等",
      examples: "【市販】ロートアルガードクリアブロックZ、アイリスAGガード、ザジテンAL点眼 ／ 【処方】アレジオンLX、パタノール",
      drowsiness: "眠気なし",
      desc: "今あるかゆみを素早く鎮める「抗ヒスタミン作用」と、アレルギー物質の放出を防ぐ「遊離抑制作用」を併せ持つ主力目薬です。症状が強い日は抗炎症成分（プラノプロフェン等）配合品も選択肢になります。",
      usageTip: "かゆい時だけ差すより、1日2〜4回（製品規定回数）を毎日規則正しく点眼する方がかゆみの発生自体を抑えやすくなります。点眼後は目をパチパチせず1分ほど静かに閉じて涙点を軽く押さえます。"
    },
    {
      id: "epinastine-cream",
      badge: "1日1回塗るだけ（処方薬）",
      badgeType: "info",
      name: "抗アレルギー眼瞼クリーム（まぶた塗布薬）",
      ingredients: "エピナスチン塩酸塩クリーム 0.5%",
      examples: "【処方】アレジオン眼瞼クリーム",
      drowsiness: "眠気なし",
      desc: "目薬を差すのが苦手な方・子ども・コンタクトレンズ装用中の方に革新的な選択肢。1日1回、上下のまぶたの皮膚に塗るだけで24時間アレルギー性結膜炎のかゆみを抑えます。",
      usageTip: "眼科・耳鼻科等で処方されます。メイク前や洗顔後のタイミングなど、医師の指示通りに塗布します。"
    },
    {
      id: "contact-eyewash",
      badge: "コンタクト装用者・花粉洗い流し",
      badgeType: "neutral",
      name: "防腐剤フリー人工涙液 ＆ コンタクト対応アレルギー目薬",
      ingredients: "防腐剤（ベンザルコニウム等）無配合の人工涙液／コンタクト対応処方",
      examples: "ソフトサンティア、ロートアルガード コンタクトa、ウェルウォッシュアイ 等",
      drowsiness: "眠気なし",
      desc: "花粉が付着した目をこすると角膜を傷つけ炎症が悪化します。防腐剤フリーの人工涙液でこまめに花粉を洗い流すだけでもかゆみが大きく軽減します。",
      usageTip: "ソフトコンタクトレンズ装用中に防腐剤入りの通常点眼薬を使うとレンズに吸着し角膜障害の原因になります。「コンタクト装用可」明記製品を選ぶか、外して点眼し15分以上空けて再装用してください（花粉期は1Dayレンズやメガネ推奨）。"
    }
  ];

  const CLINICAL_THERAPIES = [
    {
      id: "early-therapy",
      timing: "飛散開始の1〜2週間前（例：関東なら1月末〜2月初旬）",
      name: "初期療法（予防的服薬）",
      overview: "症状がまだ軽いか出る前から第2世代抗ヒスタミン薬やステロイド点鼻薬を開始する標準治療法。",
      benefit: "ピーク時の症状を大幅に軽減し、強い薬への切り替えや生活支障を防ぎます。"
    },
    {
      id: "slit",
      timing: "スギ花粉のオフシーズン（6月〜11月頃）に開始",
      name: "舌下免疫療法（シダキュア）",
      overview: "スギ花粉エキスを含む錠剤を毎日1回、舌の下に1分間保持して飲み込む体質改善（アレルゲン免疫療法）。保険適用。",
      benefit: "3〜5年継続することで約8割の方に症状軽減・薬の減量、または長期寛解（根治に近い状態）が期待できます。小児（5歳以上目安）も対象。"
    },
    {
      id: "omalizumab",
      timing: "既存薬でコントロール不十分な重症〜最重症期（2月〜5月）",
      name: "抗IgE抗体療法（ゾレア皮下注射）",
      overview: "アレルギー反応の引き金となるIgE抗体を直接ブロックする生物学的製剤（2週間または4週間ごとに皮下注射）。",
      benefit: "内服薬＋点鼻薬でも日常生活に深刻な支障が出る重症スギ花粉症に対し高い有効性（血液検査等の適応基準あり）。"
    },
    {
      id: "laser",
      timing: "花粉飛散前の秋〜冬（11月〜1月頃が好適）",
      name: "下鼻甲介粘膜レーザー焼灼術",
      overview: "局所麻酔で鼻粘膜の表面をレーザー照射し、アレルギー反応を起こしにくくする日帰り耳鼻科処置（保険適用）。",
      benefit: "特に「鼻づまり」に対して1〜2シーズン程度の改善効果があり、妊娠希望などで薬を控えたい方にも選ばれます。"
    }
  ];

  // --------------------------------------------------------------------------
  // 5. WMO Weather Code Dictionary
  // --------------------------------------------------------------------------
  const WEATHER_CODES = {
    0:  { label: "快晴", icon: "sun", rain: false },
    1:  { label: "晴れ", icon: "sun-cloud", rain: false },
    2:  { label: "一部曇り", icon: "sun-cloud", rain: false },
    3:  { label: "曇り", icon: "cloud", rain: false },
    45: { label: "霧", icon: "fog", rain: false },
    48: { label: "着氷性の霧", icon: "fog", rain: false },
    51: { label: "弱い霧雨", icon: "drizzle", rain: true },
    53: { label: "霧雨", icon: "drizzle", rain: true },
    55: { label: "強い霧雨", icon: "rain", rain: true },
    61: { label: "小雨", icon: "rain", rain: true },
    63: { label: "雨", icon: "rain", rain: true },
    65: { label: "強い雨", icon: "rain", rain: true },
    71: { label: "小雪", icon: "snow", rain: true },
    73: { label: "雪", icon: "snow", rain: true },
    75: { label: "大雪", icon: "snow", rain: true },
    80: { label: "にわか雨", icon: "rain", rain: true },
    81: { label: "強いにわか雨", icon: "rain", rain: true },
    82: { label: "激しいにわか雨", icon: "rain", rain: true },
    95: { label: "雷雨", icon: "storm", rain: true },
    96: { label: "ひょうを伴う雷雨", icon: "storm", rain: true },
    99: { label: "激しい雷雨", icon: "storm", rain: true }
  };

  // Season Preview Presets (for off-season testing & seasonal planning)
  const SEASON_PRESETS = [
    { id: "live", label: "リアルタイム（今日）", month: null, day: null, desc: "現在日時と実況気象で表示" },
    { id: "mar", label: "3月中旬（スギ最盛期）", month: 3, day: 15, desc: "春のスギ大飛散期をプレビュー" },
    { id: "apr", label: "4月中旬（ヒノキ期）", month: 4, day: 12, desc: "ヒノキ・シラカバ期をプレビュー" },
    { id: "may", label: "5月下旬（イネ科・シラカバ）", month: 5, day: 22, desc: "初夏のイネ科＆北海道シラカバ期" },
    { id: "sep", label: "9月中旬（秋花粉期）", month: 9, day: 18, desc: "ブタクサ・ヨモギ・カナムグラ期" }
  ];

  return {
    RISK_LEVELS,
    REGIONS,
    PREFECTURES,
    POLLEN_SPECIES,
    ANTIHISTAMINES,
    SPECIAL_ORAL_MEDS,
    NASAL_SPRAYS,
    EYE_DROPS,
    CLINICAL_THERAPIES,
    WEATHER_CODES,
    SEASON_PRESETS
  };
})();
