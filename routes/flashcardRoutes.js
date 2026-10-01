import express from "express";
import axios from "axios";

const router = express.Router();

function parseFlashcard(text) {
  const pronunciation = text.match(/Pronunciation\s*:\s*(.*?)(?=\n|Meaning|Synonyms|Examples|$)/is);
  const meaning = text.match(/Meaning\s*:\s*(.*?)(?=\n\n|Synonyms|Examples|$)/is);
  const synonyms = text.match(/Synonyms\s*:\s*(.*?)(?=\n\n|Examples|$)/is);
  const examplesBlock = text.match(/Examples\s*:\s*([\s\S]*)/i);
  const examples = examplesBlock?.[1]
    ? examplesBlock[1].split(/\n+/)
      .map((line) => line.replace(/^\s*[-\d+.)\]]\s*/, "").trim())
      .filter((line) => line.length > 10)
      .slice(0, 3)
    : [];

  return {
    pronunciation: pronunciation?.[1]?.trim() || "N/A",
    meaning: meaning?.[1]?.trim() || "N/A",
    synonyms: synonyms?.[1]?.trim() || "N/A",
    examples: examples.length ? examples : ["No examples available"],
  };
}

// Firestore handles all application data; this endpoint only keeps the Gemini key server-side.
router.post("/api/flashcard", async (req, res) => {
  try {
    const word = req.body.word?.trim();
    if (!word) return res.status(400).json({ error: "Word is required" });

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server" });
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const prompt = `Generate a flashcard for the word: "${word}".
Return in EXACT format (no extra text):

Pronunciation: <phonetic notation, with Sino-Vietnamese reading if it is Chinese>
Meaning: <clear definition>
Synonyms: <comma separated similar words, with pinyin if it is Chinese>
Examples:
1 <example sentence, with pinyin if it is Chinese>
2 <example sentence, with pinyin if it is Chinese>
3 <example sentence, with pinyin if it is Chinese>`;

    const response = await axios.post(
      apiUrl,
      { contents: [{ parts: [{ text: prompt }] }] },
      { headers: { "Content-Type": "application/json" }, params: { key: apiKey } }
    );

    const text = response.data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return res.status(500).json({ error: "Invalid response from AI API" });
    res.json({ word, ...parseFlashcard(text) });
  } catch (error) {
    console.error("Flashcard generation error:", error.message);
    res.status(error.response?.status || 500).json({
      error: "Failed to generate flashcard",
      details: error.response?.data?.error?.message || error.message,
    });
  }
});

export default router;
