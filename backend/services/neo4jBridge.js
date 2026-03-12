import driver from "../config/neo4j.js";
import { v4 as uuidv4 } from "uuid";

// Initialize constraints to ensure data integrity and isolation
(async () => {
  const session = driver.session();
  try {
    // Ensure Evidence nodes are unique by ID
    await session.run("CREATE CONSTRAINT evidence_id_unique IF NOT EXISTS FOR (e:Evidence) REQUIRE e.id IS UNIQUE");
    // Ensure Entity nodes are unique by (name, caseId) pair
    // This prevents duplicates within a case and ensures cross-case separation
    await session.run("CREATE CONSTRAINT entity_case_name_unique IF NOT EXISTS FOR (e:Entity) REQUIRE (e.name, e.caseId) IS NODE KEY");
    console.log("[Neo4j] Constraints verified: Evidence(id), Entity(name, caseId)");
  } catch (err) {
    console.error("[Neo4j] Constraint initialization warning:", err.message);
  } finally {
    session.close();
  }
})();

export async function createNode(evidenceTitle, caseId) {
  return ensureNode(evidenceTitle, caseId, null);
}

/**
 * Idempotent upsert: creates the node if it doesn't exist, otherwise updates
 * its name and caseId. Pass existingId to reuse a previously stored UUID.
 */
export async function ensureNode(evidenceTitle, caseId, existingId = null) {
  const session = driver.session();
  // CRITICAL: Ensure caseId is always a string for consistency
  const caseIdString = String(caseId);
  try {
    const id = existingId || uuidv4();
    await session.run(
      `MERGE (e:Evidence {id: $id})
       SET e.name = $name, e.caseId = $caseId`,
      { id, name: evidenceTitle, caseId: caseIdString }
    );
    console.log(`[Neo4j] Ensured node: ${evidenceTitle} (ID: ${id}) for case: ${caseIdString}`);
    return id;
  } catch (err) {
    console.error(`[Neo4j] ensureNode error for case ${caseIdString}:`, err.message);
    return null;
  } finally {
    await session.close();
  }
}

export async function linkNodes(fromNeo4jId, toNeo4jId, relation) {
  const session = driver.session();
  try {
    await session.run(
      `MATCH (a:Evidence {id: $from})
       MATCH (b:Evidence {id: $to})
       MERGE (a)-[r:RELATION {type: $relation}]->(b)
       ON CREATE SET r.createdAt = datetime()`,
      { from: fromNeo4jId, to: toNeo4jId, relation }
    );
    console.log(
      `[Neo4j] Linked: ${fromNeo4jId} --[${relation}]--> ${toNeo4jId}`
    );
  } catch (err) {
    console.error("[Neo4j] linkNodes error:", err.message);
  } finally {
    await session.close();
  }
}

/**
 * Create or merge an :Entity node keyed by name+caseId.
 * Same entity name in the same case always maps to ONE node (deduplicates across evidence docs).
 * evidenceTitle is appended to the node's evidenceTitles array so we know which docs mention it.
 */
export async function ensureEntityNode(name, type, caseId, evidenceTitle = null) {
  const session = driver.session();
  // CRITICAL: Ensure caseId is always a string for consistency
  const caseIdString = String(caseId);
  try {
    const newId = uuidv4();
    const result = await session.run(
      `MERGE (e:Entity {name: $name, caseId: $caseId})
       ON CREATE SET e.id = $id, e.type = $type, e.createdAt = datetime(),
                     e.evidenceTitles = CASE WHEN $evidenceTitle IS NOT NULL THEN [$evidenceTitle] ELSE [] END
       ON MATCH SET  e.type = $type,
                     e.evidenceTitles = CASE
                       WHEN $evidenceTitle IS NOT NULL AND NOT $evidenceTitle IN coalesce(e.evidenceTitles, [])
                       THEN coalesce(e.evidenceTitles, []) + [$evidenceTitle]
                       ELSE coalesce(e.evidenceTitles, [])
                     END
       RETURN e.id AS id`,
      { name, type, caseId: caseIdString, id: newId, evidenceTitle }
    );
    const id = result.records[0]?.get("id");
    console.log(`[Neo4j] Ensured Entity: "${name}" (${type}) for case ${caseIdString} → ${id}`);
    return id;
  } catch (err) {
    console.error(`[Neo4j] ensureEntityNode error for case ${caseIdString}:`, err.message);
    return null;
  } finally {
    await session.close();
  }
}

