import mongoose from "mongoose";
import { Schema, model } from "mongoose";

const evidenceSchema = new Schema(
  {
    caseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Case",
      required: true,
    },
    type: {
      type: String,
      enum: ["document", "link", "image", "note", "media"],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    source: {
      type: String,
      default: "",
      trim: true,
    },
    fileUrl: {
      type: String,
      default: null,
    },
    cloudinaryPublicId: {
      type: String,
      default: null,
    },
    cloudinaryResourceType: {
      type: String,
      default: null,
    },
    fileName: {
      type: String,
      default: null,
    },
    fileType: {
      type: String,
      default: null,
    },
    fileSize: {
      type: Number,
      default: null,
    },
    extractedText: {
      type: String,
      default: "",
    },
    aiAnalysis: {
      type: String,
      default: "",
    },
    neo4jId: {
      type: String,
      default: null,
    },
    tags: {
      type: [String],
      default: [],
    },
    addedBy: {
      type: String,
      required: true,
    },
    discoveredAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

evidenceSchema.index({ caseId: 1, type: 1 });
evidenceSchema.index({ caseId: 1, createdAt: -1 });
evidenceSchema.index({
  title: "text",
  description: "text",
  extractedText: "text",
});

const Evidence = model("Evidence", evidenceSchema);
export default Evidence;
