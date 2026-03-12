import { upload } from "../config/cloudinary.js";

const evidenceUpload = (req, res, next) => {
  const contentType = req.headers["content-type"] || "";
  if (contentType.includes("multipart/form-data")) {
    upload.single("file")(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: "File upload failed", message: err.message });
      }
      next();
    });
  } else {
    next();
  }
};

export default evidenceUpload;
