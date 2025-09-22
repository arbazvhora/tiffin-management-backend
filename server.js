import express from "express";
import cors from "cors";
//import { initializeWhatsApp } from "./services/whatsappService.js";
import customerRoutes from "./routes/customerRoutes.js";
import menuRoutes from "./routes/menuRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import reminderRoutes from "./routes/reminderRoutes.js";
import deliveryRoutes from "./routes/deliveryRoutes.js";

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

//// Initialize WhatsApp client
//initializeWhatsApp();

// Routes
app.use("/api", customerRoutes);
app.use("/api", menuRoutes);
app.use("/api", orderRoutes);
app.use("/api", reportRoutes);
app.use("/api", reminderRoutes);
app.use("/api", deliveryRoutes);

// Legacy routes (keeping for backward compatibility)
app.use("/", customerRoutes);
app.use("/", orderRoutes);

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
