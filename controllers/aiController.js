import Listing from "../models/Listing.js"; import Category from "../models/Category.js"; import {esc,attach} from "./listingController.js";
function parseIntent(msg){
 const m=msg.toLowerCase(); let maxPrice=null; const pm=m.match(/under|below|within|max|budget(?: of)?\s*([\d,]+)|([\d,]+)\s*(?:bdt|taka|tk|৳)/);
 const num=m.match(/([\d][\d,]*)\s*(bdt|taka|tk|৳)?/); if(/under|below|within|budget/.test(m)&&num) maxPrice=parseInt(num[1].replace(/,/g,""),10);
 let condition=null; if(m.includes("like new"))condition="like-new"; else if(m.includes("refurbished"))condition="refurbished"; else if(/\bnew\b/.test(m))condition="new"; else if(m.includes("used")||m.includes("second hand")||m.includes("second-hand"))condition="used";
 const cities=["dhaka","chattogram","khulna","rajshahi","sylhet","barishal","rangpur","mymensingh","cumilla","narayanganj"];
 const location=cities.find(c=>m.includes(c))||null;
 const stop=new Set("i need want looking for a an the under below within budget bdt taka tk please show me find buy in at of second hand used new like refurbished dhaka chattogram khulna rajshahi sylhet".split(" "));
 const keywords=m.replace(/[^a-z0-9 ]/g," ").split(/\s+/).filter(w=>w.length>2&&!stop.has(w)&&!/^\d+$/.test(w));
 return {maxPrice,condition,location,keywords};
}
export async function chat(req,res){
 try{ const message=String(req.body.message||"").trim(); if(!message)return res.status(400).json({message:"Message is required"});
  const {maxPrice,condition,location,keywords}=parseIntent(message);
  const f={status:{$in:["approved","active"]}}; if(condition)f.condition=condition; if(location)f.location={$regex:esc(location),$options:"i"}; if(maxPrice)f.price={$lte:maxPrice};
  if(keywords.length) f.$or=keywords.flatMap(k=>[{title:{$regex:esc(k),$options:"i"}},{description:{$regex:esc(k),$options:"i"}}]);
  let listings=await Listing.find(f).sort({views:-1,createdAt:-1}).limit(6).lean();
  if(!listings.length&&keywords.length){ const f2={status:{$in:["approved","active"]}}; if(maxPrice)f2.price={$lte:maxPrice}; listings=await Listing.find(f2).sort({createdAt:-1}).limit(6).lean(); }
  const attached=await attach(listings);
  const cats=await Category.find({isActive:{$ne:false}}).select("name").lean();
  const safe=attached.map(l=>({id:l.id,title:l.title,price:l.price,condition:l.condition,location:l.location,category:l.category?.name||null,url:`/listings/${l.id}`}));
  let answer="";
  const key=process.env.GEMINI_API_KEY;
  if(key){
   try{ const prompt=`You are Bechedaw Assistant for a Bangladeshi second-hand marketplace. User: "${message}". Only recommend from this real listing JSON, never invent products/prices/availability: ${JSON.stringify(safe)}. Categories available: ${cats.map(c=>c.name).join(", ")}. Explain conditions briefly (new, like-new, used, refurbished) if relevant, give pricing guidance, and answer FAQs about buying/selling/payments/reviews when asked. If no listings match, say so honestly and suggest browsing categories. Reply concisely in friendly tone.`;
    const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL||"gemini-2.0-flash"}:generateContent?key=${key}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents:[{parts:[{text:prompt}]}]})});
    const data=await r.json(); answer=data?.candidates?.[0]?.content?.parts?.map(p=>p.text).join("")||""; }catch(e){ console.error("Gemini failed",e.message); }
  }
  if(!answer){
   if(safe.length) answer=`I found ${safe.length} real listing(s) matching your request${maxPrice?` under ৳${maxPrice.toLocaleString()}`:""}${location?` in ${location}`:""}. Top picks: ${safe.map(l=>`${l.title} — ৳${Number(l.price).toLocaleString()} (${l.condition}, ${l.location})`).join("; ")}. Tap a card below to view details.`;
   else answer=`I couldn't find an exact match in live listings right now — I won't invent products. Try browsing Categories (Electronics, Furniture, Vehicles, Books, Fashion, Home Appliances) or tell me a simpler keyword like "iPhone" or "sofa".`;
   if(/how.*sell|sell.*how|payment|pay|review|buy/.test(message.toLowerCase())) answer+=" Buying: browse → Buy Now → secure Stripe checkout → seller ships → mark delivered → leave a review. Selling: apply as seller, get approved, create a listing for admin approval.";
  }
  res.json({answer,listings:attached,categories:cats});
 }catch(e){ console.error(e); res.status(500).json({message:"Assistant temporarily unavailable",answer:"Sorry, the assistant is busy. Please browse listings directly."}); }
}
