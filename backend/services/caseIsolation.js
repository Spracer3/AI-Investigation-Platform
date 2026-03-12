import driver from "../config/neo4j.js";

/**
 * Ensures strict case isolation in Neo4j database.
 * This is critical because a single Neo4j instance is shared across all cases.
 */

/**
 * Purge ALL entities from other cases that might have leaked into this case's graph.
 * This is a nuclear option to ensure absolute case isolation.
 */
export async function purgeEntitiesFromOtherCases(currentCaseId) {
  const session = driver.session();
  const caseIdString = String(currentCaseId);
  
  try {
    console.log(`[CaseIsolation] 🧹 Purging entities from other cases (keeping only: ${caseIdString})`);
    
    // First, show what we're about to delete
    const whatToDeleteResult = await session.run(
      `MATCH (e:Entity) WHERE e.caseId <> $caseId 
       RETURN e.caseId as otherCaseId, count(e) as count`,
      { caseId: caseIdString }
    );
    
    whatToDeleteResult.records.forEach(record => {
      const otherCaseId = record.get("otherCaseId");
      const count = record.get("count").toNumber();
      console.log(`[CaseIsolation]   Will delete ${count} entities from case: ${otherCaseId}`);
    });
    
    // Delete entities from other cases
    const deleteResult = await session.run(
      `MATCH (e:Entity) WHERE e.caseId <> $caseId 
       DETACH DELETE e 
       RETURN count(e) AS deleted`,
      { caseId: caseIdString }
    );
    
    const deleted = deleteResult.records[0]?.get("deleted")?.toNumber() ?? 0;
    console.log(`[CaseIsolation] ✅ Deleted ${deleted} entities from other cases`);
    
    return deleted;
  } catch (err) {
    console.error(`[CaseIsolation] Error purging other cases:`, err.message);
    return 0;
  } finally {
    await session.close();
  }
}

/**
 * Validate that all entities in the database belong to the expected case.
 * Returns entities that somehow leaked from other cases.
 */
export async function validateCaseIsolation(expectedCaseId) {
  const session = driver.session();
  const caseIdString = String(expectedCaseId);
  
  try {
    console.log(`[CaseIsolation] 🔍 Validating case isolation for: ${caseIdString}`);
    
    // Check for entities that don't belong to this case
    const contaminationResult = await session.run(
      `MATCH (e:Entity) WHERE e.caseId <> $caseId 
       RETURN e.caseId as foreignCaseId, e.name as entityName, e.evidenceTitles as evidenceTitles`,
      { caseId: caseIdString }
    );
    
    const contamination = contaminationResult.records.map(record => ({
      caseId: record.get("foreignCaseId"),
      entityName: record.get("entityName"),
      evidenceTitles: record.get("evidenceTitles") || []
    }));
    
    if (contamination.length > 0) {
      console.error(`[CaseIsolation] 🚨 CASE CONTAMINATION DETECTED!`);
      contamination.forEach(c => {
        console.error(`[CaseIsolation]   Foreign entity: "${c.entityName}" from case ${c.caseId} (evidence: [${c.evidenceTitles.join(", ")}])`);
      });
    } else {
      console.log(`[CaseIsolation] ✅ Case isolation is clean`);
    }
    
    return contamination;
  } catch (err) {
    console.error(`[CaseIsolation] Error validating isolation:`, err.message);
    return [];
  } finally {
    await session.close();
  }
}

/**
 * Get a summary of all cases in the database for debugging.
 */
export async function getDatabaseCaseSummary() {
  const session = driver.session();
  
  try {
    console.log(`[CaseIsolation] 📊 Database summary:`);
    
    // Get case summary
    const summaryResult = await session.run(
      `MATCH (e:Entity) 
       RETURN e.caseId as caseId, count(e) as entityCount, 
              collect(DISTINCT e.name)[0..5] as sampleEntities
       ORDER BY entityCount DESC`
    );
    
    summaryResult.records.forEach(record => {
      const caseId = record.get("caseId");
      const entityCount = record.get("entityCount").toNumber();
      const sampleEntities = record.get("sampleEntities") || [];
      
      console.log(`[CaseIsolation]   Case ${caseId}: ${entityCount} entities (e.g., ${sampleEntities.slice(0, 3).join(", ")})`);
    });
    
    return summaryResult.records;
  } catch (err) {
    console.error(`[CaseIsolation] Error getting summary:`, err.message);
    return [];
  } finally {
    await session.close();
  }
}

/**
 * Complete database reset - removes ALL entities from ALL cases.
 * Use with extreme caution!
 */
export async function nukeAllEntities() {
  const session = driver.session();
  
  try {
    console.log(`[CaseIsolation] ☢️ NUCLEAR OPTION: Deleting ALL entities from database`);
    
    const result = await session.run(
      `MATCH (e:Entity) DETACH DELETE e RETURN count(e) AS deleted`
    );
    
    const deleted = result.records[0]?.get("deleted")?.toNumber() ?? 0;
    console.log(`[CaseIsolation] ☢️ Nuked ${deleted} entities from entire database`);
    
    return deleted;
  } catch (err) {
    console.error(`[CaseIsolation] Nuclear error:`, err.message);
    return 0;
  } finally {
    await session.close();
  }
}