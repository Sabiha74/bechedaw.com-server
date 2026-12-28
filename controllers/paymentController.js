import Stripe from "stripe"; import {z} from "zod";
import Listing from "../models/Listing.js"; import Order from "../models/Order.js"; import Payment from "../models/Payment.js"; import User from "../models/User.js"; import {notify} from "../utils/user.js"; import {attachOrders} from "./orderController.js";
const currency=()=>(process.env.STRIPE_CURRENCY||"bdt").toLowerCase();
function getStripe(){ if(!process.env.STRIPE_SECRET_KEY) throw new Error("Stripe is not configured (missing STRIPE_SECRET_KEY)"); return new Stripe(process.env.STRIPE_SECRET_KEY); }
function clientUrl(){ return (process.env.CLIENT_URL||"http://localhost:3000").split(",")[0].trim().replace(/\/$/,""); }
const schema=z.object({listingId:z.string().min(1),shippingAddress:z.string().trim().min(5).max(500).optional().default("")});
// POST /api/payments/checkout — price ALWAYS from DB. Creates pending order + Stripe session. NO webhook.
export async function createCheckout(req,res){
 try{ const p=schema.safeParse(req.body); if(!p.success)return res.status(400).json({message:"Validation failed",errors:p.error.issues.map(i=>i.message)});
  const listing=await Listing.findById(p.data.listingId).catch(()=>null);
  if(!listing||!["approved","active"].includes(listing.status))return res.status(404).json({message:"Listing is not available for purchase"});
  if(String(listing.sellerId)===req.user.id)return res.status(400).json({message:"You cannot buy your own listing"});
  const buyer=await User.findById(req.user.id); if(!buyer)return res.status(401).json({message:"Buyer not found"});
  // Reuse an existing unpaid pending order for same buyer+listing if present (retry safety)
  let order=await Order.findOne({buyerId:req.user.id,listingId:String(listing._id),paymentStatus:"unpaid",status:"pending"});
  if(!order) order=await Order.create({buyerId:req.user.id,sellerId:String(listing.sellerId),listingId:String(listing._id),amount:listing.price,currency:currency(),status:"pending",paymentStatus:"unpaid",shippingAddress:p.data.shippingAddress||buyer.address||""});
  const stripe=getStripe(); const amountMinor=Math.round(Number(order.amount)*100);
  const session=await stripe.checkout.sessions.create({mode:"payment",customer_email:buyer.email,client_reference_id:String(order._id),
   line_items:[{quantity:1,price_data:{currency:currency(),unit_amount:amountMinor,product_data:{name:listing.title,description:listing.description?.slice(0,200)}}}],
   success_url:`${clientUrl()}/payment-success?session_id={CHECKOUT_SESSION_ID}&orderId=${order._id}`,
   cancel_url:`${clientUrl()}/payment-cancel?orderId=${order._id}`,
   allowed_payment_method_types:["card"],
   metadata:{orderId:String(order._id),listingId:String(listing._id),buyerId:req.user.id,sellerId:String(listing.sellerId),buyerEmail:buyer.email,productTitle:listing.title.slice(0,100),amount:String(order.amount),currency:currency()}}).catch(async e=>{ await Order.findOneAndDelete({_id:order._id,paymentStatus:"unpaid",stripeSessionId:null}).catch(()=>{}); throw e; });
  order.stripeSessionId=session.id; await order.save();
  await Payment.findOneAndUpdate({orderId:String(order._id),status:"pending"},{$set:{buyerId:req.user.id,sellerId:String(listing.sellerId),stripeSessionId:session.id,amount:order.amount,currency:currency(),method:"stripe",status:"pending"}},{upsert:true,returnDocument:"after"});
  res.json({url:session.url,sessionId:session.id,orderId:String(order._id),amount:order.amount,currency:currency()});
 }catch(e){ console.error("checkout",e.message); res.status(500).json({message:e.message||"Failed to create checkout"}); }
}
async function verifySession(req,res,sessionId){
 const stripe=getStripe(); const session=await stripe.checkout.sessions.retrieve(sessionId);
 const orderId=session.metadata?.orderId||session.client_reference_id;
 if(!orderId)return res.status(400).json({message:"Invalid checkout session: missing order"});
 const order=await Order.findById(orderId); if(!order)return res.status(404).json({message:"Order not found"});
 if(String(order.buyerId)!==req.user.id)return res.status(403).json({message:"Session does not belong to you"});
 if(session.metadata?.buyerId&&session.metadata.buyerId!==req.user.id)return res.status(403).json({message:"Buyer mismatch"});
 const expectedMinor=Math.round(Number(order.amount)*100);
 if(session.amount_total!=null&&session.amount_total!==expectedMinor)return res.status(400).json({message:"Amount mismatch",status:"failed"});
 if(session.currency&&session.currency.toLowerCase()!==order.currency.toLowerCase())return res.status(400).json({message:"Currency mismatch"});
 if(session.payment_status!=="paid"){
   if(["expired","complete"].includes(session.status)&&session.payment_status==="unpaid"){ await Payment.findOneAndUpdate({stripeSessionId:sessionId},{status:session.status==="expired"?"cancelled":"pending"}); }
   return res.json({verified:false,status:session.payment_status==="paid"?"paid":"pending",paymentStatus:order.paymentStatus,order:await attachOrders(order),message:`Stripe payment_status: ${session.payment_status}`});
 }
 // Idempotent conditional updates (safe to retry / double-click / refresh)
 const payment=await Payment.findOneAndUpdate({orderId:String(order._id),status:{$ne:"paid"}},{$set:{status:"paid",transactionId:session.payment_intent||session.id,stripeSessionId:session.id,gatewayResponse:{payment_status:session.payment_status,amount_total:session.amount_total,currency:session.currency}}},{returnDocument:"after"});
 const updatedOrder=await Order.findOneAndUpdate({_id:order._id,paymentStatus:{$ne:"paid"}},{$set:{paymentStatus:"paid",status:"confirmed",stripeSessionId:session.id}},{returnDocument:"after"});
 if(updatedOrder){ await Listing.findOneAndUpdate({_id:order.listingId,status:{$in:["approved","active"]}},{status:"sold"});
   await notify(order.sellerId,"New order received","A payment was completed for your listing.","order","/dashboard/seller/sales");
   await notify(order.buyerId,"Payment successful","Your payment was verified. The seller will ship soon.","payment","/dashboard/user/orders"); }
 const finalOrder=updatedOrder||order;
 return res.json({verified:true,status:"paid",paymentStatus:"paid",order:await attachOrders(finalOrder),payment:payment?{id:String(payment._id),status:payment.status,transactionId:payment.transactionId}:null});
}
// POST /api/payments/verify {sessionId}
export async function verifyPayment(req,res){ try{ const sid=req.body.sessionId||req.body.session_id; if(!sid)return res.status(400).json({message:"sessionId is required"}); return await verifySession(req,res,sid);}catch(e){console.error("verify",e.message); if(e.code==="resource_missing")return res.status(400).json({message:"Invalid checkout session",retryable:false}); res.status(500).json({message:e.message||"Verification failed — please retry",retryable:true});} }
// GET /api/payments/status/:orderId — re-check pending via Stripe, sync
export async function paymentStatus(req,res){ try{ const order=await Order.findById(req.params.orderId); if(!order)return res.status(404).json({message:"Order not found"});
 if(String(order.buyerId)!==req.user.id&&String(order.sellerId)!==req.user.id&&req.user.role!=="admin")return res.status(403).json({message:"Forbidden"});
 if(order.paymentStatus==="paid")return res.json({status:"paid",paymentStatus:"paid",order:await attachOrders(order)});
 const pay=await Payment.findOne({orderId:String(order._id)}).sort({createdAt:-1});
 if(pay?.stripeSessionId){ try{ return await verifySession(req,res,pay.stripeSessionId);}catch(e){ return res.json({status:"pending",paymentStatus:order.paymentStatus,order:await attachOrders(order),message:"Could not reach Stripe, pending check again"});} }
 res.json({status:order.paymentStatus,paymentStatus:order.paymentStatus,order:await attachOrders(order)});}catch(e){res.status(500).json({message:"Failed"});} }
export async function adminTransactions(req,res){ try{ const pays=await Payment.find().sort({createdAt:-1}).limit(200).lean(); const orders=await Order.find({_id:{$in:pays.map(p=>p.orderId)}}).lean(); const om=new Map(orders.map(o=>[String(o._id),o]));
 const users=await User.find({_id:{$in:pays.flatMap(p=>[p.buyerId,p.sellerId])}}).lean(); const um=new Map(users.map(u=>[String(u._id),{id:String(u._id),name:u.name,email:u.email}]));
 res.json({transactions:pays.map(p=>({...p,id:String(p._id),order:om.get(String(p.orderId))||null,buyer:um.get(String(p.buyerId))||null,seller:um.get(String(p.sellerId))||null}))});}catch(e){res.status(500).json({message:"Failed"});} }
