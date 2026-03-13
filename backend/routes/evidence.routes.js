import express from "express";
import mongoose from "mongoose";
import isAuth from "../middleware/auth.middleware.js";
import evidenceUpload from "../middleware/evidenceUpload.js";
import Evidence from "../models/Evidence.js";
import Case from "../models/Case.js";
import cloudinary from "../config/cloudinary.js";
import { cleanupEntitiesForDeletedEvidence } from "../services/neo4jBridge.js";

import { getIO } from "../socket/socketServer.js";

const evidenceRouter = express.Router();

evidenceRouter.use(isAuth);

const verifyCaseMembership = async (caseId, userId, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(caseId)) {
      res.status(400).json({ message: "Invalid case ID format" });
      return null;
    }

    const caseDoc = await Case.findById(caseId);
    if (!caseDoc) {
      res.status(404).json({ message: "Case not found" });
      return null;
    }

    const isMember = caseDoc.members.some((member) => member.uid === userId.toString());
    if (!isMember) {
      res.status(403).json({ message: "Access denied" });
      return null;
    }

    return caseDoc;
  } catch (error) {
    res.status(500).json({ message: "Internal server error", error: error.message });
    return null;
  }
};

// POST /api/evidence/:caseId/evidence — create evidence (file or JSON)
evidenceRouter.post("/:caseId/evidence", evidenceUpload, async (req, res) => {
  try {
    const { caseId } = req.params;

    const caseDoc = await verifyCaseMembership(caseId, req.userId, res);
    if (!caseDoc) return;

    const { type, title, description, source, tags, discoveredAt, fileUrl: linkUrl } = req.body;

    if (!type || !title) {
      return res.status(400).json({ message: "Type and title are required" });
    }

    const allowedTypes = ["document", "link", "image", "note", "media"];
    if (!allowedTypes.includes(type)) {
      return res.status(400).json({ message: "Invalid evidence type" });
    }

    let fileUrl = null;
    let cloudinaryPublicId = null;
    let cloudinaryResourceType = null;
    let fileSize = null;
    let fileName = null;
    let fileType = null;

    if (req.file) {
      fileUrl = req.file.path;
      cloudinaryPublicId = req.file.filename;
      fileSize = req.file.size;
      fileName = req.file.originalname;
      fileType = req.file.mimetype;

      // Determine resource_type based on MIME type (same logic as cloudinary.js params)
      const isNative =
        fileType.startsWith("image/") ||
        fileType.startsWith("video/") ||
        fileType.startsWith("audio/");
      cloudinaryResourceType = isNative ? "auto" : "raw";

      console.log(
        `[Evidence Upload] File uploaded successfully\n` +
        `  Original name: ${fileName}\n` +
        `  Cloudinary public_id: ${cloudinaryPublicId}\n` +
        `  Resource type (computed from MIME): ${cloudinaryResourceType}\n` +
        `  MIME type: ${fileType}\n` +
        `  File URL: ${fileUrl}\n` +
        `  Size: ${fileSize} bytes`
      );
    } else if (type === "link" && linkUrl) {
      fileUrl = linkUrl;
    }

    const parsedTags = Array.isArray(tags)
      ? tags.map((t) => t.trim().toLowerCase())
      : typeof tags === "string" && tags.length > 0
      ? tags.split(",").map((t) => t.trim().toLowerCase())
      : [];

    const newEvidence = new Evidence({
      caseId,
      type,
      title: title.trim(),
      description: description?.trim() || "",
      source: source?.trim() || "",
      fileUrl,
      cloudinaryPublicId,
      cloudinaryResourceType,
      fileName,
      fileType,
      fileSize,
      tags: parsedTags,
      addedBy: req.userId,
      discoveredAt: discoveredAt ? new Date(discoveredAt) : null,
    });

    await newEvidence.save();

    const io = getIO();
    if (io) {
      io.to(`case:${caseId}`).emit("evidence:update", {
        action: "added",
        evidence: {
          _id: newEvidence._id,
          title: newEvidence.title,
          type: newEvidence.type,
          addedBy: newEvidence.addedBy,
          createdAt: newEvidence.createdAt,
        },
      });
    }

    res.status(201).json(newEvidence);
  } catch (error) {
    console.error("[Evidence] Create error:", error);
    res.status(500).json({ message: "Internal server error", error: error.message });
  }
});

