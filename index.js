import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import dns from 'node:dns';

dotenv.config();

const app = express();
dns.setServers(['8.8.8.8', '8.8.4.4']); // Epic fix cho lỗi querySrv trên Node.js

// CORS configuration for production
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true
}));

app.use(express.json());

// Health check endpoint
app.get("/", (req, res) => {
  res.json({ message: "Flashcard API is running!", status: "healthy" });
});

// Test route to create a folder
app.get("/test", async (req, res) => {
  try {
    const Folder = mongoose.model("Folder");
    const existing = await Folder.findOne({ name: "General" });

    if (existing) {
      return res.json({ message: "Folder already exists", folder: existing });
    }

    const folder = await Folder.create({ name: "General" });
    res.json({ message: "✅ Test folder created", folder });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Connect to MongoDB FIRST, then import routes
mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    console.log("✅ MongoDB connected");

    // Import models to ensure they're registered
    await import("./models/Flashcard.js");
    await import("./models/Folder.js");
    console.log("✅ Models loaded");

    // Now import and use routes
    const { default: router } = await import("./routes/flashcardRoutes.js");
    app.use(router);
    console.log("✅ Routes loaded");

  })
  .catch(err => {
    console.error("❌ MongoDB connection error:", err);
    process.exit(1);
  });

// Start server
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Promise Rejection:', err);
});