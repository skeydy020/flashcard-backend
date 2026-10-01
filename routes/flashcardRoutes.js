import express from "express";
import axios from "axios";
import Flashcard from "../models/Flashcard.js";
import Folder from "../models/Folder.js";

const router = express.Router();

// ========================
// PARSER
// ========================
function parseFlashcard(text) {
  console.log("Parsing text:", text); // Debug log

  const pronunciation = text.match(/Pronunciation\s*:\s*(.*?)(?=\n|Meaning|Synonyms|Examples|$)/is);
  const meaning = text.match(/Meaning\s*:\s*(.*?)(?=\n\n|Synonyms|Examples|$)/is);
  const synonyms = text.match(/Synonyms\s*:\s*(.*?)(?=\n\n|Examples|$)/is);
  const examplesBlock = text.match(/Examples\s*:\s*([\s\S]*)/i);

  let examplesList = [];

  if (examplesBlock?.[1]) {
    examplesList = examplesBlock[1]
      .split(/\n+/)
      .map(line => line.replace(/^\s*[-•\d+.)\]]\s*/, "").trim())
      .filter(line => line.length > 10)
      .slice(0, 3);
  }

  return {
    pronunciation: pronunciation?.[1]?.trim() || "N/A",
    meaning: meaning?.[1]?.trim() || "N/A",
    synonyms: synonyms?.[1]?.trim() || "N/A",
    examples: examplesList.length ? examplesList : ["No examples available"],
  };
}

// ========================
// GENERATE FLASHCARD
// ========================
router.post("/api/flashcard", async (req, res) => {
  try {
    const { word } = req.body;

    if (!word || !word.trim()) {
      return res.status(400).json({ error: "Word is required" });
    }

    console.log("Generating flashcard for:", word);

    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey || apiKey === "replace_with_a_new_google_gemini_api_key") {
      return res.status(500).json({
        error: "GEMINI_API_KEY is not configured on the server"
      });
    }

    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || "gemini-2.5-flash"
      }:generateContent`;

    const prompt = `Generate a flashcard for the word: "${word}".
Return in EXACT format (no extra text):

Pronunciation: <phonetic notation, with Sino-Vietnamese reading if it is Chinese>
Meaning: <clear definition>
Synonyms: <comma separated similar words, with pinyin if it is Chinese>
Examples:
1 <example sentence, with pinyin if it is Chinese>
2 <example sentence, with pinyin if it is Chinese>
3 <example sentence, with pinyin if it is Chinese>`;

    console.log("Calling Gemini API...");

    const response = await axios.post(
      apiUrl,
      {
        contents: [
          {
            parts: [
              {
                text: prompt
              }
            ]
          }
        ]
      },
      {
        headers: { "Content-Type": "application/json" },
        params: { key: apiKey }
      }
    );

    console.log("API Response received");

    const text = response.data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!text) {
      console.error("No text in response:", JSON.stringify(response.data, null, 2));
      return res.status(500).json({
        error: "Invalid response from AI API",
        details: "No text content returned"
      });
    }

    console.log("Raw response text:", text);

    const parsed = parseFlashcard(text);

    res.json({ word, ...parsed });

  } catch (err) {
    console.error("Flashcard generation error:");
    console.error("Error message:", err.message);
    console.error("Error response:", err.response?.data);

    res.status(err.response?.status || 500).json({
      error: "Failed to generate flashcard",
      details: err.response?.data?.error?.message || err.message
    });
  }
});

// ========================
// SAVE FLASHCARD
// ========================
router.post("/api/save", async (req, res) => {
  try {
    const { word, pronunciation, meaning, synonyms, examples, folderId } = req.body;

    if (!folderId) {
      return res.status(400).json({ error: "Folder ID is required" });
    }

    const card = await Flashcard.create({
      word,
      pronunciation,
      meaning,
      synonyms,
      examples,
      folderId
    });

    res.json(card);
  } catch (err) {
    console.error("Save error:", err);
    res.status(500).json({ error: err.message });
  }
});

// Get all cards
router.get("/api/cards", async (req, res) => {
  try {
    res.json(await Flashcard.find().sort({ createdAt: -1 }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update card
router.put("/api/cards/:id", async (req, res) => {
  try {
    const { word, pronunciation, meaning, synonyms, examples } = req.body;

    const card = await Flashcard.findByIdAndUpdate(
      req.params.id,
      { word, pronunciation, meaning, synonyms, examples },
      { new: true, runValidators: true }
    );

    if (!card) {
      return res.status(404).json({ error: "Card not found" });
    }

    res.json(card);
  } catch (err) {
    console.error("Update error:", err);
    res.status(500).json({ error: err.message });
  }
});

// Delete card
router.delete("/api/cards/:id", async (req, res) => {
  try {
    const card = await Flashcard.findByIdAndDelete(req.params.id);

    if (!card) {
      return res.status(404).json({ error: "Card not found" });
    }

    res.json({ message: "Deleted successfully" });
  } catch (err) {
    console.error("Delete error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ========================
// FOLDERS
// ========================
router.post("/folders", async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Folder name is required" });
    }
    res.json(await Folder.create({ name: name.trim() }));
  } catch (err) {
    console.error("Create folder error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/folders", async (req, res) => {
  try {
    res.json(await Folder.find().sort({ createdAt: 1 }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete folder
router.delete("/folders/:id", async (req, res) => {
  try {
    const folderId = req.params.id;

    // Delete all flashcards in this folder first
    await Flashcard.deleteMany({ folderId });

    // Delete the folder
    const folder = await Folder.findByIdAndDelete(folderId);

    if (!folder) {
      return res.status(404).json({ error: "Folder not found" });
    }

    res.json({
      message: "Folder and all its flashcards deleted successfully",
      deletedFolder: folder.name
    });
  } catch (err) {
    console.error("Delete folder error:", err);
    res.status(500).json({ error: err.message });
  }
});

// Cards by folder
router.get("/cards/:folderId", async (req, res) => {
  try {
    res.json(await Flashcard.find({ folderId: req.params.folderId }).sort({ createdAt: -1 }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========================
// REVIEW (Spaced Repetition)
// ========================
router.post("/review", async (req, res) => {
  try {
    const { id, rating } = req.body;

    const card = await Flashcard.findById(id);

    if (!card) {
      return res.status(404).json({ error: "Card not found" });
    }

    let ease = card.ease;
    let interval = card.interval;
    let reps = card.repetitions;

    // Simple spaced repetition algorithm
    if (rating === "again") {
      reps = 0;
      interval = 1;
    } else if (rating === "hard") {
      interval = Math.max(1, Math.round(interval * 1.2));
    } else if (rating === "good") {
      reps += 1;
      interval = Math.round(interval * ease);
    } else if (rating === "easy") {
      reps += 1;
      ease = Math.min(ease + 0.15, 3.5); // Cap at 3.5
      interval = Math.round(interval * ease * 1.3);
    }

    card.ease = ease;
    card.interval = interval;
    card.repetitions = reps;
    card.nextReview = new Date(Date.now() + interval * 24 * 60 * 60 * 1000);

    await card.save();
    res.json(card);
  } catch (err) {
    console.error("Review error:", err);
    res.status(500).json({ error: err.message });
  }
});

export default router;
