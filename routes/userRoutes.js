import {Router} from "express"; import {requireAuth,requireRole} from "../middleware/authMiddleware.js"; import * as c from "../controllers/userController.js";
const r=Router(); r.get("/me",requireAuth,c.getMe); r.patch("/me/profile",requireAuth,c.updateProfile);
r.get("/admin/users",requireAuth,requireRole("admin"),c.listUsers); r.patch("/admin/users/:id/block",requireAuth,requireRole("admin"),c.setUserBanned); r.patch("/admin/users/:id/ban",requireAuth,requireRole("admin"),c.setUserBanned); r.patch("/admin/users/:id/promote-seller",requireAuth,requireRole("admin"),c.promoteSeller); r.get("/admin/users/:id",requireAuth,requireRole("admin"),c.getUserById); r.get("/admin/transactions",requireAuth,requireRole("admin"),c.listTransactions);
export default r;
