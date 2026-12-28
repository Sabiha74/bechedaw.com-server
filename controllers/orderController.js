import Order from "../models/Order.js"; import Listing from "../models/Listing.js"; import User from "../models/User.js"; import {attach} from "./listingController.js"; import {notify,toPublicUser} from "../utils/user.js";
export async function attachOrders(orders){
 const list=Array.isArray(orders)?orders:[orders]; if(!list.length) return Array.isArray(orders)?[]:null;
 const [listings,users]=await Promise.all([Listing.find({_id:{$in:list.map(o=>o.listingId)}}).lean(),User.find({_id:{$in:[...new Set(list.flatMap(o=>[o.buyerId,o.sellerId]))]}}).lean()]);
 const lm=new Map(listings.map(l=>[String(l._id),l])), um=new Map(users.map(u=>[String(u._id),toPublicUser(u)]));
 const attachedListings=await attach(listings);
 const lam=new Map(attachedListings.map(l=>[String(l.id),l]));
 const ser=o=>{const p=typeof o.toObject==="function"?o.toObject():o; return {...p,id:String(p._id),listing:lam.get(String(p.listingId))||lm.get(String(p.listingId))||null,buyer:um.get(String(p.buyerId))||null,seller:um.get(String(p.sellerId))||null};};
 return Array.isArray(orders)?list.map(ser):ser(list[0]);
}
export async function listMine(req,res){ try{ const o=await Order.find({buyerId:req.user.id}).sort({createdAt:-1}).lean(); res.json({orders:await attachOrders(o)});}catch(e){res.status(500).json({message:"Failed"});} }
export async function listSales(req,res){ try{ const o=await Order.find({sellerId:req.user.id}).sort({createdAt:-1}).lean(); res.json({orders:await attachOrders(o)});}catch(e){res.status(500).json({message:"Failed"});} }
export async function getOne(req,res){ try{ const o=await Order.findById(req.params.id); if(!o)return res.status(404).json({message:"Order not found"});
 if(String(o.buyerId)!==req.user.id&&String(o.sellerId)!==req.user.id&&req.user.role!=="admin")return res.status(403).json({message:"Forbidden"});
 res.json({order:await attachOrders(o)});}catch(e){res.status(404).json({message:"Order not found"});} }
const TRANSITIONS={pending:["confirmed","cancelled"],confirmed:["shipped","cancelled"],shipped:["delivered"],delivered:[],cancelled:[],refunded:[]};
export async function updateStatus(req,res){ try{ const {status}=req.body; if(!["confirmed","shipped","delivered","cancelled","refunded"].includes(status))return res.status(400).json({message:"Invalid status"});
 const o=await Order.findById(req.params.id); if(!o)return res.status(404).json({message:"Not found"});
 const isBuyer=String(o.buyerId)===req.user.id, isSeller=String(o.sellerId)===req.user.id, isAdmin=req.user.role==="admin";
 if(status==="shipped"&&!isSeller&&!isAdmin)return res.status(403).json({message:"Only seller can ship"});
 if(status==="delivered"&&!isBuyer&&!isAdmin)return res.status(403).json({message:"Only buyer can mark delivered"});
 if(status==="cancelled"&&!isBuyer&&!isAdmin)return res.status(403).json({message:"Only buyer can cancel"});
 if(status==="refunded"&&!isAdmin)return res.status(403).json({message:"Only admin can refund"});
 if(status==="confirmed"&&!isSeller&&!isAdmin)return res.status(403).json({message:"Only seller can confirm"});
 if(!(TRANSITIONS[o.status]||[]).includes(status))return res.status(400).json({message:`Cannot move ${o.status} → ${status}`});
 o.status=status; if(status==="refunded")o.paymentStatus="refunded"; if(status==="cancelled"&&o.paymentStatus==="paid"&&isAdmin)o.paymentStatus="refunded";
 await o.save();
 await notify(isBuyer?o.sellerId:o.buyerId,"Order updated",`Order is now ${status}`,"order",isSeller?"/dashboard/seller/sales":"/dashboard/user/orders");
 res.json({message:`Order ${status}`,order:await attachOrders(o)});}catch(e){res.status(500).json({message:"Failed"});} }
export async function adminList(req,res){ try{ const f={}; if(req.query.status)f.status=req.query.status; if(req.query.paymentStatus)f.paymentStatus=req.query.paymentStatus;
 if(req.query.search)f._id=undefined; const orders=await Order.find(f).sort({createdAt:-1}).limit(200).lean(); let out=await attachOrders(orders);
 if(req.query.search){const q=req.query.search.toLowerCase(); out=out.filter(o=>String(o.id).toLowerCase().includes(q)||o.buyer?.email?.includes(q)||o.buyer?.name?.toLowerCase().includes(q)||o.seller?.email?.includes(q));}
 res.json({orders:out});}catch(e){res.status(500).json({message:"Failed"});} }
