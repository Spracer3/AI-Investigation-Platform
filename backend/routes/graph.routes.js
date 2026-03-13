import express from "express";
import { 
    getGraph, 
    suggestLinks, 
    applySuggestedLink, 
    findHiddenConnections, 
    askGraph, 
    getGraphStatus,
    suggestNextSteps
} from "../controller/graph.controller.js";
import isAuth from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/:caseId/graph", isAuth, getGraph); // /api/cases/:caseId/graph
router.post("/:caseId/graph/suggest", isAuth, suggestLinks);
router.post("/:caseId/graph/suggest/apply", isAuth, applySuggestedLink);
router.post("/:caseId/graph/hidden-connections", isAuth, findHiddenConnections);
router.post("/:caseId/graph/ask", isAuth, askGraph);
router.get("/:caseId/graph/status", isAuth, getGraphStatus);
router.post("/:caseId/graph/next-steps", isAuth, suggestNextSteps);

export default router;

