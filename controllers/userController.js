import {z} from "zod"; import mongoose from "mongoose"; import User from "../models/User.js"; import Payment from "../models/Payment.js"; import SellerApplication from "../models/SellerApplication.js"; import {notify,toPublicUser,normalizeRole} from "../utils/user.js";
const profileSchema=z.object({name:z.string().trim().min(2).max(80).optional(),image:z.string().url().nullable().optional(),profileImage:z.string().url().nullable().optional(),phone:z.string().trim().max(30).nullable().optional(),address:z.string().trim().max(300).nullable().optional(),businessName:z.string().trim().max(120).nullable().optional(),businessDescription:z.string().trim().max(2000).nullable().optional()});
export async function getMe(req,res){ const u=await User.findById(req.user.id); res.json({user:toPublicUser(u)}); }
export async function updateProfile(req,res){ try{ const p=profileSchema.safeParse(req.body); if(!p.success)return res.status(400).json({message:"Validation failed",errors:p.error.issues.map(i=>i.message)});
 const u=await User.findById(req.user.id); if(!u)return res.status(404).json({message:"User not found"});
 const d=p.data; if(d.name!==undefined)u.name=d.name; const img=d.image??d.profileImage; if(img!==undefined)u.image=img;
 if(d.phone!==undefined)u.phone=d.phone; if(d.address!==undefined)u.address=d.address;
 if(d.businessName!==undefined)u.businessName=d.businessName; if(d.businessDescription!==undefined)u.businessDescription=d.businessDescription;
 await u.save(); res.json({message:"Profile updated",user:toPublicUser(u)});}catch(e){res.status(500).json({message:"Failed"});} }
export async function listUsers(req,res){ try{ const {search,role,sellerStatus}=req.query; const f={};
 if(role)f.role=role==="seller"?{$in:["seller","vendor"]}:role; if(sellerStatus)f.sellerStatus=sellerStatus;
 if(search)f.$or=[{name:{$regex:search,$options:"i"}},{email:{$regex:search,$options:"i"}}];
 const users=await User.find(f).sort({createdAt:-1}).limit(200).lean(); res.json({users:users.map(toPublicUser)});}catch(e){res.status(500).json({message:"Failed"});} }
export async function setUserBanned(req,res){ try{ const banned=req.body.isBanned??req.body.isBlocked; if(typeof banned!=="boolean")return res.status(400).json({message:"isBanned boolean required"});
 if(String(req.params.id)===req.user.id)return res.status(400).json({message:"You cannot ban your own account"});
 const u=await User.findById(req.params.id); if(!u)return res.status(404).json({message:"Not found"}); u.isBanned=banned; u.isBlocked=banned; await u.save(); res.json({message:banned?"User banned":"User unbanned",user:toPublicUser(u)});}catch(e){res.status(500).json({message:"Failed"});} }
export async function promoteSeller(req,res){ try{
 if(!mongoose.isValidObjectId(req.params.id))return res.status(400).json({message:"Invalid user ID"});
 const u=await User.findById(req.params.id); if(!u)return res.status(404).json({message:"User not found"});
 u.role="seller"; u.sellerStatus="approved"; await u.save();
 await SellerApplication.updateMany({userId:String(u._id),status:"pending"},{$set:{status:"approved",reviewedBy:req.user.id,reviewedAt:new Date()}});
 await notify(String(u._id),"Seller account approved","You can now create listings on Bechedaw.com.","seller","/dashboard/seller/listings/create");
 res.json({message:"Promoted to approved seller",user:toPublicUser(u)});}catch(e){res.status(500).json({message:e.message||"Failed to promote seller"});} }
export async function setSellerStatus(req,res){ try{
 const {sellerStatus}=req.body;
 if(!["approved","rejected","pending"].includes(sellerStatus))return res.status(400).json({message:"Invalid sellerStatus"});
 if(!mongoose.isValidObjectId(req.params.id))return res.status(400).json({message:"Invalid user ID"});
 const u=await User.findById(req.params.id); if(!u)return res.status(404).json({message:"User not found"});
 const prevStatus=u.sellerStatus;
 if(sellerStatus==="approved") u.role="seller";
 u.sellerStatus=sellerStatus; await u.save();
 if(sellerStatus==="approved"||sellerStatus==="rejected"){
  await SellerApplication.updateMany({userId:String(u._id),status:"pending"},{$set:{status:sellerStatus,reviewedBy:req.user.id,reviewedAt:new Date()}});
 }
 if(sellerStatus!==prevStatus){
  if(sellerStatus==="approved") await notify(String(u._id),"Seller account approved","You can now create listings on Bechedaw.com.","seller","/dashboard/seller/listings/create");
  if(sellerStatus==="rejected") await notify(String(u._id),"Seller application rejected","Your seller application was rejected. You remain a buyer.","seller","/dashboard/user/become-seller");
 }
 res.json({message:`Seller ${sellerStatus}`,user:toPublicUser(u)});}catch(e){res.status(500).json({message:e.message||"Failed to update seller status"});} }
export async function getUserById(req,res){ const u=await User.findById(req.params.id); if(!u)return res.status(404).json({message:"Not found"}); res.json({user:toPublicUser(u)}); }
export async function listTransactions(req,res){ const t=await Payment.find().sort({createdAt:-1}).lean(); res.json({transactions:t.map(x=>({...x,id:String(x._id)}))}); }
