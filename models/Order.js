import mongoose from "mongoose";
export const ORDER_STATUSES=["pending","confirmed","shipped","delivered","cancelled","refunded"];
export const PAYMENT_STATUSES=["unpaid","paid","failed","refunded"];
const s=new mongoose.Schema({
 buyerId:{type:String,ref:"User",required:true,index:true},sellerId:{type:String,ref:"User",required:true,index:true},
 listingId:{type:String,ref:"Listing",required:true,index:true},amount:{type:Number,required:true,min:0},
 currency:{type:String,default:"bdt"},status:{type:String,enum:ORDER_STATUSES,default:"pending",index:true},
 paymentStatus:{type:String,enum:PAYMENT_STATUSES,default:"unpaid",index:true},
 shippingAddress:{type:String,default:""},stripeSessionId:{type:String,default:null,index:true}
},{timestamps:true});
s.index({buyerId:1,createdAt:-1}); s.index({sellerId:1,createdAt:-1});
export default mongoose.models.Order||mongoose.model("Order",s);
