import React, { useState, useEffect, useRef } from "react";
import L from "leaflet";
import { toPng } from "html-to-image";
import { 
  Map as MapIcon, 
  Navigation, 
  MapPin, 
  Sparkles, 
  Download, 
  Layout, 
  Palette, 
  Plus, 
  Trash2, 
  Settings, 
  CheckCircle, 
  Calendar, 
  CornerDownRight,
  Compass, 
  HelpCircle, 
  ArrowRight,
  RefreshCw, 
  Type as FontIcon, 
  Bookmark,
  Share2,
  FileText
} from "lucide-react";
import { GeocodedLocation, PosterTheme, PosterLayout, TravelBranding } from "./types";
import { PRESET_THEMES, PRESET_LAYOUTS, PRESET_TEMPLATES } from "./data";

// Helper to generate elegant parabolic bezier arcs between two geolocations
function getBezierPoints(
  lat1: number, 
  lng1: number, 
  lat2: number, 
  lng2: number, 
  segments = 35
): [number, number][] {
  const points: [number, number][] = [];
  
  const midLat = (lat1 + lat2) / 2;
  const midLng = (lng1 + lng2) / 2;
  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;
  
  // Calculate coordinate distance
  const dist = Math.sqrt(dLat * dLat + dLng * dLng);
  
  // Perpendicular direction calculations
  const perpLat = -dLng;
  const perpLng = dLat;
  const len = Math.sqrt(perpLat * perpLat + perpLng * perpLng);
  
  const normPerpLat = len > 0 ? (perpLat / len) : 0;
  const normPerpLng = len > 0 ? (perpLng / len) : 0;
  
  // Ensure consistent upward/outward projection
  let dir = 1;
  if (normPerpLat < 0) {
    dir = -1;
  }
  if (Math.abs(normPerpLat) < 0.001) {
    dir = 1; // vertical path default direction
  }

  // bendFactor controls height of the parabolic arc
  const bendFactor = 0.16;
  const cLat = midLat + normPerpLat * dist * bendFactor * dir;
  const cLng = midLng + normPerpLng * dist * bendFactor * dir;
  
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    // Quadratic Bezier formula
    const lat = (1 - t) * (1 - t) * lat1 + 2 * (1 - t) * t * cLat + t * t * lat2;
    const lng = (1 - t) * (1 - t) * lng1 + 2 * (1 - t) * t * cLng + t * t * lng2;
    points.push([lat, lng]);
  }
  
  return points;
}

