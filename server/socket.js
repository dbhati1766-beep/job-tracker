import { Server } from "socket.io";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import User from "./models/User.js";
import { createCorsOptions } from "./config/cors.js";

let io = null;

const getUserRoom = (userId) => `user:${String(userId)}`;

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: createCorsOptions(),
  });

  // Authenticate every incoming socket connection using the existing JWT
  io.use(async (socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const header = socket.handshake.headers?.authorization;
      const headerToken =
        typeof header === "string" && header.startsWith("Bearer ")
          ? header.split(" ")[1]
          : null;

      const token =
        typeof authToken === "string" && authToken.trim()
          ? authToken.trim()
          : headerToken;

      if (!token) {
        return next(new Error("Authentication required."));
      }

      if (!process.env.JWT_SECRET) {
        return next(new Error("Server configuration error."));
      }

      let decoded;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET, {
          algorithms: ["HS256"],
        });
      } catch {
        return next(new Error("Invalid or expired token."));
      }

      if (
        typeof decoded?.userId !== "string" ||
        !mongoose.isValidObjectId(decoded.userId)
      ) {
        return next(new Error("Invalid or expired token."));
      }

      const user = await User.findById(decoded.userId).select("_id");
      if (!user) {
        return next(new Error("User no longer exists."));
      }

      // Store verified user ID on the socket (never trust client-supplied IDs)
      socket.data.userId = user._id.toString();
      return next();
    } catch (error) {
      console.error("Socket auth error:", error.message);
      return next(new Error("Server error during authentication."));
    }
  });

  io.on("connection", (socket) => {
    // Join only this authenticated user's private room
    socket.join(getUserRoom(socket.data.userId));
  });

  return io;
};

// Emit job updates ONLY to sockets belonging to the same user
export const emitToUser = (userId, eventName, payload) => {
  if (!io || !userId) return;
  io.to(getUserRoom(userId)).emit(eventName, payload);
};
