import Evidence from "../models/Evidence.js";
import { extractText } from "../services/textExtractor.js";
import { extractEntities } from "../services/entityExtractor.js";
import { ensureEntityNode, linkEntityNodes, deleteAllCaseEntities } from "../services/neo4jBridge.js";

// ── In-memory progress store (per-case, auto-expires after 15 min) ─────────────
const jobProgress = new Map();

export function getJobStatus(caseId) {
  const status = jobProgress.get(caseId);
  if (!status) return { phase: "idle", step: 0, total: 5, message: "Idle", detail: "" };
  if (Date.now() - status.updatedAt > 15 * 60 * 1000) {
    jobProgress.delete(caseId);
    return { phase: "idle", step: 0, total: 5, message: "Idle", detail: "" };
  }
  return status;
}

function setProgress(caseId, phase, step, message, detail = "") {
  jobProgress.set(caseId, { phase, step, total: 5, message, detail, updatedAt: Date.now() });
  console.log(`[Pipeline][${caseId}] ${step}/5 ${phase}: ${detail || message}`);
}

// ─────────────────── Core pipeline ────────────────────────────────────────────
async function runPipeline(caseId) {
  // CRITICAL: Ensure caseId is always a string for Neo4j consistency
  const caseIdString = String(caseId);
  console.log(`[ProcessCase] Starting entity extraction for case: ${caseIdString}`);
  setProgress(caseIdString, "queued", 1, "Analysis queued", "Loading evidence from database...");

  try {
    // Load all evidence for the case - MongoDB will handle ObjectId conversion
    let evidence = await Evidence.find({ caseId: caseIdString }).lean();
    console.log(`[ProcessCase] Found ${evidence.length} evidence items for caseId: ${caseIdString}`);
    
    // Validate all evidence belongs to this case
    const wrongCaseEvidence = evidence.filter(ev => String(ev.caseId) !== caseIdString);
    if (wrongCaseEvidence.length > 0) {
      console.error(`[ProcessCase] ERROR: Found ${wrongCaseEvidence.length} evidence items with wrong caseId!`);
      wrongCaseEvidence.forEach(ev => {
        console.error(`  - Evidence "${ev.title}" has caseId: ${ev.caseId} (expected: ${caseIdString})`);
      });
      // Filter out wrong evidence
      evidence = evidence.filter(ev => String(ev.caseId) === caseIdString);
      console.log(`[ProcessCase] Filtered to ${evidence.length} correct evidence items`);
    }

    if (evidence.length === 0) {
      setProgress(caseIdString, "complete", 5, "Analysis complete!", "No evidence to process.");
      return { success: true, caseId: caseIdString, evidenceCount: 0, entitiesFound: 0 };
    }

    // ── PHASE 2: Extract text from files ─────────────────────────────────────
    setProgress(caseIdString, "registering", 2, "Extracting text from evidence", `Reading ${evidence.length} file(s)...`);
    console.log(`[ProcessCase] TEXT EXTRACTION PHASE for case ${caseIdString}`);
    for (let i = 0; i < evidence.length; i++) {
      if (!evidence[i].extractedText) {
        try {
          const text = await extractText(evidence[i]);
          await Evidence.findByIdAndUpdate(evidence[i]._id, { extractedText: text });
          evidence[i].extractedText = text;
          console.log(`[ProcessCase] Extracted text: ${evidence[i].title}`);
        } catch (err) {
          console.warn(`[ProcessCase] Text extraction failed for ${evidence[i].title}:`, err.message);
        }
      }
    }

    // ── PHASE 3: Clean up old entity nodes then create fresh entity nodes ────
    setProgress(caseIdString, "extracting", 3, "Mining entities from evidence", `AI identifying people, places & organizations...`);
    console.log(`[ProcessCase] ENTITY CLEANUP + EXTRACTION PHASE for case ${caseIdString}`);

    // Remove all existing Entity nodes for this case (clean slate on re-run)
    await deleteAllCaseEntities(caseIdString);
    console.log(`[ProcessCase] Deleted old entity nodes for case ${caseIdString}`);

    let totalEntities = 0;
    let totalRelationships = 0;

    // Collect extracted data for phase 4
    const extractedData = [];

    for (let i = 0; i < evidence.length; i++) {
      const ev = evidence[i];
      setProgress(
        caseIdString,
        "extracting",
        3,
        "Mining entities from evidence",
        `Analyzing: "${ev.title}" (${i + 1}/${evidence.length})`
      );
      try {
        const { entities, relationships } = await extractEntities(ev);
        extractedData.push({ ev, entities, relationships });
        totalEntities += entities.length;
        totalRelationships += relationships.length;
        console.log(
          `[ProcessCase] Case ${caseIdString}: Extracted ${entities.length} entities from: ${ev.title}`
        );

        // Create entity nodes — pass evidenceTitle so nodes record which docs they came from
        // CRITICAL: Always use caseIdString to ensure consistency
        for (const entity of entities) {
          await ensureEntityNode(entity.name, entity.type, caseIdString, ev.title);
        }
      } catch (err) {
        console.warn(`[ProcessCase] Entity extraction failed for ${ev.title}:`, err.message);
        extractedData.push({ ev, entities: [], relationships: [] });
      }
    }

    // ── PHASE 4: Create entity relationships ────────────────────────────────
    setProgress(
      caseIdString,
      "detecting",
      4,
      "Building relationship graph",
      `Creating ${totalRelationships} entity connection(s)...`
    );
    console.log(`[ProcessCase] RELATIONSHIP CREATION PHASE for case ${caseIdString}`);

    for (const { entities, relationships } of extractedData) {
      const entityNames = new Set(entities.map((e) => e.name));
      for (const rel of relationships) {
        // Only link entities that were actually extracted (both sides must exist in Neo4j)
        // CRITICAL: Always use caseIdString to ensure relationships are case-specific
        if (entityNames.has(rel.from) && entityNames.has(rel.to)) {
          await linkEntityNodes(rel.from, rel.to, rel.relation, caseIdString);
        }
      }
    }

    console.log(`[ProcessCase] Analysis complete for case ${caseIdString} — ${totalEntities} entities, ${totalRelationships} relationships`);
    setProgress(
      caseIdString,
      "complete",
      5,
      "Analysis complete!",
      `Found ${totalEntities} entities across ${evidence.length} evidence item(s)`
    );
    return {
      success: true,
      caseId: caseIdString,
      evidenceCount: evidence.length,
      entitiesFound: totalEntities,
      relationshipsFound: totalRelationships,
    };
  } catch (err) {
    setProgress(caseIdString, "error", 0, "Analysis failed", err.message);
    console.error(`[ProcessCase] Fatal error for case ${caseIdString}:`, err);
    throw err;
  }
}

// Run the pipeline in the next event-loop tick so the HTTP response is sent first.
// No Redis/Bull dependency — this is reliable in all environments.
export function addCaseGraphJob(caseId) {
  setImmediate(() => {
    runPipeline(caseId).catch((e) => {
      setProgress(caseId, "error", 0, "Analysis failed", e.message);
      console.error(`[ProcessCase] Pipeline error for ${caseId}:`, e.message);
    });
  });
  console.log(`[ProcessCase] Pipeline scheduled for case: ${caseId}`);
}
