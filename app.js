require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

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

const RoomState = mongoose.models.RoomState || mongoose.model("RoomState", roomStateSchema);

const DEFAULT_ROOM_STATE = {
  roomId: "main-room",
  members: [
    { id: 0, name: "Dwanshu", phone: "919119760907", count: 0, away: false },
    { id: 1, name: "Vivek", phone: "917990459042", count: 0, away: false },
    { id: 2, name: "Shubham", phone: "916393073119", count: 0, away: false },
    { id: 3, name: "Raju ", phone: "916393413265", count: 0, away: false }
  ],
  currentIndex: 0,
  history: []
};

let cachedConnection = global._mongooseConn;
if (!cachedConnection) {
  cachedConnection = global._mongooseConn = { conn: null, promise: null };
}

async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not set");
  }
  if (!cachedConnection.promise) {
    cachedConnection.promise = mongoose
      .connect(process.env.MONGODB_URI, {
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 5000
      })
      .catch((err) => {
        cachedConnection.promise = null;
        throw err;
      });
  }
  cachedConnection.conn = await cachedConnection.promise;
  return cachedConnection.conn;
}

app.get("/api/state", async (req, res) => {
  try {
    await connectDB();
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
    await connectDB();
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

if (!process.env.VERCEL) {
  connectDB()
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
}

module.exports = app;