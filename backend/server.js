// server.js
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

// If you need node-fetch for older Node versions, uncomment and install:
// const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ======= CONFIG =======
// NOTE: move this to process.env.MONGO_URI in production
const MONGO_URI =
  "mongodb+srv://nithinrao:Nithin%40123@multiwebsites.ogvk0a9.mongodb.net/?appName=multiwebsites";

const OPENWEATHER_KEY = "18d75078feede6c6708a250b2cda9fa1";
const NINJA_KEY = "VViTFVxWjQBH+BKTfYwXIw==00L3qsjG3WjYIFld";

const fixedCities = [
  "Hyderabad",
  "Delhi",
  "Mumbai",
  "Chennai",
  "Bengaluru",
  "Warangal",
];

const CURRENCY_SYMBOLS_URL =
  "https://api.currencyfreaks.com/v2.0/currency-symbols";
const CURRENCY_RATES_URL =
  "https://api.currencyfreaks.com/v2.0/rates/latest?apikey=e56ce35825b6475d901f4457d85853aa";

// ---------- MONGOOSE MODELS ----------
const userRegistrationSchema = new mongoose.Schema(
  {
    fullname: { type: String, required: true, trim: true },
    password: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    phoneno: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    gender: { type: String, required: true, trim: true },
    dob: { type: String, required: true, trim: true },
    address: { type: String, required: false, trim: true },
  },
  {
    timestamps: true,
  }
);

const UserRegistry = mongoose.model("UserRegistry", userRegistrationSchema);

const userProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserRegistry",
      required: true,
    },
    bio: { type: String },
    skills: { type: [String], default: [] },
    socials: { type: Object, default: {} },
  },
  { timestamps: true }
);
const UserProfile = mongoose.model("UserProfile", userProfileSchema);

// ======= HELPERS =======
function tryParseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function fetchJsonOrThrow(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();

  if (!res.ok) {
    try {
      const json = JSON.parse(text);
      const msg = json.message || json.error || JSON.stringify(json);
      const err = new Error(`Upstream ${res.status}: ${msg}`);
      err.status = res.status;
      throw err;
    } catch {
      const err = new Error(`Upstream ${res.status}: ${text}`);
      err.status = res.status;
      throw err;
    }
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON from upstream service");
  }
}

// ======= ROUTES (same as your original) =======

app.post("/user/register", async (req, res) => {
  console.log("REGISTER BODY:", req.body);

  const newRegistry = new UserRegistry(req.body);

  try {
    const saved = await newRegistry.save();
    console.log("User Registered:", saved);
    res.status(200).send("Successfully registered");
  } catch (error) {
    console.error("Error saving data:", error);
    res
      .status(500)
      .send(
        "The data you entered is incorrect or already exists. Use different details to register."
      );
  }
});

app.post("/user/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    console.log("LOGIN BODY:", req.body);

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Username and password are required",
      });
    }

    const user = await UserRegistry.findOne({ email: email.trim() });

    if (!user) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid username or password" });
    }

    if (user.password !== password) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid username or password" });
    }

    return res.json({
      success: true,
      message: "Login successful! You are permitted to access.",
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error during login.",
    });
  }
});

app.get("/", (_req, res) => res.send("Server is running"));

app.get("/api/health", (_req, res) => res.send("OK"));

