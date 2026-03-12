import { v2 as cloudinary } from "cloudinary";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import multer from "multer";
import { v4 as uuid } from "uuid";
import path from "path";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = new CloudinaryStorage({
  cloudinary,
  params: async (req, file) => {
    const isNative =
      file.mimetype.startsWith("image/") ||
      file.mimetype.startsWith("video/") ||
      file.mimetype.startsWith("audio/");

    const baseName = path.parse(file.originalname).name;
    const ext = path.extname(file.originalname);
    
    // Sanitize filename: replace spaces and special chars with underscores
    const sanitized = baseName.replace(/[\s\W]/g, "_");

    const params = {
      folder: `investigations/${req.params.caseId}/evidence`,
      resource_type: isNative ? "auto" : "raw",
      public_id: isNative
        ? `${uuid()}_${sanitized}`
        : `${uuid()}_${sanitized}${ext}`,
      allowed_formats: [
        "jpg", "jpeg", "png", "webp", "gif",
        "pdf", "mp4", "mov", "mp3", "csv", "txt",
      ],
    };

    console.log(
      `[Cloudinary] Uploading: ${file.originalname} | MIME: ${file.mimetype} | Resource Type: ${params.resource_type} | Public ID: ${params.public_id}`
    );

    return params;
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
});

export default cloudinary;
