import {z} from "zod"; import Category from "../models/Category.js"; import Listing from "../models/Listing.js";
const s=z.object({name:z.string().trim().min(2).max(80),description:z.string().max(500).optional().default(""),image:z.string().url().nullable().optional(),isActive:z.boolean().optional()});
export async function listCats(req,res){ try{ const admin=req.user?.role==="admin"; const f=admin&&req.query.all?{}:{isActive:{$ne:false}}; const cats=await Category.find(f).sort({name:1}).lean();
 const counts=await Listing.aggregate([{$match:{status:{$in:["approved","active"]}}},{$group:{_id:"$categoryId",count:{$sum:1}}}]); const cm=new Map(counts.map(c=>[String(c._id),c.count]));
 res.json({categories:cats.map(c=>({...c,id:String(c._id),listingCount:cm.get(String(c._id))||0}))});}catch(e){res.status(500).json({message:"Failed"});} }
export async function createCat(req,res){ try{ const p=s.safeParse(req.body); if(!p.success)return res.status(400).json({message:"Validation failed",errors:p.error.issues.map(i=>i.message)});
 const c=await Category.create(p.data); res.status(201).json({category:c});}catch(e){res.status(400).json({message:e.code===11000?"Category already exists":"Failed"});} }
export async function updateCat(req,res){ try{ const c=await Category.findById(req.params.id); if(!c)return res.status(404).json({message:"Not found"}); ["name","description","image","isActive"].forEach(f=>{if(req.body[f]!==undefined)c[f]=req.body[f]}); await c.save(); res.json({category:c});}catch(e){res.status(500).json({message:"Failed"});} }
export async function deleteCat(req,res){ try{ const n=await Listing.countDocuments({categoryId:req.params.id}); if(n>0)return res.status(409).json({message:`Cannot delete: ${n} listings still use this category`});
 await Category.findByIdAndDelete(req.params.id); res.json({message:"Category deleted"});}catch(e){res.status(500).json({message:"Failed"});} }
