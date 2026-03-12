import {
  getStorage,
  ref,
  deleteObject,
} from "firebase/storage";
import { app } from "./firebase.js";

const storage = getStorage(app);

export const uploadEvidenceFile = (
  file,
  caseId,
  onProgress = null,
  onError = null
) => {
  return new Promise(async (resolve, reject) => {
    try {
      // Client-side validation
      const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
      if (file.size > MAX_FILE_SIZE) {
        const error = `File size exceeds 50MB limit (${(file.size / 1024 / 1024).toFixed(2)}MB)`;
        if (onError) onError(error);
        reject(new Error(error));
        return;
      }

      console.log("[Upload] Starting backend file upload:", file.name);

      // Create FormData for multipart upload
      const formData = new FormData();
      formData.append("file", file);
      formData.append("caseId", caseId);

      // Upload to backend
      const xhr = new XMLHttpRequest();

      // Track upload progress
      xhr.upload.addEventListener("progress", (e) => {
        if (e.lengthComputable) {
          const progress = (e.loaded / e.total) * 100;
          console.log("[Upload] Progress:", Math.round(progress) + "%");
          if (onProgress) onProgress(progress);
        }
      });

      xhr.addEventListener("load", () => {
        if (xhr.status === 200) {
          const response = JSON.parse(xhr.responseText);
          console.log("[Upload] File uploaded successfully");
          resolve(response);
        } else {
          const error = JSON.parse(xhr.responseText);
          const errorMsg = error.message || error.error || "Upload failed";
          console.error("[Upload] Error:", errorMsg);
          if (onError) onError(errorMsg);
          reject(new Error(errorMsg));
        }
      });

      xhr.addEventListener("error", () => {
        const errorMsg = "Network error during upload";
        console.error("[Upload] Error:", errorMsg);
        if (onError) onError(errorMsg);
        reject(new Error(errorMsg));
      });

      xhr.open("POST", "http://localhost:5000/api/upload/upload");
      xhr.withCredentials = true; // Include cookies for auth
      xhr.send(formData);
    } catch (error) {
      console.error("[Upload] Exception:", error.message);
      if (onError) onError(error.message);
      reject(error);
    }
  });
};

export const deleteEvidenceFile = (fileUrl) => {
  return new Promise((resolve, reject) => {
    try {
      // Extract storage path from download URL
      // Format: https://firebasestorage.googleapis.com/v0/b/{bucket}/o/{encoded_path}?alt=media&token={token}
      const decodedUrl = decodeURIComponent(fileUrl);
      const pathStart = decodedUrl.indexOf("/o/") + 3;
      const pathEnd = decodedUrl.indexOf("?");
      const encodedPath = decodedUrl.substring(
        pathStart,
        pathEnd > -1 ? pathEnd : decodedUrl.length
      );
      const storagePath = encodedPath.replace(/\+/g, " ");

      const fileRef = ref(storage, storagePath);
      deleteObject(fileRef)
        .then(() => {
          resolve({ success: true });
        })
        .catch((error) => {
          // If file doesn't exist, still resolve (might be old URL)
          if (error.code === "storage/object-not-found") {
            resolve({ success: true });
          } else {
            console.error("Delete error:", error);
            reject(error);
          }
        });
    } catch (error) {
      console.error("Parse fileUrl error:", error);
      reject(error);
    }
  });
};

export const getFilePreviewUrl = (fileUrl) => {
  // Firebase Storage URLs are already download URLs with preview support
  return fileUrl;
};

export const isFilePreviewable = (fileType) => {
  const previewableTypes = [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
  ];
  return previewableTypes.includes(fileType);
};
