require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

const User = require("./models/User");
const Conversation = require("./models/Conversation");
const Message = require("./models/Message");

const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const conversationRoutes = require("./routes/conversations");

const app = express();
const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL,
    methods: ["GET", "POST"],
    credentials: true
  }
});

app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());

app.get("/", (req, res) => {
  res.json({ status: "ok", service: "Pulse Chat API" });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/conversations", conversationRoutes);

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Authentication required"));

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId);
    if (!user) return next(new Error("User not found"));

    socket.user = {
      id: user._id.toString(),
      username: user.username
    };

    next();
  } catch {
    next(new Error("Invalid authentication token"));
  }
});

io.on("connection", async (socket) => {
  const userId = socket.user.id;

  console.log(`Socket connected: ${socket.user.username}`);

  socket.join(`user:${userId}`);

  await User.findByIdAndUpdate(userId, { isOnline: true });
  io.emit("user:online", { userId });

  socket.on("conversation:join", async (conversationId, callback) => {
    try {
      const conversation = await Conversation.findOne({
        _id: conversationId,
        participants: userId
      });

      if (!conversation) throw new Error("Conversation not found");

      socket.join(`conversation:${conversationId}`);
      callback?.({ ok: true });
    } catch (error) {
      callback?.({ ok: false, message: error.message });
    }
  });

  socket.on("conversation:leave", (conversationId) => {
    socket.leave(`conversation:${conversationId}`);
  });

  socket.on("message:send", async ({ conversationId, text }, callback) => {
    try {
      if (!text || !text.trim()) throw new Error("Message cannot be empty");

      const conversation = await Conversation.findOne({
        _id: conversationId,
        participants: userId
      });

      if (!conversation) throw new Error("You are not a participant");

      const message = await Message.create({
        conversation: conversationId,
        sender: userId,
        text: text.trim()
      });

      conversation.lastMessage = message._id;
      conversation.lastMessageAt = message.createdAt;
      await conversation.save();

      await message.populate("sender", "_id username avatar");

      io.to(`conversation:${conversationId}`).emit("message:new", message);
      callback?.({ ok: true, message });
    } catch (error) {
      callback?.({ ok: false, message: error.message });
    }
  });

  socket.on("typing:start", async (conversationId) => {
    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: userId
    });
    if (!conversation) return;

    socket.to(`conversation:${conversationId}`).emit("typing:start", {
      userId,
      username: socket.user.username
    });
  });

  socket.on("typing:stop", async (conversationId) => {
    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: userId
    });
    if (!conversation) return;

    socket.to(`conversation:${conversationId}`).emit("typing:stop", { userId });
  });

  socket.on("disconnect", async () => {
    console.log(`Socket disconnected: ${socket.user.username}`);

    const remainingSockets = await io.in(`user:${userId}`).fetchSockets();

    if (remainingSockets.length === 0) {
      const lastSeen = new Date();

      await User.findByIdAndUpdate(userId, {
        isOnline: false,
        lastSeen
      });

      io.emit("user:offline", { userId, lastSeen });
    }
  });
});

async function startServer() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB");

    const port = process.env.PORT || 3001;
    httpServer.listen(port, () => {
      console.log(`Server running on http://localhost:${port}`);
    });
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    process.exit(1);
  }
}

startServer();
