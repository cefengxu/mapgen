export interface GeocodedLocation {
  originalName: string;
  resolvedName: string;
  lat: number;
  lng: number;
  country: string;
  highlight: string;
}

export interface PosterTheme {
  id: string;
  name: string;
  tileUrl: string;
  attribution: string;
  bgColor: string;       // Outer backing color
  cardBgColor: string;   // Map card board backing color
  frameColor: string;    // Fine border frame around map
  textColor: string;     // Text color in the poster metadata info area
  accentColor: string;   // Colored accents or divider borders
  lineColor: string;     // Route line color on map
  markerBg: string;      // Point marker background fill
  markerBorder: string;  // Point marker border color
  markerText: string;    // Number/text color inside marker
}

export interface PosterLayout {
  id: "portrait" | "square" | "landscape";
  name: string;
  aspectRatio: string;
  width: number;
  height: number;
}

export interface TravelBranding {
  agencyName: string;
  tourName: string;
  tourSubtitle: string;
  customStamp: string;
  stampStyle: "none" | "vintage" | "modern" | "luxury";
  showCoordinates: boolean;
  showIndexInLabels: boolean;
}
