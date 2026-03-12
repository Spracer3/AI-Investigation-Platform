import "./loadEnv.js";
import driver from "./config/neo4j.js";

async function runDebug() {
  const session = driver.session();
  try {
    console.log("=== NEO4J DEBUG START ===");
    
    // 1. Count all Entity nodes
    const countRes = await session.run("MATCH (e:Entity) RETURN count(e) as total");
    console.log(`Total Entity nodes: ${countRes.records[0].get("total").toNumber()}`);
    
    // 2. Sample Entity nodes with stats
    const res = await session.run(`
      MATCH (e:Entity) 
      RETURN e.caseId as caseId, e.name as name, labels(e) as labels 
      LIMIT 100
    `);
    
    // Group by caseId
    const byCase = {};
    res.records.forEach(r => {
      const cid = r.get("caseId");
      const name = r.get("name");
      if (!byCase[cid]) byCase[cid] = [];
      byCase[cid].push(name);
    });
    
    console.log("\n--- Entities by Case ID ---");
    Object.keys(byCase).forEach(cid => {
      console.log(`CaseId [${cid}]: ${byCase[cid].length} samples`);
      console.log(`  Sample: ${byCase[cid].slice(0, 5).join(", ")}`);
    });
    
    // 3. Check for nodes without caseId
    const noCase = await session.run("MATCH (e:Entity) WHERE e.caseId IS NULL RETURN count(e) as count");
    console.log(`\nNodes leaving caseId IS NULL: ${noCase.records[0].get("count").toNumber()}`);
    
  } catch (err) {
    console.error("Error:", err);
  } finally {
    await session.close();
    await driver.close();
  }
}

runDebug();
