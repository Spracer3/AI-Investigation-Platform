import express from "express";
import isAuth from "../middleware/auth.middleware.js";
import { checkInstagramProfile } from "../controller/matcher.controller.js";

const matcherRouter = express.Router();

// Protected route to check profile existence
matcherRouter.get("/check-ig/:username", isAuth, checkInstagramProfile);

export default matcherRouter;
