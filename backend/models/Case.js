import mongoose from "mongoose";
import { Schema, model } from "mongoose";

const caseSchema = new Schema(
  {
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
    status: {
      type: String,
      enum: ["active", "closed", "archived"],
      default: "active",
    },
    createdBy: {
      type: String,
      required: true,
    },
    members: [
      {
        uid: String,
        email: String,
        displayName: String,
        role: {
          type: String,
          enum: ["owner", "editor", "viewer"],
          default: "viewer",
        },
      },
    ],
    tags: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

const Case = model("Case", caseSchema);
export default Case;
