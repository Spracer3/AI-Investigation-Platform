import express from "express";
import { nukeAllEntities, getDatabaseCaseSummary, validateCaseIsolation } from "../services/caseIsolation.js";
import isAuth from "../middleware/auth.middleware.js";

const debugRouter = express.Router();
debugRouter.use(isAuth);

// GET /api/debug/neo4j/summary - Show what's in the database
debugRouter.get("/neo4j/summary", async (req, res) => {
  try {
    console.log(`[Debug] Getting Neo4j database summary...`);
    const summary = await getDatabaseCaseSummary();
    res.status(200).json({ 
      message: "Database summary retrieved", 
      summary: summary.map(r => ({
        caseId: r.get("caseId"),
        entityCount: r.get("entityCount").toNumber(),
        sampleEntities: r.get("sampleEntities") || []
      }))
    });
  } catch (error) {
    console.error("[Debug] Database summary error:", error);
    res.status(500).json({ message: "Internal server error", error: error.message });
  }
});

// POST /api/debug/neo4j/nuke - Nuclear option: delete ALL entities
debugRouter.post("/neo4j/nuke", async (req, res) => {
  try {
    console.log(`[Debug] NUCLEAR OPTION: Nuking all entities...`);
    const deleted = await nukeAllEntities();
    res.status(200).json({ 
      message: `Nuclear option complete: deleted ${deleted} entities from entire database`,
      deleted 
    });
  } catch (error) {
    console.error("[Debug] Nuclear option error:", error);
    res.status(500).json({ message: "Internal server error", error: error.message });
  }
});

// GET /api/debug/cases/:id/isolation - Check case isolation
debugRouter.get("/cases/:id/isolation", async (req, res) => {
  try {
    const caseId = String(req.params.id);
    console.log(`[Debug] Checking case isolation for: ${caseId}`);
    const contamination = await validateCaseIsolation(caseId);
    
    res.status(200).json({ 
      caseId,
      isClean: contamination.length === 0,
      contamination: contamination.map(c => ({
        foreignCaseId: c.caseId,
        entityName: c.entityName,
        evidenceTitles: c.evidenceTitles
      })),
      contaminationCount: contamination.length
    });
  } catch (error) {
    console.error("[Debug] Case isolation check error:", error);
    res.status(500).json({ message: "Internal server error", error: error.message });
  }
});

export default debugRouter;