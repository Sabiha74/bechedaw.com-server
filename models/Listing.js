import mongoose from "mongoose";
export const CONDITIONS=["new","like-new","used","refurbished"];
export const LISTING_STATUSES=["pending","approved","rejected","sold","active"];
const s=new mongoose.Schema({
 title:{type:String,required:true,trim:true,maxlength:160},description:{type:String,required:true,maxlength:4000},
 images:{type:[String],default:[]},price:{type:Number,required:true,min:0},categoryId:{type:String,ref:"Category",required:true,index:true},
 condition:{type:String,enum:CONDITIONS,default:"used"},location:{type:String,required:true,trim:true,maxlength:120},
 sellerId:{type:String,ref:"User",required:true,index:true,index:true},status:{type:String,enum:LISTING_STATUSES,default:"pending",index:true},
 isFeatured:{type:Boolean,default:false},views:{type:Number,default:0}
},{timestamps:true});
s.index({status:1,isFeatured:-1,createdAt:-1}); s.index({title:"text",description:"text",location:"text"});
export default mongoose.models.Listing||mongoose.model("Listing",s);
