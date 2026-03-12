import express from 'express';
import { getCurrentUser, syncUser } from '../controller/user.controller.js';
import isAuth from '../middleware/auth.middleware.js';
const UserRouter = express.Router();

UserRouter.post('/sync', isAuth, syncUser);
UserRouter.get('/current', isAuth, getCurrentUser);

export default UserRouter;