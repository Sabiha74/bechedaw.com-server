import {z} from "zod"; import mongoose from "mongoose";
import Listing,{CONDITIONS} from "../models/Listing.js"; import Category from "../models/Category.js"; import User from "../models/User.js"; import {notify,toPublicUser} from "../utils/user.js";
export const esc=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
export async function attach(listings){
 const list=Array.isArray(listings)?listings:[listings]; if(!list.length) return Array.isArray(listings)?[]:null;
 const [cats,sellers]=await Promise.all([Category.find({_id:{$in:list.map(x=>x.categoryId)}}).lean(),User.find({_id:{$in:list.map(x=>x.sellerId)}}).lean()]);
 const cm=new Map(cats.map(c=>[String(c._id),c])), sm=new Map(sellers.map(s=>[String(s._id),s]));
 const ser=l=>{const p=typeof l.toObject==="function"?l.toObject():l; const seller=sm.get(String(p.sellerId)); const pub=seller?toPublicUser(seller):null;
  return {...p,id:String(p._id),category:cm.get(String(p.categoryId))||null,seller:pub?{id:pub.id,name:pub.name,email:pub.email,image:pub.image,businessName:pub.businessName}:null};};
 return Array.isArray(listings)?list.map(ser):ser(list[0]);
}
export function publicFilter(q={},extra={}){
 const f={...extra,status:"approved"};
 if(q.categoryId) f.categoryId=q.categoryId;
 if(q.category) f.categoryId=q.category;
 if(q.condition&&CONDITIONS.includes(q.condition)) f.condition=q.condition;
 if(q.location) f.location={$regex:esc(q.location),$options:"i"};
 const min=q.minPrice!=null&&q.minPrice!==""?Number(q.minPrice):null, max=q.maxPrice!=null&&q.maxPrice!==""?Number(q.maxPrice):null;
 if(min!=null||max!=null){f.price={}; if(min!=null&&!isNaN(min))f.price.$gte=min; if(max!=null&&!isNaN(max))f.price.$lte=max;}
 if(q.search) f.$or=[{title:{$regex:esc(q.search),$options:"i"}},{description:{$regex:esc(q.search),$options:"i"}},{location:{$regex:esc(q.search),$options:"i"}}];
 return f;
}
export function sortOpt(s){ return s==="price-asc"?{price:1}:s==="price-desc"?{price:-1}:s==="popular"?{views:-1,createdAt:-1}:{createdAt:-1}; }
export async function listPublic(req,res){
 try{ const page=Math.max(1,parseInt(req.query.page||"1")), limit=Math.min(60,Math.max(1,parseInt(req.query.limit||"12")));
  const f=publicFilter(req.query); const total=await Listing.countDocuments(f);
  const items=await Listing.find(f).sort(sortOpt(req.query.sort)).skip((page-1)*limit).limit(limit).lean();
  const attached=await attach(items);
  res.json({listings:attached,items:attached,page,totalPages:Math.ceil(total/limit)||1,total,limit}); }catch(e){res.status(500).json({message:"Failed to load listings"});}
}
export async function featured(req,res){ try{ const items=await Listing.find({status:"approved",isFeatured:true}).sort({views:-1,createdAt:-1}).limit(8).lean();
 let out=await attach(items); if(out.length<6){const more=await Listing.find({status:"approved",isFeatured:{$ne:true}}).sort({createdAt:-1}).limit(6-out.length).lean(); out=[...out,...await attach(more)];}
 res.json({listings:out.slice(0,6),items:out.slice(0,6)});}catch(e){res.status(500).json({message:"Failed"});} }
export async function getOne(req,res){ try{ if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Listing not found"});
 const item=await Listing.findById(req.params.id); if(!item)return res.status(404).json({message:"Listing not found"});
 const owner=req.user&&String(item.sellerId)===req.user.id, admin=req.user?.role==="admin";
 if(!["approved","sold"].includes(item.status)&&!owner&&!admin) return res.status(404).json({message:"Listing not found"});
 if(item.status==="approved"&&!owner){ item.views=(item.views||0)+1; await item.save(); }
 res.json({listing:await attach(item)});}catch(e){res.status(404).json({message:"Listing not found"});} }
