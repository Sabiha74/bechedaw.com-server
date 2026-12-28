import mongoose from "mongoose"; import User from "../models/User.js"; import Listing from "../models/Listing.js"; import Order from "../models/Order.js";
import Review from "../models/Review.js"; import {attachOrders} from "./orderController.js";
const oid=id=>new mongoose.Types.ObjectId(id);
async function monthly(model,match,field="createdAt"){ return model.aggregate([{$match:match},{$group:{_id:{$dateToString:{format:"%Y-%m",date:`$${field}`}},count:{$sum:1},revenue:{$sum:{$ifNull:["$amount",0]}}}} ,{$sort:{_id:1}},{$limit:12}]); }
export async function userStats(req,res){ try{
 const [agg,recent,reviews]=await Promise.all([
  Order.aggregate([{$match:{buyerId:req.user.id,paymentStatus:"paid"}},{$group:{_id:null,totalSpent:{$sum:"$amount"},count:{$sum:1}}}]),
  Order.find({buyerId:req.user.id}).sort({createdAt:-1}).limit(5).lean(),
  Review.find({reviewerId:req.user.id}).sort({createdAt:-1}).limit(5).lean()]);
 const u=await User.findById(req.user.id).lean();
 res.json({totalOrders:await Order.countDocuments({buyerId:req.user.id}),totalSpent:agg[0]?.totalSpent||0,wishlistCount:u?.wishlist?.length||0,recentOrders:await attachOrders(recent),recentReviews:reviews,monthlyOrders:await monthly(Order,{buyerId:req.user.id})});
}catch(e){res.status(500).json({message:"Failed"});} }
export async function sellerStats(req,res){ try{
 const [byStatus,sales,monthlySales,recent]=await Promise.all([
  Listing.aggregate([{$match:{sellerId:req.user.id}},{$group:{_id:"$status",count:{$sum:1}}}]),
  Order.aggregate([{$match:{sellerId:req.user.id,paymentStatus:"paid"}},{$group:{_id:null,revenue:{$sum:"$amount"},count:{$sum:1}}}]),
  monthly(Order,{sellerId:req.user.id,paymentStatus:"paid"}), Order.find({sellerId:req.user.id}).sort({createdAt:-1}).limit(5).lean()]);
 const counts={}; byStatus.forEach(x=>counts[x._id]=x.count);
 res.json({totalListings:byStatus.reduce((s,x)=>s+x.count,0),activeListings:(counts.approved||0)+(counts.active||0),pendingListings:counts.pending||0,soldListings:counts.sold||0,rejectedListings:counts.rejected||0,
  totalOrders:await Order.countDocuments({sellerId:req.user.id}),totalSales:sales[0]?.count||0,revenue:sales[0]?.revenue||0,pendingShipments:await Order.countDocuments({sellerId:req.user.id,status:"confirmed"}),monthlySales,recentOrders:await attachOrders(recent),byStatus});
}catch(e){res.status(500).json({message:"Failed"});} }
export async function adminStats(req,res){ try{
 const [userByRole,listByStatus,rev,ordersTrend,listingsTrend,popCats,appTrend]=await Promise.all([
  User.aggregate([{$group:{_id:"$role",count:{$sum:1}}}]),
  Listing.aggregate([{$group:{_id:"$status",count:{$sum:1}}}]),
  Order.aggregate([{$match:{paymentStatus:"paid"}},{$group:{_id:null,revenue:{$sum:"$amount"},count:{$sum:1}}}]),
  monthly(Order,{}), monthly(Listing,{}),
  Listing.aggregate([{$match:{status:{$in:["approved","active"]}}},{$group:{_id:"$categoryId",count:{$sum:1}}},{$sort:{count:-1}},{$limit:6},{$lookup:{from:"categories",localField:"_id",foreignField:"_id",as:"category"}},{$project:{count:1,category:{$arrayElemAt:["$category",0]}}}]),
  User.aggregate([{$match:{role:"seller"}},{$group:{_id:{$dateToString:{format:"%Y-%m",date:"$createdAt"}},count:{$sum:1}}},{$sort:{_id:1}}])]);
 const lb={}; listByStatus.forEach(x=>lb[x._id]=x.count);
 res.json({totalUsers:userByRole.reduce((s,x)=>s+x.count,0),usersByRole:Object.fromEntries(userByRole.map(x=>[x._id,x.count])),
  totalSellers:await User.countDocuments({$or:[{role:"seller"},{role:"vendor"}]}),pendingSellers:await User.countDocuments({sellerStatus:"pending"}),approvedSellers:await User.countDocuments({sellerStatus:"approved"}),
  totalListings:listByStatus.reduce((s,x)=>s+x.count,0),listingsByStatus:lb,pendingListings:lb.pending||0,
  totalOrders:await Order.countDocuments({}),totalRevenue:rev[0]?.revenue||0,paidOrders:rev[0]?.count||0,
  monthlyOrders:ordersTrend,monthlyListings:listingsTrend,monthlyRevenue:ordersTrend,popularCategories:popCats,sellerTrends:appTrend});
}catch(e){console.error(e);res.status(500).json({message:"Failed"});} }
