import { Router } from "express";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import User from "../models/User.js";
import EmailVerification from "../models/EmailVerification.js";
import { protect } from "../middleware/auth.js";
import { sendEmailVerificationCode, sendPasswordReset } from "../services/mailer.js";
import { createAuthToken } from "../utils/tokens.js";

const router = Router();
const publicUser = (user) => {
  const data = user.toObject();
  delete data.password;
  delete data.resetPasswordToken;
  delete data.resetPasswordExpires;
  return data;
};
const verificationCodeHash = (email, code) => crypto.createHmac("sha256", process.env.JWT_SECRET).update(`${email}:${code}`).digest("hex");

router.post("/send-verification-code", rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false }), async (req, res, next) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Enter a valid email address" });
    if (await User.exists({ email })) return res.status(409).json({ message: "An account with this email already exists" });

    const now = new Date();
    const existing = await EmailVerification.findOne({ email });
    if (existing && now - existing.lastSentAt < 60 * 1000) {
      return res.status(429).json({ message: "Please wait a minute before requesting another code" });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = verificationCodeHash(email, code);
    await EmailVerification.findOneAndUpdate(
      { email },
      { email, codeHash, expiresAt: new Date(now.getTime() + 10 * 60 * 1000), attempts: 0, lastSentAt: now },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    try {
      await sendEmailVerificationCode(email, code);
    } catch (error) {
      await EmailVerification.deleteOne({ email, codeHash });
      return next(error);
    }
    res.json({ message: "A verification code has been sent to your email. It expires in 10 minutes." });
  } catch (error) { next(error); }
});

router.post("/register", async (req, res, next) => {
  try {
    const { name, email, password, college, role = "student", verificationCode } = req.body || {};
    if (typeof name !== "string" || !name.trim() || typeof email !== "string" || typeof password !== "string" || typeof college !== "string" || !college.trim()) return res.status(400).json({ message: "Name, email, password, and college are required" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Enter a valid email address" });
    if (password.length < 8 || password.length > 128) return res.status(400).json({ message: "Password must be between 8 and 128 characters" });
    if (!["student", "faculty", "admin"].includes(role)) return res.status(400).json({ message: "Invalid role" });
    if (role === "faculty") return res.status(403).json({ message: "Faculty accounts must be created by an administrator" });
    if (role === "admin" && (process.env.ALLOW_ADMIN_REGISTRATION !== "true" || await User.exists({ role: "admin" }))) return res.status(403).json({ message: "Admin self-registration is disabled" });
    const domains = (process.env.APPROVED_EMAIL_DOMAINS || "").split(",").map((domain) => domain.trim().toLowerCase()).filter(Boolean);
    const emailDomain = email.toLowerCase().split("@")[1];
    if (domains.length && !domains.includes(emailDomain)) return res.status(400).json({ message: "Please use an approved college email address" });
    const normalizedEmail = email.trim().toLowerCase();
    const verification = await EmailVerification.findOne({ email: normalizedEmail });
    const codeIsValid = typeof verificationCode === "string" && /^\d{6}$/.test(verificationCode) && verification &&
      verification.expiresAt > new Date() && verification.attempts < 5 &&
      crypto.timingSafeEqual(Buffer.from(verificationCodeHash(normalizedEmail, verificationCode)), Buffer.from(verification.codeHash));
    if (!codeIsValid) {
      if (verification && verification.expiresAt > new Date() && verification.attempts < 5) {
        await EmailVerification.updateOne({ _id: verification.id, codeHash: verification.codeHash, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } });
      }
      return res.status(400).json({ message: "Verification code is invalid or expired. Request a new code and try again." });
    }
    const consumedVerification = await EmailVerification.findOneAndDelete({
      _id: verification.id,
      codeHash: verification.codeHash,
      expiresAt: { $gt: new Date() },
      attempts: { $lt: 5 }
    });
    if (!consumedVerification) return res.status(400).json({ message: "Verification code is invalid or expired. Request a new code and try again." });

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: await bcrypt.hash(password, 12),
      college: college.trim(),
      role,
      department: req.body.department,
      yearOfStudy: req.body.yearOfStudy,
      registerNumber: req.body.registerNumber,
      phone: req.body.phone
    });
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
