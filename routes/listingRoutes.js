import {Router} from "express"; import {requireAuth,requireRole,requireApprovedSeller,optionalAuth} from "../middleware/authMiddleware.js";
import * as c from "../controllers/listingController.js";
const r=Router();
r.get("/featured",c.featured); r.get("/",c.listPublic);
r.get("/mine",requireAuth,requireApprovedSeller,c.mine); r.post("/",requireAuth,requireApprovedSeller,c.createOne);
r.get("/admin/all",requireAuth,requireRole("admin"),c.adminList); r.patch("/admin/:id/status",requireAuth,requireRole("admin"),c.adminStatus);
r.get("/:id",optionalAuth,c.getOne); r.patch("/:id",requireAuth,requireRole("seller","admin"),c.updateOne); r.delete("/:id",requireAuth,requireRole("seller","admin"),c.removeOne);
export default r;
