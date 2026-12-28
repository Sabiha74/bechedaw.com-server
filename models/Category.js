import mongoose from "mongoose";
const s=new mongoose.Schema({name:{type:String,required:true,trim:true,unique:true},description:{type:String,default:""},image:{type:String,default:null},isActive:{type:Boolean,default:true}},{timestamps:true});
export default mongoose.models.Category||mongoose.model("Category",s);