/**
 * Link two :Entity nodes by name within the same case.
 */
export async function linkEntityNodes(fromName, toName, relation, caseId) {
  const session = driver.session();
  // CRITICAL: Ensure caseId is always a string for consistency
  const caseIdString = String(caseId);
  try {
    await session.run(
      `MATCH (a:Entity {name: $fromName, caseId: $caseId})
       MATCH (b:Entity {name: $toName, caseId: $caseId})
       MERGE (a)-[r:RELATION {type: $relation}]->(b)
       ON CREATE SET r.createdAt = datetime()`,
      { fromName, toName, relation, caseId: caseIdString }
    );
    console.log(`[Neo4j] Linked entities in case ${caseIdString}: "${fromName}" --[${relation}]--> "${toName}"`);
  } catch (err) {
    console.error(`[Neo4j] linkEntityNodes error for case ${caseIdString}:`, err.message);
  } finally {
    await session.close();
  }
}

/**
 * Link any two nodes by their id property (works for both :Evidence and :Entity labels).
 */
export async function linkById(fromId, toId, relation) {
  const session = driver.session();
  try {
    await session.run(
      `MATCH (a {id: $from})
       MATCH (b {id: $to})
       MERGE (a)-[r:RELATION {type: $relation}]->(b)
       ON CREATE SET r.createdAt = datetime()`,
      { from: fromId, to: toId, relation }
    );
    console.log(`[Neo4j] Linked by ID: ${fromId} --[${relation}]--> ${toId}`);
  } catch (err) {
    console.error("[Neo4j] linkById error:", err.message);
  } finally {
    await session.close();
  }
}

/**
 * Delete all :Entity nodes (and their relationships) for a case — called before re-analysis.
 */
export async function deleteAllCaseEntities(caseId) {
  const session = driver.session();
  // CRITICAL: Ensure caseId is always a string for consistency
  const caseIdString = String(caseId);
  try {
    const result = await session.run(
      `MATCH (e:Entity {caseId: $caseId}) DETACH DELETE e RETURN count(e) AS deleted`,
      { caseId: caseIdString }
    );
    const deleted = result.records[0]?.get("deleted")?.toNumber?.() ?? 0;
    console.log(`[Neo4j] Deleted ${deleted} entity nodes for case ${caseIdString}`);
  } catch (err) {
    console.error(`[Neo4j] deleteAllCaseEntities error for case ${caseIdString}:`, err.message);
  } finally {
    await session.close();
  }
}

/**
 * Remove a specific evidence title from all entities in a case.
 * If an entity only referenced that evidence, delete the entity entirely.
 */
export async function cleanupEntitiesForDeletedEvidence(caseId, evidenceTitle) {
  const session = driver.session();
  const caseIdString = String(caseId);
  try {
    // Remove the evidence title from the evidenceTitles array
    await session.run(
      `MATCH (e:Entity {caseId: $caseId})
       WHERE $evidenceTitle IN coalesce(e.evidenceTitles, [])
       SET e.evidenceTitles = [title IN coalesce(e.evidenceTitles, []) WHERE title <> $evidenceTitle]`,
      { caseId: caseIdString, evidenceTitle }
    );
    
    // Delete entities that now have empty evidenceTitles (orphaned)
    const deleteResult = await session.run(
      `MATCH (e:Entity {caseId: $caseId})
       WHERE size(coalesce(e.evidenceTitles, [])) = 0
       DETACH DELETE e
       RETURN count(e) AS deleted`,
      { caseId: caseIdString }
    );
    
    const deleted = deleteResult.records[0]?.get("deleted")?.toNumber?.() ?? 0;
    if (deleted > 0) {
      console.log(`[Neo4j] Cleaned up ${deleted} orphaned entities after deleting "${evidenceTitle}" from case ${caseIdString}`);
    }
  } catch (err) {
    console.error(`[Neo4j] cleanupEntitiesForDeletedEvidence error for case ${caseIdString}:`, err.message);
  } finally {
    await session.close();
  }
}

