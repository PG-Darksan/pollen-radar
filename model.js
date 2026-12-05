/* ==========================================================================
   花粉レーダー (Pollen Radar Japan) — Meteorological & Pollen Estimation Model
   ========================================================================== */

window.POLLEN_MODEL = (function () {
  "use strict";

  const DATA = window.POLLEN_DATA;

  const COMPASS_DIRS = [
    { key: "N",  label: "北",   bearing: 0 },
    { key: "NE", label: "北東", bearing: 45 },
    { key: "E",  label: "東",   bearing: 90 },
    { key: "SE", label: "南東", bearing: 135 },
    { key: "S",  label: "南",   bearing: 180 },
    { key: "SW", label: "南西", bearing: 225 },
    { key: "W",  label: "西",   bearing: 270 },
    { key: "NW", label: "北西", bearing: 315 }
  ];

  const COMPASS_16 = [
    "北", "北北東", "北東", "東北東",
    "東", "東南東", "南東", "南南東",
    "南", "南南西", "南西", "西南西",
    "西", "西北西", "北西", "北北西"
  ];

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function windDegToCompass(deg) {
    if (!Number.isFinite(deg)) return "—";
    const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
    return COMPASS_16[idx];
  }

  function getWeatherMeta(code) {
    return DATA.WEATHER_CODES[code] || { label: "曇り", icon: "cloud", rain: false };
  }

  function isInsideJapan(lat, lon) {
    return lat >= 23.5 && lat <= 46.2 && lon >= 122.0 && lon <= 146.5;
  }

  function resolvePrefectureAndRegion(lat, lon, prefHint) {
    if (prefHint) {
      const exact = DATA.PREFECTURES.find(
        (p) => prefHint.includes(p.name) || p.name.includes(prefHint)
      );
      if (exact) {
        return {
          prefecture: exact,
          region: DATA.REGIONS[exact.region],
          forestFactor: exact.forestFactor,
          inJapan: true
        };
      }
    }

    if (isInsideJapan(lat, lon)) {
      let nearest = DATA.PREFECTURES[12]; // Tokyo fallback
      let bestDist = Infinity;
      for (const p of DATA.PREFECTURES) {
        const d = haversineKm(lat, lon, p.lat, p.lon);
        if (d < bestDist) {
          bestDist = d;
          nearest = p;
        }
      }
      return {
        prefecture: nearest,
        region: DATA.REGIONS[nearest.region],
        forestFactor: nearest.forestFactor,
        inJapan: true
      };
    }

    return {
      prefecture: null,
      region: DATA.REGIONS.overseas,
      forestFactor: 0.9,
      inJapan: false
    };
  }

  // Generate 8 surrounding points around (lat, lon) at ~18km distance
  function buildSurroundingCoords(lat, lon, radiusKm = 18) {
    const degLat = radiusKm / 111.0;
    const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180));
    const degLon = radiusKm / (111.0 * cosLat);

    return COMPASS_DIRS.map((dir) => {
      const rad = (dir.bearing * Math.PI) / 180;
      const pLat = +(lat + Math.cos(rad) * degLat).toFixed(4);
      const pLon = +(lon + Math.sin(rad) * degLon).toFixed(4);
      return {
        ...dir,
        lat: pLat,
        lon: pLon,
        distanceKm: radiusKm
      };
    });
  }

  // Interpolate 12-month seasonal intensity for a specific month (1..12) and day (1..31)
  function getInterpolatedMonthly(monthlyArr, month, day) {
    const idx = (month - 1 + 12) % 12;
    const prevIdx = (idx + 11) % 12;
    const nextIdx = (idx + 1) % 12;
    const frac = clamp((day - 15) / 30, -0.5, 0.5);
    if (frac < 0) {
      const w = -frac;
      return monthlyArr[idx] * (1 - w) + monthlyArr[prevIdx] * w;
    }
    return monthlyArr[idx] * (1 - frac) + monthlyArr[nextIdx] * frac;
  }

  // Diurnal curve reflecting Japan's typical daytime (11-14h) + evening (17-19h) double-peak
  function getDiurnalMultiplier(hour) {
    const h = ((hour % 24) + 24) % 24;
    const table = [
      0.42, 0.38, 0.35, 0.34, 0.36, 0.44,
      0.56, 0.72, 0.88, 1.02, 1.14, 1.24,
      1.30, 1.28, 1.20, 1.10, 1.08, 1.18,
      1.22, 1.06, 0.86, 0.70, 0.56, 0.48
    ];
    return table[h] || 1.0;
  }

  // Meteorological dispersal multiplier based on real-time weather
  function computeWeatherMultiplier({
    tempC,
    humidity,
    windMs,
    precipitation,
    weatherCode,
    rainAfterBurst = false
  }) {
    const t = Number.isFinite(tempC) ? tempC : 15;
    const rh = Number.isFinite(humidity) ? humidity : 55;
    const w = Number.isFinite(windMs) ? windMs : 3.0;
    const precip = Number.isFinite(precipitation) ? precipitation : 0;
    const wx = getWeatherMeta(weatherCode);

    // 1) Rain washout
    let rainFactor = 1.0;
    if (precip >= 2.0) rainFactor = 0.2;
    else if (precip >= 0.5) rainFactor = 0.42;
    else if (precip > 0.05 || wx.rain) rainFactor = 0.65;

    // 2) Temperature factor (warmth stimulates pollen release)
    let tempFactor = 1.0;
    if (t >= 20) tempFactor = 1.22;
    else if (t >= 14) tempFactor = 1.12;
    else if (t >= 9) tempFactor = 1.0;
    else if (t >= 4) tempFactor = 0.86;
    else tempFactor = 0.72;

    // 3) Humidity dryness factor
    let humidFactor = 1.0;
    if (rh <= 35) humidFactor = 1.24;
    else if (rh <= 50) humidFactor = 1.12;
    else if (rh <= 68) humidFactor = 1.0;
    else if (rh <= 82) humidFactor = 0.84;
    else humidFactor = 0.66;

    // 4) Wind transport & re-suspension factor
    let windFactor = 1.0;
    if (w >= 7.0) windFactor = 1.32;
    else if (w >= 4.2) windFactor = 1.18;
    else if (w >= 2.0) windFactor = 1.02;
    else windFactor = 0.84;

    // 5) Rain-after-burst bonus (dry sunny day after rainy day)
    const burstFactor = rainAfterBurst && rainFactor >= 0.95 ? 1.18 : 1.0;

    const combined = rainFactor * tempFactor * humidFactor * windFactor * burstFactor;
    return {
      multiplier: clamp(combined, 0.16, 1.65),
      rainFactor,
      tempFactor,
      humidFactor,
      windFactor,
      burstFactor
    };
  }

  function scoreToRisk(score) {
    const s = clamp(Math.round(score), 0, 100);
    if (s < 10) return DATA.RISK_LEVELS[0];
    if (s < 28) return DATA.RISK_LEVELS[1];
    if (s < 52) return DATA.RISK_LEVELS[2];
    if (s < 75) return DATA.RISK_LEVELS[3];
    return DATA.RISK_LEVELS[4];
  }

  function estimateGrainsFromScore(score) {
    if (score < 5) return 0;
    if (score < 10) return Math.round(score * 0.4);
    if (score < 28) return Math.round(4 + (score - 10) * 0.65);
    if (score < 52) return Math.round(16 + (score - 28) * 0.85);
    if (score < 75) return Math.round(36 + (score - 52) * 1.5);
    return Math.round(71 + (score - 75) * 2.8);
  }

  // Compute species-level and combined pollen assessment for a point and date
  function evaluatePollen({
    regionId,
    forestFactor = 1.0,
    elevation = 30,
    month,
    day,
    hour = 13,
    weather,
    rainAfterBurst = false,
    camsEuropeCurrent = null
  }) {
    // Check if European CAMS live grain counts are available (non-null)
    if (camsEuropeCurrent && regionId === "overseas") {
      const camsKeys = [
        { field: "alder_pollen", id: "hannoki", label: "ハンノキ（Alder）" },
        { field: "birch_pollen", id: "shirakaba", label: "シラカバ（Birch）" },
        { field: "grass_pollen", id: "kamogaya", label: "イネ科（Grass）" },
        { field: "mugwort_pollen", id: "yomogi", label: "ヨモギ（Mugwort）" },
        { field: "ragweed_pollen", id: "butakusa", label: "ブタクサ（Ragweed）" }
      ];
      const valid = camsKeys.filter((k) => Number.isFinite(camsEuropeCurrent[k.field]));
      if (valid.length > 0) {
        const totalGrains = valid.reduce((sum, k) => sum + Math.max(0, camsEuropeCurrent[k.field]), 0);
        const score = clamp(Math.round(Math.log1p(totalGrains) * 19), 0, 100);
        const speciesBreakdown = valid
          .map((k) => {
            const g = Math.max(0, camsEuropeCurrent[k.field]);
            const sp = DATA.POLLEN_SPECIES.find((s) => s.id === k.id);
            return {
              species: sp,
              score: clamp(Math.round(Math.log1p(g) * 22), 0, 100),
              liveGrains: +g.toFixed(1),
              baseSeasonal: 0
            };
          })
          .sort((a, b) => b.score - a.score);

        return {
          mode: "cams-live",
          score,
          estimatedGrains: Math.round(totalGrains),
          risk: scoreToRisk(score),
          speciesBreakdown,
          weatherFactors: computeWeatherMultiplier({ ...weather, rainAfterBurst }),
          rainAfterBurst
        };
      }
    }

    const wxFactors = computeWeatherMultiplier({ ...weather, rainAfterBurst });
    const diurnal = getDiurnalMultiplier(hour);
    // Gentle foothill/elevation nuance (higher wooded elevation -> slightly stronger local source)
    const elevFactor = elevation > 80 ? clamp(1 + (elevation - 80) / 1800, 1.0, 1.12) : 1.0;

    const speciesBreakdown = DATA.POLLEN_SPECIES.map((sp) => {
      const arr = sp.regionalMonthly[regionId] || sp.regionalMonthly.kanto;
      const baseSeasonal = getInterpolatedMonthly(arr, month, day);
      // Trees (sugi/hinoki) are influenced by regional forestFactor & elevation; herbs slightly less
      const isTree = sp.id === "sugi" || sp.id === "hinoki" || sp.id === "shirakaba" || sp.id === "hannoki";
      const siteScale = isTree ? forestFactor * elevFactor : 0.96 + (forestFactor - 1) * 0.3;
      const spScore = clamp(
        baseSeasonal * siteScale * wxFactors.multiplier * (0.55 + 0.45 * diurnal),
        0,
        100
      );
      return {
        species: sp,
        baseSeasonal: Math.round(baseSeasonal),
        score: Math.round(spScore),
        liveGrains: null
      };
    }).sort((a, b) => b.score - a.score);

    // Combine top species (dominant species + 35% of runner-ups so multi-pollen overlaps accumulate naturally)
    const top1 = speciesBreakdown[0]?.score || 0;
    const restSum = speciesBreakdown
      .slice(1, 5)
      .reduce((acc, item) => acc + item.score, 0);
    const combinedScore = clamp(Math.round(top1 + restSum * 0.24), 0, 100);

    return {
      mode: "regional-model",
      score: combinedScore,
      estimatedGrains: estimateGrainsFromScore(combinedScore),
      risk: scoreToRisk(combinedScore),
      speciesBreakdown,
      weatherFactors: wxFactors,
      rainAfterBurst
    };
  }

  // Evaluate air quality adjuvant impact (PM2.5, PM10, Dust / 黄砂)
  function evaluateAirQuality(aqCurrent) {
    if (!aqCurrent) {
      return {
        available: false,
        pm25: null,
        pm10: null,
        dust: null,
        aqi: null,
        uv: null,
        adjuvantLevel: "unknown",
        adjuvantLabel: "取得待ち",
        adjuvantNote: "大気質データを確認中です。"
      };
    }

    const pm25 = Number.isFinite(aqCurrent.pm2_5) ? aqCurrent.pm2_5 : null;
    const pm10 = Number.isFinite(aqCurrent.pm10) ? aqCurrent.pm10 : null;
    const dust = Number.isFinite(aqCurrent.dust) ? aqCurrent.dust : null;
    const aqi = Number.isFinite(aqCurrent.european_aqi) ? aqCurrent.european_aqi : null;
    const uv = Number.isFinite(aqCurrent.uv_index) ? aqCurrent.uv_index : null;

    let adjuvantLevel = "low";
    let adjuvantLabel = "影響小（空気良好）";
    let adjuvantNote = "PM2.5・砂塵ともに低く、大気汚染による花粉症悪化（アジュバント効果）は小さい状態です。";

    if ((pm25 !== null && pm25 >= 50) || (dust !== null && dust >= 80)) {
      adjuvantLevel = "high";
      adjuvantLabel = "症状悪化リスク高（PM2.5・黄砂注意）";
      adjuvantNote = "PM2.5または砂塵（黄砂）濃度が高めです。花粉と同時吸入すると鼻粘膜の炎症が強く悪化しやすいため、高機能マスクと空気清浄機の併用が有効です。";
    } else if ((pm25 !== null && pm25 >= 25) || (dust !== null && dust >= 30) || (aqi !== null && aqi >= 60)) {
      adjuvantLevel = "moderate";
      adjuvantLabel = "やや注意（微粒子やや多め）";
      adjuvantNote = "大気中の微粒子がやや多めです。敏感な方や喘息傾向のある方は、花粉飛散が少ない時間帯でもマスク着用が安心です。";
    }

    return {
      available: true,
      pm25,
      pm10,
      dust,
      aqi,
      uv,
      adjuvantLevel,
      adjuvantLabel,
      adjuvantNote
    };
  }

  // Interactive Medicine Finder Engine
  function recommendMedicines({ symptoms, drowsyPref, sourcePref }) {
    const hasSneeze = symptoms.includes("sneeze");
    const hasCongestion = symptoms.includes("congestion");
    const hasEyes = symptoms.includes("eyes");
    const hasThroat = symptoms.includes("throat");

    // Filter & rank 2nd-generation antihistamines
    let candidates = DATA.ANTIHISTAMINES.filter((m) => {
      if (sourcePref === "otc" && !m.hasOtc) return false;
      if (sourcePref === "rx" && m.hasOtc) return true; // all OTC active ingredients also exist as Rx
      return true;
    });

    candidates = candidates
      .map((m) => {
        let fit = 50;
        if (drowsyPref === "no_drowsy") {
          fit += m.nonDrowsy * 14 + m.efficacy * 5;
          if (m.drivingLevel === "safe") fit += 22;
          if (m.drivingLevel === "avoid") fit -= 35;
        } else if (drowsyPref === "balanced") {
          fit += m.nonDrowsy * 8 + m.efficacy * 10;
          if (m.freq.includes("1日1回")) fit += 8;
        } else {
          // strong
          fit += m.efficacy * 20 + m.nonDrowsy * 1.2;
          if (hasCongestion && m.id === "rupatadine") fit += 6;
        }
        if (hasCongestion && m.symptoms.includes("congestion")) fit += 10;
        if (sourcePref === "rx" && !m.hasOtc) fit += 6;
        return { med: m, fit };
      })
      .sort((a, b) => b.fit - a.fit);

    const topOral = candidates.slice(0, 3).map((x) => x.med);

    // Extra recommendations (nasal sprays, congestion specialists, eye drops)
    const pillars = [];

    // Pillar 1: Oral Antihistamine
    pillars.push({
      role: "柱1：ベースの内服薬",
      title:
        drowsyPref === "no_drowsy"
          ? "眠気が出にくい第2世代抗ヒスタミン薬"
          : drowsyPref === "strong"
          ? "効果重視の第2世代抗ヒスタミン薬（就寝前中心）"
          : "効果と続けやすさのバランス型 第2世代抗ヒスタミン薬",
      items: topOral.map((m) => ({
        name: sourcePref === "otc" ? `${m.otcName}（成分：${m.generic}）` : `${m.rxName}／${m.hasOtc ? `市販：${m.otcName}` : "処方専用"}`,
        meta: `${m.freq} · 運転：${m.driving}`,
        note: m.summary
      }))
    });

    // Pillar 2: Congestion / Nasal Spray
    if (hasCongestion || hasSneeze) {
      const sprayItems = [
        {
          name: "鼻噴霧用ステロイド薬（市販：フルナーゼ点鼻薬・ナザールαAR ／ 処方：アラミスト・ナゾネックス）",
          meta: "眠気ほぼなし · くしゃみ・鼻水・鼻づまりすべてに高い効果",
          note: hasCongestion
            ? "鼻づまり（鼻閉）が主症状なら、飲み薬以上にステロイド点鼻薬の毎日継続が効果的です。血管収縮剤入りの連用は避けましょう。"
            : "飲み薬だけで抑えきれない鼻水・くしゃみへの上乗せ（併用）としてガイドラインでも推奨されます。"
        }
      ];
      if (hasCongestion) {
        if (sourcePref !== "otc") {
          sprayItems.push({
            name: "抗ロイコトリエン薬（処方：シングレア／キプレス／オノン）またはディレグラ配合錠",
            meta: "眠気ほぼなし · 鼻づまり特化の内服薬",
            note: "鼻粘膜の腫れを根本から和らげます。抗ヒスタミン薬と併用できるため、鼻づまりで眠れない方は耳鼻科相談が近道です。"
          });
        }
        sprayItems.push({
          name: "漢方薬：葛根湯加川芎辛夷（市販・処方あり）",
          meta: "眠気成分なし · 鼻づまり・頭重感向け",
          note: "眠気を避けつつ鼻づまりをケアしたい場合の補助選択肢です（高血圧・心疾患のある方は事前相談を）。"
        });
      }
      pillars.push({
        role: hasCongestion ? "柱2：鼻づまり対策の切り札" : "柱2：鼻症状の上乗せケア",
        title: hasCongestion ? "ステロイド点鼻薬 ＋ 鼻閉特化薬" : "ステロイド点鼻薬の併用",
        items: sprayItems
      });
    }

    // Pillar 3: Eye Drops
    if (hasEyes) {
      pillars.push({
        role: "柱3：目のかゆみ・充血ケア",
        title: "ダブルアクション抗アレルギー点眼薬（または眼瞼クリーム）",
        items: [
          {
            name:
              sourcePref === "otc"
                ? "市販：ロートアルガードクリアブロックZ / ザジテンAL点眼 / コンタクト対応品"
                : "処方：アレジオンLX点眼・パタノール・アレジオン眼瞼クリーム（1日1回まぶた塗布）",
            meta: "眠気なし · 内服薬・点鼻薬と併用可能",
            note: "飲み薬だけでは目のかゆみは残りやすいため点眼薬の併用が基本です。併せて防腐剤フリー人工涙液で花粉を洗い流すと効果的です。"
          }
        ]
      });
    }

    // Pillar 4: Throat / Cough
    if (hasThroat) {
      pillars.push({
        role: "補助ケア：のどのイガイガ・咳",
        title: "鼻炎コントロール＋気道ケア（ブタクサ・ヒノキ期は特に注意）",
        items: [
          {
            name: "後鼻漏（鼻水が喉に垂れる現象）対策＋高密着マスク・うがい・加湿",
            meta: "2週間以上咳が続く場合は呼吸器内科・耳鼻科へ",
            note: "花粉によるのどの違和感は、鼻水が喉へ流れ込む後鼻漏や微小花粉（ブタクサ等）の気道刺激が原因のことが多く、鼻の治療（点鼻薬・内服）と加湿・うがいが有効です。ゼーゼーする場合は喘息合併の評価が必要です。"
          }
        ]
      });
    }

    // Practical Combination Advice
    const comboSummary =
      hasEyes && (hasCongestion || hasSneeze)
        ? "内服薬（抗ヒスタミン薬）をベースに、ステロイド点鼻薬と抗アレルギー点眼薬の「3点セット併用」が一般的で、眠気を増やさず局所症状をしっかり抑えられます。"
        : hasCongestion
        ? "鼻づまりが強い場合は、抗ヒスタミン薬単剤よりも「ステロイド点鼻薬の毎日継続」を軸に据えるのが医学的にも効率的です。"
        : "まずは眠気との相性が良い第2世代抗ヒスタミン薬を1〜2週間継続し、不足する部位だけ点鼻薬や点眼薬を追加するのが基本戦略です。";

    return {
      topOral,
      pillars,
      comboSummary
    };
  }

  return {
    COMPASS_DIRS,
    clamp,
    haversineKm,
    windDegToCompass,
    getWeatherMeta,
    isInsideJapan,
    resolvePrefectureAndRegion,
    buildSurroundingCoords,
    getInterpolatedMonthly,
    getDiurnalMultiplier,
    computeWeatherMultiplier,
    scoreToRisk,
    estimateGrainsFromScore,
    evaluatePollen,
    evaluateAirQuality,
    recommendMedicines
  };
})();