const schema=z.object({title:z.string().trim().min(3).max(160),description:z.string().trim().min(10).max(4000),categoryId:z.string().min(1),condition:z.enum(CONDITIONS).default("used"),price:z.coerce.number().positive().max(100000000),location:z.string().trim().min(2).max(120),images:z.array(z.string().url()).min(1).max(8)});
export async function createOne(req,res){ try{ const p=schema.safeParse(req.body); if(!p.success)return res.status(400).json({message:"Validation failed",errors:p.error.issues.map(i=>i.message)});
 if(!await Category.findById(p.data.categoryId).catch(()=>null)) return res.status(400).json({message:"Invalid category"});
 const item=await Listing.create({...p.data,sellerId:req.user.id,status:"pending"}); res.status(201).json({message:"Listing submitted for approval",listing:await attach(item)});}catch(e){res.status(500).json({message:"Failed to create listing"});} }
export async function mine(req,res){ try{ const items=await Listing.find({sellerId:req.user.id}).sort({createdAt:-1}).lean(); res.json({listings:await attach(items),items:await attach(items)});}catch(e){res.status(500).json({message:"Failed"});} }
export async function updateOne(req,res){ try{ const item=await Listing.findById(req.params.id); if(!item)return res.status(404).json({message:"Not found"});
 if(String(item.sellerId)!==req.user.id&&req.user.role!=="admin")return res.status(403).json({message:"Forbidden"});
 const allowed=["title","description","categoryId","condition","price","location","images"]; for(const f of allowed) if(req.body[f]!==undefined) item[f]=req.body[f];
 if(req.body.price!=null&&(Number(req.body.price)<=0))return res.status(400).json({message:"Invalid price"});
 await item.save(); res.json({message:"Listing updated",listing:await attach(item)});}catch(e){res.status(500).json({message:e.message||"Failed"});} }
export async function removeOne(req,res){ try{ const item=await Listing.findById(req.params.id); if(!item)return res.status(404).json({message:"Not found"});
 if(String(item.sellerId)!==req.user.id&&req.user.role!=="admin")return res.status(403).json({message:"Forbidden"});
 await item.deleteOne(); res.json({message:"Listing deleted"});}catch(e){res.status(500).json({message:"Failed"});} }
// Admin
export async function adminList(req,res){ try{ const page=Math.max(1,parseInt(req.query.page||"1")),limit=Math.min(100,parseInt(req.query.limit||"20")); const f={};
 if(req.query.status)f.status=req.query.status; if(req.query.categoryId)f.categoryId=req.query.categoryId;
 if(req.query.search)f.$or=[{title:{$regex:esc(req.query.search),$options:"i"}},{description:{$regex:esc(req.query.search),$options:"i"}}];
 const total=await Listing.countDocuments(f); const items=await Listing.find(f).sort(sortOpt(req.query.sort)).skip((page-1)*limit).limit(limit).lean();
 res.json({listings:await attach(items),items:await attach(items),page,totalPages:Math.ceil(total/limit)||1,total,limit});}catch(e){res.status(500).json({message:"Failed"});} }
export async function adminStatus(req,res){ try{ const {status,isFeatured}=req.body;
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({message:"Invalid listing ID"});
 if(status===undefined&&typeof isFeatured!=="boolean") return res.status(400).json({message:"Provide status or isFeatured to update"});
 const item=await Listing.findById(req.params.id); if(!item)return res.status(404).json({message:"Listing not found"});
 const prevStatus=item.status;
 if(status!==undefined){ if(!["pending","approved","rejected","sold"].includes(status))return res.status(400).json({message:"Invalid status"}); item.status=status; }
 if(typeof isFeatured==="boolean") item.isFeatured=isFeatured; await item.save();
 if(status&&status!==prevStatus){
  if(status==="approved") await notify(item.sellerId,"Listing approved",`"${item.title}" is now live.`,"listing","/dashboard/seller/listings");
  if(status==="rejected") await notify(item.sellerId,"Listing rejected",`"${item.title}" was rejected by admin.`,"listing","/dashboard/seller/listings");
 }
 const updated=await attach(item);
 res.json({message:status&&status!==prevStatus?`Listing ${status}`:"Listing updated",listing:updated});}catch(e){res.status(500).json({message:e.message||"Failed to update listing"});} }
