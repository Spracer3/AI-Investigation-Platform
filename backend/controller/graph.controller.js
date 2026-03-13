import driver from "../config/neo4j.js";
import Case from "../models/Case.js";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

// Helper checking access
const checkAccess = async (req, caseId) => {
  const userId = req.userId; // Assuming middleware sets this
  const kase = await Case.findById(caseId);
  if (!kase) throw new Error("Case not found");
  
  // Check if user is owner or member
  const isMember = kase.createdBy === userId || kase.members.some(m => m.uid === userId);
  if (!isMember) throw new Error("Access denied");
  return kase;
};

// GET /api/cases/:caseId/graph
export const getGraph = async (req, res) => {
  const session = driver.session();
  try {
    const { caseId } = req.params;
    await checkAccess(req, caseId);

    const result = await session.run(
      `MATCH (n:Entity {caseId: $caseId})
       OPTIONAL MATCH (n)-[r]->(m:Entity {caseId: $caseId})
       RETURN collect(DISTINCT n) as nodes, collect(DISTINCT r) as relationships`,
      { caseId }
    );

    const record = result.records[0];
    const nodes = record.get("nodes").map(n => ({
      id: n.elementId,
      ...n.properties
    }));
    
    // Process relationships to match frontend expectation (id, source, target, label/type)
    const edges = record.get("relationships").map(r => ({
      id: r.elementId,
      source: r.startNodeElementId,
      target: r.endNodeElementId,
      label: r.type,
      ...r.properties
    }));

    res.json({ nodes, edges });
  } catch (error) {
    console.error("Error fetching graph:", error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

// POST /api/cases/:caseId/graph/suggest (Suggest Links)
export const suggestLinks = async (req, res) => {
  const session = driver.session();
  try {
    const { caseId } = req.params;
    await checkAccess(req, caseId);

    // Fetch current graph data for context
    const result = await session.run(
      `MATCH (n:Entity {caseId: $caseId}) RETURN n.name as name, n.type as type, n.elementId as id`,
      { caseId }
    );
    
    const nodes = result.records.map(r => ({
        name: r.get("name"), 
        type: r.get("type"),
        id: r.get("id")
    }));

    if (nodes.length < 2) return res.json({ suggestions: [] });

    // AI Logic for link suggestion
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          {
             role: "system", 
             content: "You are an investigative AI. Given a list of entities in a case check for potential missing logical links. Return JSON { suggestions: [{ from: 'name', to: 'name', relation: 'TYPE', reason: '...' }] }."
          },
          {
             role: "user",
             content: `Entities: ${JSON.stringify(nodes.map(n => ({name: n.name, type: n.type})))}. Suggest 3 high-probability links.`
          }
        ],
        response_format: { type: "json_object" }
      })
    });
    
    const data = await response.json();
    let content = data.choices[0].message.content;
    const suggestions = JSON.parse(content).suggestions || [];

    // Map names back to IDs if possible
    const enriched = suggestions.map(s => {
        const fromNode = nodes.find(n => n.name === s.from);
        const toNode = nodes.find(n => n.name === s.to);
        return { ...s, fromId: fromNode?.id, toId: toNode?.id };
    }).filter(s => s.fromId && s.toId);

    res.json({ suggestions: enriched });

  } catch (error) {
    console.error("Error suggesting links:", error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

// POST /api/cases/:caseId/graph/suggest/apply
export const applySuggestedLink = async (req, res) => {
  const session = driver.session();
  try {
    const { caseId } = req.params;
    const { fromId, toId, relation } = req.body;
    await checkAccess(req, caseId);

    await session.run(
      `MATCH (a:Entity), (b:Entity)
       WHERE elementId(a) = $fromId AND elementId(b) = $toId
       MERGE (a)-[r:${relation.replace(/ /g, '_').toUpperCase()}]->(b)
       RETURN r`,
      { fromId, toId }
    );
    
    res.json({ fromId, toId, relation });
  } catch (error) {
    console.error("Error applying link:", error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

// POST /api/cases/:caseId/graph/hidden-connections
export const findHiddenConnections = async (req, res) => {
    // Placeholder - implement proper shortest path logic if needed later
    res.json({ path: { nodes: [], edges: [], steps: [], summary: "Shortest path unavailable yet." } });
};

// POST /api/cases/:caseId/graph/ask
export const askGraph = async (req, res) => {
     // Placeholder - RAG logic for graph
     res.json({ answer: "Graph Q&A feature coming soon.", data: [] });
};

// GET /api/cases/:caseId/graph/status
export const getGraphStatus = async (req, res) => {
    res.json({ phase: 'complete' });
};

// POST /api/cases/:caseId/graph/next-steps (NEW FEATURE)
export const suggestNextSteps = async (req, res) => {
  const session = driver.session();
  try {
    const { caseId } = req.params;
    await checkAccess(req, caseId);

    // Fetch the entire graph graph structure for analysis
    const result = await session.run(
      `MATCH (n:Entity {caseId: $caseId})
       OPTIONAL MATCH (n)-[r]->(m:Entity {caseId: $caseId})
       RETURN 
         collect(DISTINCT {name: n.name, type: n.type}) as nodes, 
         collect(DISTINCT {source: startNode(r).name, target: endNode(r).name, type: type(r)}) as relationships`,
      { caseId }
    );

    const record = result.records[0];
    const nodes = record.get("nodes");
    const rels = record.get("relationships");

    if (nodes.length === 0) {
      return res.json({ steps: ["Start by adding evidence and extracting entities to build the graph."] });
    }

    const prompt = `
      You are a senior detective assistant. Analyze the following investigation graph structure and suggest 3-5 concrete, actionable next investigative steps.
      Focus on:
      1. Isolated nodes that need connection.
      2. Weak links that need verification.
      3. Key entities (Hubs) that need deeper background checks.
      4. Missing data types (e.g. if we have financial data but no dates).

      Graph Data:
      Nodes: ${JSON.stringify(nodes)}
      Relationships: ${JSON.stringify(rels)}

      Output JSON format:
      {
        "steps": [
          "Investigate [Entity] for...",
          "Check if [Entity A] knows [Entity B] because...",
          "Find financial records for..."
        ]
      }
    `;

    const response = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.1-8b-instant",
          messages: [
            { role: "system", content: "You are a helpful investigation assistant. valid JSON only." },
            { role: "user", content: prompt }
          ],
          response_format: { type: "json_object" }
        })
      });
  
      const data = await response.json();
      const content = data.choices[0].message.content;
      const parsed = JSON.parse(content);

      res.json({ steps: parsed.steps || [] });

  } catch (error) {
    console.error("Error suggesting next steps:", error);
    res.status(500).json({ message: error.message, steps: [] });
  } finally {
    await session.close();
  }
};

