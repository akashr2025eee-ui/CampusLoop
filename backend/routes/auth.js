import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";
import { sendPasswordReset } from "../services/mailer.js";
import { createAuthToken } from "../utils/tokens.js";

const router = Router();
const publicUser = (user) => {
  const data = user.toObject();
  delete data.password;
  delete data.resetPasswordToken;
  delete data.resetPasswordExpires;
  return data;
};

router.post("/register", async (req, res, next) => {
  try {
    const { name, email, password, college, role = "student" } = req.body;
    if (typeof name !== "string" || !name.trim() || typeof email !== "string" || typeof password !== "string" || typeof college !== "string" || !college.trim()) return res.status(400).json({ message: "Name, email, password, and college are required" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Enter a valid email address" });
    if (password.length < 8 || password.length > 128) return res.status(400).json({ message: "Password must be between 8 and 128 characters" });
    if (!["student", "faculty", "admin"].includes(role)) return res.status(400).json({ message: "Invalid role" });
    if (role === "faculty") return res.status(403).json({ message: "Faculty accounts must be created by an administrator" });
    if (role === "admin" && (process.env.ALLOW_ADMIN_REGISTRATION !== "true" || await User.exists({ role: "admin" }))) return res.status(403).json({ message: "Admin self-registration is disabled" });
    const domains = (process.env.APPROVED_EMAIL_DOMAINS || "").split(",").map((domain) => domain.trim().toLowerCase()).filter(Boolean);
    const emailDomain = email.toLowerCase().split("@")[1];
    if (domains.length && !domains.includes(emailDomain)) return res.status(400).json({ message: "Please use an approved college email address" });
    const user = await User.create({ ...req.body, email: email.toLowerCase(), password: await bcrypt.hash(password, 12), role });
    const token = createAuthToken(user.id);
    res.status(201).json({ token, user: publicUser(user) });
  } catch (error) { next(error); }
});

router.post("/login", async (req, res, next) => {
  try {
    if (typeof req.body.email !== "string" || typeof req.body.password !== "string" || req.body.password.length > 128) return res.status(401).json({ message: "Email or password is incorrect" });
    const user = await User.findOne({ email: req.body.email?.toLowerCase() }).select("+password");
    if (!user || !user.isActive || !(await bcrypt.compare(req.body.password || "", user.password))) return res.status(401).json({ message: "Email or password is incorrect" });
    const token = createAuthToken(user.id);
    res.json({ token, user: publicUser(user) });
  } catch (error) { next(error); }
});

router.get("/me", protect, (req, res) => res.json({ user: req.user }));
router.post("/forgot-password", async (req, res, next) => {
  try {
    if (process.env.NODE_ENV === "production" && (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS)) {
      return res.status(503).json({ message: "Password reset email is not configured" });
    }
    if (typeof req.body.email !== "string") return res.status(400).json({ message: "Enter your email address" });
    const user = await User.findOne({ email: req.body.email?.toLowerCase() });
    const response = { message: "If an account exists, password reset instructions will be sent." };
    if (user) {
      const resetToken = crypto.randomBytes(32).toString("hex");
      user.resetPasswordToken = crypto.createHash("sha256").update(resetToken).digest("hex");
      user.resetPasswordExpires = Date.now() + 30 * 60 * 1000;
      await user.save();
      const sent = await sendPasswordReset(user.email, resetToken);
      if (!sent && process.env.NODE_ENV !== "production") response.resetToken = resetToken;
    }
    res.json(response);
  } catch (error) { next(error); }
});
router.post("/reset-password", async (req, res, next) => {
  try {
    if (typeof req.body.token !== "string") return res.status(400).json({ message: "Reset token is invalid or expired" });
    const hash = crypto.createHash("sha256").update(req.body.token || "").digest("hex");
    const user = await User.findOne({ resetPasswordToken: hash, resetPasswordExpires: { $gt: Date.now() } }).select("+resetPasswordToken +resetPasswordExpires");
    if (!user) return res.status(400).json({ message: "Reset token is invalid or expired" });
    if (typeof req.body.password !== "string" || req.body.password.length < 8 || req.body.password.length > 128) return res.status(400).json({ message: "Password must be between 8 and 128 characters" });
    user.password = await bcrypt.hash(req.body.password, 12);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();
    res.json({ message: "Password updated. You can now sign in." });
  } catch (error) { next(error); }
});
router.patch("/profile", protect, async (req, res, next) => {
  try {
    const allowed = ["name", "college", "department", "yearOfStudy", "registerNumber", "phone", "avatar", "bio"];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true, runValidators: true }).select("-password");
    res.json({ user });
  } catch (error) { next(error); }
});
router.post("/logout", protect, (req, res) => res.json({ message: "Logged out" }));

export default router;
