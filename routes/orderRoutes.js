import {Router} from "express"; import {requireAuth,requireRole} from "../middleware/authMiddleware.js"; import * as c from "../controllers/orderController.js";
const r=Router(); r.get("/mine",requireAuth,c.listMine); r.get("/sales",requireAuth,requireRole("seller"),c.listSales); r.get("/admin/all",requireAuth,requireRole("admin"),c.adminList);
r.get("/:id",requireAuth,c.getOne); r.patch("/:id/status",requireAuth,c.updateStatus); export default r;
