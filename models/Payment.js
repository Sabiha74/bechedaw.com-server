import mongoose from "mongoose";
const s=new mongoose.Schema({
 orderId:{type:String,ref:"Order",required:true,index:true},buyerId:{type:String,ref:"User",default:null,index:true},
 sellerId:{type:String,ref:"User",default:null},transactionId:{type:String,unique:true,sparse:true,default:null},
 stripeSessionId:{type:String,unique:true,sparse:true,default:null},amount:{type:Number,required:true,min:0},
 currency:{type:String,default:"bdt"},method:{type:String,default:"stripe"},
 status:{type:String,enum:["pending","paid","failed","refunded","cancelled"],default:"pending",index:true},
 gatewayResponse:{type:mongoose.Schema.Types.Mixed,default:null}
},{timestamps:true});
export default mongoose.models.Payment||mongoose.model("Payment",s);
