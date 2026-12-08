import jwt from "jsonwebtoken";
import User from "../models/User.js";

export function attachSocketHandlers(io) {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Authentication required"));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.sub).select("_id isActive");
      if (!user?.isActive) return next(new Error("Account unavailable"));
      socket.data.userId = user.id;
      next();
    } catch { next(new Error("Invalid session")); }
  });
  io.on("connection", (socket) => {
    const userId = socket.data.userId;
    socket.join(`user:${userId}`);
    User.findByIdAndUpdate(userId, { isOnline: true }).catch((error) => console.error("Could not update online status", error));
    socket.on("disconnect", async () => {
      const room = io.sockets.adapter.rooms.get(`user:${userId}`);
      if (!room || room.size === 0) {
        await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: new Date() }).catch((error) =>
          console.error("Could not update last seen", error)
        );
      }
    });
  });
}
