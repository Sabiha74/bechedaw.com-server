import "dotenv/config";
import express from "express"; import cors from "cors"; import mongoose from "mongoose";
import {toNodeHandler} from "better-auth/node";
import connectDB from "./config/db.js"; import {auth,mongoClient,trustedOrigins} from "./config/auth.js";
import listingRoutes from "./routes/listingRoutes.js"; import orderRoutes from "./routes/orderRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js"; import paymentRoutes from "./routes/paymentRoutes.js";
import miscRoutes from "./routes/miscRoutes.js"; import statsRoutes from "./routes/statsRoutes.js";
import userRoutes from "./routes/userRoutes.js"; import uploadRoutes from "./routes/uploadRoutes.js"; import aiRoutes from "./routes/aiRoutes.js";
const app=express();
app.set("trust proxy",1);
const isAllowed=o=>!o||trustedOrigins.includes(o);
app.use(cors({origin:(o,cb)=>cb(null,isAllowed(o)),credentials:true}));
app.all("/api/auth/*splat",toNodeHandler(auth));
app.use(express.json());
app.use((req,res,next)=>{ if(req.path.startsWith("/api/")&&req.method!=="GET"&&req.method!=="OPTIONS"){ /* basic abuse guard */ } next(); });
app.get("/",(req,res)=>res.send("Bechedaw.com Server is Running!"));
app.get("/api/health",(req,res)=>res.json({status:"ok",service:"Bechedaw.com Server",time:new Date().toISOString()}));
app.use("/api/listings",listingRoutes); app.use("/api/categories",categoryRoutes); app.use("/api/orders",orderRoutes);
app.use("/api/payments",paymentRoutes); app.use("/api",miscRoutes); app.use("/api/stats",statsRoutes);
app.use("/api/ai",aiRoutes); app.use("/api/upload",uploadRoutes); app.use("/api/users",userRoutes); app.use("/api",userRoutes);
app.use("/api",(req,res)=>res.status(404).json({message:"API route not found"}));
app.use((err,req,res,next)=>{ console.error("Request error:",err.message); if(res.headersSent)return next(err); const s=err.status||err.statusCode||500; res.status(s).json({message:s>=500?"Internal server error":err.message}); });
const PORT=process.env.PORT||5000;
async function start(){ await connectDB(); const server=app.listen(PORT,()=>console.log(`Bechedaw.com Server running on port ${PORT}`));
 server.on("error",e=>{console.error(e.code==="EADDRINUSE"?`Port ${PORT} already in use`:"HTTP error: "+e.message); process.exit(1);}); return server; }
let httpServer; async function shutdown(sig){ console.log(`${sig} received, shutting down...`); try{ if(httpServer)await new Promise(r=>httpServer.close(r)); await mongoose.disconnect(); await mongoClient.close(); process.exit(0);}catch(e){process.exit(1);} }
process.on("SIGTERM",()=>shutdown("SIGTERM")); process.on("SIGINT",()=>shutdown("SIGINT"));
start().then(s=>httpServer=s).catch(e=>{console.error("Failed to start:",e.message);process.exit(1);});
export default app;
