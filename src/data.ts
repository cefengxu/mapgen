import { PosterTheme, PosterLayout } from "./types";

export const PRESET_THEMES: PosterTheme[] = [
  {
    id: "classic-minimalist",
    name: "Classic Minimal minimalist (经典极简)",
    tileUrl: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; CartoDB",
    bgColor: "bg-[#E5E7EB]", // Gray background for workspace
    cardBgColor: "#FFFFFF",
    frameColor: "#1F2937",    // Fine dark gray border
    textColor: "#111827",     // Charcoal body text
    accentColor: "#4B5563",
    lineColor: "#111827",     // Bold charcoal line
    markerBg: "#FFFFFF",
    markerBorder: "#111827",
    markerText: "#111827",
  },
  {
    id: "midnight-glow",
    name: "Midnight Luxury Glow (深邃雅金)",
    tileUrl: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; CartoDB",
    bgColor: "bg-[#0B0F19]", // Pitch obsidian dark workspace
    cardBgColor: "#111625",
    frameColor: "#D97706",    // Fine warm brass border
    textColor: "#ECF0F1",     // Clean off-white
    accentColor: "#F59E0B",   // Vivid Amber
    lineColor: "#D97706",     // Glowing gold line
    markerBg: "#D97706",
    markerBorder: "#FBBF24",
    markerText: "#FFFFFF",
  },
  {
    id: "vintage-board",
    name: "Vintage Explorer (复古经典)",
    tileUrl: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    attribution: "&copy; CartoDB",
    bgColor: "bg-[#2D2115]", // Deep warm coffee cocoa
    cardBgColor: "#FAECE1",   // Warm paper canvas
    frameColor: "#78350F",    // Cedar wood border
    textColor: "#451A03",     // Roasted chicory brown
    accentColor: "#B91C1C",   // Antique Crimson Red
    lineColor: "#851212",     // Deep Rust route
    markerBg: "#FAECE1",
    markerBorder: "#851212",
    markerText: "#851212",
  },
  {
    id: "nordic-blue",
    name: "Nordic Ice Cave (冰川极光)",
    tileUrl: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", // Customized with cold filter
    attribution: "&copy; CartoDB",
    bgColor: "bg-[#0F172A]", // Steel blue slate
    cardBgColor: "#E0F2FE",   // Light Ice Blue
    frameColor: "#0369A1",    // Frosted Teal
    textColor: "#0F172A",     // Deep Arctic Blue
    accentColor: "#0284C7",   // Sky highlight
    lineColor: "#0284C7",     // Dark glacier blue route
    markerBg: "#E0F2FE",
    markerBorder: "#0284C7",
    markerText: "#0F172A",
  }
];

export const PRESET_LAYOUTS: PosterLayout[] = [
  {
    id: "portrait",
    name: "纵向竖版海报 (3:4 Poster)",
    aspectRatio: "3/4",
    width: 540,
    height: 720,
  },
  {
    id: "square",
    name: "方形海报卡片 (1:1 Card)",
    aspectRatio: "1/1",
    width: 600,
    height: 600,
  },
  {
    id: "landscape",
    name: "横向宣传配图 (16:9 Banner)",
    aspectRatio: "16/9",
    width: 800,
    height: 450,
  }
];

export interface TravelTemplate {
  name: string;
  description: string;
  inputString: string;
  themeId: string;
  branding: {
    agencyName: string;
    tourName: string;
    tourSubtitle: string;
    customStamp: string;
  };
}

export const PRESET_TEMPLATES: TravelTemplate[] = [
  {
    name: "日本本州经典黄金路线",
    description: "东京、箱根、京都、大阪 7 日经典度假深度游动线",
    inputString: "东京 / 箱根雕刻之森美术馆 / 富士山五合目 / 京都清水寺 / 大阪心斋桥 / 关西国际机场 / Tokyo Tower",
    themeId: "classic-minimalist",
    branding: {
      agencyName: "山海行纪国际旅行社 / SANHAI AGENCY",
      tourName: "JAPAN SUMMIT EXPLORATION",
      tourSubtitle: "TOKYO - HAKONE - FUJI - KYOTO - OSAKA CLASSIC ITINERARY",
      customStamp: "★ 日本经典黄金路线 认证行程 ★"
    }
  },
  {
    name: "欧洲法意瑞梦幻之旅",
    description: "意式古城罗马、佛罗伦萨、威尼斯，瑞士雪国，法式巴黎 12 日深度游路线",
    inputString: "罗马斗兽场 / Florence Cathedral / 威尼斯圣马可广场 / 瑞士采尔马特马特洪峰 / 少女峰 / 巴黎埃菲尔铁塔",
    themeId: "vintage-board",
    branding: {
      agencyName: "寰宇臻选尊享游 (WORLD LUXURY TRAVELS)",
      tourName: "GRAND EUROPEAN EXPERIENCE",
      tourSubtitle: "ROME - FLORENCE - VENICE - JUNGFRAU - PARIS CULTURAL WONDERS",
      customStamp: "⭐ 寰宇非凡·法意瑞殿堂游 ⭐"
    }
  },
  {
    name: "美国西海岸一号公路自驾",
    description: "旧金山到洛杉矶，美西自驾胜地一号公路精选路线",
    inputString: "San Francisco Golden Gate Bridge / 蒙特雷 17 哩海滩 / 丹麦小镇 Solvang / 圣莫尼卡海滩 / 洛杉矶好莱坞",
    themeId: "nordic-blue",
    branding: {
      agencyName: "行无疆越野自驾俱乐部 (WILD FRONTIER ADVENTURES)",
      tourName: "WEST COAST PACIFIC HIGHWAY",
      tourSubtitle: "SAN FRANCISCO - MONTEREY - SOLAR OVERPASS - SANTA MONICA - LOS ANGELES",
      customStamp: "☀ CALIFORNIA EXPEDITION ☀"
    }
  },
  {
    name: "大西北青海甘肃经典环线",
    description: "天空之镜茶卡盐湖，绝美敦煌莫高窟，七彩丹霞探险",
    inputString: "西宁东关清真大寺 / 青海湖二郎剑 / 茶卡盐湖 / 敦煌莫高窟 / 鸣沙山月牙泉 / 张掖七彩丹霞",
    themeId: "midnight-glow",
    branding: {
      agencyName: "丝路驼铃探险队 (SILK ROAD EXPEDITIONS)",
      tourName: "HEXI CORRIDOR & SILK ROAD WONDERS",
      tourSubtitle: "XINING - CHAKA - DUNHUANG - CRESCENT MOON LAKE - ZHANGYE OVERLAND TOUR",
      customStamp: "★ 丝路经典·大美青甘精品游 ★"
    }
  }
];