app.get("/api/weather", async (req, res) => {
  const city = String(req.query.city || "").trim();
  if (!city) return res.status(400).json({ error: "Missing city parameter" });

  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(
      city
    )}&appid=${OPENWEATHER_KEY}&units=metric`;

    const data = await fetchJsonOrThrow(url);
    const result = {
      name: data.name,
      sys: data.sys,
      main: data.main,
      weather: data.weather,
      wind: data.wind,
    };

    res.type("application/json").status(200).json(result);
  } catch (err) {
    res
      .status(err.status && Number.isInteger(err.status) ? err.status : 500)
      .json({
        error: "Failed fetching current weather",
        details: String(err.message),
      });
  }
});

app.get("/api/forecast", async (req, res) => {
  const city = String(req.query.city || "").trim();
  if (!city) return res.status(400).json({ error: "Missing city parameter" });

  try {
    const url = `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(
      city
    )}&appid=${OPENWEATHER_KEY}&units=metric`;

    const data = await fetchJsonOrThrow(url);
    res.type("application/json").status(200).json(data);
  } catch (err) {
    res
      .status(err.status && Number.isInteger(err.status) ? err.status : 500)
      .json({
        error: "Failed fetching forecast",
        details: String(err.message),
      });
  }
});

app.get("/api/popular", async (_req, res) => {
  try {
    const promises = fixedCities.map(async (city) => {
      const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(
        city
      )}&appid=${OPENWEATHER_KEY}&units=metric`;

      try {
        const d = await fetchJsonOrThrow(url);
        return {
          name: d.name,
          sys: d.sys,
          main: d.main,
          weather: d.weather,
        };
      } catch (e) {
        return { city, error: String(e.message) };
      }
    });

    const results = await Promise.all(promises);
    res.type("application/json").status(200).json(results);
  } catch (err) {
    res.status(500).json({
      error: "Failed fetching popular cities",
      details: String(err.message),
    });
  }
});

app.get("/api/quote", async (_req, res) => {
  try {
    const url =
      "https://api.api-ninjas.com/v2/randomquotes?categories=motivational";
    const response = await fetch(url, { headers: { "X-Api-Key": NINJA_KEY } });
    const text = await response.text();

    if (!response.ok) {
      res.status(response.status).type("text/plain").send(text);
      return;
    }

    const parsed = tryParseJson(text);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].quote) {
      res.type("text/plain").send(parsed[0].quote);
      return;
    }

    res.type("text/plain").send(text);
  } catch (err) {
    res.status(500).type("text/plain").send("Error fetching quote");
  }
});

app.get("/api/currency/symbols", async (_req, res) => {
  try {
    const response = await fetch(CURRENCY_SYMBOLS_URL);
    const text = await response.text();

    if (!response.ok) {
      try {
        const j = JSON.parse(text);
        return res.status(response.status).json(j);
      } catch {
        return res.status(response.status).json({ error: text });
      }
    }

    const json = tryParseJson(text);
    if (!json) {
      return res
        .status(502)
        .json({ error: "Invalid response from currency service" });
    }

    res.type("application/json").status(200).json(json);
  } catch (err) {
    res
      .status(500)
      .json({ error: "Error fetching currency symbols", details: String(err) });
  }
});

app.get("/api/currency/convert", async (req, res) => {
  const from = String((req.query.from || "").toUpperCase()).trim();
  const to = String((req.query.to || "").toUpperCase()).trim();
  const amountRaw = req.query.amount;

  if (!from || !to || amountRaw === undefined) {
    return res
      .status(400)
      .json({ error: "Missing required query parameters: from, to, amount" });
  }

  const amount = Number(amountRaw);
  if (Number.isNaN(amount)) {
    return res.status(400).json({ error: "Invalid amount" });
  }

  try {
    const response = await fetch(CURRENCY_RATES_URL);
    const text = await response.text();

    if (!response.ok) {
      try {
        const j = JSON.parse(text);
        return res.status(response.status).json(j);
      } catch {
        return res.status(response.status).json({ error: text });
      }
    }

    const json = tryParseJson(text);
    if (!json || !json.rates) {
      return res
        .status(502)
        .json({ error: "Rates not available from currency service" });
    }

    const rates = json.rates;
    const rateFrom = Number(rates[from]);
    const rateTo = Number(rates[to]);

    if (!rateFrom || !rateTo) {
      return res
        .status(400)
        .json({ error: `Unsupported currency code: ${!rateFrom ? from : to}` });
    }

    const converted = amount * (rateTo / rateFrom);

    res.type("application/json").status(200).json({
      from,
      to,
      amount,
      rateFrom,
      rateTo,
      converted,
    });
  } catch (err) {
    res
      .status(500)
      .json({ error: "Error fetching conversion rates", details: String(err) });
  }
});

// ======= STARTUP: connect to Mongo, then start server =======
async function start() {
  try {
    await mongoose.connect(MONGO_URI); // no legacy options
    console.log("Database connected");
  } catch (err) {
    console.error("DB Connection Error:", err);
    process.exit(1); // stop process - can't operate without DB
  }

  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

start();
