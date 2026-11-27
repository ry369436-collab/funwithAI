require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "10mb" }));

// Serve CSS and browser JS from /public
app.use(express.static(path.join(__dirname, "public")));

// Serve HTML from /views
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "views", "index.html"));
});

const roomStateSchema = new mongoose.Schema(
  {
    roomId: { type: String, default: "main-room", unique: true },
    members: [
      {
        id: Number,
        name: String,
        phone: String,
        count: { type: Number, default: 0 },
        away: { type: Boolean, default: false }
      }
    ],
    currentIndex: { type: Number, default: 0 },
    history: [
      {
        id: Number,
        name: String,
        timestamp: String,
        image: String
      }
    ]
  },
  { timestamps: true }
);

const RoomState = mongoose.model("RoomState", roomStateSchema);

const DEFAULT_ROOM_STATE = {
  roomId: "main-room",
  members: [
    { id: 0, name: "Roommate A", phone: "919000000001", count: 0, away: false },
    { id: 1, name: "Roommate B", phone: "919000000002", count: 0, away: false },
    { id: 2, name: "Roommate C", phone: "919000000003", count: 0, away: false },
    { id: 3, name: "Raju (Me)", phone: "919000000004", count: 0, away: false }
  ],
  currentIndex: 0,
  history: []
};

app.get("/api/state", async (req, res) => {
  try {
    let doc = await RoomState.findOne({ roomId: "main-room" });
    if (!doc) {
      doc = await RoomState.create(DEFAULT_ROOM_STATE);
    }
    res.json({
      members: doc.members,
      currentIndex: doc.currentIndex,
      history: doc.history
    });
  } catch (err) {
    console.error("Error fetching state:", err);
    res.status(500).json({ error: "Failed to load state from MongoDB" });
  }
});

app.put("/api/state", async (req, res) => {
  try {
    const { members, currentIndex, history } = req.body;
    const updated = await RoomState.findOneAndUpdate(
      { roomId: "main-room" },
      { members, currentIndex, history },
      { new: true, upsert: true }
    );
    res.json({
      members: updated.members,
      currentIndex: updated.currentIndex,
      history: updated.history
    });
  } catch (err) {
    console.error("Error saving state:", err);
    res.status(500).json({ error: "Failed to save state to MongoDB" });
  }
});

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log("Connected to MongoDB");
    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });

  module.exports = app; // Export the app for testing purposes