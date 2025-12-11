import mongoose from "mongoose";

const FlashcardSchema = new mongoose.Schema({
  folderId: mongoose.Types.ObjectId,
  word: String,
  pronunciation: String,
  meaning: String,
  synonyms: String,
  examples: [String],

  // Spaced repetition
  ease: { type: Number, default: 2.5 },
  interval: { type: Number, default: 1 }, 
  repetitions: { type: Number, default: 0 },
  nextReview: { type: Date, default: Date.now },
});

export default mongoose.model("Flashcard", FlashcardSchema);
