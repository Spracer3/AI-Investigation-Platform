import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const model = genAI.getGenerativeModel({
  model: "gemini-1.5-flash-latest",
  generationConfig: {
    responseMimeType: "application/json",
    temperature: 0,
    maxOutputTokens: 200,
  },
});

export async function detectRelationship(evidenceA, evidenceB) {
  try {
    const textA = (evidenceA.extractedText || "").substring(0, 800);
    const textB = (evidenceB.extractedText || "").substring(0, 800);

    const prompt = `You are an investigative analyst. Analyze these two pieces of evidence and determine if they share a meaningful connection.

Evidence A:
Title: ${evidenceA.title}
Text: ${textA}

Evidence B:
Title: ${evidenceB.title}
Text: ${textB}

If they are meaningfully related, respond with JSON: { "relation": "RELATION_LABEL" }
Use SCREAMING_SNAKE_CASE labels like: SAME_PERSON, SAME_LOCATION, SAME_EVENT, FINANCIAL_LINK, CORROBORATES, CONTRADICTS, MENTIONS, TEMPORAL_OVERLAP

If they are NOT meaningfully related, respond with JSON: { "relation": null }`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    let parsed;
    try {
      parsed = JSON.parse(responseText);
    } catch (e) {
      console.warn("[RelationshipDetector] Failed to parse JSON response:", responseText);
      return null;
    }

    if (parsed.relation && typeof parsed.relation === "string") {
      return parsed.relation;
    }

    return null;
  } catch (err) {
    console.warn("[RelationshipDetector] Error:", err.message);
    return null;
  }
}
