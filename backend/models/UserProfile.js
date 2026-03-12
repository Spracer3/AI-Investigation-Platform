import mongoose from "mongoose";
import { Schema, model } from "mongoose";

const userProfileSchema = new Schema(
  {
    uid: {
      type: String,
      required: true,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    displayName: {
      type: String,
      default: "",
    },
    avatar: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

const UserProfile = model("UserProfile", userProfileSchema);
export default UserProfile;
