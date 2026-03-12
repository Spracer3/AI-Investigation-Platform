const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

/**
 * Extract named entities and their relationships from an evidence document.
 * Uses Groq llama-3.1-8b-instant with JSON mode for reliable structured output.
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

  const systemPrompt = `You are a forensic analyst. Extract named entities and relationships from evidence documents.
Always respond with ONLY a valid JSON object — no markdown, no extra text.
JSON structure:
{
  "entities": [{"name": "string", "type": "PERSON|ORGANIZATION|LOCATION|EVENT|ASSET|FINANCIAL_INSTRUMENT"}],
  "relationships": [{"from": "entity name", "to": "entity name", "relation": "RELATION_LABEL"}]
}

CRITICAL: Only extract entities that are EXPLICITLY mentioned in the text. Do NOT create entities based on assumptions.`;

  const userPrompt = `Extract entities from this evidence:

${content}

STRICT Rules:
- Extract 2 to 8 SPECIFIC named entities that are EXPLICITLY mentioned in the text above.
- NO generic terms ("the employee", "the bank", "the suspect", "the person", "someone").
- NO assumptions or inferences - only what is clearly stated.
- NO hallucinated names. Do NOT output example names from this prompt (like "John Doe") unless they appear in the source text.
- PERSON: exact full names mentioned (e.g. "Robert Anderson", "Sarah Lee") 
- ORGANIZATION: exact org names mentioned (e.g. "Global Corp", "City Bank")
- LOCATION: specific places mentioned (e.g. "Seattle Branch", "Main St Apartment")
- EVENT: specific events mentioned (e.g. "Transaction #999", "Board Meeting")
- ASSET: specific assets mentioned (e.g. "Laptop S/N 123", "Blue Sedan")
- FINANCIAL_INSTRUMENT: specific accounts/amounts mentioned (e.g. "Account #5555", "$10,000 Transfer")

Relationships: ONLY between entities in your list. Use: WORKS_FOR, TRANSFERRED_FUNDS_TO, OWNS, EMPLOYED_AT, MANAGES, COMMUNICATED_WITH, CONNECTED_TO, FINANCIAL_LINK, PRESENT_AT, IMPLICATED_IN

If no specific named entities are clearly mentioned in the text, return empty arrays.

Remember: Every entity name must appear EXACTLY in the source text above. Do NOT include entities that are not in the text.`;

  try {
    console.log(`[EntityExtractor] Processing: "${evidence.title}"`);
    console.log(`[EntityExtractor] Content length: ${content.length} chars`);
    
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0,
        max_tokens: 800,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.warn("[EntityExtractor] Groq API error:", err.substring(0, 200));
      return { entities: [], relationships: [] };
    }

    const groqData = await response.json();
    let raw = groqData.choices?.[0]?.message?.content || "{}";

    // Strip any accidental markdown fences
    raw = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      console.warn("[EntityExtractor] JSON parse failed:", raw.substring(0, 200));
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
