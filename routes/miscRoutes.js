import {Router} from "express"; import {requireAuth,requireRole} from "../middleware/authMiddleware.js"; import * as c from "../controllers/miscController.js";
const r=Router();
r.post("/reviews",requireAuth,c.createReview); r.get("/reviews/mine",requireAuth,c.myReviews); r.get("/reviews/seller/:sellerId",c.sellerReviews); r.get("/admin/reviews",requireAuth,requireRole("admin"),c.adminReviews); r.delete("/reviews/:id",requireAuth,c.deleteReview);
r.post("/seller-applications",requireAuth,c.applySeller); r.get("/seller-applications/mine",requireAuth,c.myApplication); r.get("/admin/seller-applications",requireAuth,requireRole("admin"),c.listApplications); r.patch("/admin/seller-applications/:id",requireAuth,requireRole("admin"),c.reviewApplication);
r.get("/wishlist",requireAuth,c.getWishlist); r.post("/wishlist/toggle",requireAuth,c.toggleWishlist); r.post("/wishlist",requireAuth,c.toggleWishlist); r.delete("/wishlist/:id",requireAuth,c.removeWishlist);
r.get("/notifications",requireAuth,c.listNotifications); r.patch("/notifications/:id/read",requireAuth,c.markRead);
export default r;
