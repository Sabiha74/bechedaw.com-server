import mongoose from "mongoose";
const s=new mongoose.Schema({
 userId:{type:String,ref:"User",required:true,index:true},title:{type:String,required:true},
 message:{type:String,default:""},type:{type:String,default:"info"},isRead:{type:Boolean,default:false},link:{type:String,default:""}
},{timestamps:true});
s.index({userId:1,isRead:1,createdAt:-1});
export default mongoose.models.Notification||mongoose.model("Notification",s);
