import "./loadEnv.js"; // Must be first — loads .env before any other module reads process.env
import express from "express";
import ConnectDB from "./config/Db.js";
import AuthRouter from "./routes/auth.routes.js";
import cors from "cors";
import UserRouter from "./routes/user.routes.js";
import caseRouter from "./routes/cases.routes.js";
import evidenceRouter from "./routes/evidence.routes.js";
import debugRouter from "./routes/debug.routes.js";
import timelineRouter from "./routes/timeline.routes.js";
import cookieParser from "cookie-parser";

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json());
app.use(cookieParser());
app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "http://localhost:5174",
      "http://localhost:5175",
      "http://localhost:5176",
    ],
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
  }),
);

app.use("/api/auth", AuthRouter);
app.use("/api/user", UserRouter);
app.use("/api/cases", caseRouter);
app.use("/api/evidence", evidenceRouter);
app.use("/api/debug", debugRouter);
app.use("/api", timelineRouter);

app.get("/", (req, res) => {
  res.send("API is running...");
});

const startServer = async () => {
  try {
    await ConnectDB();
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server failed to start", error);
  }
};

startServer();