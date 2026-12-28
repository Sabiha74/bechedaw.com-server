import mongoose from "mongoose";
const s=new mongoose.Schema({
 orderId:{type:String,ref:"Order",required:true,unique:true},reviewerId:{type:String,ref:"User",required:true,index:true},
 sellerId:{type:String,ref:"User",required:true,index:true},listingId:{type:String,ref:"Listing",required:true},
 rating:{type:Number,required:true,min:1,max:5},comment:{type:String,default:"",maxlength:1000}
},{timestamps:true});
export default mongoose.models.Review||mongoose.model("Review",s);
