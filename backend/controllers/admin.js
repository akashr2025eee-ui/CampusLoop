import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import User from "../models/User.js";
import { models } from "../models/Content.js";

export async function createUser(req, res, next) {
  try {
    const { name, email, college, role = "student", department, yearOfStudy, registerNumber, phone } = req.body;
    if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !email || typeof college !== "string" || !college.trim() || !["student", "faculty"].includes(role)) {
      return res.status(400).json({ message: "Name, email, college, and a valid student or faculty role are required" });
    }
    const temporaryPassword = randomBytes(12).toString("base64url");
    const user = await User.create({
      name, email: email.toLowerCase(), college, role, department, yearOfStudy, registerNumber, phone,
      password: await bcrypt.hash(temporaryPassword, 12)
    });
    const safeUser = user.toObject();
    delete safeUser.password;
    res.status(201).json({ user: safeUser, temporaryPassword });
  } catch (error) { next(error); }
}

export async function getStats(req, res, next) {
  try {
    const [students, faculty, posts, events, clubs, announcements] = await Promise.all([
      User.countDocuments({ role: "student", isActive: true }), User.countDocuments({ role: "faculty", isActive: true }),
      models.Post.countDocuments(), models.Event.countDocuments(), models.Club.countDocuments(), models.Announcement.countDocuments()
    ]);
    res.json({ students, faculty, posts, events, clubs, announcements });
  } catch (error) { next(error); }
}

export async function getReports(req, res, next) {
  try {
    const items = await models.Report.find().populate("reporter", "name email").sort({ createdAt: -1 }).limit(100);
    res.json({ items });
  } catch (error) { next(error); }
}

export async function deleteUser(req, res, next) {
  try {
    if (req.params.id === req.user.id) return res.status(400).json({ message: "You cannot delete your own administrator account" });
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.role === "admin") return res.status(400).json({ message: "Administrator accounts cannot be deleted here" });
    await User.findByIdAndDelete(user.id);
    res.json({ message: "Campus account deleted" });
  } catch (error) { next(error); }
}
