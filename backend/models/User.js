import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  password: { type: String, required: true, minlength: 8, select: false },
  role: { type: String, enum: ["student", "faculty", "admin"], default: "student" },
  college: { type: String, required: true, trim: true },
  department: { type: String, trim: true, default: "" },
  yearOfStudy: { type: String, default: "" },
  registerNumber: { type: String, trim: true, default: "" },
  phone: { type: String, trim: true, default: "" },
  avatar: { type: String, default: "" },
  bio: { type: String, maxlength: 500, default: "" },
  isActive: { type: Boolean, default: true },
  isOnline: { type: Boolean, default: false },
  lastSeen: { type: Date },
  resetPasswordToken: { type: String, select: false },
  resetPasswordExpires: { type: Date, select: false }
}, { timestamps: true });

userSchema.index({ department: 1, role: 1 });
export default mongoose.model("User", userSchema);
