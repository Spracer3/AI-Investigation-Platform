import express from "express";
import isAuth from "../middleware/auth.middleware.js";
import Case from "../models/Case.js";
import UserProfile from "../models/UserProfile.js";
import Evidence from "../models/Evidence.js";
import { addCaseGraphJob, getJobStatus } from "../jobs/processCase.js";
import driver from "../config/neo4j.js";
import { ensureNode, linkNodes, linkById } from "../services/neo4jBridge.js";
import { validateCaseIsolation, purgeEntitiesFromOtherCases } from "../services/caseIsolation.js";

const caseRouter = express.Router();

caseRouter.use(isAuth);

caseRouter.post("/", async (req, res) => {
  try {
    const { title, description, tags } = req.body;

    if (!title || title.trim() === "") {
      return res.status(400).json({ message: "Title is required" });
    }

    const user = await UserProfile.findOne({ uid: req.userId });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const newCase = new Case({
      title: title.trim(),
      description: description?.trim() || "",
      tags: tags || [],
      createdBy: req.userId,
      members: [
        {
          uid: req.userId,
          email: user.email,
          displayName: user.displayName,
          role: "owner",
        },
      ],
    });

    await newCase.save();
    res.status(201).json(newCase);
  } catch (error) {
    console.error("Create case error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

caseRouter.get("/", async (req, res) => {
  try {
    const cases = await Case.find({
      "members.uid": req.userId,
    }).sort({ updatedAt: -1 });

    res.status(200).json(cases);
  } catch (error) {
    console.error("Get cases error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

caseRouter.get("/:id", async (req, res) => {
  try {
    const caseDoc = await Case.findById(req.params.id);

    if (!caseDoc) {
      return res.status(404).json({ message: "Case not found" });
    }

    const isMember = caseDoc.members.some(
      (member) => member.uid === req.userId
    );
    if (!isMember) {
      return res.status(403).json({ message: "Access denied" });
    }

    res.status(200).json(caseDoc);
  } catch (error) {
    console.error("Get case error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

caseRouter.put("/:id", async (req, res) => {
  try {
    const { title, description, status, tags } = req.body;
    const caseDoc = await Case.findById(req.params.id);

    if (!caseDoc) {
      return res.status(404).json({ message: "Case not found" });
    }

    const userMember = caseDoc.members.find(
      (member) => member.uid === req.userId
    );
    if (!userMember || !["owner", "editor"].includes(userMember.role)) {
      return res.status(403).json({ message: "Access denied" });
    }

    if (title !== undefined) caseDoc.title = title.trim();
    if (description !== undefined) caseDoc.description = description?.trim() || "";
    if (status !== undefined && ["active", "closed", "archived"].includes(status)) {
      caseDoc.status = status;
    }
    if (tags !== undefined) caseDoc.tags = tags || [];

    await caseDoc.save();
    res.status(200).json(caseDoc);
  } catch (error) {
    console.error("Update case error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

caseRouter.post("/:id/members", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || email.trim() === "") {
      return res.status(400).json({ message: "Email is required" });
    }

    const caseDoc = await Case.findById(req.params.id);
    if (!caseDoc) {
      return res.status(404).json({ message: "Case not found" });
    }

    const userMember = caseDoc.members.find(
      (member) => member.uid === req.userId
    );
    if (!userMember || userMember.role !== "owner") {
      return res.status(403).json({ message: "Only owner can add members" });
    }

    const newMember = await UserProfile.findOne({ email: email.toLowerCase() });
    if (!newMember) {
      return res.status(404).json({ message: "User not found" });
    }

    const memberExists = caseDoc.members.some(
      (member) => member.uid === newMember.uid
    );
    if (memberExists) {
      return res.status(400).json({ message: "User is already a member" });
    }

    caseDoc.members.push({
      uid: newMember.uid,
      email: newMember.email,
      displayName: newMember.displayName,
      role: "editor",
    });

    await caseDoc.save();
    res.status(200).json(caseDoc);
  } catch (error) {
    console.error("Add member error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

caseRouter.post("/:id/toggle-archive", async (req, res) => {
  try {
    const caseDoc = await Case.findById(req.params.id);

    if (!caseDoc) {
      return res.status(404).json({ message: "Case not found" });
    }

    const userMember = caseDoc.members.find(
      (member) => member.uid === req.userId
    );
    if (!userMember || !['owner', 'editor'].includes(userMember.role)) {
      return res.status(403).json({ message: "Access denied" });
    }

    // Toggle between archived and active
    if (caseDoc.status === "archived") {
      caseDoc.status = "active";
    } else {
      caseDoc.status = "archived";
    }

    await caseDoc.save();
    res.status(200).json(caseDoc);
  } catch (error) {
    console.error("Toggle archive case error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

caseRouter.delete("/:id", async (req, res) => {
  try {
    const caseDoc = await Case.findById(req.params.id);

    if (!caseDoc) {
      return res.status(404).json({ message: "Case not found" });
    }

    const userMember = caseDoc.members.find(
      (member) => member.uid === req.userId
    );
    if (!userMember || userMember.role !== "owner") {
      return res.status(403).json({ message: "Only owner can delete case" });
    }

    await Case.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: "Case deleted successfully" });
  } catch (error) {
    console.error("Delete case error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

caseRouter.post("/:id/analyze", async (req, res) => {
  try {
    const caseDoc = await Case.findById(req.params.id);

    if (!caseDoc) {
      return res.status(404).json({ message: "Case not found" });
    }

    const isMember = caseDoc.members.some(
      (member) => member.uid === req.userId
    );
    if (!isMember) {
      return res.status(403).json({ message: "Access denied" });
    }

    // Get evidence details for logging
    const evidenceList = await Evidence.find({ caseId: req.params.id }).select('title type createdAt').lean();
    const evidenceCount = evidenceList.length;

    if (evidenceCount < 2) {
      return res.status(400).json({
        error: "At least 2 evidence items are required to analyze",
      });
    }

    // Log evidence that will be analyzed
    console.log(`[Analyze] Starting analysis for case ${req.params.id} with ${evidenceCount} evidence items:`);
    evidenceList.forEach((ev, idx) => {
      console.log(`  ${idx + 1}. "${ev.title}" (${ev.type}) - added ${ev.createdAt}`);
    });

    // Fire and forget: queue the job asynchronously
    addCaseGraphJob(req.params.id);

    const estimatedPairs = (evidenceCount * (evidenceCount - 1)) / 2;

    res.status(202).json({
      message: "Analysis started. Evidence nodes are being registered and linked in the graph.",
      caseId: req.params.id,
      evidenceCount,
      estimatedPairs: Math.floor(estimatedPairs),
    });
  } catch (error) {
    console.error("Analyze case error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// ==================== GRAPH ROUTES ====================

// Route 0: GET /api/cases/:id/graph/status  (pipeline progress polling)
caseRouter.get("/:id/graph/status", async (req, res) => {
  try {
    const caseDoc = await Case.findById(req.params.id);
    if (!caseDoc) return res.status(404).json({ message: "Case not found" });
    const isMember = caseDoc.members.some((m) => m.uid === req.userId);
    if (!isMember) return res.status(403).json({ message: "Access denied" });
    res.status(200).json(getJobStatus(req.params.id));
  } catch (error) {
    console.error("Graph status error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// Route 1: GET /api/cases/:id/graph
caseRouter.get("/:id/graph", async (req, res) => {
  const session = driver.session();
  try {
    const caseDoc = await Case.findById(req.params.id);
    if (!caseDoc) {
      return res.status(404).json({ message: "Case not found" });
    }

    const isMember = caseDoc.members.some((m) => m.uid === req.userId);
    if (!isMember) {
      return res.status(403).json({ message: "Access denied" });
    }

    // CRITICAL: Ensure caseId is always a string for Neo4j consistency
    const caseId = String(req.params.id);
    console.log(`[GetGraph] Fetching graph for case: ${caseId}`);
    
    // CRITICAL: Validate case isolation before returning graph
    // We only log contamination here instead of purging, to avoid race conditions if multiple users/tabs are active.
    // The query below filters strictly by caseId, so cross-talk shouldn't be visible anyway.
    const contamination = await validateCaseIsolation(caseId);
    if (contamination.length > 0) {
      console.warn(`[GetGraph] ⚠ Potential contamination: Found ${contamination.length} entities from other cases.`);
      // Do NOT purge automatically here - rely on filter
    }

    // ── Primary: try to fetch :Entity nodes created by entity extraction ──
    let entityNodes = [];
    let entityEdges = [];
    try {
      const nodeResult = await session.run(
        `MATCH (e:Entity {caseId: $caseId})
         RETURN e.id AS id, e.name AS name, e.type AS type, e.evidenceTitles AS evidenceTitles`,
        { caseId }
      );
      entityNodes = nodeResult.records.map((r) => ({
        id: r.get("id"),
        data: {
          label: r.get("name"),
          type: r.get("type") || "UNKNOWN",
          evidenceTitles: r.get("evidenceTitles") || [],
        },
      }));
      console.log(`[GetGraph] Found ${entityNodes.length} entity nodes for case ${caseId}`);
      
      // CRITICAL VALIDATION: Get current evidence titles to validate entities
      const currentEvidenceList = await Evidence.find({ caseId }).lean();
      const currentEvidenceTitles = new Set(currentEvidenceList.map(ev => ev.title));
      console.log(`[GetGraph] Current evidence in case: ${Array.from(currentEvidenceTitles).join(", ")}`);
      
      // Filter out entities that don't reference any current evidence
      const invalidEntityIds = [];
      const validEntityNodes = entityNodes.filter(node => {
        const entityEvidenceTitles = node.data.evidenceTitles || [];
        const hasCurrentEvidence = entityEvidenceTitles.some(title => currentEvidenceTitles.has(title));
        if (!hasCurrentEvidence && entityEvidenceTitles.length > 0) {
          console.warn(`[GetGraph] ⚠ Entity "${node.data.label}" references deleted evidence: ${entityEvidenceTitles.join(", ")}`);
          invalidEntityIds.push(node.id);
        }
        return hasCurrentEvidence || entityEvidenceTitles.length === 0;
      });
      
      if (invalidEntityIds.length > 0) {
        console.warn(`[GetGraph] Filtered out ${invalidEntityIds.length} orphaned entities — deleting from Neo4j`);
        await session.run(
          `MATCH (e:Entity) WHERE e.id IN $ids DETACH DELETE e`,
          { ids: invalidEntityIds }
        );
      }

      entityNodes = validEntityNodes;

      if (entityNodes.length > 0) {
        const validEntityIds = new Set(entityNodes.map(n => n.id));
        const edgeResult = await session.run(
          `MATCH (a:Entity {caseId: $caseId})-[r:RELATION]->(b:Entity {caseId: $caseId})
           RETURN a.id AS fromId, b.id AS toId, r.type AS relType`,
          { caseId }
        );
        const edgeSet = new Set();
        edgeResult.records.forEach((record) => {
          const fromId = record.get("fromId");
          const toId = record.get("toId");
          const relType = record.get("relType");
          
          // Only include edges where both nodes are valid (not orphaned)
          if (validEntityIds.has(fromId) && validEntityIds.has(toId)) {
            const key = `${fromId}-${toId}`;
            if (!edgeSet.has(key)) {
              edgeSet.add(key);
              entityEdges.push({ id: key, source: fromId, target: toId, label: relType });
            }
          }
        });
        console.log(`[GetGraph] Found ${entityEdges.length} entity edges for case ${caseId}`);
        return res.status(200).json({ nodes: entityNodes, edges: entityEdges, mode: "entity" });
      }
    } catch (neo4jError) {
      console.warn(`[GetGraph] Entity node fetch failed for case ${caseId}:`, neo4jError.message);
    }

    // ── Fallback: entity nodes not available yet — show evidence nodes ──
    console.log(`[GetGraph] No entity nodes found, fetching evidence for case ${caseId}`);
    const evidenceList = await Evidence.find({ caseId }).lean();
    console.log(`[GetGraph] Found ${evidenceList.length} evidence items for case ${caseId}`);
    if (evidenceList.length === 0) {
      return res.status(200).json({ nodes: [], edges: [], mode: "evidence" });
    }

    const nodes = evidenceList.map((ev) => ({
      id: ev.neo4jId || ev._id.toString(),
      data: { label: ev.title, type: "DOCUMENT" },
    }));

    let edges = [];
    const neo4jIds = evidenceList.filter((e) => e.neo4jId).map((e) => e.neo4jId);
    if (neo4jIds.length >= 2) {
      try {
        const result = await session.run(
          `MATCH (a:Evidence)-[r:RELATION]->(b:Evidence)
           WHERE a.id IN $ids AND b.id IN $ids
           RETURN a.id AS fromId, b.id AS toId, r.type AS relType`,
          { ids: neo4jIds }
        );
        const edgeSet = new Set();
        result.records.forEach((record) => {
          const fromId = record.get("fromId");
          const toId = record.get("toId");
          const relType = record.get("relType");
          const edgeKey = `${fromId}-${toId}`;
          if (!edgeSet.has(edgeKey)) {
            edgeSet.add(edgeKey);
            edges.push({ id: edgeKey, source: fromId, target: toId, label: relType });
          }
        });
      } catch (neo4jError) {
        console.warn("[GetGraph] Evidence edge fetch failed:", neo4jError.message);
      }
    }

    res.status(200).json({ nodes, edges, mode: "evidence" });
  } catch (error) {
    console.error("Get graph error:", error);
    res.status(500).json({ message: "Internal server error" });
  } finally {
    await session.close();
  }
});

// Route 2: POST /api/cases/:id/graph/suggest
caseRouter.post("/:id/graph/suggest", async (req, res) => {
  const session = driver.session();
  try {
    const caseDoc = await Case.findById(req.params.id);
    if (!caseDoc) {
      return res.status(404).json({ message: "Case not found" });
    }

    const isMember = caseDoc.members.some((m) => m.uid === req.userId);
    if (!isMember) {
      return res.status(403).json({ message: "Access denied" });
    }

    // CRITICAL: Ensure caseId is always a string for Neo4j consistency
    const caseId = String(req.params.id);
    console.log(`[GraphSuggest] Generating suggestions for case: ${caseId}`);

    // Load entity nodes from Neo4j (populated after Analyze)
    let entityNodes = [];
    let existingEdges = [];
    try {
      const nodeResult = await session.run(
        `MATCH (e:Entity {caseId: $caseId}) RETURN e.id AS id, e.name AS name, e.type AS type`,
        { caseId }
      );
      entityNodes = nodeResult.records.map((r) => ({
        id: r.get("id"),
        name: r.get("name"),
        type: r.get("type"),
      }));
      console.log(`[GraphSuggest] Found ${entityNodes.length} entity nodes for case ${caseId}`);

      if (entityNodes.length >= 2) {
        const edgeResult = await session.run(
          `MATCH (a:Entity {caseId: $caseId})-[r:RELATION]->(b:Entity {caseId: $caseId})
           RETURN a.id AS fromId, b.id AS toId, r.type AS relType`,
          { caseId }
        );
        edgeResult.records.forEach((r) => {
          existingEdges.push({ from: r.get("fromId"), to: r.get("toId"), relation: r.get("relType") });
        });
      }
    } catch (e) { /* non-fatal */ }

    // If no entity nodes yet, fall back to evidence nodes
    if (entityNodes.length < 2) {
      const evidenceList = await Evidence.find({ caseId }).lean();
      if (evidenceList.length < 2) {
        return res.status(200).json({ suggestions: [] });
      }
      entityNodes = evidenceList.map((ev) => ({
        id: ev.neo4jId || ev._id.toString(),
        name: ev.title,
        type: "DOCUMENT",
      }));

      // Fetch evidence-level edges for fallback
      const neo4jIds = evidenceList.filter((e) => e.neo4jId).map((e) => e.neo4jId);
      if (neo4jIds.length >= 2) {
        try {
          const result = await session.run(
            `MATCH (a:Evidence)-[r:RELATION]->(b:Evidence)
             WHERE a.id IN $ids AND b.id IN $ids
             RETURN a.id AS fromId, b.id AS toId, r.type AS relType`,
            { ids: neo4jIds }
          );
          result.records.forEach((r) => {
            existingEdges.push({ from: r.get("fromId"), to: r.get("toId"), relation: r.get("relType") });
          });
        } catch (e) { /* non-fatal */ }
      }
    }

    // Also load evidence content for richer AI context
    const evidenceList = await Evidence.find({ caseId }).lean();
    const evidenceContext = evidenceList
      .map((ev) => `• "${ev.title}": ${(ev.extractedText || ev.description || "").substring(0, 300)}`)
      .join("\n");

    const prompt = `You are an investigative analyst. Suggest NEW meaningful connections between entities in this case.

Entities in this case:
${entityNodes.map((n, i) => `${i + 1}. ID: "${n.id}" | Name: "${n.name}" | Type: ${n.type}`).join("\n")}

Evidence context:
${evidenceContext || "No content extracted yet."}

Already existing connections:
${existingEdges.length > 0 ? existingEdges.map((e) => `"${e.from}" --[${e.relation}]--> "${e.to}"`).join("\n") : "None yet"}

Suggest up to 5 NEW connections between these entity IDs that do not already exist.
Respond ONLY with a valid JSON array, no markdown:
[{"fromId":"<exact id>","toId":"<exact id>","relation":"RELATION_TYPE","reason":"brief explanation"}]

Relation types: WORKS_FOR, AUTHORIZED, FINANCIAL_LINK, COMMUNICATED_WITH, CONNECTED_TO, PRESENT_AT, IMPLICATED_IN, MANAGES, OWNS, TRANSFERRED_FUNDS_TO
Only use IDs exactly as listed in the entity list above.`;

    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: "You are an investigative analyst. Always respond with ONLY a valid JSON array, no markdown, no extra text." },
          { role: "user", content: prompt },
        ],
        temperature: 0.3,
      }),
    });

    if (!groqResponse.ok) {
      console.warn("Groq suggest error:", await groqResponse.text());
      return res.status(200).json({ suggestions: [] });
    }

    const groqData = await groqResponse.json();
    let content = groqData.choices[0]?.message?.content || "[]";
    content = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

    let suggestions = [];
    try {
      suggestions = JSON.parse(content);
      if (!Array.isArray(suggestions)) suggestions = [];
    } catch (e) {
      console.warn("Failed to parse suggest response:", content);
      return res.status(200).json({ suggestions: [] });
    }

    const nodeIds = new Set(entityNodes.map((n) => n.id));
    const existingSet = new Set(existingEdges.map((e) => `${e.from}-${e.to}`));
    const filtered = suggestions.filter(
      (s) =>
        s.fromId &&
        s.toId &&
        nodeIds.has(s.fromId) &&
        nodeIds.has(s.toId) &&
        s.fromId !== s.toId &&
        !existingSet.has(`${s.fromId}-${s.toId}`)
    );

    res.status(200).json({ suggestions: filtered });
  } catch (error) {
    console.error("Suggest links error:", error);
    res.status(200).json({ suggestions: [] });
  } finally {
    await session.close();
  }
});

// Route 3: POST /api/cases/:id/graph/suggest/apply
caseRouter.post("/:id/graph/suggest/apply", async (req, res) => {
  const { fromId, toId, relation } = req.body;
  const session = driver.session();
  try {
    const caseDoc = await Case.findById(req.params.id);
    if (!caseDoc) return res.status(404).json({ message: "Case not found" });

    const isMember = caseDoc.members.some((m) => m.uid === req.userId);
    if (!isMember) return res.status(403).json({ message: "Access denied" });

    if (!fromId || !toId || !relation) {
      return res.status(400).json({ error: "Missing fromId, toId, or relation" });
    }

    // CRITICAL: Ensure caseId is always a string for Neo4j consistency
    const caseId = String(req.params.id);
    console.log(`[GraphApply] Applying link for case ${caseId}: ${fromId} --[${relation}]--> ${toId}`);

    // Verify both nodes belong to this case (Entity first, then Evidence fallback)
    const verifyResult = await session.run(
      `MATCH (a {id: $fromId}) MATCH (b {id: $toId})
       WHERE (a:Entity OR a:Evidence) AND (b:Entity OR b:Evidence)
       RETURN a.caseId AS aCaseId, b.caseId AS bCaseId`,
      { fromId, toId }
    ).catch(() => null);

    // Verify nodes belong to the correct case
    if (verifyResult && verifyResult.records.length > 0) {
      const aCaseId = String(verifyResult.records[0].get("aCaseId"));
      const bCaseId = String(verifyResult.records[0].get("bCaseId"));
      
      if (aCaseId !== caseId || bCaseId !== caseId) {
        console.error(`[GraphApply] Case mismatch! Node caseIds: ${aCaseId}, ${bCaseId} vs requested: ${caseId}`);
        return res.status(400).json({ error: "Nodes do not belong to this case" });
      }
    }

    // If node IDs not found in Neo4j, fall back to legacy evidence linking
    if (!verifyResult || verifyResult.records.length === 0) {
      console.log(`[GraphApply] Nodes not found in Neo4j, checking evidence for case ${caseId}`);
      const evidenceList = await Evidence.find({ caseId }).lean();
      const findByGraphId = (gid) =>
        evidenceList.find((e) => e.neo4jId === gid || e._id.toString() === gid);
      const evFrom = findByGraphId(fromId);
      const evTo = findByGraphId(toId);

      if (!evFrom || !evTo) {
        return res.status(400).json({ error: "Nodes not found in this case" });
      }

      const neo4jFromId = await ensureNode(evFrom.title, caseId, evFrom.neo4jId || null);
      const neo4jToId = await ensureNode(evTo.title, caseId, evTo.neo4jId || null);
      if (!evFrom.neo4jId && neo4jFromId) await Evidence.findByIdAndUpdate(evFrom._id, { neo4jId: neo4jFromId });
      if (!evTo.neo4jId && neo4jToId) await Evidence.findByIdAndUpdate(evTo._id, { neo4jId: neo4jToId });
      await linkNodes(neo4jFromId, neo4jToId, relation);
      console.log(`[GraphApply] Applied evidence link for case ${caseId}`);
      return res.status(200).json({ message: "Link applied", fromId, toId });
    }

    // Link the entity (or evidence) nodes by their IDs
    await linkById(fromId, toId, relation);
    console.log(`[GraphApply] Applied entity link for case ${caseId}`);
    res.status(200).json({ message: "Link applied", fromId, toId });
  } catch (error) {
    console.error("Apply link error:", error);
    res.status(500).json({ message: "Internal server error" });
  } finally {
    await session.close();
  }
});

// Route 4: POST /api/cases/:id/graph/hidden-connections
caseRouter.post("/:id/graph/hidden-connections", async (req, res) => {
  const session = driver.session();
  const { startId } = req.body;
  try {
    const caseDoc = await Case.findById(req.params.id);
    if (!caseDoc) return res.status(404).json({ message: "Case not found" });

    const isMember = caseDoc.members.some((m) => m.uid === req.userId);
    if (!isMember) return res.status(403).json({ message: "Access denied" });

    if (!startId) return res.status(400).json({ error: "startId is required" });

    const caseId = req.params.id;

    // Try entity nodes first (populated after Analyze)
    let allNodes = [];
    let existingEdges = [];
    let startNode = null;

    try {
      const nodeResult = await session.run(
        `MATCH (e:Entity {caseId: $caseId}) RETURN e.id AS id, e.name AS name, e.type AS type`,
        { caseId }
      );
      if (nodeResult.records.length >= 3) {
        allNodes = nodeResult.records.map((r) => ({
          id: r.get("id"),
          name: r.get("name"),
          type: r.get("type"),
        }));
        startNode = allNodes.find((n) => n.id === startId);

        const edgeResult = await session.run(
          `MATCH (a:Entity {caseId: $caseId})-[r:RELATION]->(b:Entity {caseId: $caseId})
           RETURN a.id AS fromId, a.name AS fromName, r.type AS relType, b.id AS toId, b.name AS toName`,
          { caseId }
        );
        edgeResult.records.forEach((r) => {
          existingEdges.push({
            fromId: r.get("fromId"), fromName: r.get("fromName"),
            relation: r.get("relType"),
            toId: r.get("toId"), toName: r.get("toName"),
          });
        });
      }
    } catch (e) { /* non-fatal, fall through to evidence fallback */ }

    // Fallback to evidence nodes if not enough entity nodes
    if (allNodes.length < 3 || !startNode) {
      const evidenceList = await Evidence.find({ caseId }).lean();
      if (evidenceList.length < 3) {
        return res.status(404).json({ error: "Need at least 3 evidence items to find hidden connections" });
      }
      allNodes = evidenceList.map((ev) => ({
        id: ev.neo4jId || ev._id.toString(),
        name: ev.title,
        type: "DOCUMENT",
        content: (ev.extractedText || ev.description || "").substring(0, 300),
      }));
      startNode = allNodes.find((n) => n.id === startId);
      if (!startNode) {
        return res.status(404).json({ error: "Starting node not found" });
      }

      const neo4jIds = evidenceList.filter((e) => e.neo4jId).map((e) => e.neo4jId);
      if (neo4jIds.length >= 2) {
        try {
          const result = await session.run(
            `MATCH (a:Evidence)-[r:RELATION]->(b:Evidence) WHERE a.id IN $ids AND b.id IN $ids
             RETURN a.id AS fromId, a.name AS fromName, r.type AS relType, b.id AS toId, b.name AS toName`,
            { ids: neo4jIds }
          );
          result.records.forEach((r) => {
            existingEdges.push({
              fromId: r.get("fromId"), fromName: r.get("fromName") || r.get("fromId"),
              relation: r.get("relType"),
              toId: r.get("toId"), toName: r.get("toName") || r.get("toId"),
            });
          });
        } catch (e) { /* non-fatal */ }
      }
    }

    if (!startNode) return res.status(404).json({ error: "Starting node not found in this case" });

    const otherNodes = allNodes.filter((n) => n.id !== startId);
    const directNeighborIds = new Set([
      ...existingEdges.filter((e) => e.fromId === startId).map((e) => e.toId),
      ...existingEdges.filter((e) => e.toId === startId).map((e) => e.fromId),
    ]);

    const prompt = `You are an expert investigative analyst. Find the most significant HIDDEN or INDIRECT connection starting from the selected entity.

Starting Entity:
  ID: "${startNode.id}"
  Name: "${startNode.name}"
  Type: ${startNode.type}

Other Entities in This Case:
${otherNodes.map((n, i) => `${i + 1}. ID: "${n.id}" | Name: "${n.name}" | Type: ${n.type}${n.content ? `\n   Context: ${n.content}` : ""}`).join("\n\n")}

Known direct connections from "${startNode.name}": ${directNeighborIds.size > 0 ? [...directNeighborIds].join(", ") : "none"}

Known relationships in case:
${existingEdges.length > 0 ? existingEdges.map((e) => `"${e.fromName}" --[${e.relation}]--> "${e.toName}"`).join("\n") : "None yet"}

Task: Find the most significant HIDDEN indirect connection — an entity that appears unrelated to "${startNode.name}" but has a meaningful indirect link through 1-2 intermediate entities.

Respond with ONLY valid JSON (no markdown):
{
  "hiddenConnection": {
    "path": [
      {"id": "<start id>", "title": "<entity name>", "relation": null},
      {"id": "<intermediate id>", "title": "<entity name>", "relation": "CONNECTION_TYPE"},
      {"id": "<end id>", "title": "<entity name>", "relation": "HIDDEN_LINK_TYPE"}
    ],
    "explanation": "2-3 sentence explanation of why this hidden connection is significant",
    "significance": "HIGH or MEDIUM or LOW"
  }
}`;

    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: "You are an expert investigative analyst. Respond ONLY with valid JSON as specified, no markdown, no extra text." },
          { role: "user", content: prompt },
        ],
        temperature: 0.4,
      }),
    });

    if (!groqResponse.ok) {
      return res.status(404).json({ error: "Could not analyze hidden connections" });
    }

    const groqData = await groqResponse.json();
    let content = groqData.choices[0]?.message?.content || "{}";
    content = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (e) {
      return res.status(404).json({ error: "Could not identify hidden connections" });
    }

    const hc = parsed.hiddenConnection;
    if (!hc || !hc.path || hc.path.length < 2) {
      return res.status(404).json({ error: "No significant hidden connections found" });
    }

    const nodes = hc.path.map((p) => ({ id: p.id, name: p.title }));
    const edges = [];
    const steps = [];
    for (let i = 0; i < hc.path.length - 1; i++) {
      const from = hc.path[i];
      const to = hc.path[i + 1];
      const rel = to.relation || "CONNECTS_TO";
      edges.push({ id: `${from.id}-${to.id}`, source: from.id, target: to.id, label: rel });
      steps.push(`${from.title} → ${rel} → ${to.title}`);
    }

    res.status(200).json({
      path: { nodes, edges, steps, summary: hc.explanation, significance: hc.significance },
    });
  } catch (error) {
    console.error("Hidden connections error:", error);
    res.status(500).json({ message: "Internal server error" });
  } finally {
    await session.close();
  }
});

// Route 5: POST /api/cases/:id/graph/ask
caseRouter.post("/:id/graph/ask", async (req, res) => {
  const session = driver.session();
  const { question } = req.body;
  try {
    const caseDoc = await Case.findById(req.params.id);
    if (!caseDoc) return res.status(404).json({ message: "Case not found" });

    const isMember = caseDoc.members.some((m) => m.uid === req.userId);
    if (!isMember) return res.status(403).json({ message: "Access denied" });

    if (!question || question.trim() === "") {
      return res.status(400).json({ error: "Question is required" });
    }

    // Load all evidence with their full content
    const evidenceList = await Evidence.find({ caseId: req.params.id }).lean();
    if (evidenceList.length === 0) {
      return res.status(200).json({
        answer: "No evidence has been added to this case yet. Please add evidence first.",
        data: null,
      });
    }

    // Fetch all detected relationships from Neo4j — try entity edges first, then evidence edges
    const caseId = req.params.id;
    let graphEdges = [];
    try {
      // Try entity-level edges first (more informative after entity extraction)
      const entityEdgeResult = await session.run(
        `MATCH (a:Entity {caseId: $caseId})-[r:RELATION]->(b:Entity {caseId: $caseId})
         RETURN a.name AS fromName, r.type AS relType, b.name AS toName`,
        { caseId }
      );
      if (entityEdgeResult.records.length > 0) {
        entityEdgeResult.records.forEach((record) => {
          graphEdges.push({
            from: record.get("fromName"),
            relation: record.get("relType"),
            to: record.get("toName"),
          });
        });
      } else {
        // Fallback to evidence-level edges
        const neo4jIds = evidenceList.filter((e) => e.neo4jId).map((e) => e.neo4jId);
        if (neo4jIds.length >= 2) {
          const result = await session.run(
            `MATCH (a:Evidence)-[r:RELATION]->(b:Evidence) WHERE a.id IN $ids AND b.id IN $ids
             RETURN a.name AS fromName, r.type AS relType, b.name AS toName`,
            { ids: neo4jIds }
          );
          result.records.forEach((record) => {
            graphEdges.push({
              from: record.get("fromName"),
              relation: record.get("relType"),
              to: record.get("toName"),
            });
          });
        }
      }
    } catch (e) { /* non-fatal */ }

    // Build full evidence context
    const evidenceContext = evidenceList.map((ev, i) =>
      `--- Evidence ${i + 1}: "${ev.title}" ---
Type: ${ev.type}
Description: ${ev.description || "N/A"}
Source: ${ev.source || "N/A"}
Content: ${(ev.extractedText || ev.description || "(no text content extracted)").substring(0, 700)}`
    ).join("\n\n");

    const graphContext = graphEdges.length > 0
      ? `\n\nDetected Entity Relationships:\n${graphEdges.map((e) => `• "${e.from}" --[${e.relation}]--> "${e.to}"`).join("\n")}`
      : "\n\nNote: No entity relationships detected yet (run Analyze to extract entities and connections).";

    const prompt = `You are an expert investigative analyst with access to ALL evidence in this case. Answer the investigator's question based ONLY on the evidence provided below.

${evidenceContext}${graphContext}

Investigator's Question: "${question}"

Instructions:
- Answer based solely on the evidence content above
- Cite specific evidence items by title when relevant
- Be specific, accurate, and professional
- If the answer cannot be determined from the evidence, say so clearly and explain what additional evidence would help
- Structure your answer clearly with specific facts from the evidence`;

    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          { role: "system", content: "You are an expert investigative analyst answering questions based only on provided case evidence. Be accurate, specific, and cite evidence by title." },
          { role: "user", content: prompt },
        ],
        temperature: 0.2,
        max_tokens: 800,
      }),
    });

    if (!groqResponse.ok) {
      console.warn("Groq ask error:", await groqResponse.text());
      return res.status(200).json({
        answer: "I couldn't process your question right now. Please try again.",
        data: null,
      });
    }

    const groqData = await groqResponse.json();
    const answer = groqData.choices[0]?.message?.content || "No answer generated.";

    res.status(200).json({
      answer,
      data: { evidenceCount: evidenceList.length, relationshipsFound: graphEdges.length },
    });
  } catch (error) {
    console.error("Ask graph error:", error);
    res.status(200).json({
      answer: "I encountered an error processing your question. Please try again.",
      data: null,
    });
  } finally {
    await session.close();
  }
});

// ==================== DEBUG ROUTES ====================

// Route DEBUG: GET /api/cases/:id/debug - Show raw data for debugging
caseRouter.get("/:id/debug", async (req, res) => {
  const session = driver.session();
  try {
    const caseDoc = await Case.findById(req.params.id);
    if (!caseDoc) {
      return res.status(404).json({ message: "Case not found" });
    }

    const isMember = caseDoc.members.some((m) => m.uid === req.userId);
    if (!isMember) {
      return res.status(403).json({ message: "Access denied" });
    }

    const caseId = String(req.params.id);
    
    // Get evidence from MongoDB
    const evidenceList = await Evidence.find({ caseId }).lean();
    
    // Get entities from Neo4j
    let entityNodes = [];
    try {
      const nodeResult = await session.run(
        `MATCH (e:Entity {caseId: $caseId})
         RETURN e.id AS id, e.name AS name, e.type AS type, e.evidenceTitles AS evidenceTitles, e.createdAt AS createdAt`,
        { caseId }
      );
      entityNodes = nodeResult.records.map((r) => ({
        id: r.get("id"),
        name: r.get("name"),
        type: r.get("type"),
        evidenceTitles: r.get("evidenceTitles") || [],
        createdAt: r.get("createdAt"),
      }));
    } catch (neo4jError) {
      console.warn(`[Debug] Neo4j error:`, neo4jError.message);
    }

    const debugData = {
      caseId,
      evidence: evidenceList.map(ev => ({
        id: ev._id,
        title: ev.title,
        type: ev.type,
        extractedTextLength: (ev.extractedText || "").length,
        extractedTextPreview: (ev.extractedText || "").substring(0, 300),
        createdAt: ev.createdAt,
        fileUrl: ev.fileUrl
      })),
      entities: entityNodes,
      summary: {
        evidenceCount: evidenceList.length,
        entityCount: entityNodes.length,
        evidenceTitles: evidenceList.map(e => e.title),
        entityNames: entityNodes.map(e => e.name)
      }
    };

    res.status(200).json(debugData);
  } catch (error) {
    console.error("Debug route error:", error);
    res.status(500).json({ message: "Internal server error", error: error.message });
  } finally {
    await session.close();
  }
});

export default caseRouter;