// GET /api/evidence/:caseId/evidence — list with filters
evidenceRouter.get("/:caseId/evidence", async (req, res) => {
  try {
    const { caseId } = req.params;
    const { type, tags, search, page = 1, limit = 20 } = req.query;

    const caseDoc = await verifyCaseMembership(caseId, req.userId, res);
    if (!caseDoc) return;

    const query = { caseId };

    if (type && type !== "all") query.type = type;

    if (tags) {
      const tagArray = tags.split(",").map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0);
      if (tagArray.length > 0) query.tags = { $in: tagArray };
    }

    if (search && search.trim()) query.$text = { $search: search.trim() };

    const pageNum = Math.max(1, parseInt(page) || 1);
    const pageSize = Math.max(1, Math.min(100, parseInt(limit) || 20));
    const skip = (pageNum - 1) * pageSize;

    const [evidenceList, totalCount] = await Promise.all([
      Evidence.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).exec(),
      Evidence.countDocuments(query),
    ]);

    res.status(200).json({
      data: evidenceList,
      totalCount,
      page: pageNum,
      totalPages: Math.ceil(totalCount / pageSize),
    });
  } catch (error) {
    console.error("[Evidence] List error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/evidence/item/:id — single evidence
evidenceRouter.get("/item/:id", async (req, res) => {
  try {
    const evidence = await Evidence.findById(req.params.id);
    if (!evidence) return res.status(404).json({ message: "Evidence not found" });

    const caseDoc = await verifyCaseMembership(evidence.caseId, req.userId, res);
    if (!caseDoc) return;

    res.status(200).json(evidence);
  } catch (error) {
    console.error("[Evidence] Get single error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// PUT /api/evidence/:id — update metadata only
evidenceRouter.put("/:id", async (req, res) => {
  try {
    const evidence = await Evidence.findById(req.params.id);
    if (!evidence) return res.status(404).json({ message: "Evidence not found" });

    const caseDoc = await verifyCaseMembership(evidence.caseId, req.userId, res);
    if (!caseDoc) return;

    const userMember = caseDoc.members.find((m) => m.uid === req.userId);
    if (!userMember || !["owner", "editor"].includes(userMember.role)) {
      return res.status(403).json({ message: "Access denied" });
    }

    const { title, description, source, tags, discoveredAt, aiAnalysis } = req.body;

    if (title !== undefined) evidence.title = title.trim();
    if (description !== undefined) evidence.description = description?.trim() || "";
    if (source !== undefined) evidence.source = source?.trim() || "";
    if (tags !== undefined) evidence.tags = tags?.map((t) => t.trim().toLowerCase()) || [];
    if (discoveredAt !== undefined) evidence.discoveredAt = discoveredAt ? new Date(discoveredAt) : null;
    if (aiAnalysis !== undefined) {
      console.log(`[Evidence API] Saving AI analysis for ${evidence._id}`, aiAnalysis.substring(0, 50));
      evidence.aiAnalysis = aiAnalysis;
    }

    await evidence.save();
    res.status(200).json(evidence);
  } catch (error) {
    console.error("[Evidence] Update error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// DELETE /api/evidence/:id — delete from Cloudinary then MongoDB
evidenceRouter.delete("/:id", async (req, res) => {
  try {
    const evidence = await Evidence.findById(req.params.id);
    if (!evidence) return res.status(404).json({ message: "Evidence not found" });

    const caseDoc = await verifyCaseMembership(evidence.caseId, req.userId, res);
    if (!caseDoc) return;

    const isOwner = caseDoc.members.some((m) => m.uid === req.userId && m.role === "owner");
    const isCreator = evidence.addedBy === req.userId;
    if (!isOwner && !isCreator) return res.status(403).json({ message: "Access denied" });

    // Store for cleanup before deleting
    const evidenceTitle = evidence.title;
    const caseId = String(evidence.caseId);

    if (evidence.cloudinaryPublicId) {
    const io = getIO();
    if (io) {
      io.to(`case:${caseId}`).emit("evidence:update", {
        action: "deleted",
        evidence: { _id: req.params.id },
      });
    }

      try {
        await cloudinary.uploader.destroy(evidence.cloudinaryPublicId, {
          resource_type: evidence.cloudinaryResourceType || "raw",
        });
      } catch (cloudErr) {
        console.error("[Evidence] Cloudinary delete error:", cloudErr.message);
      }
    }

    await Evidence.findByIdAndDelete(req.params.id);
    
    // CRITICAL: Clean up entities that only referenced this deleted evidence
    console.log(`[Evidence] Cleaning up entities for deleted evidence: "${evidenceTitle}" in case ${caseId}`);
    await cleanupEntitiesForDeletedEvidence(caseId, evidenceTitle);
    
    res.status(200).json({ success: true });
  } catch (error) {
    console.error("[Evidence] Delete error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/evidence/:caseId/tags — aggregated tags
evidenceRouter.get("/:caseId/tags", async (req, res) => {
  try {
    const { caseId } = req.params;

    const caseDoc = await verifyCaseMembership(caseId, req.userId, res);
    if (!caseDoc) return;

    const results = await Evidence.aggregate([
      { $match: { caseId: new mongoose.Types.ObjectId(caseId) } },
      { $unwind: "$tags" },
      { $group: { _id: "$tags" } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, tag: "$_id" } },
    ]);

    res.status(200).json(results.map((r) => r.tag));
  } catch (error) {
    console.error("[Evidence] Tags error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

export default evidenceRouter;
