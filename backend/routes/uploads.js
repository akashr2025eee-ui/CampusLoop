import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { protect } from "../middleware/auth.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const allowed = /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/;
    if (!allowed.test(file.mimetype)) {
      const error = new Error("Only JPG, PNG, WEBP, GIF, or PDF files are allowed");
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  }
});

router.post("/", protect, upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: "Choose a file to upload" });
    const configured = process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET;
    let url;
    if (configured) {
      cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET
      });
      const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({ resource_type: "auto", folder: "campusloop" }, (error, value) => error ? reject(error) : resolve(value));
        stream.end(req.file.buffer);
      });
      url = result.secure_url;
    } else {
      const directory = path.resolve("uploads");
      await fs.promises.mkdir(directory, { recursive: true });
      const filename = `${randomUUID()}${path.extname(req.file.originalname).toLowerCase()}`;
      await fs.promises.writeFile(path.join(directory, filename), req.file.buffer);
      const origin = process.env.API_PUBLIC_URL || `${req.protocol}://${req.get("host")}`;
      url = `${origin}/uploads/${filename}`;
    }
    res.status(201).json({ url });
  } catch (error) { next(error); }
});
export default router;
