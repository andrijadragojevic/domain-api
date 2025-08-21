import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
import morgan from "morgan";

dotenv.config();

const app = express();
app.use(express.json());
app.use(morgan("dev"));

// --- Mongo connection ---
const { MONGODB_URI, PORT = 3000 } = process.env;

mongoose
  .connect(MONGODB_URI, {
    autoIndex: true
  })
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  });

// --- Mongoose model ---
const domainSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, index: true },
  },
  { timestamps: true }
);

const Domain = mongoose.model("Domain", domainSchema);

// --- Helpers ---
/**
 * Normalize and lightly validate a domain string.
 * - strips protocol, path, port, and trailing slash
 * - checks a conservative domain regex (ASCII)
 */
function normalizeDomain(raw) {
  if (!raw) return null;

  // Strip protocol if someone sends http://example.com or similar
  let d = raw.replace(/^[a-z]+:\/\//i, "");
  // Strip path/query/fragment if present: example.com/foo?bar#baz
  d = d.split("/")[0].split("?")[0].split("#")[0];
  // Strip port: example.com:8080
  d = d.split(":")[0].trim();

  // Basic ASCII domain regex (doesn't cover IDNs)
  const domainRegex =
    /^(?!-)(?:[a-zA-Z0-9-]{1,63}(?<!-)\.)+[A-Za-z]{2,63}$/;

  if (!domainRegex.test(d)) return null;
  return d.toLowerCase();
}

// --- Routes ---

// Save a domain via GET /domain/:domain
app.get("/domain/:domain", async (req, res) => {
  try {
    const normalized = normalizeDomain(req.params.domain);
    if (!normalized) {
      return res.status(400).json({
        error:
          "Invalid domain. Use something like example.com or sub.example.org",
      });
    }

    const created = await Domain.create({ name: normalized });

    return res.status(201).json({
      message: "Domain saved",
      data: {
        id: created._id,
        name: created.name,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

// (Optional) list saved domains
app.get("/domains", async (_req, res) => {
  try {
    const list = await Domain.find().sort({ createdAt: -1 }).limit(100);
    return res.json({ count: list.length, data: list });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

// Health check
app.get("/health", (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
