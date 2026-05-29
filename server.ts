import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini API client
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
} else {
  console.warn("WARNING: GEMINI_API_KEY environment variable is not set. Geocoding feature will be unavailable.");
}

// API endpoint to geocode travel locations using Gemini 3.5 Flash
app.post("/api/geocode", async (req, res) => {
  try {
    const { locations } = req.body;
    
    if (!locations || !Array.isArray(locations) || locations.length === 0) {
      return res.status(400).json({ error: "Invalid locations array provided." });
    }

    if (!ai) {
      return res.status(503).json({ 
        error: "Gemini AI Geocoding Service is not initialized. Please configure GEMINI_API_KEY in Settings > Secrets." 
      });
    }

    const prompt = `You are a precise geocoding assistant for a travel agency map poster maker.
Given a list of travel locations (which can contain typos, mix of Chinese and English, or general landmarks), determine their precise geographical coordinates relative to their actual positions.

CRITICAL REQUIREMENT: You MUST preserve the exact sequence and total count of locations provided in the input list. 
Do NOT group, sort, rearrange, or skip any locations. The output 'results' array must correspond EXACTLY index-by-index to the input list (i.e. results[i] represents the geocoded result for the i-th input location).

For each location, return:
1. The original name entered.
2. The resolved clean official tourist-friendly name (e.g. "清水寺 (Kiyomizu-dera)" or "富士山五合目 (Fuji Fifth Station)").
3. Precise Latitude decimal coordinate.
4. Precise Longitude decimal coordinate.
5. Country of this location.
6. A very brief 1-sentence scenic highlight / description.

List of locations to geocode in order:
${locations.map((loc, idx) => `${idx + 1}. ${loc}`).join("\n")}

Respond ONLY with JSON matching the specified schema. Ensure coords are actual realistic numbers.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            results: {
              type: Type.ARRAY,
              description: "List of geocoded coordinates",
              items: {
                type: Type.OBJECT,
                properties: {
                  originalName: { type: Type.STRING, description: "The original location string provided by user" },
                  resolvedName: { type: Type.STRING, description: "Cleaned official Chinese or English name of the location" },
                  lat: { type: Type.NUMBER, description: "Latitude coordinate of the location" },
                  lng: { type: Type.NUMBER, description: "Longitude coordinate of the location" },
                  country: { type: Type.STRING, description: "Country of this location" },
                  highlight: { type: Type.STRING, description: "A very brief 1-sentence travel highlight or attraction of this location" }
                },
                required: ["originalName", "resolvedName", "lat", "lng", "country", "highlight"]
              }
            }
          },
          required: ["results"]
        }
      }
    });

    const text = response.text;
    if (!text) {
      throw new Error("Empty response from Gemini AI.");
    }

    const data = JSON.parse(text);
    return res.json(data);
  } catch (error: any) {
    console.error("Geocoding API error:", error);
    return res.status(500).json({ error: error.message || "Failed to geocode locations via AI." });
  }
});

// API endpoint to generate high-quality travel copywriting for travel agency brochures
app.post("/api/generate-copywriter", async (req, res) => {
  try {
    const { locations, branding } = req.body;
    
    if (!locations || !Array.isArray(locations) || locations.length === 0) {
      return res.status(400).json({ error: "Invalid locations array provided." });
    }

    if (!ai) {
      return res.status(503).json({ 
        error: "Gemini AI Copywriting Service is not initialized. Please configure GEMINI_API_KEY." 
      });
    }

    const prompt = `You are an expert travel brochure copywriter. Your goal is to write a highly attractive and professional travel agenda profile for a travel agency, using the travel points provided below.
The travel agency name is: "${branding?.agencyName || '寰宇奢华旅行社'}"
The main tour name is: "${branding?.tourName || '梦幻黄金线路纵览'}"

Locations provided (with their resolved landmark name and attributes):
${locations.map((loc: any, idx: number) => `- Point ${idx + 1}: ${loc.resolvedName} (Scenic highlight: ${loc.highlight || 'None'})`).join("\n")}

Please write custom promotional copywriting in Chinese. Structure your response into these beautiful sections in Markdown format:
1. 🌟 **线路总览 (Itinerary Summary)**: Describe the essence of this tour, who it is best for, and why they should choose "${branding?.agencyName}". (Make it sound elite, professional, and full of wanderlust!)
2. 🗺️ **深度行程动线拆解 (Step-by-Step Route Breakdown)**: For each of the locations (from 1 to ${locations.length}), write an engaging paragraph detailing why this landmark is iconic, what tourists will do there, and the transition/travel motion to the next step.
3. 💎 **独家尊享亮点 (Exclusive Services & Highlights)**: Write 3 bullet points showing what extra value or premium experiences customers get.
4. 💡 **旅行社专家温馨提示 (Expert Travel Tips)**: Write 3 practical tips customized for this region (e.g. perfect seasons, footwear, photography spots, cultural etiquettes).

Format your output in professional, elegant, and highly structured markdown.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
    });

    const docText = response.text;
    return res.json({ text: docText });
  } catch (error: any) {
    console.error("Copywriting API error:", error);
    return res.status(500).json({ error: error.message || "Failed to generate copywriting." });
  }
});

// Configure Vite middleware or static server based on environment
async function initServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Running on http://localhost:${PORT} with NodeEnv: ${process.env.NODE_ENV || "development"}`);
  });
}

initServer().catch((err) => {
  console.error("Failed to start Express-Vite server:", err);
});
