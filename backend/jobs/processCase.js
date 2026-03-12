import Evidence from "../models/Evidence.js";
import { extractText } from "../services/textExtractor.js";
import { extractEntities } from "../services/entityExtractor.js";
import { ensureEntityNode, linkEntityNodes, deleteAllCaseEntities } from "../services/neo4jBridge.js";
import { purgeEntitiesFromOtherCases, validateCaseIsolation, getDatabaseCaseSummary } from "../services/caseIsolation.js";
import driver from "../config/neo4j.js";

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
      // CRITICAL FIX: Always re-extract text on analysis to ensure fresh content
      // Old cached extractedText can contain content from replaced/deleted files
      try {
        console.log(`[ProcessCase] Extracting text from: "${evidence[i].title}" (${evidence[i].type})`);
        const text = await extractText(evidence[i]);
        await Evidence.findByIdAndUpdate(evidence[i]._id, { extractedText: text });
        evidence[i].extractedText = text;
        console.log(`[ProcessCase] ✓ Extracted ${text.length} chars from: ${evidence[i].title}`);
      } catch (err) {
        console.warn(`[ProcessCase] Text extraction failed for ${evidence[i].title}:`, err.message);
        // If extraction fails, use existing text or empty string
        if (!evidence[i].extractedText) {
          evidence[i].extractedText = "";
        }
      }
    }

    // ── PHASE 3: Clean up old entity nodes then create fresh entity nodes ────
    setProgress(caseIdString, "extracting", 3, "Mining entities from evidence", `AI identifying people, places & organizations...`);
    console.log(`[ProcessCase] ENTITY CLEANUP + EXTRACTION PHASE for case ${caseIdString}`);

    // CRITICAL: Show database state before cleanup
    console.log(`[ProcessCase] 📊 Database state BEFORE cleanup:`);
    await getDatabaseCaseSummary();
    
    console.log(`[ProcessCase] 🧹 Cleaning up ALL entities for case ${caseIdString}...`);
    await deleteAllCaseEntities(caseIdString);
    
    // CRITICAL: Removed nuclear purge to support multi-tenancy.
    // Constraints (name, caseId) now handle isolation safely.
    // We only clean up the CURRENT case's old entities before re-analysis.
    console.log(`[ProcessCase] 🧹 Cleaning up entities for CURRENT case ${caseIdString}...`);
    // await purgeEntitiesFromOtherCases(caseIdString); // DISABLED for multi-tenancy support
    
    console.log(`[ProcessCase] ✅ Cleanup complete for case ${caseIdString}`);
    
    // Verify cleanup worked by checking if any entities remain
    const session = driver.session();
    try {
      const remainingCheck = await session.run(
        `MATCH (e:Entity {caseId: $caseId}) RETURN count(e) AS remaining`,
        { caseId: caseIdString }
      );
      const remaining = remainingCheck.records[0]?.get("remaining")?.toNumber?.() ?? 0;
      if (remaining > 0) {
        console.error(`[ProcessCase] 🚨 CLEANUP FAILED! ${remaining} entities still exist for case ${caseIdString}`);
      } else {
        console.log(`[ProcessCase] ✅ Verified: No old entities remain for case ${caseIdString}`);
      }
    } finally {
      await session.close();
    }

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
        // Log the EXACT content being analyzed for debugging
        const contentPreview = (ev.extractedText || ev.description || "").substring(0, 300);
        console.log(`\n[ProcessCase] ==========================================`);
        console.log(`[ProcessCase] Analyzing evidence: "${ev.title}"`);
        console.log(`[ProcessCase]   Evidence ID: ${ev._id}`);
        console.log(`[ProcessCase]   Case ID: ${ev.caseId}`);
        console.log(`[ProcessCase]   File Type: ${ev.type}`);
        console.log(`[ProcessCase]   File URL: ${ev.fileUrl}`);
        console.log(`[ProcessCase]   Extracted Text Length: ${(ev.extractedText || "").length} chars`);
        console.log(`[ProcessCase]   Content Preview: "${contentPreview}"`);
        console.log(`[ProcessCase] ==========================================\n`);
        
        // CRITICAL VALIDATION: Only proceed if we have meaningful content
        const textContent = ev.extractedText || ev.description || ev.title || "";
        if (textContent.trim().length < 3) {
          console.warn(`[ProcessCase] ⚠️ Skipping "${ev.title}" - insufficient content (${textContent.length} chars)`);
          extractedData.push({ ev, entities: [], relationships: [] });
          continue;
        }
        
        const { entities, relationships } = await extractEntities(ev);
        
        // CRITICAL VALIDATION: Verify entities exist in the source content
        const validatedEntities = entities.filter(entity => {
          const entityInContent = textContent.toLowerCase().includes(entity.name.toLowerCase());
          if (!entityInContent) {
            console.warn(`[ProcessCase] 🚨 HALLUCINATION DETECTED: Entity "${entity.name}" not found in "${ev.title}" content!`);
            console.warn(`[ProcessCase]    Content was: "${textContent.substring(0, 200)}"`);
            return false;
          }
          return true;
        });
        
        // Only use validated relationships where both entities are validated
        const validEntityNames = new Set(validatedEntities.map(e => e.name));
        const validatedRelationships = relationships.filter(rel => 
          validEntityNames.has(rel.from) && validEntityNames.has(rel.to)
        );
        
        if (validatedEntities.length !== entities.length) {
          console.warn(`[ProcessCase] ⚠️ Filtered out ${entities.length - validatedEntities.length} hallucinated entities`);
        }
        
        extractedData.push({ ev, entities: validatedEntities, relationships: validatedRelationships });
        totalEntities += validatedEntities.length;
        totalRelationships += validatedRelationships.length;
        
        console.log(
          `[ProcessCase] Case ${caseIdString}: Extracted ${validatedEntities.length} VALIDATED entities from: ${ev.title}`
        );
        
        // Log extracted entity names for verification
        if (validatedEntities.length > 0) {
          console.log(`[ProcessCase]   ✅ Validated entities: ${validatedEntities.map(e => `"${e.name}" (${e.type})`).join(", ")}`);
        } else {
          console.log(`[ProcessCase]   ❌ No valid entities found in "${ev.title}"`);
        }

        // Create entity nodes — pass evidenceTitle so nodes record which docs they came from
        // CRITICAL: Always use caseIdString to ensure consistency
        for (const entity of validatedEntities) {
          await ensureEntityNode(entity.name, entity.type, caseIdString, ev.title);
        }
      } catch (err) {
        console.error(`[ProcessCase] Entity extraction failed for ${ev.title}:`, err.message);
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
    
    // FINAL VALIDATION: Ensure no case contamination
    console.log(`[ProcessCase] 🔍 Final validation - checking case isolation...`);
    const contamination = await validateCaseIsolation(caseIdString);
    if (contamination.length > 0) {
      console.error(`[ProcessCase] 🚨 CRITICAL: Case contamination detected after processing!`);
      // Don't fail the job, but log the issue
    }
    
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
