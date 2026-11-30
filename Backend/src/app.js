import express from "express";
import cors from "cors";
import appointmentsRoutes from "./routes/appointments.routes.js";
import { requireAuth } from "./middleware/auth.js";
import meRoutes from "./routes/me.routes.js";
import kycRoutes from "./routes/kyc.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import consultsRoutes from "./routes/consults.routes.js";

const app = express();
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

app.use("/appointments", requireAuth,appointmentsRoutes);
app.use("/me", requireAuth, meRoutes);
app.use("/dashboard", requireAuth, dashboardRoutes);
app.use("/kyc", requireAuth, kycRoutes);
app.use("/profile", requireAuth, profileRoutes);
app.use("/consults", requireAuth, consultsRoutes);
export default app;