export default function App() {
  // 1. Core State variables
  const [locationsString, setLocationsString] = useState<string>(PRESET_TEMPLATES[0].inputString);
  const [locations, setLocations] = useState<GeocodedLocation[]>([]);
  const [selectedTheme, setSelectedTheme] = useState<PosterTheme>(PRESET_THEMES[0]);
  const [selectedLayout, setSelectedLayout] = useState<PosterLayout>(PRESET_LAYOUTS[0]);
  const [branding, setBranding] = useState<TravelBranding>({
    agencyName: PRESET_TEMPLATES[0].branding.agencyName,
    tourName: PRESET_TEMPLATES[0].branding.tourName,
    tourSubtitle: PRESET_TEMPLATES[0].branding.tourSubtitle,
    customStamp: PRESET_TEMPLATES[0].branding.customStamp,
    stampStyle: "vintage",
    showCoordinates: true,
    showIndexInLabels: true
  });

  // 2. Custom visual tuning state
  const [lineStyle, setLineStyle] = useState<"solid" | "dash">("solid");
  const [lineWeight, setLineWeight] = useState<number>(4);
  const [animateRoute, setAnimateRoute] = useState<boolean>(false);
  const [markerStyle, setMarkerStyle] = useState<"numbered" | "vintage" | "ring">("numbered");
  const [showMarkersLabels, setShowMarkersLabels] = useState<boolean>(true);
  const [pathType, setPathType] = useState<"parabola" | "straight">("parabola");

  // 3. Flow control state
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isGeneratingCopywriter, setIsGeneratingCopywriter] = useState<boolean>(false);
  const [generatedCopywriter, setGeneratedCopywriter] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);
  const [successExportMsg, setSuccessExportMsg] = useState<string>("");

  // Refs for map & canvas element
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const posterRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.Layer[]>([]);

  // 4. Load initial preset template on mount
  useEffect(() => {
    handleLoadPreset(0);
  }, []);

  // 5. Leaflet Map Engine
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // A. Recreate or grab map instance safely
    if (!mapRef.current) {
      const leafletMap = L.map(mapContainerRef.current, {
        zoomControl: false,
        attributionControl: false,
        fadeAnimation: true,
      }).setView([35.6762, 139.6503], 5);
      
      mapRef.current = leafletMap;
    }

    const map = mapRef.current;

    // B. Re-render Tile Layer inside a clean list to avoid memory leak or stale artifacts
    layersRef.current.forEach((layer) => {
      try {
        map.removeLayer(layer);
      } catch (err) {
        // Safe catch
      }
    });
    layersRef.current = [];

    const tileLayerUrl = selectedTheme.tileUrl;
    const tileLayerAttrs = {
      maxZoom: 18,
      crossOrigin: true, // Crucial for HTML-to-Image serialization bypass
    };
    const mainTileLayer = L.tileLayer(tileLayerUrl, tileLayerAttrs).addTo(map);
    layersRef.current.push(mainTileLayer);

    // C. Plot locations and sequented vectors
    if (locations && locations.length > 0) {
      let routeLatLngs: L.LatLngExpression[] = [];
      const latlngs: L.LatLngExpression[] = locations.map((loc) => [loc.lat, loc.lng]);

      if (pathType === "parabola" && locations.length > 1) {
        for (let i = 0; i < locations.length - 1; i++) {
          const loc1 = locations[i];
          const loc2 = locations[i + 1];
          const legPoints = getBezierPoints(loc1.lat, loc1.lng, loc2.lat, loc2.lng, 35);
          
          if (routeLatLngs.length > 0) {
            routeLatLngs.push(...legPoints.slice(1));
          } else {
            routeLatLngs.push(...legPoints);
          }
        }
      } else {
        routeLatLngs = latlngs;
      }

      // 1. Draw route connection lines
      const routePolyline = L.polyline(routeLatLngs, {
        color: selectedTheme.lineColor,
        weight: lineWeight,
        dashArray: lineStyle === "dash" ? "6, 8" : undefined,
        className: animateRoute ? "route-path-animated" : "",
      }).addTo(map);
      layersRef.current.push(routePolyline);

      // 2. Plot landmarks markers with bespoke themed divIcons
      locations.forEach((loc, index) => {
        let markerHtml = "";
        
        if (markerStyle === "numbered") {
          markerHtml = `
            <div class="flex items-center justify-center w-6 h-6 rounded-full border border-white shadow-md text-[10px] font-bold font-mono transition-transform hover:scale-110" 
                 style="background-color: ${selectedTheme.markerBg}; border-color: ${selectedTheme.markerBorder}; color: ${selectedTheme.markerText};">
              ${index + 1}
            </div>`;
        } else if (markerStyle === "vintage") {
          markerHtml = `
            <div class="flex items-center justify-center w-5 h-5 rounded-full border border-white shadow-md transition-transform hover:scale-110" 
                 style="background-color: ${selectedTheme.lineColor}; border-color: ${selectedTheme.textColor};">
              <div class="w-1.5 h-1.5 rounded-full bg-white"></div>
            </div>`;
        } else {
          markerHtml = `
            <div class="flex items-center justify-center">
              <span class="flex h-4 w-4 relative">
                <span class="animate-ping absolute inline-flex h-full w-full rounded-full opacity-60" style="background-color: ${selectedTheme.lineColor}"></span>
                <span class="relative inline-flex rounded-full h-4 w-4 border border-white shadow-sm" style="background-color: ${selectedTheme.lineColor}"></span>
              </span>
            </div>`;
        }

        const bespokeIcon = L.divIcon({
          html: markerHtml,
          className: "custom-div-marker-node",
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });

        const nodeMarker = L.marker([loc.lat, loc.lng], { icon: bespokeIcon }).addTo(map);
        layersRef.current.push(nodeMarker);

        // 3. Attach tooltips directly under pins if activated
        if (showMarkersLabels) {
          nodeMarker.bindTooltip(
            `<div class="font-sans px-1 text-[10px] font-semibold flex items-center gap-1">
               <span class="opacity-75">${index + 1}.</span> ${loc.resolvedName}
             </div>`, 
            {
              permanent: true,
              direction: "top",
              offset: [0, -10],
              className: "custom-tooltip-map border-0 shadow-sm rounded-md bg-white/95 text-slate-800"
            }
          );
        }
      });

      // 3. Auto zoom / Fit bounding box coordinates to bounds
      const coordinatesBounds = L.latLngBounds(latlngs);
      map.fitBounds(coordinatesBounds, { 
        padding: [60, 60],
        animate: true,
        duration: 0.8 
      });
    }

    // D. Invalidate sizing dynamically to align tile canvas ratios
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => clearTimeout(timer);

  }, [locations, selectedTheme, lineStyle, lineWeight, animateRoute, markerStyle, showMarkersLabels, pathType]);

  // Handle preset templates selection
  const handleLoadPreset = async (index: number) => {
    setIsLoading(true);
    setErrorMsg("");
    const template = PRESET_TEMPLATES[index];
    setLocationsString(template.inputString);
    
    // Choose theme
    const matchedTheme = PRESET_THEMES.find(t => t.id === template.themeId) || PRESET_THEMES[0];
    setSelectedTheme(matchedTheme);

    // Apply branding
    setBranding({
      agencyName: template.branding.agencyName,
      tourName: template.branding.tourName,
      tourSubtitle: template.branding.tourSubtitle,
      customStamp: template.branding.customStamp,
      stampStyle: "vintage",
      showCoordinates: true,
      showIndexInLabels: true
    });

    // Fire API geocoding
    try {
      const list = template.inputString
        .split("/")
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      const response = await fetch("/api/geocode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locations: list }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "Geocoding API failed");
      }

      if (data.results && Array.isArray(data.results)) {
        setLocations(data.results);
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Failed to load coordinates automatically.");
    } finally {
      setIsLoading(false);
    }
  };

  // Run Custom Geocoding sequence from form input
  const handleTriggerCustomGeocode = async () => {
    if (!locationsString.trim()) {
      setErrorMsg("请先输入出行地点串！");
      return;
    }

    setIsLoading(true);
    setErrorMsg("");
    setSuccessExportMsg("");
    
    try {
      const placesList = locationsString
        .split("/")
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      if (placesList.length === 0) {
        throw new Error("地点提取失败，请确保使用 斜杠 (/) 作为地点间隔。");
      }

      const response = await fetch("/api/geocode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locations: placesList }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "请求解析失败，请检查网络或秘密秘钥。");
      }

      if (data.results && Array.isArray(data.results)) {
        setLocations(data.results);
        // Clean out stale copywriter texts
        setGeneratedCopywriter("");
      } else {
        throw new Error("Gemini API 返回格式不支持。");
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "智能定位分析失败，请稍后重试。");
    } finally {
      setIsLoading(false);
    }
  };

  // Create High Converting Itinerary Copwriting using Gemini API
  const handleGenerateCopywriterText = async () => {
    if (locations.length === 0) {
      setErrorMsg("请先进行路线定位查询，再生成配套文案。");
      return;
    }

    setIsGeneratingCopywriter(true);
    setErrorMsg("");
    try {
      const response = await fetch("/api/generate-copywriter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          locations: locations,
          branding: branding
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "文案生成功失败");
      }
      setGeneratedCopywriter(data.text || "");
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "智能文案策划失败。");
    } finally {
      setIsGeneratingCopywriter(false);
    }
  };

  // Export Poster DOM to PNG
  const handleExportPosterAsImage = () => {
    if (!posterRef.current) return;
    setSuccessExportMsg("");
    setErrorMsg("");

    toPng(posterRef.current, {
      quality: 0.98,
      pixelRatio: 2, // High clarity scale for high resolution file prints
      cacheBust: true,
      backgroundColor: selectedTheme.cardBgColor,
      style: {
        transform: 'scale(1)',
        transformOrigin: 'top left',
        width: `${selectedLayout.width}px`,
        height: `${selectedLayout.height}px`
      }
    })
    .then((dataUrl) => {
      const dlLink = document.createElement("a");
      const cleanFileName = branding.tourName.toLowerCase().replace(/[^a-z0-9]/gi, "_") || "trip_route";
      dlLink.download = `MapPoster_${cleanFileName}.png`;
      dlLink.href = dataUrl;
      document.body.appendChild(dlLink);
      dlLink.click();
      document.body.removeChild(dlLink);
      setSuccessExportMsg("✨ 成功导出高清晰度路线地图海报！请在浏览器下载中查看。");
    })
    .catch((err) => {
      console.error("html-to-image export error:", err);
      setErrorMsg("海报导出为图片出错。这通常与地图瓦片跨域加载有关，请尝试更换其他地图样式或刷新加载。");
    });
  };

  // Interactive editing inside geocoded listing table
  const handleSetLocationCoordinateChange = (index: number, field: keyof GeocodedLocation, value: any) => {
    const mutableLocs = [...locations];
    mutableLocs[index] = {
      ...mutableLocs[index],
      [field]: value
    };
    setLocations(mutableLocs);
  };

  const handleRemoveLocationPoint = (index: number) => {
    const updated = locations.filter((_, idx) => idx !== index);
    setLocations(updated);
    
    // Sync back input string representation
    const names = updated.map(u => u.originalName).join(" / ");
    setLocationsString(names);
  };

  const handleMovePointIndex = (index: number, direction: "up" | "down") => {
    if (direction === "up" && index === 0) return;
    if (direction === "down" && index === locations.length - 1) return;

    const targetIndex = direction === "up" ? index - 1 : index + 1;
    const targetArray = [...locations];
    const temporary = targetArray[index];
    targetArray[index] = targetArray[targetIndex];
    targetArray[targetIndex] = temporary;
    
    setLocations(targetArray);
    setLocationsString(targetArray.map(t => t.originalName).join(" / "));
  };

  // Safe decimal string bounds checker
  const handleMapCenterCoordinatesStr = () => {
    if (locations.length === 0) return "35.6762° N, 139.6503° E";
    
    // Average center
    const avgLat = locations.reduce((sum, current) => sum + current.lat, 0) / locations.length;
    const avgLng = locations.reduce((sum, current) => sum + current.lng, 0) / locations.length;
    
    const latPrefix = avgLat >= 0 ? "N" : "S";
    const lngPrefix = avgLng >= 0 ? "E" : "W";
    
    return `${Math.abs(avgLat).toFixed(4)}° ${latPrefix} / ${Math.abs(avgLng).toFixed(4)}° ${lngPrefix}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-850 flex flex-col font-sans-inter">
      {/* Top Header navbar with nice neon layout */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="bg-slate-900 p-2.5 rounded-xl text-white shadow-md shadow-slate-900/10">
            <Compass className="w-5.5 h-5.5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-slate-900">
              速鸽智行路线地图海报生成器 <span className="text-xs font-medium text-slate-400 font-mono">RouteCanvas Pro</span>
            </h1>
            <p className="text-[11px] text-slate-500 font-semibold">面向旅行社与个人的艺术旅行轨迹海报及配文设计工具</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button 
            onClick={() => setShowHelpModal(true)}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-550 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" /> 排版使用图解
          </button>
          
          <div className="h-4 w-[1px] bg-slate-200"></div>

          <span className="text-xs px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-slate-700 font-mono flex items-center gap-2 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
            AI 解析与配文服务已就绪
          </span>
        </div>
      </header>

      {/* Main Core Flex workspace grid layout split screen */}
      <main className="flex-1 flex flex-col lg:flex-row h-[calc(110vh-80px)] overflow-hidden">
        
        {/* SIDEBAR FOR CONTROL PANELS (Left) */}
        <div className="w-full lg:w-[420px] bg-white border-r border-slate-200 overflow-y-auto p-6 flex flex-col gap-6 scrollbar-thin shrink-0 shadow-sm text-slate-700">
          
          {/* Section 1: Presets itineraries for quick trial */}
          <div className="bg-slate-50/60 rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Bookmark className="w-4 h-4 text-slate-700" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500">快速测试行程模板 (Presets)</h3>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {PRESET_TEMPLATES.map((tpl, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleLoadPreset(i)}
                  className="w-full text-left p-2.5 rounded-lg border border-slate-100 bg-white hover:bg-slate-50 hover:border-slate-350 transition-all flex flex-col gap-0.5 group cursor-pointer shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 group-hover:text-slate-950 transition-colors">{tpl.name}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 font-semibold font-mono text-slate-600">
                      {PRESET_THEMES.find(t=>t.id===tpl.themeId)?.name.split(" ")[0]}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 truncate">{tpl.description}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Section 2: Input and Geocoding Controls */}
          <div className="flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <label className="text-xs font-bold uppercase tracking-widest text-slate-550 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-700" /> 批量输入游览点位列表
              </label>
              <button 
                type="button"
                onClick={() => setLocationsString("")}
                className="text-[10px] text-slate-405 hover:text-red-650 cursor-pointer font-bold transition-colors"
              >
                清空数据
              </button>
            </div>

            <textarea
              value={locationsString}
              onChange={(e) => setLocationsString(e.target.value)}
              placeholder="请输入地点名称，使用斜杠（/）分隔各段旅行。例如：旧金山 / 洛杉矶 / 圣迭戈"
              className="w-full h-24 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-100 focus:border-slate-400 transition-all resize-none placeholder-slate-400 font-sans"
            />

            <button
              onClick={handleTriggerCustomGeocode}
              disabled={isLoading || !locationsString.trim()}
              className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-150 disabled:text-slate-400 py-3 rounded-xl text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all active:scale-[0.98]"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-white" />
                  正在运行 AI 经纬度智能解析...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  一键自动定位各点并绘制地图
                </>
              )}
            </button>
            <p className="text-[10px] text-slate-400 text-center leading-relaxed">
              * 支持中文、英文、拼音混合地标，系统将严格按照您输入的先后顺序进行顺序路网绘图
            </p>
          </div>

          {/* Alert Message panels */}
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 font-medium">
              ⚠️ {errorMsg}
            </div>
          )}

          {/* Section 3: Points management list */}
          {locations.length > 0 && (
            <div className="bg-slate-50/60 rounded-xl p-4 border border-slate-200 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">已加载的行程节点明细 ({locations.length})</h3>
              <p className="text-[10px] text-slate-400 mb-3">支持对路线点进行上下移动调整或微调经纬度精度：</p>
              
              <div className="max-h-60 overflow-y-auto flex flex-col gap-2 scrollbar-thin pr-1">
                {locations.map((loc, idx) => (
                  <div key={idx} className="bg-white border border-slate-100 rounded-lg p-2.5 flex flex-col gap-1.5 text-xs shadow-sm">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 truncate flex-1 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-slate-900 text-[10px] font-mono font-bold flex items-center justify-center text-white shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={loc.resolvedName}
                          onChange={(e) => handleSetLocationCoordinateChange(idx, "resolvedName", e.target.value)}
                          className="bg-transparent text-xs font-bold text-slate-800 border-b border-transparent focus:border-slate-300 focus:outline-none w-36 py-0.5 truncate transition-all"
                        />
                      </div>
                      
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMovePointIndex(idx, "up")}
                          disabled={idx === 0}
                          className="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-all disabled:opacity-35 cursor-pointer"
                          title="往上移"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMovePointIndex(idx, "down")}
                          disabled={idx === locations.length - 1}
                          className="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-all disabled:opacity-35 cursor-pointer"
                          title="往下移"
                        >
                          ▼
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveLocationPoint(idx)}
                          className="p-1 rounded text-slate-400 hover:text-red-650 hover:bg-slate-100 transition-all cursor-pointer"
                          title="删除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-505 font-mono pt-1.5 border-t border-slate-50">
                      <div className="flex items-center gap-1 bg-slate-50 px-2 py-1 rounded">
                        <span>LAT:</span>
                        <input
                          type="number"
                          step="0.0001"
                          value={loc.lat}
                          onChange={(e) => handleSetLocationCoordinateChange(idx, "lat", parseFloat(e.target.value) || 0)}
                          className="bg-transparent border-0 text-slate-705 text-right w-16 focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1 bg-slate-50 px-2 py-1 rounded">
                        <span>LNG:</span>
                        <input
                          type="number"
                          step="0.0001"
                          value={loc.lng}
                          onChange={(e) => handleSetLocationCoordinateChange(idx, "lng", parseFloat(e.target.value) || 0)}
                          className="bg-transparent border-0 text-slate-705 text-right w-16 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 4: Visual Theme & Styling Customizer */}
          <div className="flex flex-col gap-4 border-t border-slate-200 pt-5">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-slate-700" /> 海报版式与配色风格定制
            </h3>

            {/* A. Layout options */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                1. 选用海报画幅比/尺寸 (Aspect Ratio)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PRESET_LAYOUTS.map((layout) => (
                  <button
                    key={layout.id}
                    onClick={() => setSelectedLayout(layout)}
                    className={`p-2.5 rounded-xl text-center border transition-all cursor-pointer flex flex-col gap-1 items-center ${
                      selectedLayout.id === layout.id
                        ? "bg-slate-900 border-slate-900 text-white shadow-md shadow-slate-900/10"
                        : "bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-400 hover:bg-slate-100"
                    }`}
                  >
                    <Layout className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-bold block">{layout.name.split(" ")[0]}</span>
                    <span className="text-[8px] opacity-80 font-mono block">{layout.name.split(" ")[1]}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* B. Base Themes */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                2. 选用画册艺术配色方案 (Theme Color)
              </label>
              <div className="grid grid-cols-2 gap-2">
                {PRESET_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    onClick={() => setSelectedTheme(theme)}
                    className={`p-2 rounded-xl text-left border transition-all cursor-pointer flex gap-1.5 items-center min-h-[46px] ${
                      selectedTheme.id === theme.id
                        ? "bg-slate-50 border-slate-800 text-slate-900 font-bold shadow-sm"
                        : "bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-400 hover:bg-slate-100"
                    }`}
                  >
                    <div 
                      className="w-5 h-5 rounded-full border border-slate-300 shrink-0 shadow-sm"
                      style={{ backgroundColor: theme.cardBgColor }} 
                    />
                    <div className="truncate">
                      <span className="text-[10px] font-bold block leading-tight">{theme.name.split(" ")[0]}</span>
                      <span className="text-[8px] text-slate-400 block truncate">{theme.name.split(" ")[1]}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* C. Line Style Vector details */}
            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200 flex flex-col gap-3 shadow-sm text-slate-650">
              <span className="text-[9px] text-slate-400 uppercase font-black tracking-widest block">线路矢量节点微调参数</span>
              
              <div className="grid grid-cols-2 gap-3 items-center">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-500 font-semibold">轨迹连线样式</span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setLineStyle("solid")}
                      className={`text-[9.5px] py-1.5 rounded font-semibold transition-all ${lineStyle === "solid" ? "bg-slate-900 text-white font-bold" : "bg-white border border-slate-200 text-slate-550 hover:text-slate-900 hover:bg-slate-50"}`}
                    >
                      实线 Solid
                    </button>
                    <button
                      type="button"
                      onClick={() => setLineStyle("dash")}
                      className={`text-[9.5px] py-1.5 rounded font-semibold transition-all ${lineStyle === "dash" ? "bg-slate-900 text-white font-bold" : "bg-white border border-slate-200 text-slate-550 hover:text-slate-900 hover:bg-slate-50"}`}
                    >
                      虚线 Dash
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-500 font-semibold">轨迹连线几何</span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setPathType("parabola")}
                      className={`text-[9.5px] py-1.5 rounded font-semibold transition-all ${pathType === "parabola" ? "bg-slate-900 text-white font-bold" : "bg-white border border-slate-200 text-slate-550 hover:text-slate-900 hover:bg-slate-50"}`}
                    >
                      弧线 Parabola
                    </button>
                    <button
                      type="button"
                      onClick={() => setPathType("straight")}
                      className={`text-[9.5px] py-1.5 rounded font-semibold transition-all ${pathType === "straight" ? "bg-slate-900 text-white font-bold" : "bg-white border border-slate-200 text-slate-550 hover:text-slate-900 hover:bg-slate-50"}`}
                    >
                      直线 Straight
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-600 font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-950"></span>
                    地图地点名称
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setShowMarkersLabels(true)}
                      className={`text-[9.5px] py-1.5 rounded font-semibold transition-all ${showMarkersLabels ? "bg-slate-900 text-white font-bold" : "bg-white border border-slate-200 text-slate-550 hover:text-slate-905 hover:bg-slate-50"}`}
                    >
                      显示 Show
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMarkersLabels(false)}
                      className={`text-[9.5px] py-1.5 rounded font-semibold transition-all ${!showMarkersLabels ? "bg-slate-900 text-white font-bold" : "bg-white border border-slate-200 text-slate-550 hover:text-slate-905 hover:bg-slate-50"}`}
                    >
                      隐藏 Hide
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-500 font-semibold">动态流动效果</span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setAnimateRoute(true)}
                      className={`text-[9.5px] py-1.5 rounded font-semibold transition-all ${animateRoute ? "bg-slate-900 text-white font-bold" : "bg-white border border-slate-200 text-slate-550 hover:text-slate-905 hover:bg-slate-50"}`}
                    >
                      开启 Flow
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnimateRoute(false)}
                      className={`text-[9.5px] py-1.5 rounded font-semibold transition-all ${!animateRoute ? "bg-slate-900 text-white font-bold" : "bg-white border border-slate-200 text-slate-550 hover:text-slate-905 hover:bg-slate-50"}`}
                    >
                      关闭 Static
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-500 font-semibold">连线精细度 ({lineWeight}px)</span>
                  <input
                    type="range"
                    min="2"
                    max="8"
                    step="1"
                    value={lineWeight}
                    onChange={(e) => setLineWeight(Number(e.target.value))}
                    className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-550 font-semibold">标记点视觉风格</span>
                  <select
                    value={markerStyle}
                    onChange={(e: any) => setMarkerStyle(e.target.value)}
                    className="bg-white border border-slate-200 text-[10px] rounded px-1.5 py-1.5 text-slate-700 w-full outline-none focus:border-slate-400 cursor-pointer transition-colors"
                  >
                    <option value="numbered">数字圆环 Numbered</option>
                    <option value="vintage">复古圆珠 Vintage Pearl</option>
                    <option value="ring">呼吸光晕 Glowing Rings</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Section 5: Branding Settings */}
          <div className="flex flex-col gap-3 border-t border-slate-200 pt-5 pb-6">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-505 flex items-center gap-1.5">
              <FontIcon className="w-3.5 h-3.5 text-slate-600" /> 品牌印记及文字排版细化自定义
            </h3>

            <div className="grid grid-cols-1 gap-2.5 text-xs">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-500 font-semibold">旅行社抬头大字 (Branding Tagline)</span>
                <input
                  type="text"
                  value={branding.agencyName}
                  onChange={(e) => setBranding({ ...branding, agencyName: e.target.value })}
                  placeholder="如：极光臻选旅行社 / EXCLUSIVE EXPEDITIONS"
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-slate-400 text-xs w-full transition-colors"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-500 font-semibold">海报主标题 (Tour Heading)</span>
                <input
                  type="text"
                  value={branding.tourName}
                  onChange={(e) => setBranding({ ...branding, tourName: e.target.value })}
                  placeholder="如：美西国家公园传奇自驾之旅"
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-slate-400 text-xs w-full transition-colors"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-500 font-semibold">海报副标题 / 经由地大纲 (Tour Subheading)</span>
                <input
                  type="text"
                  value={branding.tourSubtitle}
                  onChange={(e) => setBranding({ ...branding, tourSubtitle: e.target.value })}
                  placeholder="如：黄石 - 羚羊谷 - 大峡谷 经典徒步环线"
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-slate-400 text-xs w-full transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-500 font-semibold">印章盖印文字</span>
                  <input
                    type="text"
                    value={branding.customStamp}
                    onChange={(e) => setBranding({ ...branding, customStamp: e.target.value })}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-slate-400 text-xs transition-colors"
                  />
                </div>
                
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-500 font-semibold">印章样式风格</span>
                  <select
                    value={branding.stampStyle}
                    onChange={(e: any) => setBranding({ ...branding, stampStyle: e.target.value })}
                    className="bg-slate-50 border border-slate-200 text-slate-750 px-2 py-1.5 rounded-lg text-xs focus:outline-none focus:border-slate-400 cursor-pointer"
                  >
                    <option value="none">无印章 None</option>
                    <option value="vintage">复古圆印 Vintage Circular</option>
                    <option value="luxury">皇冠尊享 Luxury Badge</option>
                    <option value="modern">极简线条 Modern Lines</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-between items-center bg-slate-50 p-2.5 rounded-lg border border-slate-200 mt-1">
                <label className="flex items-center gap-1.5 cursor-pointer text-[10px] text-slate-505 font-semibold select-none">
                  <input
                    type="checkbox"
                    checked={branding.showCoordinates}
                    onChange={(e) => setBranding({ ...branding, showCoordinates: e.target.checked })}
                    className="rounded accent-slate-900"
                  />
                  显示地理中心经纬坐标
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer text-[10px] text-slate-505 font-semibold select-none">
                  <input
                    type="checkbox"
                    checked={branding.showIndexInLabels}
                    onChange={(e) => setBranding({ ...branding, showIndexInLabels: e.target.checked })}
                    className="rounded accent-slate-900"
                  />
                  底标拼音/英文含编号
                </label>
              </div>
            </div>
          </div>

        </div>

        {/* WORKSPACE PREVIEW & UTILITIES FRAME (Right) */}
        <div className="flex-1 bg-[#f8fafc] overflow-y-auto p-4 md:p-8 flex flex-col items-center gap-8 scrollbar-thin relative shadow-inner">
          
          {/* Quick instructions indicator when empty */}
          {locations.length === 0 && (
            <div className="absolute inset-0 bg-slate-900 z-10 flex flex-col items-center justify-center p-6 text-center">
              <Compass className="w-16 h-16 text-slate-700 animate-spin mb-4" />
              <h2 className="text-xl font-bold text-slate-300">还没有行程地理点位</h2>
              <p className="text-slate-500 text-sm max-w-sm mt-1">
                您可以在左侧输入您喜欢的路线并确认，或直接点击顶部的测试行程，系统会通过 Gemini 精密查找经纬度并在这儿渲染海报。
              </p>
              <div className="flex flex-wrap gap-2 justify-center mt-4">
                <button
                  onClick={() => handleLoadPreset(0)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-bold text-amber-400 cursor-pointer"
                >
                  经典日本黄金线路
                </button>
                <button
                  onClick={() => handleLoadPreset(1)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-bold text-amber-400 cursor-pointer"
                >
                  欧洲法意瑞梦幻之旅
                </button>
                <button
                  onClick={() => handleLoadPreset(3)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-bold text-amber-400 cursor-pointer"
                >
                  中国青海甘肃精品环线
                </button>
              </div>
            </div>
          )}

          {/* ACTIONS TOOLBAR PANEL */}
          <div className="w-full max-w-3xl flex flex-wrap items-center justify-between gap-4 bg-white p-4 border border-slate-200 rounded-2xl shadow-sm">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500">画布输出比例 Config:</span>
              <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 font-mono text-slate-700 font-bold border border-slate-200/80 shadow-sm">
                {selectedLayout.id === "portrait" ? "竖版精美 A3 海报 (3:4)" : selectedLayout.id === "square" ? "等边艺术卡片 (1:1)" : "横版宣传配画 (16:9)"} ({selectedLayout.width}x{selectedLayout.height}px)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleGenerateCopywriterText}
                disabled={isGeneratingCopywriter || locations.length === 0}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 border border-slate-200/85 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isGeneratingCopywriter ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    正在智能策划宣传文案...
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5 text-slate-505" />
                    一键智能策划宣传文案
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleExportPosterAsImage}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white shadow-sm flex items-center gap-1.5 cursor-pointer leading-tight transition-all active:scale-[0.98]"
              >
                <Download className="w-4 h-4" />
                导出 300 DPI 印刷级 PNG
              </button>
            </div>
          </div>

          {/* Floating specification info indicators */}
          {locations.length > 0 && (
            <div className="hidden md:flex gap-2 self-end max-w-3xl w-full justify-end pr-2 -mb-5">
              <div className="bg-white px-3 py-1.5 rounded-lg shadow-sm text-xs font-semibold text-slate-500 border border-slate-200/60">
                A3 Pro Coated Art Paper Standard
              </div>
              <div className="bg-white px-3 py-1.5 rounded-lg shadow-sm text-xs font-semibold text-slate-500 border border-slate-200/60 font-mono">
                300 DPI high resolution
              </div>
            </div>
          )}

          {/* Success indicators */}
          {successExportMsg && (
            <div className="bg-emerald-50 border border-emerald-150 rounded-xl p-3.5 text-xs text-emerald-800 font-extrabold text-center w-full max-w-3xl shadow-sm">
              ✨ {successExportMsg}
            </div>
          )}

          {/* POSTER CANVAS BOARD WRAPPER */}
          <div className="w-full flex justify-center items-center py-4">
            
            {/* THE ART POSTER DECORATIVE CARD AND BACKBONE (Target of html-to-image) */}
            <div 
              id="poster-visual-card"
              ref={posterRef}
              style={{
                width: `${selectedLayout.width}px`,
                height: `${selectedLayout.height}px`,
                backgroundColor: selectedTheme.cardBgColor,
                color: selectedTheme.textColor
              }}
              className="relative shadow-2xl flex flex-col overflow-hidden origin-center text-left"
            >
              {/* Poster Board Double Frames Margin Overlay - giving an incredible luxury feel */}
              <div 
                className="absolute inset-[14px] pointer-events-none rounded border border-dashed opacity-25"
                style={{ borderColor: selectedTheme.frameColor }}
              />
              <div 
                className="absolute inset-[24px] pointer-events-none rounded border"
                style={{ borderColor: selectedTheme.frameColor, borderWidth: "1.5px" }}
              />

              {/* POSTER TITLE & INSCRIPTS (TOP) - Only shown if layout is portrait or square for map space optimization */}
              {selectedLayout.id !== "landscape" && (
                <div className="pt-10 px-10 pb-2 flex items-center justify-between pointer-events-auto select-text">
                  <div className="flex flex-col">
                    <span 
                      className="text-[10px] uppercase tracking-[0.3em] font-medium font-sans-inter opacity-75"
                      style={{ color: selectedTheme.accentColor }}
                    >
                      {branding.agencyName || "山海行纪 / SANHAI GALLERY"}
                    </span>
                    <h2 
                      className="text-lg md:text-xl font-bold font-serif-cinzel tracking-widest mt-1"
                      style={{ color: selectedTheme.textColor }}
                    >
                      {branding.tourName || "GOLDEN ROAD ROUTE"}
                    </h2>
                  </div>

                  {branding.customStamp && branding.stampStyle !== "none" && (
                    <div 
                      className={`font-mono text-[9px] px-2.5 py-1.5 border border-dashed uppercase shrink-0 transform rotate-[-2deg] flex items-center gap-1 rounded tracking-wide ${
                        branding.stampStyle === "vintage" 
                          ? "border-red-600/60 text-red-600/75 bg-red-500/5"
                          : branding.stampStyle === "luxury"
                          ? "border-amber-500 text-amber-500 font-bold"
                          : "border-slate-500/60 text-slate-500"
                      }`}
                    >
                      {branding.customStamp}
                    </div>
                  )}
                </div>
              )}

              {/* POSTER MAP BOX WRAPPER */}
              <div className="flex-1 min-h-0 px-9 pt-3 pb-4">
                <div className="w-full h-full relative overflow-hidden rounded border" style={{ borderColor: selectedTheme.frameColor }}>
                  
                  {/* Real Leaflet Map mount target element */}
                  <div 
                    ref={mapContainerRef} 
                    className="w-full h-full custom-poster-map object-cover"
                    style={{
                      // Custom CSS overlay filters for vintage, retro, or cold style
                      filter: selectedTheme.id === "vintage-board"
                        ? "sepia(0.65) brightness(1.02) contrast(0.95)"
                        : selectedTheme.id === "nordic-blue"
                        ? "saturate(0.5) contrast(1.1) brightness(0.98)"
                        : "none"
                    }}
                  />

                  {/* Aesthetic Scale and Compass ornament inside Map Frame */}
                  <div className="absolute top-4 right-4 z-[400] bg-white/85 backdrop-blur-sm border border-slate-300 rounded px-2 py-1 flex items-center gap-2 pointer-events-none text-[#27272A] font-medium text-[8px] font-mono shadow-sm">
                    <Compass className="w-3.5 h-3.5 animate-spin-slow text-slate-700" />
                    <span>N 00.00° / EXPEDITION SCALE 1:1</span>
                  </div>
                </div>
              </div>

              {/* POSTER TYPOGRAPHY LABELS AND SIGNATURE FOOTER (BOTTOM) */}
              <div className="pb-8 pt-1 px-10 flex flex-col justify-end select-text">
                
                {/* Visual horizontal separating line */}
                <div 
                  className="h-[1.5px] w-full mb-3.5"
                  style={{ backgroundColor: selectedTheme.frameColor }}
                />

                <div className="flex items-start justify-between gap-6">
                  {/* Left: Dynamic Path names lists sequenced */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] tracking-widest font-black uppercase text-amber-500 font-sans-inter">途经轨迹动线 / ROUTE PATHWAY</span>
                      <CornerDownRight className="w-3 h-3 text-slate-400" />
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-[11px] font-serif-playfair leading-tight text-slate-700 font-medium">
                      {locations.map((loc, idx) => (
                        <React.Fragment key={idx}>
                          <span 
                            className="inline-flex items-center hover:underline cursor-pointer transition-colors"
                            style={{ color: selectedTheme.textColor }}
                          >
                            {branding.showIndexInLabels && (
                              <span className="font-mono text-[9px] opacity-75 mr-0.5" style={{ color: selectedTheme.accentColor }}>{idx + 1}.</span>
                            )}
                            {loc.resolvedName}
                          </span>
                          {idx < locations.length - 1 && (
                            <ArrowRight 
                              className="w-2.5 h-2.5 inline-block opacity-45"
                              style={{ color: selectedTheme.accentColor }} 
                            />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  {/* Right: Geographical Focal coordinates metadata */}
                  <div className="text-right shrink-0 flex flex-col justify-end items-end h-full">
                    
                    {/* Compact layout title elements if on landscape */}
                    {selectedLayout.id === "landscape" && (
                      <div className="mb-2 text-right">
                        <span className="text-[8px] uppercase tracking-widest opacity-75">{branding.agencyName}</span>
                        <h4 className="text-xs font-black font-serif-cinzel truncate">{branding.tourName}</h4>
                      </div>
                    )}

                    {branding.showCoordinates && (
                      <>
                        <span className="text-[9px] uppercase tracking-wider block" style={{ color: selectedTheme.accentColor }}>中心位置经纬坐标</span>
                        <span 
                          className="font-mono-jb text-[10px] tracking-wider block font-semibold mt-0.5"
                          style={{ color: selectedTheme.textColor }}
                        >
                          {handleMapCenterCoordinatesStr()}
                        </span>
                      </>
                    )}

                    <span className="text-[8px] opacity-45 block font-mono mt-1">
                      MAP DATA FROM PUBLIC GEO-TILES SERVICE
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-3 text-[8px] uppercase tracking-[0.2em] opacity-40">
                  <span>© MAP-TO-POSTER JS POWERED SYSTEM</span>
                  <span>{branding.tourSubtitle || "EXPEDITIONS PROGRAM FOR CLIENTS"}</span>
                </div>
              </div>

            </div>
          </div>

          {/* DYNAMIC SMART TRAVEL COPYWRITING SHOWCASE */}
          {generatedCopywriter ? (
            <div className="w-full max-w-3xl bg-slate-950/60 border border-slate-800 rounded-2xl p-6 shadow-xl text-left">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-400" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-200">AI 智能规划出行配文</h3>
                    <p className="text-[11px] text-slate-400">非常适合直接复制进 Word 文档、文旅宣传单或 PPT 幻灯片作为介绍配图说明</p>
                  </div>
                </div>
                
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(generatedCopywriter);
                    alert("文案内容已成功复制进剪贴板！");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-705 border border-slate-700 hover:text-white text-xs font-bold text-slate-300 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  复制文档配文
                </button>
              </div>

              {/* Typographic body of markdown rendered neatly inside safe containers */}
              <div className="text-xs text-slate-300 space-y-3 leading-relaxed select-text font-sans">
                {generatedCopywriter.split("\n\n").map((chunk, index) => {
                  const cleanChunk = chunk.trim();
                  if (!cleanChunk) return null;

                  // Render headers
                  if (cleanChunk.startsWith("#")) {
                    const depth = (cleanChunk.match(/^#+/) || [""])[0].length;
                    const text = cleanChunk.replace(/^#+\s*/, "");
                    const size = depth === 1 ? "text-lg font-black" : depth === 2 ? "text-sm font-black border-l-2 border-amber-500 pl-2 text-amber-400" : "text-xs font-bold";
                    return <h4 key={index} className={`${size} tracking-tight mt-4 pt-1`}>{text}</h4>;
                  }

                  // Render bullets
                  if (cleanChunk.startsWith("-") || cleanChunk.startsWith("*")) {
                    return (
                      <ul key={index} className="list-disc list-inside space-y-1 bg-slate-900/40 p-3 rounded-lg border border-slate-805">
                        {cleanChunk.split("\n").map((item, key) => (
                          <li key={key} className="text-[11px] text-slate-400">
                            {item.replace(/^[-\*\s]+/,"")}
                          </li>
                        ))}
                      </ul>
                    );
                  }

                  return <p key={index} className="text-slate-300 whitespace-pre-line">{cleanChunk}</p>;
                })}
              </div>
            </div>
          ) : (
            <div className="w-full max-w-3xl bg-slate-950/20 border border-dashed border-slate-800 rounded-2xl py-8 text-center text-slate-500 text-xs">
              <FileText className="w-8 h-8 mx-auto text-slate-700 mb-2" />
              <span>点击上方工具栏中的“一键生成宣传文档配文”，系统将使用 Gemini 3.5 AI 深度解析行程节点并为您量身制作精美高转化的文旅文案大纲。</span>
            </div>
          )}

          {/* Scale adjust warning notes */}
          <div className="text-[11px] text-slate-500 text-center max-w-2xl px-4 mt-2">
            * 提示：行程地图上的连线路径按输入地点顺序进行直线连线。导出海报图片带有真实物理比例，可无缝拖入 Word、WPS 等系统进行印刷排版，呈现最直观出行动线。
          </div>

        </div>

      </main>

      {/* MODAL WINDOW FOR HELP INSTRUCTIONS */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl text-slate-850">
            
            <div className="bg-slate-50 p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-slate-700" />
                <h3 className="font-bold text-slate-900 text-sm">如何排版导出高清晰路线海报？</h3>
              </div>
              <button 
                onClick={() => setShowHelpModal(false)}
                className="text-slate-400 hover:text-slate-800 text-lg font-bold font-mono cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="p-6 flex flex-col gap-4 text-xs text-slate-600 leading-relaxed font-sans">
              <div className="space-y-3.5">
                <div className="flex gap-2.5 items-start">
                  <span className="w-5 h-5 shrink-0 rounded-full bg-slate-900 font-mono text-center font-bold text-white leading-tight text-[10px] flex items-center justify-center">1</span>
                  <p><strong>输入多个目的地：</strong> 在左下文本框中批量粘贴地名，用 <b>“ / ”</b> 隔开各站。中英文可以混写，如“东京 / Kyoto / 大阪 / 关西机场”。</p>
                </div>
                <div className="flex gap-2.5 items-start">
                  <span className="w-5 h-5 shrink-0 rounded-full bg-slate-900 font-mono text-center font-bold text-white leading-tight text-[10px] flex items-center justify-center">2</span>
                  <p><strong>自动定位与绘制：</strong> 点击“解析定位按钮”，系统将在后台利用 <b>人工智能接口</b> 识别目的地官方坐标并计算出完美的行驶线路轨迹。</p>
                </div>
                <div className="flex gap-2.5 items-start">
                  <span className="w-5 h-5 shrink-0 rounded-full bg-slate-900 font-mono text-center font-bold text-white leading-tight text-[10px] flex items-center justify-center">3</span>
                  <p><strong>海报与艺术定制：</strong> 您可以更换“竖版 3:4”、“方形 1:1” 或者“横版 16:9”画幅比例，更能在下方替换旅行社的抬头，定制专属的分类印章和说明文字。</p>
                </div>
                <div className="flex gap-2.5 items-start">
                  <span className="w-5 h-5 shrink-0 rounded-full bg-slate-900 font-mono text-center font-bold text-white leading-tight text-[10px] flex items-center justify-center">4</span>
                  <p><strong>一键无缝本地离线导出：</strong> 点击“导出海报”会调用 html-to-image 服务在本地进行双倍分辨率渲染（2.0x PixelRatio Canvas，纯净版无模糊），直接交付印刷级海报图片。</p>
                </div>
              </div>

              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 text-[11px] leading-snug">
                💡 <b>跨域安全须知：</b> 导出的地图背景源于 CartoDB 跨域分发守则，渲染速度快且完全合规，日常可自如地将它插在 PPT 或宣传页中。
              </div>

              <button
                onClick={() => setShowHelpModal(false)}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white py-2.5 rounded-xl text-xs font-bold transition-colors mt-2 cursor-pointer shadow-sm"
              >
                我知道了
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
