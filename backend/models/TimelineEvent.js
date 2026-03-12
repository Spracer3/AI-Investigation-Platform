import mongoose from "mongoose";

const timelineEventSchema = new mongoose.Schema(
  {
    caseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Case",
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
    },
    category: {
      type: String,
      enum: [
        "action",
        "communication",
        "financial",
        "location",
        "legal",
        "discovery",
        "other",
      ],
      default: "other",
    },
    eventDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
    },
    evidenceIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Evidence",
      },
    ],
    createdBy: {
      type: String,
      required: true,
    },
    source: {
      type: String,
      enum: ["manual", "auto"],
      default: "manual",
    },
  },
  { timestamps: true }
);

// Indexes for efficient querying by case and date/category
timelineEventSchema.index({ caseId: 1, eventDate: 1 });
timelineEventSchema.index({ caseId: 1, category: 1 });

const TimelineEvent = mongoose.model("TimelineEvent", timelineEventSchema);

export default TimelineEvent;
