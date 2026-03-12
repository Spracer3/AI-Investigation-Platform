import admin from "firebase-admin";
import dotenv from "dotenv";

dotenv.config();

const firebaseConfig = {
  type: "service_account",
  project_id: process.env.FIREBASE_PROJECT_ID,
  private_key_id: process.env.FIREBASE_PRIVATE_KEY_ID,
  private_key: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  client_email: process.env.FIREBASE_CLIENT_EMAIL,
  client_id: process.env.FIREBASE_CLIENT_ID,
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: process.env.FIREBASE_CERT_URL,
};

let adminApp;

try {
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
  console.log(`[Firebase Admin] Attempting to initialize with bucket: ${bucketName}`);
  console.log(`[Firebase Admin] Project ID: ${process.env.FIREBASE_PROJECT_ID}`);
  
  adminApp = admin.initializeApp({
    credential: admin.credential.cert(firebaseConfig),
    storageBucket: bucketName,
  });
  console.log("[Firebase Admin] Initialized successfully");
  console.log(`[Firebase Admin] Storage bucket set to: ${bucketName}`);
} catch (error) {
  console.error("[Firebase Admin] Initialization error:", error.message);
  console.log("[Firebase Admin] Service account not configured - uploads via backend will not work. Please add FIREBASE_* env variables.");
}

export default admin;
