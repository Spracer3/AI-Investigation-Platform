import User from "../models/user.models.js";
import UserProfile from "../models/UserProfile.js";

const syncUser = async (req, res) => {
  try {
    const { email, displayName } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    const user = await UserProfile.findOneAndUpdate(
      { uid: req.userId },
      {
        uid: req.userId,
        email: email.toLowerCase(),
        displayName: displayName || email.split("@")[0],
      },
      { upsert: true, new: true }
    );

    return res.status(200).json({ user });
  } catch (error) {
    console.error("Sync user error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

const getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.userId).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    return res.status(200).json({ user });
  } catch (error) {
    console.error("Get current user error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export { getCurrentUser, syncUser };