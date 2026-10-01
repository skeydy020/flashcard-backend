import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import router from "./routes/flashcardRoutes.js";

dotenv.config();

const app = express();
// This endpoint is public and only proxies Gemini. Allow the Firebase Hosting
// frontend (and preflight requests) without relying on a fragile env value.
app.use(cors());
app.options("*", cors());
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({ message: "Flashcard AI service is running", status: "healthy" });
});

// Firestore handles folders, flashcards and reviews. This server only protects Gemini.
app.use(router);

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Flashcard AI service running on port ${PORT}`);
});

process.on("unhandledRejection", (error) => {
  console.error("Unhandled promise rejection:", error);
});
