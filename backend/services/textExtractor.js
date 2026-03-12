import axios from "axios";
import * as Tesseract from "tesseract.js";
import { createRequire } from "module";
import * as cheerio from "cheerio";

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");

export async function extractText(evidence) {
  try {
    switch (evidence.type) {
      case "note":
        return evidence.description || evidence.title || "";

      case "link": {
        try {
          const response = await axios.get(evidence.source || evidence.fileUrl, {
            timeout: 10000,
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            },
          });
          const $ = cheerio.load(response.data);

          const title = $("title").text() || $('meta[name="og:title"]').attr("content") || "";
          const description =
            $('meta[name="description"]').attr("content") ||
            $('meta[name="og:description"]').attr("content") ||
            "";

          const paragraphs = [];
          $("p").each((_, el) => {
            const text = $(el).text().trim();
            if (text) paragraphs.push(text);
          });

          const headings = [];
          $("h1, h2, h3").each((_, el) => {
            const text = $(el).text().trim();
            if (text) headings.push(text);
          });

          let extracted = [title, description, ...headings, ...paragraphs]
            .filter(Boolean)
            .join("\n");

          return extracted.substring(0, 3000);
        } catch (err) {
          console.warn("[TextExtractor] Failed to extract from link:", err.message);
          return evidence.title || "";
        }
      }

      case "image": {
        try {
          const response = await axios.get(evidence.fileUrl, {
            responseType: "arraybuffer",
            timeout: 30000,
          });
          const buffer = Buffer.from(response.data);

          const result = await Tesseract.recognize(buffer, "eng");
          return result.data.text || "";
        } catch (err) {
          console.warn("[TextExtractor] Failed to extract from image:", err.message);
          return evidence.title || "";
        }
      }

      case "document": {
        try {
          const response = await axios.get(evidence.fileUrl, {
            responseType: "arraybuffer",
            timeout: 30000,
          });
          const buffer = Buffer.from(response.data);

          if (evidence.fileType?.includes("pdf")) {
            const parsed = await pdfParse(buffer);
            return parsed.text || "";
          } else {
            return buffer.toString("utf8");
          }
        } catch (err) {
          console.warn("[TextExtractor] Failed to extract from document:", err.message);
          return evidence.title || "";
        }
      }

      case "media": {
        const parts = [evidence.title, evidence.description, evidence.tags?.join(" ")]
          .filter(Boolean);
        return parts.join(" ") || evidence.title || "";
      }

      default:
        return evidence.title || "";
    }
  } catch (err) {
    console.warn("[TextExtractor] Unexpected error:", err.message);
    return evidence.title || "";
  }
}
