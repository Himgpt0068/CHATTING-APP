const express = require("express");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");
const { authenticateToken } = require("../middleware/auth");

const router = express.Router();

router.get("/", authenticateToken, async (req, res) => {
  try {
    const conversations = await Conversation.find({ participants: req.userId })
      .populate("participants", "_id username email avatar isOnline lastSeen")
      .populate("lastMessage", "text sender createdAt")
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .lean();

    res.json(conversations);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not load conversations" });
  }
});

router.post("/private", authenticateToken, async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) return res.status(400).json({ message: "userId is required" });
    if (String(userId) === String(req.userId)) {
      return res.status(400).json({ message: "You cannot chat with yourself" });
    }

    const other = await User.findById(userId);
    if (!other) return res.status(404).json({ message: "User not found" });

    let conversation = await Conversation.findOne({
      type: "private",
      participants: { $all: [req.userId, userId] }
    });

    if (!conversation) {
      conversation = await Conversation.create({
        type: "private",
        participants: [req.userId, userId]
      });
    }

    await conversation.populate("participants", "_id username email avatar isOnline lastSeen");
    res.json(conversation);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not create conversation" });
  }
});

router.get("/:conversationId/messages", authenticateToken, async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.conversationId,
      participants: req.userId
    });

    if (!conversation) return res.status(403).json({ message: "You are not a participant" });

    const messages = await Message.find({ conversation: conversation._id })
      .populate("sender", "_id username avatar")
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();

    res.json(messages);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not load messages" });
  }
});

module.exports = router;
