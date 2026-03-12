import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const model = genAI.getGenerativeModel({
  model: "gemini-1.5-flash-latest",
  generationConfig: {
    responseMimeType: "application/json",
    temperature: 0,
    maxOutputTokens: 700,
  },
});

/**
 * Extract named entities and their relationships from an evidence document.
 * Returns entities to become graph nodes and relationships to become graph edges.
 *
 * @param {object} evidence - { title, description, extractedText }
 * @returns {{ entities: Array<{name,type}>, relationships: Array<{from,to,relation}> }}
 */
export async function extractEntities(evidence) {
  const content = [
    `Title: ${evidence.title}`,
    evidence.description ? `Description: ${evidence.description}` : null,
    evidence.extractedText
      ? `Content: ${evidence.extractedText.substring(0, 1400)}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  const prompt = `You are a forensic analyst. Extract all named entities and their direct relationships from this evidence document.

${content}

Return ONLY valid JSON with this exact structure:
{
  "entities": [
    {"name": "Full Entity Name", "type": "PERSON|ORGANIZATION|LOCATION|EVENT|ASSET|FINANCIAL_INSTRUMENT"}
  ],
  "relationships": [
    {"from": "entity name", "to": "entity name", "relation": "RELATION_LABEL"}
  ]
}

Rules for entities:
- Extract 2 to 8 SPECIFIC named entities. Never use generic terms like "the employee", "the bank", "the suspect", "the victim".
- PERSON: use full personal names when available (e.g. "John Smith", "Maria Rodriguez")
- ORGANIZATION: full organization or company names (e.g. "Acme Corporation", "Deutsche Bank AG")
- LOCATION: specific named places (e.g. "New York Office", "Warehouse 5 Dock Road")
- EVENT: specific identified events (e.g. "Board Meeting Jan 5 2024", "Wire Transfer #4421")
- ASSET: specific physical or digital assets (e.g. "Server Room B", "Vehicle VIN-12345")
- FINANCIAL_INSTRUMENT: specific accounts, transactions or funds (e.g. "Account #12345", "Wire $50,000 to Cayman")
- If you cannot identify any specific named entities, return empty arrays.

Rules for relationships:
- Only create a relationship where BOTH entity names appear in your entities list above.
- Use specific relation labels: WORKS_FOR, AUTHORIZED, TRANSFERRED_FUNDS_TO, OWNS, PRESENT_AT, EMPLOYED_AT, MANAGES, IMPLICATED_IN, COMMUNICATED_WITH, CONNECTED_TO, FINANCIAL_LINK, SENT, RECEIVED, WITNESSED, OPERATED`;

  try {
    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    let parsed;
    try {
      parsed = JSON.parse(responseText);
    } catch {
      console.warn("[EntityExtractor] JSON parse failed:", responseText.substring(0, 200));
      return { entities: [], relationships: [] };
    }

    const entities = (parsed.entities || [])
      .filter((e) => e.name && typeof e.name === "string" && e.type)
      .slice(0, 8)
      .map((e) => ({ name: e.name.trim(), type: e.type.toUpperCase() }));

    const entityNames = new Set(entities.map((e) => e.name));

    const relationships = (parsed.relationships || []).filter(
      (r) =>
        r.from &&
        r.to &&
        r.relation &&
        entityNames.has(r.from) &&
        entityNames.has(r.to) &&
        r.from !== r.to
    );

    console.log(
      `[EntityExtractor] "${evidence.title}" → ${entities.length} entities, ${relationships.length} relationships`
    );
    return { entities, relationships };
  } catch (err) {
    console.warn("[EntityExtractor] Error:", err.message);
    return { entities: [], relationships: [] };
  }
}
