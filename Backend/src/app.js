import express from "express";
import cors from "cors";
import appointmentsRoutes from "./routes/appointments.routes.js";
import { requireAuth } from "./middleware/auth.js";
import meRoutes from "./routes/me.routes.js";
import kycRoutes from "./routes/kyc.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import consultsRoutes from "./routes/consults.routes.js";
import { requireApproved } from "./middleware/approved.js";
import availabilityRoutes from "./routes/availability.routes.js";
import patientRoutes from "./routes/patient.routes.js";


const app = express();
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

app.use("/me", requireAuth, meRoutes);

app.use("/kyc", requireAuth, kycRoutes);
app.use("/profile", requireAuth, profileRoutes);

app.use("/appointments", requireAuth, requireApproved, appointmentsRoutes);
app.use("/dashboard", requireAuth, requireApproved, dashboardRoutes);
app.use("/consults", requireAuth, requireApproved, consultsRoutes);
app.use("/availability", requireAuth, requireApproved, availabilityRoutes);
app.use("/patient", requireAuth, patientRoutes);
export default app;