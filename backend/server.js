import "dotenv/config";
import http from "node:http";
import path from "node:path";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { Server } from "socket.io";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import resourceRoutes from "./routes/resources.js";
import messageRoutes from "./routes/messages.js";
import uploadRoutes from "./routes/uploads.js";
import adminRoutes from "./routes/admin.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { attachSocketHandlers } from "./sockets/index.js";
import { startEventReminders } from "./services/eventReminders.js";

if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required");
await connectDB();

const app = express();
const server = http.createServer(app);
const allowedOrigins = new Set([process.env.CLIENT_URL || "http://localhost:5173"]);
if (process.env.NODE_ENV !== "production") {
  allowedOrigins.add("http://localhost:5173");
  allowedOrigins.add("http://127.0.0.1:5173");
}
const corsOrigins = [...allowedOrigins];
const io = new Server(server, { cors: { origin: corsOrigins, methods: ["GET", "POST"] } });
app.set("io", io);
app.use(cors({ origin: corsOrigins }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use("/uploads", express.static(path.resolve("uploads")));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 500, standardHeaders: true, legacyHeaders: false }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));
app.get("/api/health", (req, res) => res.json({ status: "ok", service: "CampusLoop API" }));
app.use("/api/auth", authRoutes);
app.use("/api", resourceRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/admin", adminRoutes);
app.use(notFound, errorHandler);
attachSocketHandlers(io);
startEventReminders(io);

const port = Number(process.env.PORT) || 5000;
server.listen(port, () => console.log(`CampusLoop API listening on port ${port}`));
