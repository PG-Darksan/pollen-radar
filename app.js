/* ==========================================================================
   花粉レーダー (Pollen Radar Japan) — Interactive Application Controller
   ========================================================================== */

(function () {
  "use strict";

  const DATA = window.POLLEN_DATA;
  const MODEL = window.POLLEN_MODEL;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // Storage & Visitor Counter Config
  const THEME_STORAGE = "pollen-radar.theme.v1";
  const LAST_LOC_STORAGE = "pollen-radar.last-loc.v1";
  const VISITOR_API_BASE = "https://abacus.jasoncameron.dev";
  const VISITOR_NAMESPACE = "pollen-radar-pg-darksan";
  const VISITOR_KEY = "visitors";
  const VISITOR_DAY_STORAGE = "pollen-radar.visitor-day.v1";
  const VISITOR_LAST_COUNT_STORAGE = "pollen-radar.visitor-last.v1";
  const PERSONAL_VISIT_STORAGE = "pollen-radar.personal-visits.v1";
  const SESSION_VISIT_FLAG = "pollen-radar.session-counted.v1";

  const state = {
    lat: 35.6812,
    lon: 139.7671,
    locationLabel: "東京都 千代田区",
    prefName: "東京都",
    regionId: "kanto",
    forestFactor: 1.12,
    seasonPresetId: "live",
    mapLayerMode: "pollen",
    selectedDayIndex: 0,
    pollenFilter: "all",
    selectedAntihistamineId: "fexofenadine",
    finder: {
      symptoms: new Set(["sneeze", "eyes"]),
      drowsyPref: "no_drowsy",
      sourcePref: "both"
    },
    centerForecast: null,
    surroundingBatch: null,
    airQuality: null,
    hourlyPoints: [],
    hourlyHoverIdx: -1,
    scatterTargets: [],
    fetchSeq: 0
  };

  let map = null;
  let mapOverlayGroup = null;

  // --------------------------------------------------------------------------
  // Utilities
  // --------------------------------------------------------------------------
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getActiveDate() {
    const now = new Date();
    const preset = DATA.SEASON_PRESETS.find((p) => p.id === state.seasonPresetId);
    if (preset && preset.month !== null) {
      return {
        year: now.getFullYear(),
        month: preset.month,
        day: preset.day,
        hour: 13,
        isPreview: true,
        preset
      };
    }
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      hour: now.getHours(),
      isPreview: false,
      preset: DATA.SEASON_PRESETS[0]
    };
  }

  function fetchJsonWithTimeout(url, timeoutMs = 8000) {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : 0;
    return window
      .fetch(url, {
        cache: "no-store",
        credentials: "omit",
        signal: controller ? controller.signal : undefined
      })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .finally(() => {
        if (timer) window.clearTimeout(timer);
      });
  }

  function formatWeekday(isoDateStr, dayIdx) {
    if (dayIdx === 0) return "今日";
    if (dayIdx === 1) return "明日";
    const parts = isoDateStr.split("-").map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    const w = ["日", "月", "火", "水", "木", "金", "土"][dt.getDay()];
    return `${parts[1]}/${parts[2]}(${w})`;
  }

  function getCssVar(name) {
    return window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  // --------------------------------------------------------------------------
  // 1. Theme Toggle
  // --------------------------------------------------------------------------
  function initTheme() {
    const btn = $("#theme-toggle");
    const moon = $("#theme-icon-moon");
    const sun = $("#theme-icon-sun");

    function applyTheme(theme) {
      document.documentElement.setAttribute("data-theme", theme);
      if (moon) moon.hidden = theme === "dark";
      if (sun) sun.hidden = theme !== "dark";
      try {
        window.localStorage.setItem(THEME_STORAGE, theme);
      } catch (_) {}
      // Redraw canvases on theme switch
      window.requestAnimationFrame(() => {
        drawHourlyChart();
        drawScatterChart();
      });
    }

    let saved = null;
    try {
      saved = window.localStorage.getItem(THEME_STORAGE);
    } catch (_) {}
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(saved || (prefersDark ? "dark" : "light"));

    btn?.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      applyTheme(cur === "dark" ? "light" : "dark");
    });
  }

  // --------------------------------------------------------------------------
  // 2. Map Initialization (Leaflet)
  // --------------------------------------------------------------------------
  function initMap() {
    const mapEl = $("#pollen-map");
    if (!mapEl || typeof window.L === "undefined") return;

    map = window.L.map(mapEl, {
      center: [state.lat, state.lon],
      zoom: 10,
      scrollWheelZoom: false
    });

    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18
    }).addTo(map);

    mapOverlayGroup = window.L.layerGroup().addTo(map);

    // Clicking anywhere on map selects that exact coordinate
    map.on("click", (e) => {
      const { lat, lng } = e.latlng;
      setLocation(lat, lng, null, null, "地図上の指定地点を取得しました");
    });

    // Map layer mode tabs
    $$("#map-layer-tabs .tab-mini").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mapLayerMode = btn.dataset.layer;
        $$("#map-layer-tabs .tab-mini").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        renderMapOverlays();
      });
    });
  }

  // --------------------------------------------------------------------------
  // 3. Location Controls (Geolocation, City Search, 47 Prefectures, Season Pills)
  // --------------------------------------------------------------------------
  function initControls() {
    // Populate 47 prefectures select
    const prefSelect = $("#pref-select");
    if (prefSelect) {
      DATA.PREFECTURES.forEach((p) => {
        const opt = document.createElement("option");
        opt.value = p.code;
        opt.textContent = `${p.name}（${p.city}）`;
        prefSelect.appendChild(opt);
      });
      prefSelect.addEventListener("change", () => {
        const p = DATA.PREFECTURES.find((x) => x.code === prefSelect.value);
        if (!p) return;
        setLocation(p.lat, p.lon, `${p.name} ${p.city}`, p.name, `${p.name}を表示しています`);
      });
    }

    // Populate Season Preview Pills
    const seasonWrap = $("#season-pills");
    if (seasonWrap) {
      DATA.SEASON_PRESETS.forEach((preset) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chip-btn" + (preset.id === state.seasonPresetId ? " is-active" : "");
        btn.dataset.preset = preset.id;
        btn.textContent = preset.label;
        btn.title = preset.desc;
        btn.addEventListener("click", () => setSeasonPreset(preset.id));
        seasonWrap.appendChild(btn);
      });
    }

    $("#btn-back-live")?.addEventListener("click", () => setSeasonPreset("live"));

    // GPS Geolocation Button
    const locateBtn = $("#btn-locate");
    locateBtn?.addEventListener("click", () => requestBrowserGeolocation(true));

    // City Search with Local Prefecture Match + Open-Meteo Geocoding Autocomplete
    const searchInput = $("#city-search");
    const dropdown = $("#search-dropdown");
    let debounceTimer = 0;

    function closeDropdown() {
      if (dropdown) {
        dropdown.hidden = true;
        dropdown.innerHTML = "";
      }
    }

    function renderDropdown(items) {
      if (!dropdown) return;
      if (!items.length) {
        dropdown.innerHTML = `<div class="search-item"><span class="search-item-sub">該当する地名が見つかりませんでした</span></div>`;
        dropdown.hidden = false;
        return;
      }
      dropdown.innerHTML = items
        .map(
          (item, i) => `
          <button type="button" class="search-item" data-idx="${i}">
            <span>${escapeHtml(item.label)}</span>
            <span class="search-item-sub">${escapeHtml(item.sub)}</span>
          </button>`
        )
        .join("");
      dropdown.hidden = false;

      $$(".search-item", dropdown).forEach((el) => {
        el.addEventListener("click", () => {
          const idx = Number(el.dataset.idx);
          const picked = items[idx];
          if (!picked) return;
          if (searchInput) searchInput.value = picked.label;
          closeDropdown();
          setLocation(picked.lat, picked.lon, picked.label, picked.prefName, `検索地点：${picked.label}`);
        });
      });
    }

    searchInput?.addEventListener("input", () => {
      const q = searchInput.value.trim();
      window.clearTimeout(debounceTimer);
      if (!q) {
        closeDropdown();
        return;
      }

      // Immediate local prefecture/city matches
      const localMatches = DATA.PREFECTURES.filter(
        (p) => p.name.includes(q) || p.city.includes(q)
      )
        .slice(0, 5)
        .map((p) => ({
          label: `${p.name} ${p.city}`,
          sub: DATA.REGIONS[p.region].name,
          lat: p.lat,
          lon: p.lon,
          prefName: p.name
        }));

      if (localMatches.length > 0 && q.length <= 2) {
        renderDropdown(localMatches);
      }

      debounceTimer = window.setTimeout(() => {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          q
        )}&language=ja&count=6`;
        fetchJsonWithTimeout(url, 6000)
          .then((res) => {
            const remote = (res.results || []).map((r) => {
              const parts = [r.admin1, r.admin2, r.name].filter(Boolean);
              const dedup = parts.filter((v, idx) => parts.indexOf(v) === idx);
              return {
                label: dedup.join(" "),
                sub: r.country || "",
                lat: r.latitude,
                lon: r.longitude,
                prefName: r.admin1 || null
              };
            });
            const merged = [...localMatches];
            remote.forEach((rm) => {
              if (!merged.some((m) => Math.abs(m.lat - rm.lat) < 0.05 && Math.abs(m.lon - rm.lon) < 0.05)) {
                merged.push(rm);
              }
            });
            renderDropdown(merged.slice(0, 7));
          })
          .catch(() => {
            if (localMatches.length) renderDropdown(localMatches);
          });
      }, 260);
    });

    document.addEventListener("click", (e) => {
      if (dropdown && !dropdown.hidden && !e.target.closest(".search-wrap")) {
        closeDropdown();
      }
    });
  }

  function requestBrowserGeolocation(userTriggered) {
    const statusEl = $("#geo-status");
    const btn = $("#btn-locate");

    if (!navigator.geolocation) {
      if (statusEl) statusEl.textContent = "このブラウザは位置情報APIに対応していません（地名検索をご利用ください）";
      return;
    }

    if (statusEl) statusEl.textContent = "現在地の位置情報を取得しています...";
    if (btn) btn.disabled = true;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (btn) btn.disabled = false;
        const { latitude, longitude } = pos.coords;
        setLocation(latitude, longitude, null, null, "GPS現在地を取得しました");
      },
      (err) => {
        if (btn) btn.disabled = false;
        if (!userTriggered) return;
        let msg = "現在地を取得できませんでした。地名検索や都道府県選択をご利用ください。";
        if (err.code === 1) msg = "位置情報の許可がオフになっています。地名検索や地図クリックで指定できます。";
        else if (err.code === 3) msg = "位置情報の取得がタイムアウトしました。再度お試しください。";
        if (statusEl) statusEl.textContent = msg;
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  function setSeasonPreset(presetId) {
    state.seasonPresetId = presetId;
    $$("#season-pills .chip-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.preset === presetId);
    });

    const banner = $("#preview-banner");
    const bannerText = $("#preview-banner-text");
    const active = getActiveDate();
    if (banner) {
      banner.hidden = !active.isPreview;
      if (active.isPreview && bannerText) {
        bannerText.innerHTML = `<strong>季節プレビュー表示中：${escapeHtml(
          active.preset.label
        )}</strong>（実況の気象条件 × ${active.month}月${active.day}日の地域花粉プロファイルでシミュレーション表示しています）`;
      }
    }

    renderAllLocationOutputs();
    renderCalendarHeatmap(state.regionId);
  }

  // --------------------------------------------------------------------------
  // 4. Reverse Geocoding & Live Weather/Air Quality Fetching
  // --------------------------------------------------------------------------
  async function reverseGeocode(lat, lon) {
    try {
      const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(
        4
      )}&longitude=${lon.toFixed(4)}&localityLanguage=ja`;
      const data = await fetchJsonWithTimeout(bdcUrl, 5000);
      const pref = data.principalSubdivision || "";
      const locality = data.locality || data.city || "";
      const country = data.countryName || "";
      if (data.countryCode === "JP" && (pref || locality)) {
        const label = pref && locality && pref !== locality ? `${pref} ${locality}` : pref || locality;
        return { label, prefName: pref };
      }
      if (locality || pref || country) {
        const label = [country, pref, locality].filter((v, i, a) => v && a.indexOf(v) === i).join(" ");
        return { label, prefName: pref || null };
      }
    } catch (_) {}

    const resolved = MODEL.resolvePrefectureAndRegion(lat, lon, null);
    if (resolved.prefecture) {
      return {
        label: `${resolved.prefecture.name} ${resolved.prefecture.city}周辺`,
        prefName: resolved.prefecture.name
      };
    }
    return {
      label: `指定地点 (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`,
      prefName: null
    };
  }

  async function setLocation(lat, lon, labelOpt, prefHintOpt, statusText) {
    const seq = ++state.fetchSeq;
    state.lat = +Number(lat).toFixed(4);
    state.lon = +Number(lon).toFixed(4);
    state.selectedDayIndex = 0;

    const statusEl = $("#geo-status");
    if (statusEl && statusText) statusEl.textContent = statusText;

    let label = labelOpt;
    let prefName = prefHintOpt;
    if (!label) {
      const geo = await reverseGeocode(state.lat, state.lon);
      if (seq !== state.fetchSeq) return;
      label = geo.label;
      prefName = prefName || geo.prefName;
    }

    const resolved = MODEL.resolvePrefectureAndRegion(state.lat, state.lon, prefName);
    state.locationLabel = label;
    state.prefName = resolved.prefecture ? resolved.prefecture.name : prefName || "";
    state.regionId = resolved.region.id;
    state.forestFactor = resolved.forestFactor;

    // Sync Prefecture Select & Calendar Region Select
    const prefSelect = $("#pref-select");
    if (prefSelect && resolved.prefecture) {
      prefSelect.value = resolved.prefecture.code;
    }
    const calSelect = $("#cal-region-select");
    if (calSelect) {
      calSelect.value = state.regionId;
    }

    // Save last location
    try {
      window.localStorage.setItem(
        LAST_LOC_STORAGE,
        JSON.stringify({
          lat: state.lat,
          lon: state.lon,
          label: state.locationLabel,
          prefName: state.prefName
        })
      );
    } catch (_) {}

    // Move Leaflet map smoothly
    if (map) {
      map.setView([state.lat, state.lon], 10, { animate: true });
    }

    // Immediate header update while API loads
    $("#loc-name").textContent = state.locationLabel;
    $("#loc-meta").textContent = `${state.lat.toFixed(4)}°N, ${state.lon.toFixed(4)}°E · ${
      resolved.region.name
    } · 気象データ取得中...`;

    renderCalendarHeatmap(state.regionId);
    await fetchLiveDataForCurrentLocation(seq);
  }

  async function fetchLiveDataForCurrentLocation(seq) {
    const surrounding = MODEL.buildSurroundingCoords(state.lat, state.lon, 18);
    const lats = surrounding.map((p) => p.lat).join(",");
    const lons = surrounding.map((p) => p.lon).join(",");

    const centerUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${state.lat}&longitude=${state.lon}` +
      `&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m` +
      `&hourly=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max` +
      `&past_days=1&forecast_days=7&wind_speed_unit=ms&timezone=auto`;

    const surroundingUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
      `&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m` +
      `&wind_speed_unit=ms&timezone=auto`;

    const aqUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${state.lat}&longitude=${state.lon}` +
      `&current=pm2_5,pm10,dust,uv_index,european_aqi,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,ragweed_pollen` +
      `&timezone=auto`;

    const [centerRes, surrRes, aqRes] = await Promise.allSettled([
      fetchJsonWithTimeout(centerUrl, 9000),
      fetchJsonWithTimeout(surroundingUrl, 9000),
      fetchJsonWithTimeout(aqUrl, 9000)
    ]);

    if (seq !== state.fetchSeq) return;

    state.centerForecast = centerRes.status === "fulfilled" ? centerRes.value : buildOfflineFallbackForecast();
    if (surrRes.status === "fulfilled") {
      const arr = Array.isArray(surrRes.value) ? surrRes.value : [surrRes.value];
      state.surroundingBatch = surrounding.map((pt, idx) => ({
        ...pt,
        api: arr[idx] || null
      }));
    } else {
      state.surroundingBatch = surrounding.map((pt) => ({ ...pt, api: null }));
    }
    state.airQuality = aqRes.status === "fulfilled" ? aqRes.value : null;

    renderAllLocationOutputs();
  }

  function buildOfflineFallbackForecast() {
    const now = new Date();
    const days = [];
    const hourlyTimes = [];
    const hourlyTemp = [];
    const hourlyRh = [];
    const hourlyPrecip = [];
    const hourlyWx = [];
    const hourlyWind = [];
    const hourlyDir = [];

    for (let d = -1; d < 7; d++) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
        dt.getDate()
      ).padStart(2, "0")}`;
      days.push(iso);
      for (let h = 0; h < 24; h++) {
        hourlyTimes.push(`${iso}T${String(h).padStart(2, "0")}:00`);
        const diurnalTemp = 12 + Math.sin(((h - 8) / 24) * Math.PI * 2) * 5;
        hourlyTemp.push(+diurnalTemp.toFixed(1));
        hourlyRh.push(52);
        hourlyPrecip.push(0);
        hourlyWx.push(1);
        hourlyWind.push(3.2);
        hourlyDir.push(180);
      }
    }

    return {
      isFallback: true,
      elevation: 30,
      current: {
        time: hourlyTimes[24 + now.getHours()],
        temperature_2m: 15.0,
        relative_humidity_2m: 50,
        precipitation: 0,
        weather_code: 1,
        wind_speed_10m: 3.4,
        wind_direction_10m: 185
      },
      hourly: {
        time: hourlyTimes,
        temperature_2m: hourlyTemp,
        relative_humidity_2m: hourlyRh,
        precipitation: hourlyPrecip,
        weather_code: hourlyWx,
        wind_speed_10m: hourlyWind,
        wind_direction_10m: hourlyDir
      },
      daily: {
        time: days,
        weather_code: days.map(() => 1),
        temperature_2m_max: days.map(() => 17),
        temperature_2m_min: days.map(() => 8),
        precipitation_sum: days.map(() => 0),
        wind_speed_10m_max: days.map(() => 4.2)
      }
    };
  }

  // --------------------------------------------------------------------------
  // 5. Render Observatory Panel, Map, 24h Chart, 7-Day Forecast & Daily Care
  // --------------------------------------------------------------------------
  function getYesterdayPrecip() {
    const d = state.centerForecast?.daily;
    if (!d || !Array.isArray(d.precipitation_sum) || d.precipitation_sum.length < 2) return 0;
    return Number(d.precipitation_sum[0]) || 0;
  }

  function renderAllLocationOutputs() {
    const fc = state.centerForecast;
    if (!fc) return;

    const activeDate = getActiveDate();
    const cur = fc.current || {};
    const rainAfterBurst =
      getYesterdayPrecip() >= 2.0 && (Number(cur.precipitation) || 0) < 0.2;

    const evalResult = MODEL.evaluatePollen({
      regionId: state.regionId,
      forestFactor: state.forestFactor,
      elevation: fc.elevation || 30,
      month: activeDate.month,
      day: activeDate.day,
      hour: activeDate.hour,
      weather: {
        tempC: cur.temperature_2m,
        humidity: cur.relative_humidity_2m,
        windMs: cur.wind_speed_10m,
        precipitation: cur.precipitation,
        weatherCode: cur.weather_code
      },
      rainAfterBurst,
      camsEuropeCurrent: activeDate.isPreview ? null : state.airQuality?.current || null
    });

    const aqEval = MODEL.evaluateAirQuality(state.airQuality?.current || null);
    const regionObj = DATA.REGIONS[state.regionId] || DATA.REGIONS.kanto;
    const wxMeta = MODEL.getWeatherMeta(cur.weather_code);

    // Header & Meta
    $("#loc-name").textContent = state.locationLabel;
    const timeStamp = cur.time ? cur.time.replace("T", " ") : "";
    $("#loc-meta").textContent = `${state.lat.toFixed(4)}°N, ${state.lon.toFixed(4)}°E · ${
      regionObj.name
    }${fc.isFallback ? " · オフライン標準値" : ` · 観測 ${timeStamp}`}`;

    const modeTag = $("#data-mode-tag");
    if (modeTag) {
      if (evalResult.mode === "cams-live") modeTag.textContent = "欧州CAMS実測データ";
      else if (activeDate.isPreview) modeTag.textContent = `${activeDate.month}月プレビュー`;
      else modeTag.textContent = "実況気象×地域モデル";
    }

    // Circular Gauge & Risk Status
    const circumference = 2 * Math.PI * 46; // 289.03
    const progressEl = $("#gauge-progress");
    if (progressEl) {
      const pct = MODEL.clamp(evalResult.score, 2, 100) / 100;
      progressEl.style.strokeDashoffset = String(circumference * (1 - pct));
      progressEl.style.stroke = evalResult.risk.color;
    }

    $("#gauge-score").textContent = String(evalResult.score);
    const badgeEl = $("#risk-badge");
    if (badgeEl) {
      badgeEl.textContent = evalResult.risk.label;
      badgeEl.style.backgroundColor = evalResult.risk.color;
    }
    $("#risk-range").textContent =
      evalResult.mode === "cams-live"
        ? `実測合計 ${evalResult.estimatedGrains} grains/m³`
        : `${evalResult.risk.rangeLabel}（推定 ${evalResult.estimatedGrains}個/cm²）`;
    $("#risk-summary").textContent = evalResult.risk.summary;

    const burstEl = $("#burst-alert");
    if (burstEl) burstEl.hidden = !(rainAfterBurst && evalResult.score >= 18);

    // Weather Metrics
    $("#wx-temp").textContent = Number.isFinite(cur.temperature_2m)
      ? `${cur.temperature_2m.toFixed(1)} °C`
      : "-- °C";
    $("#wx-desc").textContent =
      (Number(cur.precipitation) || 0) > 0
        ? `${wxMeta.label} (${cur.precipitation.toFixed(1)}mm)`
        : wxMeta.label;

    const windMs = Number.isFinite(cur.wind_speed_10m) ? cur.wind_speed_10m : null;
    $("#wx-wind").textContent = windMs !== null ? `${windMs.toFixed(1)} m/s` : "-- m/s";
    $("#wx-wind-dir").textContent = `${MODEL.windDegToCompass(cur.wind_direction_10m)}の風`;

    const rh = Number.isFinite(cur.relative_humidity_2m) ? Math.round(cur.relative_humidity_2m) : null;
    $("#wx-humid").textContent = rh !== null ? `${rh} %` : "-- %";
    $("#wx-humid-note").textContent =
      rh === null ? "—" : rh <= 45 ? "乾燥・飛散増" : rh >= 75 ? "湿潤・飛散抑制" : "標準湿度";

    // Air Quality Metrics
    $("#aq-pm25").textContent = aqEval.pm25 !== null ? aqEval.pm25.toFixed(1) : "—";
    $("#aq-dust").textContent = aqEval.dust !== null ? aqEval.dust.toFixed(1) : "—";
    $("#aq-aqi").textContent = aqEval.aqi !== null ? `AQI ${Math.round(aqEval.aqi)}` : "—";
    $("#aq-uv").textContent = aqEval.uv !== null ? `UV ${aqEval.uv.toFixed(1)}` : "UV —";

    const aqPill = $("#aq-pill");
    if (aqPill) {
      aqPill.textContent = aqEval.adjuvantLabel;
      aqPill.className = `aq-pill is-${aqEval.adjuvantLevel === "unknown" ? "low" : aqEval.adjuvantLevel}`;
    }
    $("#aq-adjuvant-note").textContent = aqEval.adjuvantNote;

    // Active Pollen Breakdown (Top 5)
    $("#active-date-label").textContent = `${activeDate.month}月${activeDate.day}日基準`;
    const listEl = $("#active-pollen-list");
    if (listEl) {
      const top5 = evalResult.speciesBreakdown.slice(0, 5);
      const anyActive = top5.some((x) => x.score >= 4);
      if (!anyActive) {
        listEl.innerHTML = `<p style="margin:0;font-size:0.82rem;color:var(--ink-muted);">現在の季節（${activeDate.month}月）は主要花粉のオフシーズンです。上の「時期切替」から3月スギ最盛期・4月ヒノキ期・9月秋花粉期の飛散内訳をプレビューできます。</p>`;
      } else {
        listEl.innerHTML = top5
          .map((item) => {
            const barRisk = MODEL.scoreToRisk(item.score);
            const rightText =
              item.liveGrains !== null ? `${item.liveGrains}粒` : `${item.score}%`;
            return `
              <div class="active-pollen-row">
                <span class="active-pollen-name" title="${escapeHtml(item.species.name)}">${escapeHtml(
                  item.species.name
                )}</span>
                <div class="pollen-bar-track">
                  <div class="pollen-bar-fill" style="width:${Math.max(
                    3,
                    item.score
                  )}%;background:${barRisk.color};"></div>
                </div>
                <span class="active-pollen-score">${rightText}</span>
              </div>`;
          })
          .join("");
      }
    }

    // Store center evaluation for map & daily care
    state.lastCenterEval = evalResult;
    state.lastAqEval = aqEval;

    renderMapOverlays();
    renderWeekForecast();
    buildHourlySeriesForDay(state.selectedDayIndex);
    drawHourlyChart();
    renderDailyCare(evalResult, aqEval);
  }

  function renderMapOverlays() {
    if (!map || !mapOverlayGroup || !state.lastCenterEval) return;
    mapOverlayGroup.clearLayers();

    const activeDate = getActiveDate();
    const centerEval = state.lastCenterEval;
    const centerCur = state.centerForecast?.current || {};
    const aqEval = state.lastAqEval;

    // 10km & 25km subtle radar rings
    const ringStyle = {
      color: getCssVar("--brand-leaf") || "#2E7D5B",
      weight: 1.2,
      opacity: 0.45,
      dashArray: "5 5",
      fillOpacity: 0
    };
    window.L.circle([state.lat, state.lon], { ...ringStyle, radius: 10000 }).addTo(mapOverlayGroup);
    window.L.circle([state.lat, state.lon], { ...ringStyle, radius: 25000 }).addTo(mapOverlayGroup);

    const ringLabel = $("#map-ring-label");

    if (state.mapLayerMode === "aq") {
      // Air quality PM2.5/Dust concentric impact overlay
      if (ringLabel) ringLabel.textContent = "PM2.5・黄砂アジュバント影響範囲（半径 10 km / 25 km）";
      const aqColor =
        aqEval?.adjuvantLevel === "high"
          ? "#B8293D"
          : aqEval?.adjuvantLevel === "moderate"
          ? "#C88918"
          : "#2E8B67";

      window.L.circle([state.lat, state.lon], {
        radius: 22000,
        color: aqColor,
        weight: 1.5,
        fillColor: aqColor,
        fillOpacity: 0.16
      }).addTo(mapOverlayGroup);

      const centerIcon = window.L.divIcon({
        className: "",
        iconSize: [52, 52],
        iconAnchor: [26, 26],
        html: `<div class="pollen-pin pollen-pin-center" style="width:52px;height:52px;background:${aqColor};">
          <span>${aqEval?.pm25 !== null ? Math.round(aqEval.pm25) : "--"}</span>
          <span class="pollen-pin-dir">PM2.5</span>
        </div>`
      });
      window.L.marker([state.lat, state.lon], { icon: centerIcon })
        .bindPopup(
          `<strong>${escapeHtml(state.locationLabel)}</strong><br/>` +
            `PM2.5：${aqEval?.pm25 !== null ? aqEval.pm25.toFixed(1) + " μg/m³" : "—"}<br/>` +
            `黄砂・砂塵：${aqEval?.dust !== null ? aqEval.dust.toFixed(1) + " μg/m³" : "—"}<br/>` +
            `判定：${escapeHtml(aqEval?.adjuvantLabel || "—")}`
        )
        .addTo(mapOverlayGroup);
      return;
    }

    if (ringLabel) {
      ringLabel.textContent =
        state.mapLayerMode === "wind"
          ? "同心円：10 km / 25 km · 矢印＝風の吹く向き（花粉の飛来方向）"
          : "同心円：半径 10 km / 25 km（周辺8方位ライブ気象反映）";
    }

    // Center severity glow circle
    window.L.circle([state.lat, state.lon], {
      radius: 9500,
      color: centerEval.risk.color,
      weight: 1.5,
      fillColor: centerEval.risk.color,
      fillOpacity: 0.2
    }).addTo(mapOverlayGroup);

    // 8 Surrounding Points
    (state.surroundingBatch || []).forEach((pt) => {
      const apiCur = pt.api?.current || centerCur;
      const elev = pt.api?.elevation || 30;
      const ptEval = MODEL.evaluatePollen({
        regionId: state.regionId,
        forestFactor: state.forestFactor,
        elevation: elev,
        month: activeDate.month,
        day: activeDate.day,
        hour: activeDate.hour,
        weather: {
          tempC: apiCur.temperature_2m,
          humidity: apiCur.relative_humidity_2m,
          windMs: apiCur.wind_speed_10m,
          precipitation: apiCur.precipitation,
          weatherCode: apiCur.weather_code
        },
        rainAfterBurst: centerEval.rainAfterBurst
      });

      // Soft dispersion circle around each directional point
      window.L.circle([pt.lat, pt.lon], {
        radius: 7500,
        color: ptEval.risk.color,
        weight: 1,
        opacity: 0.45,
        fillColor: ptEval.risk.color,
        fillOpacity: 0.14
      }).addTo(mapOverlayGroup);

      const windToDeg = ((Number(apiCur.wind_direction_10m) || 0) + 180) % 360;
      const windSpeed = Number.isFinite(apiCur.wind_speed_10m)
        ? apiCur.wind_speed_10m.toFixed(1)
        : "—";

      const iconHtml =
        state.mapLayerMode === "wind"
          ? `<div class="pollen-pin pollen-pin-sub" style="background:${ptEval.risk.color};">
               <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="transform:rotate(${windToDeg}deg);">
                 <path d="M12 19V5M5 12l7-7 7 7"/>
               </svg>
               <span class="pollen-pin-dir">${windSpeed}m</span>
             </div>`
          : `<div class="pollen-pin pollen-pin-sub" style="background:${ptEval.risk.color};">
               <span>${ptEval.score}</span>
               <span class="pollen-pin-dir">${pt.label}</span>
             </div>`;

      const markerIcon = window.L.divIcon({
        className: "",
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        html: iconHtml
      });

      const topSp = ptEval.speciesBreakdown[0]?.species?.name || "—";
      const popupHtml =
        `<strong>中心から${pt.label} 約${pt.distanceKm}km</strong><br/>` +
        `飛散指数：<b>${ptEval.score}</b>（${escapeHtml(ptEval.risk.label)}）<br/>` +
        `主花粉：${escapeHtml(topSp)}<br/>` +
        `気温 ${Number.isFinite(apiCur.temperature_2m) ? apiCur.temperature_2m.toFixed(1) : "—"}°C · ` +
        `風 ${MODEL.windDegToCompass(apiCur.wind_direction_10m)} ${windSpeed} m/s · ` +
        `標高 ${Math.round(elev)}m`;

      window.L.marker([pt.lat, pt.lon], { icon: markerIcon })
        .bindPopup(popupHtml)
        .addTo(mapOverlayGroup);
    });

    // Center Main Pin
    const centerIcon = window.L.divIcon({
      className: "",
      iconSize: [46, 46],
      iconAnchor: [23, 23],
      html: `<div class="pollen-pin pollen-pin-center" style="background:${centerEval.risk.color};">
        <span>${centerEval.score}</span>
        <span class="pollen-pin-dir">現在地</span>
      </div>`
    });
    window.L.marker([state.lat, state.lon], { icon: centerIcon, zIndexOffset: 500 })
      .bindPopup(
        `<strong>${escapeHtml(state.locationLabel)}</strong><br/>` +
          `飛散指数：<b>${centerEval.score}</b>（${escapeHtml(centerEval.risk.label)}）<br/>` +
          `風向：${MODEL.windDegToCompass(centerCur.wind_direction_10m)} ${
            Number.isFinite(centerCur.wind_speed_10m) ? centerCur.wind_speed_10m.toFixed(1) : "—"
          } m/s`
      )
      .addTo(mapOverlayGroup);
  }

  // --------------------------------------------------------------------------
  // 6. 7-Day Forecast & 24-Hour Curve Chart
  // --------------------------------------------------------------------------
  function renderWeekForecast() {
    const fc = state.centerForecast;
    const listEl = $("#week-list");
    if (!fc?.daily || !listEl) return;

    const activeDate = getActiveDate();
    // daily[0] is yesterday (past_days=1); daily[1..7] are today + next 6 days
    const offset = fc.daily.time.length >= 8 ? 1 : 0;
    const count = Math.min(7, fc.daily.time.length - offset);

    const rowsHtml = [];
    for (let i = 0; i < count; i++) {
      const idx = i + offset;
      const iso = fc.daily.time[idx];
      const prevPrecip = idx > 0 ? Number(fc.daily.precipitation_sum[idx - 1]) || 0 : 0;
      const dayPrecip = Number(fc.daily.precipitation_sum[idx]) || 0;
      const tMax = fc.daily.temperature_2m_max[idx];
      const tMin = fc.daily.temperature_2m_min[idx];
      const wMax = fc.daily.wind_speed_10m_max[idx];
      const wxCode = fc.daily.weather_code[idx];
      const wx = MODEL.getWeatherMeta(wxCode);

      // Compute date for this day (advance from activeDate in preview mode too)
      const baseDt = new Date(activeDate.year, activeDate.month - 1, activeDate.day + i);
      const rainAfterBurst = prevPrecip >= 2.0 && dayPrecip < 0.8;

      const dayEval = MODEL.evaluatePollen({
        regionId: state.regionId,
        forestFactor: state.forestFactor,
        elevation: fc.elevation || 30,
        month: baseDt.getMonth() + 1,
        day: baseDt.getDate(),
        hour: 13,
        weather: {
          tempC: Number.isFinite(tMax) ? (tMax + (tMin ?? tMax)) / 2 + 2 : 15,
          humidity: dayPrecip >= 2 ? 84 : 52,
          windMs: Number.isFinite(wMax) ? wMax * 0.72 : 3.2,
          precipitation: dayPrecip >= 4 ? 2.2 : dayPrecip >= 1 ? 0.6 : 0,
          weatherCode: wxCode
        },
        rainAfterBurst
      });

      const dateLabel = activeDate.isPreview
        ? `${baseDt.getMonth() + 1}/${baseDt.getDate()}${i === 0 ? "(基準)" : ""}`
        : formatWeekday(iso, i);

      rowsHtml.push(`
        <button type="button" class="week-day-row ${i === state.selectedDayIndex ? "is-selected" : ""}" data-day="${i}">
          <span class="week-date">${escapeHtml(dateLabel)}</span>
          <span class="week-wx">${escapeHtml(wx.label)}</span>
          <div class="pollen-bar-track">
            <div class="pollen-bar-fill" style="width:${Math.max(4, dayEval.score)}%;background:${dayEval.risk.color};"></div>
          </div>
          <span class="week-temps">${Math.round(tMax ?? 0)}°/${Math.round(tMin ?? 0)}°</span>
          <span class="week-risk-pill" style="background:${dayEval.risk.color};">${escapeHtml(dayEval.risk.shortLabel)}</span>
        </button>
      `);
    }

    listEl.innerHTML = rowsHtml.join("");
    $$(".week-day-row", listEl).forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedDayIndex = Number(btn.dataset.day);
        $$(".week-day-row", listEl).forEach((b) =>
          b.classList.toggle("is-selected", Number(b.dataset.day) === state.selectedDayIndex)
        );
        buildHourlySeriesForDay(state.selectedDayIndex);
        drawHourlyChart();
      });
    });
  }

  function buildHourlySeriesForDay(dayIdx) {
    const fc = state.centerForecast;
    if (!fc?.hourly || !fc?.daily) {
      state.hourlyPoints = [];
      return;
    }

    const offsetDays = fc.daily.time.length >= 8 ? 1 : 0;
    const startHourIdx = (dayIdx + offsetDays) * 24;
    const activeDate = getActiveDate();
    const baseDt = new Date(activeDate.year, activeDate.month - 1, activeDate.day + dayIdx);
    const prevPrecip =
      dayIdx + offsetDays > 0
        ? Number(fc.daily.precipitation_sum[dayIdx + offsetDays - 1]) || 0
        : 0;

    const points = [];
    for (let h = 0; h < 24; h++) {
      const idx = startHourIdx + h;
      if (idx >= fc.hourly.time.length) break;
      const tempC = fc.hourly.temperature_2m[idx];
      const humidity = fc.hourly.relative_humidity_2m[idx];
      const windMs = fc.hourly.wind_speed_10m[idx];
      const precipitation = fc.hourly.precipitation[idx];
      const weatherCode = fc.hourly.weather_code[idx];
      const rainAfterBurst = prevPrecip >= 2.0 && (Number(precipitation) || 0) < 0.2;

      const ev = MODEL.evaluatePollen({
        regionId: state.regionId,
        forestFactor: state.forestFactor,
        elevation: fc.elevation || 30,
        month: baseDt.getMonth() + 1,
        day: baseDt.getDate(),
        hour: h,
        weather: { tempC, humidity, windMs, precipitation, weatherCode },
        rainAfterBurst
      });

      points.push({
        hour: h,
        score: ev.score,
        risk: ev.risk,
        tempC,
        humidity,
        windMs,
        precipitation,
        wx: MODEL.getWeatherMeta(weatherCode)
      });
    }

    state.hourlyPoints = points;
    const titleEl = $("#hourly-chart-title");
    if (titleEl) {
      const dLabel = activeDate.isPreview
        ? `${baseDt.getMonth() + 1}月${baseDt.getDate()}日（プレビュー）`
        : dayIdx === 0
        ? "今日"
        : dayIdx === 1
        ? "明日"
        : `${baseDt.getMonth() + 1}月${baseDt.getDate()}日`;
      titleEl.textContent = `${dLabel}の時間帯別 花粉飛散リスク推移`;
    }
  }

  function drawHourlyChart() {
    const canvas = $("#hourly-chart");
    if (!canvas) return;
    const pts = state.hourlyPoints;
    const ctx = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const W = rect.width;
    const H = rect.height;
    const pad = { top: 20, right: 16, bottom: 30, left: 36 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    ctx.clearRect(0, 0, W, H);
    if (!pts.length) return;

    const inkMuted = getCssVar("--ink-muted") || "#687a70";
    const hairline = getCssVar("--border-hairline") || "rgba(28,49,39,0.12)";
    const leafColor = getCssVar("--brand-leaf") || "#2e7d5b";

    const xOf = (h) => pad.left + (h / 23) * plotW;
    const yOf = (s) => pad.top + plotH - (MODEL.clamp(s, 0, 100) / 100) * plotH;

    // Shaded classic Japan peak windows (11-14h & 17-19h)
    ctx.fillStyle = "rgba(198, 134, 24, 0.08)";
    ctx.fillRect(xOf(11), pad.top, xOf(14) - xOf(11), plotH);
    ctx.fillRect(xOf(17), pad.top, xOf(19) - xOf(17), plotH);

    // Peak labels
    ctx.fillStyle = inkMuted;
    ctx.font = '600 10px "Noto Sans JP", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("昼ピーク", (xOf(11) + xOf(14)) / 2, pad.top + 11);
    ctx.fillText("夕方", (xOf(17) + xOf(19)) / 2, pad.top + 11);

    // Horizontal grid lines (0, 25, 50, 75, 100)
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = "right";
    [0, 25, 50, 75, 100].forEach((val) => {
      const y = yOf(val);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(W - pad.right, y);
      ctx.stroke();
      ctx.fillStyle = inkMuted;
      ctx.fillText(String(val), pad.left - 7, y + 3.5);
    });

    // X-axis hour ticks
    ctx.textAlign = "center";
    [0, 3, 6, 9, 12, 15, 18, 21, 23].forEach((h) => {
      ctx.fillStyle = inkMuted;
      ctx.fillText(`${h}時`, xOf(h), H - 8);
    });

    // Determine dominant stroke color from max score of the day
    const peakScore = Math.max(...pts.map((p) => p.score));
    const lineColor = MODEL.scoreToRisk(peakScore).color;

    // Area fill
    const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
    grad.addColorStop(0, lineColor + "55");
    grad.addColorStop(1, lineColor + "05");

    ctx.beginPath();
    ctx.moveTo(xOf(pts[0].hour), pad.top + plotH);
    pts.forEach((p, idx) => {
      const x = xOf(p.hour);
      const y = yOf(p.score);
      if (idx === 0) ctx.lineTo(x, y);
      else {
        const prev = pts[idx - 1];
        const cx = (xOf(prev.hour) + x) / 2;
        ctx.bezierCurveTo(cx, yOf(prev.score), cx, y, x, y);
      }
    });
    ctx.lineTo(xOf(pts[pts.length - 1].hour), pad.top + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Main stroke line
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const x = xOf(p.hour);
      const y = yOf(p.score);
      if (idx === 0) ctx.moveTo(x, y);
      else {
        const prev = pts[idx - 1];
        const cx = (xOf(prev.hour) + x) / 2;
        ctx.bezierCurveTo(cx, yOf(prev.score), cx, y, x, y);
      }
    });
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Current hour marker (only when day 0 and live mode)
    const activeDate = getActiveDate();
    const curHour = activeDate.isPreview ? 13 : new Date().getHours();
    if (state.selectedDayIndex === 0 && pts[curHour]) {
      const cp = pts[curHour];
      const cx = xOf(cp.hour);
      const cy = yOf(cp.score);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = leafColor;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx, pad.top);
      ctx.lineTo(cx, pad.top + plotH);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fillStyle = cp.risk.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
    }

    // Hover highlight
    if (state.hourlyHoverIdx >= 0 && pts[state.hourlyHoverIdx]) {
      const hp = pts[state.hourlyHoverIdx];
      const hx = xOf(hp.hour);
      const hy = yOf(hp.score);

      ctx.strokeStyle = inkMuted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, pad.top);
      ctx.lineTo(hx, pad.top + plotH);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hx, hy, 6, 0, Math.PI * 2);
      ctx.fillStyle = hp.risk.color;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
    }
  }

  function initHourlyChartInteraction() {
    const canvas = $("#hourly-chart");
    const readout = $("#hourly-readout");
    if (!canvas) return;

    function updateHover(clientX) {
      const rect = canvas.getBoundingClientRect();
      const padLeft = 36;
      const padRight = 16;
      const ratio = MODEL.clamp((clientX - rect.left - padLeft) / (rect.width - padLeft - padRight), 0, 1);
      const idx = Math.round(ratio * 23);
      if (idx !== state.hourlyHoverIdx && state.hourlyPoints[idx]) {
        state.hourlyHoverIdx = idx;
        const p = state.hourlyPoints[idx];
        if (readout) {
          readout.textContent = `${p.hour}:00 · 指数 ${p.score}（${p.risk.label}）· ${p.wx.label} ${
            Number.isFinite(p.tempC) ? p.tempC.toFixed(1) + "°C" : ""
          } · 風 ${Number.isFinite(p.windMs) ? p.windMs.toFixed(1) + "m/s" : "—"}`;
        }
        drawHourlyChart();
      }
    }

    canvas.addEventListener("mousemove", (e) => updateHover(e.clientX));
    canvas.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches[0]) updateHover(e.touches[0].clientX);
      },
      { passive: true }
    );
    canvas.addEventListener("mouseleave", () => {
      state.hourlyHoverIdx = -1;
      if (readout) readout.textContent = "グラフにカーソルを合わせて時間別の風・気温を確認";
      drawHourlyChart();
    });
  }

  // --------------------------------------------------------------------------
  // 7. Pollen Types Encyclopedia & 12-Month Regional Calendar Heatmap
  // --------------------------------------------------------------------------
  function initPollenGuide() {
    const regionSelect = $("#cal-region-select");
    if (regionSelect) {
      Object.values(DATA.REGIONS).forEach((r) => {
        const opt = document.createElement("option");
        opt.value = r.id;
        opt.textContent = `${r.name}エリア`;
        regionSelect.appendChild(opt);
      });
      regionSelect.value = state.regionId;
      regionSelect.addEventListener("change", () => {
        renderCalendarHeatmap(regionSelect.value);
      });
    }

    $$("#pollen-filter-chips .chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.pollenFilter = btn.dataset.season;
        $$("#pollen-filter-chips .chip-btn").forEach((b) =>
          b.classList.toggle("is-active", b === btn)
        );
        renderPollenCards();
      });
    });

    renderCalendarHeatmap(state.regionId);
    renderPollenCards();
  }

  function renderCalendarHeatmap(regionId) {
    const table = $("#calendar-table");
    const noteEl = $("#cal-region-note");
    if (!table) return;

    const activeDate = getActiveDate();
    const curMonth = activeDate.month; // 1..12
    const region = DATA.REGIONS[regionId] || DATA.REGIONS.kanto;

    let headCells = `<th style="text-align:left;padding-left:6px;">花粉の種類</th>`;
    for (let m = 1; m <= 12; m++) {
      headCells += `<th class="${m === curMonth ? "is-current-month" : ""}">${m}月</th>`;
    }

    const bodyRows = DATA.POLLEN_SPECIES.map((sp) => {
      const arr = sp.regionalMonthly[regionId] || sp.regionalMonthly.kanto;
      const cells = arr
        .map((val, idx) => {
          const m = idx + 1;
          const isCur = m === curMonth;
          let bg = "var(--bg-page)";
          let fg = "var(--ink-muted)";
          let symbol = "—";
          if (val >= 75) {
            bg = "rgba(184, 41, 61, 0.86)";
            fg = "#fff";
            symbol = "◎";
          } else if (val >= 45) {
            bg = "rgba(217, 98, 38, 0.80)";
            fg = "#fff";
            symbol = "●";
          } else if (val >= 20) {
            bg = "rgba(200, 137, 24, 0.55)";
            fg = "var(--ink-primary)";
            symbol = "▲";
          } else if (val >= 5) {
            bg = "rgba(94, 158, 60, 0.28)";
            fg = "var(--ink-primary)";
            symbol = "・";
          }
          return `<td class="cal-heat-cell ${isCur ? "is-current-col" : ""}" style="background:${bg};color:${fg};" title="${escapeHtml(
            sp.name
          )} ${m}月（飛散目安 ${val}/100）">${symbol}</td>`;
        })
        .join("");
      return `<tr><td class="cal-species-cell">${escapeHtml(sp.name)}</td>${cells}</tr>`;
    }).join("");

    table.innerHTML = `<thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody>`;
    if (noteEl) {
      noteEl.textContent = `【${region.name}の特徴】${region.note}（凡例：◎ 最盛期 / ● 多い / ▲ やや多い / ・ 少量 / 緑枠＝表示中の月）`;
    }
  }

  function renderPollenCards() {
    const grid = $("#pollen-grid");
    if (!grid) return;

    const list = DATA.POLLEN_SPECIES.filter(
      (sp) => state.pollenFilter === "all" || sp.seasonTag === state.pollenFilter
    );

    grid.innerHTML = list
      .map((sp) => {
        const oasChips = sp.oasFoods
          .map((f) => `<span class="oas-chip">${escapeHtml(f)}</span>`)
          .join("");
        return `
          <article class="pollen-card">
            <div class="pollen-card-top">
              <div class="pollen-emblem" style="color:${sp.color};">${sp.svg}</div>
              <div class="pollen-card-title-wrap">
                <h4 class="pollen-card-name">
                  ${escapeHtml(sp.name)}
                  <span class="season-tag">${escapeHtml(sp.seasonLabel)}</span>
                </h4>
                <div class="pollen-card-latin">${escapeHtml(sp.latin)} · ${escapeHtml(sp.family)}</div>
              </div>
            </div>
            <div class="pollen-specs">
              <div>
                <span class="pollen-spec-label">花粉粒子サイズ</span>
                <strong>${escapeHtml(sp.sizeUm)}</strong>
              </div>
              <div>
                <span class="pollen-spec-label">主な飛散距離</span>
                <strong>${escapeHtml(sp.flightRange)}</strong>
              </div>
            </div>
            <p class="pollen-detail-line"><strong>症状の傾向：</strong>${escapeHtml(sp.symptoms)}</p>
            <p class="pollen-detail-line"><strong>生育・飛散エリア：</strong>${escapeHtml(sp.habitat)}</p>
            <div class="oas-row">
              <span class="oas-label">OAS注意食品：</span>
              ${oasChips}
            </div>
            <p class="pollen-tip"><strong>対処ポイント：</strong>${escapeHtml(sp.tip)}</p>
          </article>
        `;
      })
      .join("");
  }

  // --------------------------------------------------------------------------
  // 8. Medication Guide, Interactive Finder & 2D Scatter Chart
  // --------------------------------------------------------------------------
  function initMedicineGuide() {
    // Interactive Finder Controls
    $$("#finder-symptoms .toggle-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sym = btn.dataset.symptom;
        if (state.finder.symptoms.has(sym)) {
          if (state.finder.symptoms.size > 1) state.finder.symptoms.delete(sym);
        } else {
          state.finder.symptoms.add(sym);
        }
        $$("#finder-symptoms .toggle-pill").forEach((b) =>
          b.classList.toggle("is-active", state.finder.symptoms.has(b.dataset.symptom))
        );
        renderMedicineFinder();
      });
    });

    $$("#finder-drowsy .toggle-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.finder.drowsyPref = btn.dataset.drowsy;
        $$("#finder-drowsy .toggle-pill").forEach((b) =>
          b.classList.toggle("is-active", b === btn)
        );
        renderMedicineFinder();
      });
    });

    $$("#finder-source .toggle-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.finder.sourcePref = btn.dataset.source;
        $$("#finder-source .toggle-pill").forEach((b) =>
          b.classList.toggle("is-active", b === btn)
        );
        renderMedicineFinder();
      });
    });

    // Medication Category Tabs
    $$("#med-tabs .med-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.medTab;
        $$("#med-tabs .med-tab-btn").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        ["oral", "nasal", "eye", "clinical"].forEach((id) => {
          const pane = $(`#med-pane-${id}`);
          if (pane) pane.hidden = id !== target;
        });
        if (target === "oral") {
          window.requestAnimationFrame(drawScatterChart);
        }
      });
    });

    // Scatter Canvas Click Selection
    const scatterCanvas = $("#med-scatter-canvas");
    scatterCanvas?.addEventListener("click", (e) => {
      const rect = scatterCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      let nearest = null;
      let bestDist = 26;
      for (const t of state.scatterTargets) {
        const d = Math.hypot(t.x - x, t.y - y);
        if (d < bestDist) {
          bestDist = d;
          nearest = t;
        }
      }
      if (nearest) {
        selectAntihistamine(nearest.id);
      }
    });

    renderMedicineFinder();
    renderAntihistamineTable();
    selectAntihistamine(state.selectedAntihistamineId);
    renderSpecialOralCards();
    renderNasalSprayCards();
    renderEyeDropCards();
    renderClinicalCards();
  }

  function renderMedicineFinder() {
    const out = $("#finder-result");
    if (!out) return;

    const rec = MODEL.recommendMedicines({
      symptoms: Array.from(state.finder.symptoms),
      drowsyPref: state.finder.drowsyPref,
      sourcePref: state.finder.sourcePref
    });

    const pillarsHtml = rec.pillars
      .map(
        (p) => `
        <div class="pillar-block">
          <div class="pillar-role">${escapeHtml(p.role)}</div>
          <h4 class="pillar-title">${escapeHtml(p.title)}</h4>
          ${p.items
            .map(
              (item) => `
              <div class="pillar-item">
                <div class="pillar-item-name">${escapeHtml(item.name)}</div>
                <div class="pillar-item-meta">${escapeHtml(item.meta)}</div>
                <p class="pillar-item-note">${escapeHtml(item.note)}</p>
              </div>`
            )
            .join("")}
        </div>`
      )
      .join("");

    out.innerHTML = `
      <p class="finder-combo-summary">${escapeHtml(rec.comboSummary)}</p>
      ${pillarsHtml}
    `;
  }

  function selectAntihistamine(id) {
    state.selectedAntihistamineId = id;
    const med = DATA.ANTIHISTAMINES.find((m) => m.id === id) || DATA.ANTIHISTAMINES[0];

    $$("#med-table-body tr").forEach((tr) => {
      tr.classList.toggle("is-selected", tr.dataset.medId === med.id);
    });

    const card = $("#med-detail-card");
    if (card) {
      card.innerHTML = `
        <span class="med-badge ${med.hasOtc ? "" : "is-neutral"}">${
          med.hasOtc ? "市販薬（OTC）あり" : "医療機関の処方専用"
        }</span>
        <h4 class="med-detail-title">${escapeHtml(med.rxName)}（${escapeHtml(med.generic)}）</h4>
        <div class="med-detail-sub">主な市販薬：${escapeHtml(med.otcName)}</div>
        <div class="med-stat-bars">
          <div class="med-stat-row">
            <span>効果の強さ</span>
            <div class="pollen-bar-track"><div class="pollen-bar-fill" style="width:${
              (med.efficacy / 5) * 100
            }%;background:var(--brand-ochre);"></div></div>
            <span class="mono">${med.efficacy.toFixed(1)}/5</span>
          </div>
          <div class="med-stat-row">
            <span>眠気の少なさ</span>
            <div class="pollen-bar-track"><div class="pollen-bar-fill" style="width:${
              (med.nonDrowsy / 5) * 100
            }%;background:var(--brand-leaf);"></div></div>
            <span class="mono">${med.nonDrowsy.toFixed(1)}/5</span>
          </div>
        </div>
        <p class="med-info-body"><strong>服用：</strong>${escapeHtml(med.freq)}（${escapeHtml(
          med.meal
        )}）</p>
        <p class="med-info-body"><strong>運転注意：</strong><span class="driving-badge ${
          med.drivingLevel
        }">${escapeHtml(med.driving)}</span></p>
        <p class="med-info-body">${escapeHtml(med.summary)}</p>
        <p class="med-info-meta"><strong>注意点：</strong>${escapeHtml(med.caution)}</p>
      `;
    }

    drawScatterChart();
  }

  function renderAntihistamineTable() {
    const tbody = $("#med-table-body");
    if (!tbody) return;
    tbody.innerHTML = DATA.ANTIHISTAMINES.map(
      (m) => `
      <tr data-med-id="${m.id}">
        <td><strong>${escapeHtml(m.generic)}</strong></td>
        <td>
          <div>処方：<strong>${escapeHtml(m.rxName)}</strong></div>
          <div style="font-size:0.78rem;color:var(--ink-muted);">市販：${escapeHtml(m.otcName)}</div>
        </td>
        <td>
          <div>${escapeHtml(m.freq)}</div>
          <div style="font-size:0.77rem;color:var(--ink-muted);">${escapeHtml(m.meal)}</div>
        </td>
        <td><span class="driving-badge ${m.drivingLevel}">${escapeHtml(m.driving)}</span></td>
        <td>${escapeHtml(m.summary)}</td>
      </tr>`
    ).join("");

    $$("tr", tbody).forEach((tr) => {
      tr.addEventListener("click", () => selectAntihistamine(tr.dataset.medId));
    });
  }

  function drawScatterChart() {
    const canvas = $("#med-scatter-canvas");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 60 || rect.height < 60) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const W = rect.width;
    const H = rect.height;
    const pad = { top: 24, right: 26, bottom: 38, left: 46 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const inkPrimary = getCssVar("--ink-primary") || "#1c3127";
    const inkMuted = getCssVar("--ink-muted") || "#687a70";
    const hairline = getCssVar("--border-hairline") || "rgba(28,49,39,0.12)";
    const leaf = getCssVar("--brand-leaf") || "#2e7d5b";
    const ochre = getCssVar("--brand-ochre") || "#c68618";

    ctx.clearRect(0, 0, W, H);

    // X: nonDrowsy (1.5..5.2), Y: efficacy (2.2..5.1)
    const xOf = (v) => pad.left + ((v - 1.5) / (5.2 - 1.5)) * plotW;
    const yOf = (v) => pad.top + plotH - ((v - 2.2) / (5.1 - 2.2)) * plotH;

    // Upper-right sweet spot shading (low drowsiness + high efficacy)
    ctx.fillStyle = "rgba(46, 125, 91, 0.08)";
    ctx.fillRect(xOf(3.8), pad.top, xOf(5.2) - xOf(3.8), yOf(3.5) - pad.top);

    ctx.fillStyle = leaf;
    ctx.font = '600 10px "Noto Sans JP", sans-serif';
    ctx.textAlign = "right";
    ctx.fillText("眠気少なく高効果ゾーン", xOf(5.15), pad.top + 13);

    // Grid lines
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    [2, 3, 4, 5].forEach((xv) => {
      const x = xOf(xv);
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();
    });
    [2.5, 3.0, 3.5, 4.0, 4.5, 5.0].forEach((yv) => {
      const y = yOf(yv);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(W - pad.right, y);
      ctx.stroke();
    });

    // Axis titles
    ctx.fillStyle = inkMuted;
    ctx.font = '600 11px "Noto Sans JP", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("← 眠気が出やすい　　眠気の少なさ（運転しやすさ）　　眠気極めて少ない →", pad.left + plotW / 2, H - 10);

    ctx.save();
    ctx.translate(14, pad.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("効果の強さ（目安） →", 0, 0);
    ctx.restore();

    // Label nudges to avoid overlaps
    const labelOffsets = {
      fexofenadine: { dx: -14, dy: -6, align: "right" },
      loratadine: { dx: -14, dy: 14, align: "right" },
      bilastine: { dx: -12, dy: 4, align: "right" },
      desloratadine: { dx: -12, dy: 4, align: "right" },
      epinastine: { dx: 12, dy: 4, align: "left" },
      bepotastine: { dx: -12, dy: 14, align: "right" },
      cetirizine: { dx: -12, dy: 14, align: "right" },
      levocetirizine: { dx: 12, dy: 4, align: "left" },
      olopatadine: { dx: 12, dy: 4, align: "left" },
      rupatadine: { dx: 12, dy: 14, align: "left" }
    };

    const targets = [];
    DATA.ANTIHISTAMINES.forEach((m) => {
      const x = xOf(m.nonDrowsy);
      const y = yOf(m.efficacy);
      const isSelected = m.id === state.selectedAntihistamineId;
      const color = m.hasOtc ? leaf : ochre;

      if (isSelected) {
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.fillStyle = color + "33";
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(x, y, isSelected ? 7.5 : 6, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#fff";
      ctx.stroke();

      const off = labelOffsets[m.id] || { dx: 9, dy: 4, align: "left" };
      ctx.font = `${isSelected ? "700" : "500"} 11px "Noto Sans JP", sans-serif`;
      ctx.fillStyle = isSelected ? inkPrimary : inkMuted;
      ctx.textAlign = off.align;
      ctx.fillText(m.rxName, x + off.dx, y + off.dy);

      targets.push({ id: m.id, x, y });
    });

    state.scatterTargets = targets;
  }

  function renderSpecialOralCards() {
    const grid = $("#special-oral-grid");
    if (!grid) return;
    grid.innerHTML = DATA.SPECIAL_ORAL_MEDS.map(
      (m) => `
      <article class="med-info-card">
        <span class="med-badge is-neutral">${escapeHtml(m.category)} · ${escapeHtml(m.otc)}</span>
        <h3>${escapeHtml(m.name)}</h3>
        <p class="med-info-meta"><strong>代表薬：</strong>${escapeHtml(m.examples)} ／ <strong>眠気：</strong>${escapeHtml(m.drowsiness)}</p>
        <p class="med-info-body"><strong>向いている症状：</strong>${escapeHtml(m.bestFor)}</p>
        <p class="med-info-body">${escapeHtml(m.desc)}</p>
        <p class="med-info-meta"><strong>注意点：</strong>${escapeHtml(m.caution)}</p>
      </article>`
    ).join("");
  }

  function renderNasalSprayCards() {
    const grid = $("#nasal-spray-grid");
    if (!grid) return;
    grid.innerHTML = DATA.NASAL_SPRAYS.map(
      (s) => `
      <article class="med-info-card ${s.badgeType === "warning" ? "is-warning" : ""}">
        <span class="med-badge ${s.badgeType === "warning" ? "is-warning" : s.badgeType === "neutral" ? "is-neutral" : ""}">${escapeHtml(
          s.badge
        )}</span>
        <h3>${escapeHtml(s.name)}</h3>
        <p class="med-info-meta"><strong>主な成分：</strong>${escapeHtml(s.ingredients)}</p>
        <p class="med-info-meta"><strong>代表製品：</strong>${escapeHtml(s.examples)}</p>
        <p class="med-info-body">${escapeHtml(s.desc)}</p>
        <p class="med-info-body"><strong>使い方のコツ：</strong>${escapeHtml(s.usageTip)}</p>
        ${s.warning ? `<div class="med-warning-box">${escapeHtml(s.warning)}</div>` : ""}
      </article>`
    ).join("");
  }

  function renderEyeDropCards() {
    const grid = $("#eye-drop-grid");
    if (!grid) return;
    grid.innerHTML = DATA.EYE_DROPS.map(
      (e) => `
      <article class="med-info-card">
        <span class="med-badge ${e.badgeType === "neutral" ? "is-neutral" : ""}">${escapeHtml(e.badge)}</span>
        <h3>${escapeHtml(e.name)}</h3>
        <p class="med-info-meta"><strong>主な成分：</strong>${escapeHtml(e.ingredients)}</p>
        <p class="med-info-meta"><strong>代表製品：</strong>${escapeHtml(e.examples)}</p>
        <p class="med-info-body">${escapeHtml(e.desc)}</p>
        <p class="med-info-body"><strong>正しい点眼・コンタクト注意：</strong>${escapeHtml(e.usageTip)}</p>
      </article>`
    ).join("");
  }

  function renderClinicalCards() {
    const grid = $("#clinical-grid");
    if (!grid) return;
    grid.innerHTML = DATA.CLINICAL_THERAPIES.map(
      (t) => `
      <article class="med-info-card">
        <span class="med-badge">開始目安：${escapeHtml(t.timing)}</span>
        <h3>${escapeHtml(t.name)}</h3>
        <p class="med-info-body">${escapeHtml(t.overview)}</p>
        <p class="med-info-body"><strong>期待できる効果：</strong>${escapeHtml(t.benefit)}</p>
      </article>`
    ).join("");
  }

  // --------------------------------------------------------------------------
  // 9. Dynamic Daily Self-Care Checklist
  // --------------------------------------------------------------------------
  function renderDailyCare(evalResult, aqEval) {
    const grid = $("#care-grid");
    const sub = $("#care-subtitle");
    if (!grid || !evalResult) return;

    const r = evalResult.risk;
    if (sub) {
      sub.textContent = `${state.locationLabel}の飛散レベル「${r.label}（指数 ${evalResult.score}）」に合わせた推奨アクションです。`;
    }

    const items = [
      {
        tag: "LAUNDRY · 洗濯物",
        title: "洗濯・布団干しの目安",
        body: r.laundry
      },
      {
        tag: "VENTILATION · 換気・室内",
        title: "換気と空気清浄機の運用",
        body:
          aqEval?.adjuvantLevel === "high"
            ? `${r.ventilation}。本日はPM2.5・黄砂も高めのため、HEPA空気清浄機の連続運転を推奨します。`
            : r.ventilation
      },
      {
        tag: "OUTING GEAR · 外出装備",
        title: "マスク・メガネ・服装",
        body: `${r.mask}。ウールやフリースより表面が滑らかなナイロン・ポリエステル系の上着の方が花粉の付着を大幅に減らせます。`
      },
      {
        tag: "HOME RETURN · 帰宅ケア",
        title: "玄関前〜就寝前の習慣",
        body: r.outing
      }
    ];

    grid.innerHTML = items
      .map(
        (it) => `
        <article class="care-card">
          <span class="care-tag">${escapeHtml(it.tag)}</span>
          <h3>${escapeHtml(it.title)}</h3>
          <p>${escapeHtml(it.body)}</p>
        </article>`
      )
      .join("");
  }

  // --------------------------------------------------------------------------
  // 10. Visitor Counter (Abacus Global API + Personal Visit Count + Fallback)
  // --------------------------------------------------------------------------
  function initVisitorCounter() {
    const headerCountEl = $("#header-visitor-count");
    const footerCountEl = $("#footer-visitor-count");
    const personalEl = $("#personal-visit-count");
    const headerDot = $("#header-live-dot");
    const footerDot = $("#visitor-status-dot");
    const statusNote = $("#visitor-status-note");

    // 1) Personal browser visit count (increment once per session)
    let personalVisits = 1;
    try {
      const prev = parseInt(window.localStorage.getItem(PERSONAL_VISIT_STORAGE) || "0", 10);
      const validPrev = Number.isFinite(prev) && prev >= 0 ? prev : 0;
      const alreadyInSession = window.sessionStorage.getItem(SESSION_VISIT_FLAG) === "1";
      personalVisits = alreadyInSession ? Math.max(1, validPrev) : validPrev + 1;
      if (!alreadyInSession) {
        window.localStorage.setItem(PERSONAL_VISIT_STORAGE, String(personalVisits));
        window.sessionStorage.setItem(SESSION_VISIT_FLAG, "1");
      }
    } catch (_) {
      personalVisits = 1;
    }
    if (personalEl) personalEl.textContent = personalVisits.toLocaleString("ja-JP");

    function renderGlobalCount(num, isLive, noteText) {
      const formatted = Math.max(1, Math.floor(num)).toLocaleString("ja-JP");
      if (headerCountEl) headerCountEl.textContent = formatted;
      if (footerCountEl) footerCountEl.textContent = formatted;
      if (headerDot) headerDot.classList.toggle("is-fallback", !isLive);
      if (footerDot) footerDot.classList.toggle("is-fallback", !isLive);
      if (statusNote) statusNote.textContent = noteText;
    }

    // 2) Global counter via Abacus API (once per browser per day)
    const now = new Date();
    const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    let lastDay = null;
    let cachedCount = null;
    try {
      lastDay = window.localStorage.getItem(VISITOR_DAY_STORAGE);
      const rawCache = parseInt(window.localStorage.getItem(VISITOR_LAST_COUNT_STORAGE) || "", 10);
      if (Number.isFinite(rawCache) && rawCache > 0) cachedCount = rawCache;
    } catch (_) {
      lastDay = null;
    }

    const isLocalHost =
      !/^https?:$/.test(window.location.protocol) ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    const alreadyCountedToday = lastDay === today;

    function applyFallback() {
      const fallbackVal = cachedCount ? Math.max(cachedCount, personalVisits) : personalVisits;
      renderGlobalCount(
        fallbackVal,
        false,
        isLocalHost ? "ローカル環境（公開後に全体集計）" : "オフライン記録（ローカル表示）"
      );
    }

    if (typeof window.fetch !== "function" || !/^https?:$/.test(window.location.protocol)) {
      applyFallback();
      return;
    }

    function callAbacus(mode) {
      const url = `${VISITOR_API_BASE}/${mode}/${VISITOR_NAMESPACE}/${VISITOR_KEY}`;
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const timer = controller ? window.setTimeout(() => controller.abort(), 7000) : 0;

      return window
        .fetch(url, {
          cache: "no-store",
          credentials: "omit",
          signal: controller ? controller.signal : undefined
        })
        .then((res) => {
          if (res.status === 404 && mode === "get" && !isLocalHost) {
            return callAbacus("hit");
          }
          if (!res.ok) return null;
          return res.json();
        })
        .then((data) => {
          if (!data) {
            applyFallback();
            return;
          }
          const raw = data.value !== undefined ? data.value : data.count;
          const n = Number(raw);
          if (!Number.isFinite(n) || n < 0) {
            applyFallback();
            return;
          }
          const displayNum = Math.max(1, Math.floor(n));
          renderGlobalCount(
            displayNum,
            true,
            isLocalHost ? "全体集計（ローカル閲覧は非加算）" : "全訪問者リアルタイム集計"
          );
          try {
            window.localStorage.setItem(VISITOR_LAST_COUNT_STORAGE, String(displayNum));
            if (mode === "hit" && !alreadyCountedToday) {
              window.localStorage.setItem(VISITOR_DAY_STORAGE, today);
            }
          } catch (_) {}
        })
        .catch(() => {
          applyFallback();
        })
        .finally(() => {
          if (timer) window.clearTimeout(timer);
        });
    }

    const initialMode = isLocalHost || alreadyCountedToday ? "get" : "hit";
    callAbacus(initialMode);
  }

  // --------------------------------------------------------------------------
  // Boot
  // --------------------------------------------------------------------------
  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initMap();
    initControls();
    initHourlyChartInteraction();
    initPollenGuide();
    initMedicineGuide();
    initVisitorCounter();

    // Redraw canvases cleanly on viewport resize
    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        drawHourlyChart();
        drawScatterChart();
        if (map) map.invalidateSize();
      }, 120);
    });

    // Restore saved location or auto-use GPS if permission already granted
    let initialLoc = null;
    try {
      const raw = window.localStorage.getItem(LAST_LOC_STORAGE);
      if (raw) initialLoc = JSON.parse(raw);
    } catch (_) {}

    if (initialLoc && Number.isFinite(initialLoc.lat) && Number.isFinite(initialLoc.lon)) {
      setLocation(
        initialLoc.lat,
        initialLoc.lon,
        initialLoc.label || null,
        initialLoc.prefName || null,
        `前回地点：${initialLoc.label || "保存済み地点"}`
      );
    } else {
      setLocation(
        state.lat,
        state.lon,
        state.locationLabel,
        state.prefName,
        "初期地点：東京都 千代田区（「現在地を取得」や地図クリックで変更可）"
      );
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions
          .query({ name: "geolocation" })
          .then((perm) => {
            if (perm.state === "granted") {
              requestBrowserGeolocation(false);
            }
          })
          .catch(() => {});
      }
    }
  });
})();
