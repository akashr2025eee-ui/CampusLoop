import { Router } from "express";
import { allowRoles, protect } from "../middleware/auth.js";
import { createUser, deleteUser, getReports, getStats } from "../controllers/admin.js";

const router = Router();
router.use(protect, allowRoles("admin"));
router.post("/users", createUser);
router.get("/stats", getStats);
router.get("/reports", getReports);
router.delete("/users/:id", deleteUser);
export default router;
