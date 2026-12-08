import { Router } from "express";
import { models } from "../models/Content.js";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";

const router = Router();
router.use(protect);

router.get("/users", async (req, res, next) => {
  try {
    const search = req.query.search || "";
    const users = await User.find({ _id: { $ne: req.user.id }, isActive: true, ...(search ? { name: { $regex: search, $options: "i" } } : {}) })
      .select("name avatar department role isOnline lastSeen").limit(30);
    res.json({ items: users });
  } catch (error) { next(error); }
});
router.get("/conversations", async (req, res, next) => {
  try {
    const conversations = await models.Conversation.find({ participants: req.user.id }).populate("participants", "name avatar isOnline lastSeen").populate("lastMessage").sort({ updatedAt: -1 });
    const items = await Promise.all(conversations.map(async (conversation) => ({
      ...conversation.toObject(),
      unreadCount: await models.Message.countDocuments({ conversation: conversation.id, sender: { $ne: req.user.id }, readAt: null })
    })));
    res.json({ items });
  } catch (error) { next(error); }
});
router.post("/conversations", async (req, res, next) => {
  try {
    const recipient = await User.findById(req.body.userId);
    if (!recipient || !recipient.isActive || recipient.id === req.user.id) return res.status(400).json({ message: "Choose a valid user to message" });
    let conversation = await models.Conversation.findOne({ participants: { $all: [req.user.id, recipient.id], $size: 2 } });
    if (!conversation) conversation = await models.Conversation.create({ participants: [req.user.id, recipient.id] });
    await conversation.populate("participants", "name avatar isOnline lastSeen");
    res.status(200).json({ item: conversation });
  } catch (error) { next(error); }
});
router.get("/conversations/:id/messages", async (req, res, next) => {
  try {
    const conversation = await models.Conversation.findOne({ _id: req.params.id, participants: req.user.id });
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });
    const items = await models.Message.find({ conversation: conversation.id }).populate("sender", "name avatar").sort({ createdAt: 1 }).limit(300);
    await models.Message.updateMany({ conversation: conversation.id, sender: { $ne: req.user.id }, readAt: null }, { readAt: new Date() });
    res.json({ items });
  } catch (error) { next(error); }
});
router.post("/conversations/:id/messages", async (req, res, next) => {
  try {
    const conversation = await models.Conversation.findOne({ _id: req.params.id, participants: req.user.id });
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });
    if (!req.body.text?.trim()) return res.status(400).json({ message: "Message cannot be empty" });
    const message = await models.Message.create({ conversation: conversation.id, sender: req.user.id, text: req.body.text.trim() });
    conversation.lastMessage = message.id;
    await conversation.save();
    await message.populate("sender", "name avatar");
    const io = req.app.get("io");
    const recipients = conversation.participants.filter((id) => String(id) !== req.user.id);
    recipients.forEach((id) => io.to(`user:${id}`).emit("message:new", { conversationId: conversation.id, message }));
    await Promise.all(recipients.map(async (id) => {
      const notification = await models.Notification.create({ recipient: id, actor: req.user.id, type: "message", message: `New message from ${req.user.name}`, link: "/chat" });
      io.to(`user:${id}`).emit("notification:new", notification);
    }));
    res.status(201).json({ item: message });
  } catch (error) { next(error); }
});

export default router;
