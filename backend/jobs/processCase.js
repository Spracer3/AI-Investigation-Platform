import Queue from "bull";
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

const caseGraphQueue = new Queue("case-graph-processing", process.env.REDIS_URL || "redis://localhost:6379", {
  defaultJobOptions: {
    attempts: 2,
    backoff: {
      type: "fixed",
      delay: 5000,
    },
  },
});

caseGraphQueue.process(async (job) => {
  const { caseId } = job.data;
  console.log(`[ProcessCase] Starting entity extraction for case: ${caseId}`);
  setProgress(caseId, "queued", 1, "Analysis queued", "Loading evidence from database...");

  try {
    // Load all evidence for the case
    let evidence = await Evidence.find({ caseId }).lean();
    console.log(`[ProcessCase] Found ${evidence.length} evidence items`);

    if (evidence.length === 0) {
      setProgress(caseId, "complete", 5, "Analysis complete!", "No evidence to process.");
      return { success: true, caseId, evidenceCount: 0, entitiesFound: 0 };
    }

    // ── PHASE 2: Extract text from files ─────────────────────────────────────
    setProgress(caseId, "registering", 2, "Extracting text from evidence", `Reading ${evidence.length} file(s)...`);
    console.log("[ProcessCase] TEXT EXTRACTION PHASE");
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
    setProgress(caseId, "extracting", 3, "Mining entities from evidence", `AI identifying people, places & organizations...`);
    console.log("[ProcessCase] ENTITY CLEANUP + EXTRACTION PHASE");

    // Remove all existing Entity nodes for this case (clean slate on re-run)
    await deleteAllCaseEntities(caseId);

    let totalEntities = 0;
    let totalRelationships = 0;

    // Collect extracted data for phase 4
    const extractedData = [];

    for (let i = 0; i < evidence.length; i++) {
      const ev = evidence[i];
      setProgress(
        caseId,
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
          `[ProcessCase] Extracted ${entities.length} entities from: ${ev.title}`
        );

        // Create entity nodes in Neo4j — MERGE deduplicates same name+caseId across docs
        for (const entity of entities) {
          await ensureEntityNode(entity.name, entity.type, caseId);
        }

        // Small delay to respect Gemini rate limits (15 req/min)
        if (i < evidence.length - 1) {
          await new Promise((r) => setTimeout(r, 1200));
        }
      } catch (err) {
        console.warn(`[ProcessCase] Entity extraction failed for ${ev.title}:`, err.message);
        extractedData.push({ ev, entities: [], relationships: [] });
      }
    }

    // ── PHASE 4: Create entity relationships ────────────────────────────────
    setProgress(
      caseId,
      "detecting",
      4,
      "Building relationship graph",
      `Creating ${totalRelationships} entity connection(s)...`
    );
    console.log("[ProcessCase] RELATIONSHIP CREATION PHASE");

    for (const { entities, relationships } of extractedData) {
      const entityNames = new Set(entities.map((e) => e.name));
      for (const rel of relationships) {
        // Only link entities that were actually extracted (both sides must exist in Neo4j)
        if (entityNames.has(rel.from) && entityNames.has(rel.to)) {
          await linkEntityNodes(rel.from, rel.to, rel.relation, caseId);
        }
      }
    }

    console.log(`[ProcessCase] Analysis complete — ${totalEntities} entities, ${totalRelationships} relationships`);
    setProgress(
      caseId,
      "complete",
      5,
      "Analysis complete!",
      `Found ${totalEntities} entities across ${evidence.length} evidence item(s)`
    );
    return {
      success: true,
      caseId,
      evidenceCount: evidence.length,
      entitiesFound: totalEntities,
      relationshipsFound: totalRelationships,
    };
  } catch (err) {
    setProgress(caseId, "error", 0, "Analysis failed", err.message);
    console.error(`[ProcessCase] Fatal error for case ${caseId}:`, err);
    throw err;
  }
});

export async function addCaseGraphJob(caseId) {
  try {
    await caseGraphQueue.add({ caseId }, { removeOnComplete: true });
    console.log(`[ProcessCase] Job queued for case: ${caseId}`);
  } catch (err) {
    console.error(`[ProcessCase] Failed to queue job:`, err.message);
  }
}

export { caseGraphQueue };
