import {z} from "zod"; import mongoose from "mongoose"; import Review from "../models/Review.js"; import Order from "../models/Order.js"; import User from "../models/User.js";
import SellerApplication from "../models/SellerApplication.js"; import Notification from "../models/Notification.js"; import Listing from "../models/Listing.js";
import {notify,toPublicUser} from "../utils/user.js"; import {attach} from "./listingController.js";
// Reviews
export async function createReview(req,res){ try{ const s=z.object({orderId:z.string().min(1),rating:z.number().int().min(1).max(5),comment:z.string().max(1000).optional().default("")}); const p=s.safeParse(req.body); if(!p.success)return res.status(400).json({message:"Rating must be 1-5"});
 const o=await Order.findById(p.data.orderId); if(!o)return res.status(404).json({message:"Order not found"});
 if(String(o.buyerId)!==req.user.id)return res.status(403).json({message:"Only the buyer can review this order"});
 if(o.status!=="delivered")return res.status(400).json({message:"You can review only after delivery"});
 const r=await Review.create({orderId:String(o._id),reviewerId:req.user.id,sellerId:String(o.sellerId),listingId:String(o.listingId),rating:p.data.rating,comment:p.data.comment});
 await notify(o.sellerId,"New review",`You received a ${p.data.rating}★ review.`,"review","/dashboard/seller");
 res.status(201).json({review:r});}catch(e){ if(e.code===11000)return res.status(409).json({message:"You already reviewed this order"}); res.status(500).json({message:"Failed"});} }
export async function myReviews(req,res){ const r=await Review.find({reviewerId:req.user.id}).sort({createdAt:-1}).lean(); res.json({reviews:r}); }
export async function sellerReviews(req,res){ const r=await Review.find({sellerId:req.params.sellerId}).sort({createdAt:-1}).lean(); res.json({reviews:r}); }
export async function adminReviews(req,res){ const r=await Review.find().sort({createdAt:-1}).lean(); res.json({reviews:r}); }
export async function deleteReview(req,res){ const r=await Review.findById(req.params.id); if(!r)return res.status(404).json({message:"Not found"}); if(String(r.reviewerId)!==req.user.id&&req.user.role!=="admin")return res.status(403).json({message:"Forbidden"}); await r.deleteOne(); res.json({message:"Deleted"}); }
// Seller applications
export async function applySeller(req,res){ try{ const s=z.object({businessName:z.string().trim().min(2).max(120),businessDescription:z.string().max(2000).optional().default(""),nidOrDocument:z.string().max(2000).optional().default("")}); const p=s.safeParse(req.body); if(!p.success)return res.status(400).json({message:"Business name is required"});
 const existing=await SellerApplication.findOne({userId:req.user.id,status:"pending"}); if(existing)return res.status(409).json({message:"You already have a pending application",application:existing});
 const app=await SellerApplication.create({userId:req.user.id,...p.data});
 await User.findByIdAndUpdate(req.user.id,{businessName:p.data.businessName,businessDescription:p.data.businessDescription,role:"seller",sellerStatus:"pending"});
 res.status(201).json({message:"Application submitted",application:app});}catch(e){res.status(500).json({message:"Failed"});} }
export async function myApplication(req,res){ const a=await SellerApplication.findOne({userId:req.user.id}).sort({createdAt:-1}); res.json({application:a||null}); }
export async function listApplications(req,res){ const f={}; if(req.query.status)f.status=req.query.status; const apps=await SellerApplication.find(f).sort({createdAt:-1}).lean();
 const users=await User.find({_id:{$in:apps.map(a=>a.userId)}}).lean(); const um=new Map(users.map(u=>[String(u._id),toPublicUser(u)]));
 res.json({applications:apps.map(a=>({...a,id:String(a._id),user:um.get(String(a.userId))||null}))}); }
export async function reviewApplication(req,res){ try{ const {status}=req.body; if(!["approved","rejected"].includes(status))return res.status(400).json({message:"Invalid status"});
 if(!mongoose.isValidObjectId(req.params.id))return res.status(400).json({message:"Invalid application ID"});
 const a=await SellerApplication.findById(req.params.id); if(!a)return res.status(404).json({message:"Application not found"});
 const prevStatus=a.status; a.status=status; a.reviewedBy=req.user.id; a.reviewedAt=new Date(); await a.save();
 let updatedUser=null;
 if(status==="approved") updatedUser=await User.findByIdAndUpdate(a.userId,{role:"seller",sellerStatus:"approved",businessName:a.businessName,businessDescription:a.businessDescription},{returnDocument:"after"});
 else updatedUser=await User.findByIdAndUpdate(a.userId,{sellerStatus:"rejected"},{returnDocument:"after"});
 if(status!==prevStatus) await notify(a.userId,status==="approved"?"Seller application approved":"Seller application rejected",status==="approved"?"You can now create listings.":"Your application was rejected. You remain a buyer.","seller","/dashboard/user/become-seller");
 res.json({message:`Application ${status}`,application:{...a.toObject(),id:String(a._id),user:updatedUser?toPublicUser(updatedUser):null},user:updatedUser?toPublicUser(updatedUser):null});}catch(e){res.status(500).json({message:e.message||"Failed to review application"});} }
// Wishlist
export async function getWishlist(req,res){ const u=await User.findById(req.user.id).lean(); const ids=u?.wishlist||[]; const listings=ids.length?await Listing.find({_id:{$in:ids},status:{$in:["approved","sold"]}}).lean():[]; const attached=await attach(listings); res.json({wishlist:attached,listings:attached,ids}); }
export async function toggleWishlist(req,res){ const id=req.body.listingId||req.params.id; const u=await User.findById(req.user.id); if(!u)return res.status(404).json({message:"User not found"});
 const has=(u.wishlist||[]).includes(String(id)); u.wishlist=has?u.wishlist.filter(x=>x!==String(id)):[...(u.wishlist||[]),String(id)]; await u.save(); res.json({message:has?"Removed from wishlist":"Added to wishlist",wishlist:u.wishlist}); }
export async function removeWishlist(req,res){ const u=await User.findById(req.user.id); u.wishlist=(u.wishlist||[]).filter(x=>x!==String(req.params.id)); await u.save(); res.json({message:"Removed",wishlist:u.wishlist}); }
// Notifications
export async function listNotifications(req,res){ const n=await Notification.find({userId:req.user.id}).sort({createdAt:-1}).limit(50).lean(); res.json({notifications:n,unread:n.filter(x=>!x.isRead).length}); }
export async function markRead(req,res){ if(req.params.id==="all") await Notification.updateMany({userId:req.user.id,isRead:false},{$set:{isRead:true}}); else await Notification.findOneAndUpdate({_id:req.params.id,userId:req.user.id},{$set:{isRead:true}}); res.json({message:"Marked read"}); }
