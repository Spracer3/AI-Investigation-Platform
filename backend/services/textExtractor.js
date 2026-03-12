import axios from "axios";
import * as Tesseract from "tesseract.js";
import { createRequire } from "module";
import * as cheerio from "cheerio";

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");

export async function extractText(evidence) {
  console.log(`[TextExtractor] Processing: "${evidence.title}" (${evidence.type})`);
  console.log(`[TextExtractor]   File URL: ${evidence.fileUrl}`);
  console.log(`[TextExtractor]   File Type: ${evidence.fileType}`);
  
  try {
    switch (evidence.type) {
      case "note":
        const noteText = evidence.description || evidence.title || "";
        console.log(`[TextExtractor] Note extracted: ${noteText.length} chars`);
        return noteText;

      case "link": {
        try {
          console.log(`[TextExtractor] Fetching link: ${evidence.source || evidence.fileUrl}`);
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

          extracted = extracted.substring(0, 3000);
          console.log(`[TextExtractor] Link extracted: ${extracted.length} chars`);
          return extracted;
        } catch (err) {
          console.warn("[TextExtractor] Failed to extract from link:", err.message);
          return evidence.title || "";
        }
      }

      case "image": {
        try {
          console.log(`[TextExtractor] Processing image with OCR...`);
          if (!evidence.fileUrl) {
            throw new Error("No file URL provided for image");
          }
          
          const response = await axios.get(evidence.fileUrl, {
            responseType: "arraybuffer",
            timeout: 30000,
          });
          const buffer = Buffer.from(response.data);
          console.log(`[TextExtractor] Downloaded ${buffer.length} bytes for OCR`);

          const result = await Tesseract.recognize(buffer, "eng");
          const extractedText = result.data.text || "";
          console.log(`[TextExtractor] OCR extracted: ${extractedText.length} chars`);
          console.log(`[TextExtractor] OCR preview: "${extractedText.substring(0, 200)}"`);
          return extractedText;
        } catch (err) {
          console.warn("[TextExtractor] Failed to extract from image:", err.message);
          return evidence.title || "";
        }
      }

      case "document": {
        try {
          console.log(`[TextExtractor] Processing document...`);
          if (!evidence.fileUrl) {
            throw new Error("No file URL provided for document");
          }
          
          const response = await axios.get(evidence.fileUrl, {
            responseType: "arraybuffer",
            timeout: 30000,
          });
          const buffer = Buffer.from(response.data);
          console.log(`[TextExtractor] Downloaded ${buffer.length} bytes`);

          let extractedText = "";
          if (evidence.fileType?.includes("pdf")) {
            console.log(`[TextExtractor] Processing as PDF...`);
            const parsed = await pdfParse(buffer);
            extractedText = parsed.text || "";
          } else {
            console.log(`[TextExtractor] Processing as plain text...`);
            extractedText = buffer.toString("utf8");
          }
          
          console.log(`[TextExtractor] Document extracted: ${extractedText.length} chars`);
          console.log(`[TextExtractor] Document preview: "${extractedText.substring(0, 200)}"`);
          return extractedText;
        } catch (err) {
          console.warn("[TextExtractor] Failed to extract from document:", err.message);
          console.warn("[TextExtractor] Error details:", err.stack);
          return evidence.title || "";
        }
      }

      case "media": {
        const parts = [evidence.title, evidence.description, evidence.tags?.join(" ")]
          .filter(Boolean);
        const mediaText = parts.join(" ") || evidence.title || "";
        console.log(`[TextExtractor] Media extracted: ${mediaText.length} chars`);
        return mediaText;
      }

      default:
        console.log(`[TextExtractor] Unknown type, using title: "${evidence.title}"`);
        return evidence.title || "";
    }
  } catch (err) {
    console.error("[TextExtractor] Unexpected error:", err.message);
    console.error("[TextExtractor] Stack trace:", err.stack);
    return evidence.title || "";
  }
}
