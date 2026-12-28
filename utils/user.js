import Notification from "../models/Notification.js";
export function normalizeRole(r){ if(r==="customer")return "user"; if(r==="vendor")return "seller"; return r||"user"; }
export function toPublicUser(user){
 if(!user) return null;
 const p=typeof user.toObject==="function"?user.toObject():{...user};
 const role=normalizeRole(p.role);
 let sellerStatus=p.sellerStatus||"none";
 if(role==="seller" && p.role==="vendor") sellerStatus="approved"; // legacy vendors
 if(role==="seller" && (p.sellerStatus==="approved")) sellerStatus="approved";
 return {id:String(p._id||p.id),name:p.name,email:p.email,image:p.image||null,phone:p.phone||null,address:p.address||null,
  role,sellerStatus:role==="seller"?sellerStatus:(p.sellerStatus||"none"),
  businessName:p.businessName||null,businessDescription:p.businessDescription||null,
  isBanned:Boolean(p.isBanned||p.isBlocked),isBlocked:Boolean(p.isBanned||p.isBlocked),
  wishlist:Array.isArray(p.wishlist)?p.wishlist:[],createdAt:p.createdAt||null};
}
export async function notify(userId,title,message,type="info",link=""){
 try{ await Notification.create({userId:String(userId),title,message,type,link}); }catch(e){ console.error("notify failed",e.message); }
}
export const isApprovedSeller=(u)=>u && u.role==="seller" && u.sellerStatus==="approved";
