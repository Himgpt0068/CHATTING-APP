const express = require("express");
const User = require("../models/User");
const { authenticateToken } = require("../middleware/auth");

const router = express.Router();

router.get("/search", authenticateToken, async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q) return res.json([]);

    const users = await User.find({
      _id: { $ne: req.userId },
      $or: [
        { username: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } }
      ]
    })
      .select("_id username email avatar isOnline lastSeen")
      .limit(20)
      .lean();

    res.json(users);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "User search failed" });
  }
});

module.exports = router;
