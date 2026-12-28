import mongoose from "mongoose";
const s=new mongoose.Schema({
 userId:{type:String,ref:"User",required:true,index:true},businessName:{type:String,required:true,trim:true},
 businessDescription:{type:String,default:""},nidOrDocument:{type:String,default:""},
 status:{type:String,enum:["pending","approved","rejected"],default:"pending",index:true},
 reviewedBy:{type:String,default:null},reviewedAt:{type:Date,default:null}
},{timestamps:true});
export default mongoose.models.SellerApplication||mongoose.model("SellerApplication",s);
