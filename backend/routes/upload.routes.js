import express from "express";
import multer from "multer";
import admin from "../config/firebase-admin.js";
import isAuth from "../middleware/auth.middleware.js";

const router = express.Router();

// Configure multer for in-memory storage
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
});

// Upload file to Firebase Storage
router.post("/upload", isAuth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file provided" });
    }

    const { caseId } = req.body;
    if (!caseId) {
      return res.status(400).json({ error: "Case ID required" });
    }

    console.log(`[Upload] Starting file upload for case: ${caseId}, file: ${req.file.originalname}`);

    const bucket = admin.storage().bucket();
    
    // Generate unique filename
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(2, 8);
    const fileName = `${timestamp}_${randomStr}_${req.file.originalname}`;
    const storagePath = `cases/${caseId}/evidence/${fileName}`;

    const file = bucket.file(storagePath);

    // Upload file
    await file.save(req.file.buffer, {
      metadata: {
        contentType: req.file.mimetype,
      },
    });

    // Get download URL
    const downloadURL = await file.getSignedUrl({
      version: "v4",
      action: "read",
      expires: Date.now() + 1000 * 60 * 60 * 24 * 365 * 10, // 10 years
    });

    console.log(`[Upload] File uploaded successfully to ${storagePath}`);

    res.json({
      fileUrl: downloadURL[0],
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      fileSize: req.file.size,
      storagePath,
    });
  } catch (error) {
    console.error("[Upload] Error:", error.message);
    res.status(500).json({
      error: "Upload failed",
      message: error.message,
      hint: "Ensure Firebase Admin credentials are configured in .env",
    });
  }
});

export default router;
