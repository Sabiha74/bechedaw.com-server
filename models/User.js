import mongoose from "mongoose";
// Better Auth owns `user` collection; this mirrors it for business APIs.
const s=new mongoose.Schema({
 name:{type:String},email:{type:String},image:{type:String,default:null},
 phone:{type:String,default:null},address:{type:String,default:null},
 role:{type:String,enum:["user","seller","admin","customer","vendor"],default:"user"},
 sellerStatus:{type:String,enum:["none","pending","approved","rejected"],default:"none"},
 businessName:{type:String,default:null},businessDescription:{type:String,default:null},
 isBanned:{type:Boolean,default:false},isBlocked:{type:Boolean,default:false},
 wishlist:{type:[String],default:[]},
 // legacy fields retained so old documents don't break
 subscriptionPlan:{type:String,default:"free"},subscriptionExpiresAt:{type:Date,default:null},
},{collection:"user",timestamps:true});
s.index({email:1}); s.index({role:1,sellerStatus:1});
export default mongoose.models.User||mongoose.model("User",s);
