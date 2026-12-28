import "dotenv/config"; import mongoose from "mongoose";
import connectDB from "../config/db.js"; import Category from "../models/Category.js"; import Listing from "../models/Listing.js"; import User from "../models/User.js";
const CATS=[["Electronics","Phones, laptops & gadgets","https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=900&q=80"],["Furniture","Sofas, tables & more","https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=900&q=80"],["Vehicles","Cars & bikes","https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=900&q=80"],["Books","Textbooks & novels","https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=900&q=80"],["Fashion","Clothes & accessories","https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=900&q=80"],["Home Appliances","Fridge, washer & kitchen","https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=900&q=80"]];
const IMG={phone:"https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80",laptop:"https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80",sofa:"https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=900&q=80",bike:"https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=900&q=80",book:"https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=900&q=80",fridge:"https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?auto=format&fit=crop&w=900&q=80",camera:"https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80",watch:"https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80"};
async function ensureAccount(email,password,name,updates){
 let u=await User.findOne({email});
 if(!u){ try{ const {auth}=await import("../config/auth.js"); const r=await auth.api.signUpEmail({body:{email,password,name}}); u=await User.findById(r.user.id); console.log("Created",email);}catch(e){ console.log("Could not create auth user via BetterAuth (register in UI instead):",e.message); u=await User.create({email,name,...updates}); } }
 if(u){ Object.assign(u,updates); await u.save(); } return u;
}
async function main(){ await connectDB();
 const catDocs={}; for(const [name,description,image] of CATS){ catDocs[name]=await Category.findOneAndUpdate({name},{$set:{description,image,isActive:true}},{upsert:true,returnDocument:"after"}); }
 const admin=await ensureAccount("admin@bechedaw.com","Admin123","Bechedaw Admin",{role:"admin",sellerStatus:"none"});
 const buyer=await ensureAccount("buyer@bechedaw.com","Buyer123","Demo Buyer",{role:"user",sellerStatus:"none"});
 const seller=await ensureAccount("seller@bechedaw.com","Seller123","Demo Seller",{role:"seller",sellerStatus:"approved",businessName:"Dhaka Gadgets",businessDescription:"Quality second-hand electronics"});
 const items=[
  ["iPhone 12 — 128GB, Battery 89%","Electronics","used",28500,"Dhaka",IMG.phone,true],
  ["MacBook Pro 2020 — 16GB RAM","Electronics","like-new",62000,"Dhaka",IMG.laptop,false],
  ["3-Seater Fabric Sofa","Furniture","like-new",18000,"Chattogram",IMG.sofa,true],
  ["Yamaha FZ Bike — 2021","Vehicles","used",165000,"Sylhet",IMG.bike,false],
  ["SSC/HSC Textbooks Bundle (20 books)","Books","used",2500,"Khulna",IMG.book,false],
  ["Double-Door Fridge — Walton","Home Appliances","refurbished",32000,"Dhaka",IMG.fridge,false],
  ["Canon EOS Camera + Lens","Electronics","like-new",45000,"Rajshahi",IMG.camera,true],
  ["Smart Watch Series 7","Fashion","new",8500,"Dhaka",IMG.watch,false]];
 for(const [title,cat,condition,price,location,image,isFeatured] of items){
  await Listing.findOneAndUpdate({title},{$set:{title,description:`${title}. Well maintained, sold by verified Bechedaw seller in ${location}. Message seller via order flow; condition accurately graded as ${condition}.`,categoryId:String(catDocs[cat]._id),condition,price,location,images:[image],sellerId:String(seller._id),status:"approved",isFeatured,views:Math.floor(Math.random()*40)+5}},{upsert:true,returnDocument:"after"});
 }
 console.log("Seed complete. Test accounts: admin@bechedaw.com/Admin123 buyer@bechedaw.com/Buyer123 seller@bechedaw.com/Seller123");
 await mongoose.disconnect(); process.exit(0);
}
main().catch(async e=>{console.error(e); await mongoose.disconnect().catch(()=>{}); process.exit(1);});
