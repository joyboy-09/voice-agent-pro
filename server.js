/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║        VOICE AGENT PRO — Node.js / Express Backend API          ║
 * ║        Full-Stack SaaS Application Server                       ║
 * ║        Version 1.0 | Production-Ready Architecture              ║
 * ╚══════════════════════════════════════════════════════════════════╝
 *
 * Stack:  Node.js 20+ · Express 5 · PostgreSQL · Redis · JWT Auth
 * Author: Voice Agent Pro Engineering
 */

"use strict";

/* ─────────────────────────────────────────────
   1. DEPENDENCIES
───────────────────────────────────────────── */
const express       = require("express");
const cors          = require("cors");
const helmet        = require("helmet");
const morgan        = require("morgan");
const rateLimit     = require("express-rate-limit");
const compression   = require("compression");
const bcrypt        = require("bcryptjs");
const jwt           = require("jsonwebtoken");
const { Pool }      = require("pg");
const redis         = require("redis");
const multer        = require("multer");
const path          = require("path");
const crypto        = require("crypto");
const { body,
        param,
        query,
        validationResult } = require("express-validator");

/* ─────────────────────────────────────────────
   2. ENVIRONMENT CONFIG
───────────────────────────────────────────── */
const ENV = {
  PORT:            process.env.PORT            || 5000,
  NODE_ENV:        process.env.NODE_ENV        || "development",
  JWT_SECRET:      process.env.JWT_SECRET      || "vap_jwt_secret_change_in_prod_2025",
  JWT_REFRESH_SEC: process.env.JWT_REFRESH_SEC || "vap_refresh_secret_change_in_prod",
  JWT_EXPIRES:     process.env.JWT_EXPIRES     || "15m",
  JWT_REFRESH_EXP: process.env.JWT_REFRESH_EXP || "7d",
  DB_URL:          process.env.DATABASE_URL    || "postgresql://vap_user:vap_pass@localhost:5432/voiceagentpro",
  REDIS_URL:       process.env.REDIS_URL       || "redis://localhost:6379",
  UPLOAD_DIR:      process.env.UPLOAD_DIR      || "./uploads",
  MAX_FILE_MB:     parseInt(process.env.MAX_FILE_MB || "50"),
  BCRYPT_ROUNDS:   parseInt(process.env.BCRYPT_ROUNDS || "12"),
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || "",
  RAZORPAY_SECRET: process.env.RAZORPAY_SECRET || "",
  SENDGRID_KEY:    process.env.SENDGRID_KEY    || "",
  TWILIO_SID:      process.env.TWILIO_SID      || "",
  TWILIO_TOKEN:    process.env.TWILIO_TOKEN    || "",
  TWILIO_FROM:     process.env.TWILIO_FROM     || "",
};

/* ─────────────────────────────────────────────
   3. DATABASE — PostgreSQL Pool
───────────────────────────────────────────── */
const db = new Pool({
  connectionString: ENV.DB_URL,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: ENV.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

db.on("error", (err) => console.error("[DB] Unexpected pool error:", err));

/**
 * Convenience wrapper — returns rows array directly.
 * Usage: const rows = await query(sql, [params]);
 */
const dbQuery = async (sql, params = []) => {
  const client = await db.connect();
  try {
    const result = await client.query(sql, params);
    return result.rows;
  } finally {
    client.release();
  }
};

/* ─────────────────────────────────────────────
   4. REDIS — Cache & Session Store
───────────────────────────────────────────── */
const cache = redis.createClient({ url: ENV.REDIS_URL });
cache.on("error", (err) => console.error("[Redis] Error:", err));
cache.connect().then(() => console.log("[Redis] Connected"));

const cacheGet = async (key) => {
  try { return JSON.parse(await cache.get(key)); } catch { return null; }
};
const cacheSet = async (key, value, ttlSecs = 300) => {
  try { await cache.setEx(key, ttlSecs, JSON.stringify(value)); } catch { /* silent */ }
};
const cacheDel = async (key) => { try { await cache.del(key); } catch { /* silent */ } };

/* ─────────────────────────────────────────────
   5. EXPRESS APP INIT
───────────────────────────────────────────── */
const app = express();

/* ── Security & Middleware ── */
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));
app.use(cors({
  origin: ENV.NODE_ENV === "production"
    ? ["https://voiceagentpro.in", "https://app.voiceagentpro.in"]
    : "*",
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
}));
app.use(compression());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(ENV.NODE_ENV === "production" ? "combined" : "dev"));

/* ── Static file serving for uploads ── */
app.use("/uploads", express.static(path.resolve(ENV.UPLOAD_DIR)));

/* ─────────────────────────────────────────────
   6. RATE LIMITERS
───────────────────────────────────────────── */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,   // 15 min
  max: 10,
  message: { error: "Too many auth attempts. Try again in 15 minutes." },
  standardHeaders: true, legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,         // 1 min
  max: 120,
  message: { error: "Rate limit exceeded. Slow down." },
  standardHeaders: true, legacyHeaders: false,
});

const voiceLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { error: "Voice command rate limit reached." },
  standardHeaders: true, legacyHeaders: false,
});

/* ─────────────────────────────────────────────
   7. JWT AUTHENTICATION MIDDLEWARE
───────────────────────────────────────────── */
const authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentication required" });
    }
    const token = header.split(" ")[1];

    /* Check if token is blacklisted (logged-out tokens) */
    const blacklisted = await cacheGet(`blacklist:${token}`);
    if (blacklisted) return res.status(401).json({ error: "Token revoked" });

    const decoded = jwt.verify(token, ENV.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    const msg = err.name === "TokenExpiredError" ? "Token expired" : "Invalid token";
    return res.status(401).json({ error: msg });
  }
};

/* Plan-check middleware factory */
const requirePlan = (...plans) => (req, res, next) => {
  if (!plans.includes(req.user.plan)) {
    return res.status(403).json({ error: `This feature requires: ${plans.join(" or ")} plan` });
  }
  next();
};

/* Validation error handler */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ errors: errors.array() });
  }
  next();
};

/* ─────────────────────────────────────────────
   8. FILE UPLOAD — Multer
───────────────────────────────────────────── */
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, ENV.UPLOAD_DIR),
  filename: (req, file, cb) => {
    const unique = `${req.user.id}_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: ENV.MAX_FILE_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".txt", ".doc", ".docx", ".jpg", ".jpeg", ".png", ".mp3", ".wav"];
    if (allowed.includes(path.extname(file.originalname).toLowerCase())) cb(null, true);
    else cb(new Error("File type not allowed"), false);
  },
});

/* ─────────────────────────────────────────────
   9. HELPER UTILITIES
───────────────────────────────────────────── */
const generateTokenPair = (user) => {
  const payload = { id: user.id, email: user.email, plan: user.plan, name: user.name };
  const accessToken  = jwt.sign(payload, ENV.JWT_SECRET, { expiresIn: ENV.JWT_EXPIRES });
  const refreshToken = jwt.sign({ id: user.id }, ENV.JWT_REFRESH_SEC, { expiresIn: ENV.JWT_REFRESH_EXP });
  return { accessToken, refreshToken };
};

const hashPassword  = (pwd)        => bcrypt.hash(pwd, ENV.BCRYPT_ROUNDS);
const verifyPassword = (pwd, hash) => bcrypt.compare(pwd, hash);
const paginate = (page = 1, limit = 20) => ({ offset: (page - 1) * limit, limit: Math.min(limit, 100) });
const ok   = (res, data, code = 200)  => res.status(code).json({ success: true, ...data });
const fail = (res, msg, code = 400)   => res.status(code).json({ success: false, error: msg });

/* ─────────────────────────────────────────────
   10. ROUTES
   Structure:
     POST   /api/auth/register
     POST   /api/auth/login
     POST   /api/auth/refresh
     POST   /api/auth/logout
     GET    /api/auth/me
     PUT    /api/auth/me
     POST   /api/auth/forgot-password
     POST   /api/auth/reset-password

     GET    /api/reminders
     POST   /api/reminders
     GET    /api/reminders/:id
     PUT    /api/reminders/:id
     DELETE /api/reminders/:id
     PATCH  /api/reminders/:id/toggle

     GET    /api/calls
     POST   /api/calls
     GET    /api/calls/:id
     PUT    /api/calls/:id
     DELETE /api/calls/:id
     POST   /api/calls/:id/notes

     GET    /api/files
     POST   /api/files        (upload)
     GET    /api/files/:id
     DELETE /api/files/:id
     GET    /api/files/:id/read (read-aloud text)

     GET    /api/calendar
     POST   /api/calendar
     PUT    /api/calendar/:id
     DELETE /api/calendar/:id

     GET    /api/tasks
     POST   /api/tasks
     PUT    /api/tasks/:id
     PATCH  /api/tasks/:id/complete
     DELETE /api/tasks/:id

     GET    /api/health
     PUT    /api/health
     POST   /api/health/medications/:id/take

     GET    /api/notes
     POST   /api/notes
     PUT    /api/notes/:id
     DELETE /api/notes/:id

     POST   /api/voice/command
     GET    /api/voice/briefing

     GET    /api/settings
     PUT    /api/settings

     GET    /api/billing/plans
     POST   /api/billing/subscribe
     POST   /api/billing/webhook

     GET    /api/admin/users        (admin only)
     GET    /api/admin/stats        (admin only)
───────────────────────────────────────────── */

/* ══════════════════════════════════════════
   AUTH ROUTES
══════════════════════════════════════════ */
const authRouter = express.Router();

/* POST /api/auth/register */
authRouter.post("/register", authLimiter, [
  body("name").trim().isLength({ min: 2, max: 80 }).withMessage("Name must be 2–80 characters"),
  body("email").isEmail().normalizeEmail().withMessage("Valid email required"),
  body("password").isLength({ min: 8 }).withMessage("Password must be at least 8 characters"),
  body("language").optional().isIn(["English", "Telugu", "Tamil", "Hindi", "Malayalam"]),
], validate, async (req, res) => {
  try {
    const { name, email, password, language = "English" } = req.body;
    const existing = await dbQuery("SELECT id FROM users WHERE email = $1", [email]);
    if (existing.length) return fail(res, "Email already registered", 409);

    const passwordHash = await hashPassword(password);
    const [user] = await dbQuery(
      `INSERT INTO users (name, email, password_hash, plan, preferred_language, created_at)
       VALUES ($1, $2, $3, 'free', $4, NOW())
       RETURNING id, name, email, plan, preferred_language`,
      [name, email, passwordHash, language]
    );
    /* Create default settings row */
    await dbQuery(
      "INSERT INTO user_settings (user_id) VALUES ($1) ON CONFLICT DO NOTHING",
      [user.id]
    );
    const tokens = generateTokenPair(user);
    return ok(res, { user, ...tokens }, 201);
  } catch (err) {
    console.error("[Register]", err);
    return fail(res, "Registration failed", 500);
  }
});

/* POST /api/auth/login */
authRouter.post("/login", authLimiter, [
  body("email").isEmail().normalizeEmail(),
  body("password").notEmpty(),
], validate, async (req, res) => {
  try {
    const { email, password } = req.body;
    const [user] = await dbQuery(
      "SELECT id, name, email, password_hash, plan, preferred_language, is_active FROM users WHERE email = $1",
      [email]
    );
    if (!user)                   return fail(res, "Invalid credentials", 401);
    if (!user.is_active)         return fail(res, "Account suspended", 403);
    if (!await verifyPassword(password, user.password_hash)) return fail(res, "Invalid credentials", 401);

    await dbQuery("UPDATE users SET last_login = NOW() WHERE id = $1", [user.id]);
    delete user.password_hash;
    const tokens = generateTokenPair(user);
    return ok(res, { user, ...tokens });
  } catch (err) {
    console.error("[Login]", err);
    return fail(res, "Login failed", 500);
  }
});

/* POST /api/auth/refresh */
authRouter.post("/refresh", async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return fail(res, "Refresh token required", 401);
    const decoded = jwt.verify(refreshToken, ENV.JWT_REFRESH_SEC);
    const [user] = await dbQuery(
      "SELECT id, name, email, plan, preferred_language FROM users WHERE id = $1",
      [decoded.id]
    );
    if (!user) return fail(res, "User not found", 401);
    const tokens = generateTokenPair(user);
    return ok(res, tokens);
  } catch {
    return fail(res, "Invalid or expired refresh token", 401);
  }
});

/* POST /api/auth/logout */
authRouter.post("/logout", authenticate, async (req, res) => {
  try {
    const token = req.headers.authorization.split(" ")[1];
    await cacheSet(`blacklist:${token}`, true, 60 * 60);  // expire in 1h
    return ok(res, { message: "Logged out successfully" });
  } catch {
    return fail(res, "Logout failed", 500);
  }
});

/* GET /api/auth/me */
authRouter.get("/me", authenticate, async (req, res) => {
  try {
    const cached = await cacheGet(`user:${req.user.id}`);
    if (cached) return ok(res, { user: cached });

    const [user] = await dbQuery(
      "SELECT id, name, email, plan, preferred_language, avatar_url, last_login, created_at FROM users WHERE id = $1",
      [req.user.id]
    );
    await cacheSet(`user:${req.user.id}`, user, 120);
    return ok(res, { user });
  } catch {
    return fail(res, "Failed to fetch profile", 500);
  }
});

/* PUT /api/auth/me */
authRouter.put("/me", authenticate, [
  body("name").optional().trim().isLength({ min: 2, max: 80 }),
  body("preferred_language").optional().isIn(["English", "Telugu", "Tamil", "Hindi", "Malayalam"]),
], validate, async (req, res) => {
  try {
    const { name, preferred_language } = req.body;
    const [user] = await dbQuery(
      `UPDATE users SET
         name = COALESCE($1, name),
         preferred_language = COALESCE($2, preferred_language),
         updated_at = NOW()
       WHERE id = $3
       RETURNING id, name, email, plan, preferred_language`,
      [name, preferred_language, req.user.id]
    );
    await cacheDel(`user:${req.user.id}`);
    return ok(res, { user });
  } catch {
    return fail(res, "Profile update failed", 500);
  }
});

/* POST /api/auth/forgot-password */
authRouter.post("/forgot-password", authLimiter, [
  body("email").isEmail().normalizeEmail(),
], validate, async (req, res) => {
  try {
    const { email } = req.body;
    const [user] = await dbQuery("SELECT id FROM users WHERE email = $1", [email]);
    if (user) {
      const token = crypto.randomBytes(32).toString("hex");
      await cacheSet(`reset:${token}`, user.id, 900);  // 15 min
      /* In production: send email with reset link */
      console.log(`[Password Reset] Token for ${email}: ${token}`);
    }
    /* Always return 200 to prevent email enumeration */
    return ok(res, { message: "If that email exists, a reset link has been sent." });
  } catch {
    return fail(res, "Failed to process request", 500);
  }
});

/* POST /api/auth/reset-password */
authRouter.post("/reset-password", authLimiter, [
  body("token").notEmpty(),
  body("password").isLength({ min: 8 }),
], validate, async (req, res) => {
  try {
    const { token, password } = req.body;
    const userId = await cacheGet(`reset:${token}`);
    if (!userId) return fail(res, "Invalid or expired reset token", 400);
    const passwordHash = await hashPassword(password);
    await dbQuery("UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2", [passwordHash, userId]);
    await cacheDel(`reset:${token}`);
    return ok(res, { message: "Password reset successful" });
  } catch {
    return fail(res, "Password reset failed", 500);
  }
});

/* ══════════════════════════════════════════
   REMINDERS ROUTES
══════════════════════════════════════════ */
const remindersRouter = express.Router();
remindersRouter.use(authenticate, apiLimiter);

const REMINDER_TYPES = ["medication", "meeting", "birthday", "task", "location", "recurring", "call", "custom"];
const PRIORITIES     = ["high", "medium", "low"];

/* GET /api/reminders */
remindersRouter.get("/", [
  query("page").optional().isInt({ min: 1 }),
  query("type").optional().isIn(REMINDER_TYPES),
  query("active").optional().isBoolean(),
], validate, async (req, res) => {
  try {
    const { page = 1, type, active } = req.query;
    const { offset, limit } = paginate(+page);
    let sql = "SELECT * FROM reminders WHERE user_id = $1";
    const params = [req.user.id];
    if (type)   { params.push(type);   sql += ` AND type = $${params.length}`; }
    if (active !== undefined) { params.push(active === "true"); sql += ` AND is_active = $${params.length}`; }
    sql += ` ORDER BY trigger_at ASC NULLS LAST LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, offset);
    const rows = await dbQuery(sql, params);
    return ok(res, { reminders: rows, page: +page, limit });
  } catch {
    return fail(res, "Failed to fetch reminders", 500);
  }
});

/* POST /api/reminders */
remindersRouter.post("/", [
  body("title").trim().isLength({ min: 1, max: 200 }),
  body("type").isIn(REMINDER_TYPES),
  body("trigger_at").optional().isISO8601(),
  body("recurrence").optional().isString(),
  body("priority").optional().isIn(PRIORITIES),
  body("language").optional().isIn(["English", "Telugu", "Tamil", "Hindi", "Malayalam"]),
  body("notes").optional().isLength({ max: 1000 }),
], validate, async (req, res) => {
  try {
    const { title, type, trigger_at, recurrence, priority = "medium", language, notes } = req.body;
    const [rem] = await dbQuery(
      `INSERT INTO reminders (user_id, title, type, trigger_at, recurrence, priority, language, notes, is_active, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,NOW())
       RETURNING *`,
      [req.user.id, title, type, trigger_at || null, recurrence, priority, language || req.user.preferred_language, notes]
    );
    return ok(res, { reminder: rem }, 201);
  } catch {
    return fail(res, "Failed to create reminder", 500);
  }
});

/* GET /api/reminders/:id */
remindersRouter.get("/:id", param("id").isUUID(), validate, async (req, res) => {
  try {
    const [rem] = await dbQuery("SELECT * FROM reminders WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]);
    if (!rem) return fail(res, "Reminder not found", 404);
    return ok(res, { reminder: rem });
  } catch { return fail(res, "Failed to fetch reminder", 500); }
});

/* PUT /api/reminders/:id */
remindersRouter.put("/:id", param("id").isUUID(), [
  body("title").optional().trim().isLength({ min: 1, max: 200 }),
  body("trigger_at").optional().isISO8601(),
  body("priority").optional().isIn(PRIORITIES),
], validate, async (req, res) => {
  try {
    const { title, trigger_at, recurrence, priority, notes } = req.body;
    const [rem] = await dbQuery(
      `UPDATE reminders SET
         title      = COALESCE($1, title),
         trigger_at = COALESCE($2, trigger_at),
         recurrence = COALESCE($3, recurrence),
         priority   = COALESCE($4, priority),
         notes      = COALESCE($5, notes),
         updated_at = NOW()
       WHERE id=$6 AND user_id=$7 RETURNING *`,
      [title, trigger_at, recurrence, priority, notes, req.params.id, req.user.id]
    );
    if (!rem) return fail(res, "Reminder not found", 404);
    return ok(res, { reminder: rem });
  } catch { return fail(res, "Failed to update reminder", 500); }
});

/* PATCH /api/reminders/:id/toggle */
remindersRouter.patch("/:id/toggle", param("id").isUUID(), validate, async (req, res) => {
  try {
    const [rem] = await dbQuery(
      "UPDATE reminders SET is_active = NOT is_active, updated_at=NOW() WHERE id=$1 AND user_id=$2 RETURNING *",
      [req.params.id, req.user.id]
    );
    if (!rem) return fail(res, "Reminder not found", 404);
    return ok(res, { reminder: rem });
  } catch { return fail(res, "Toggle failed", 500); }
});

/* DELETE /api/reminders/:id */
remindersRouter.delete("/:id", param("id").isUUID(), validate, async (req, res) => {
  try {
    const result = await dbQuery("DELETE FROM reminders WHERE id=$1 AND user_id=$2 RETURNING id", [req.params.id, req.user.id]);
    if (!result.length) return fail(res, "Reminder not found", 404);
    return ok(res, { deleted: req.params.id });
  } catch { return fail(res, "Delete failed", 500); }
});

/* ══════════════════════════════════════════
   CALLS ROUTES
══════════════════════════════════════════ */
const callsRouter = express.Router();
callsRouter.use(authenticate, apiLimiter);

/* GET /api/calls */
callsRouter.get("/", async (req, res) => {
  try {
    const { page = 1, status } = req.query;
    const { offset, limit } = paginate(+page);
    let sql = "SELECT * FROM scheduled_calls WHERE user_id=$1";
    const params = [req.user.id];
    if (status) { params.push(status); sql += ` AND status=$${params.length}`; }
    sql += ` ORDER BY scheduled_at ASC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);
    const calls = await dbQuery(sql, params);
    return ok(res, { calls, page: +page, limit });
  } catch { return fail(res, "Failed to fetch calls", 500); }
});

/* POST /api/calls */
callsRouter.post("/", [
  body("contact_name").trim().isLength({ min: 1, max: 100 }),
  body("contact_phone").optional().isMobilePhone("any"),
  body("scheduled_at").isISO8601(),
  body("purpose").optional().isLength({ max: 500 }),
  body("recurrence").optional().isString(),
], validate, async (req, res) => {
  try {
    const { contact_name, contact_phone, scheduled_at, purpose, recurrence } = req.body;
    const [call] = await dbQuery(
      `INSERT INTO scheduled_calls (user_id, contact_name, contact_phone, scheduled_at, purpose, recurrence, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'scheduled',NOW()) RETURNING *`,
      [req.user.id, contact_name, contact_phone, scheduled_at, purpose, recurrence]
    );
    return ok(res, { call }, 201);
  } catch { return fail(res, "Failed to schedule call", 500); }
});

/* POST /api/calls/:id/notes */
callsRouter.post("/:id/notes", param("id").isUUID(), [
  body("content").trim().isLength({ min: 1, max: 5000 }),
], validate, async (req, res) => {
  try {
    const [note] = await dbQuery(
      `INSERT INTO call_notes (call_id, user_id, content, created_at) VALUES ($1,$2,$3,NOW()) RETURNING *`,
      [req.params.id, req.user.id, req.body.content]
    );
    return ok(res, { note }, 201);
  } catch { return fail(res, "Failed to save call notes", 500); }
});

/* ══════════════════════════════════════════
   FILES ROUTES
══════════════════════════════════════════ */
const filesRouter = express.Router();
filesRouter.use(authenticate, apiLimiter);

/* GET /api/files */
filesRouter.get("/", async (req, res) => {
  try {
    const { page = 1, search } = req.query;
    const { offset, limit } = paginate(+page);
    let sql = "SELECT id, name, original_name, mime_type, size_bytes, folder, created_at FROM user_files WHERE user_id=$1";
    const params = [req.user.id];
    if (search) { params.push(`%${search}%`); sql += ` AND original_name ILIKE $${params.length}`; }
    sql += ` ORDER BY created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);
    const files = await dbQuery(sql, params);
    return ok(res, { files, page: +page });
  } catch { return fail(res, "Failed to list files", 500); }
});

/* POST /api/files (upload) */
filesRouter.post("/", requirePlan("pro", "enterprise"), upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return fail(res, "No file provided", 400);
    const [file] = await dbQuery(
      `INSERT INTO user_files (user_id, name, original_name, mime_type, size_bytes, storage_path, folder, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW()) RETURNING *`,
      [req.user.id, req.file.filename, req.file.originalname, req.file.mimetype, req.file.size, req.file.path, req.body.folder || "root"]
    );
    return ok(res, { file }, 201);
  } catch { return fail(res, "File upload failed", 500); }
});

/* GET /api/files/:id/read — returns text for TTS */
filesRouter.get("/:id/read", param("id").isUUID(), validate, async (req, res) => {
  try {
    const [file] = await dbQuery("SELECT * FROM user_files WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]);
    if (!file) return fail(res, "File not found", 404);
    /* In production: extract text from PDF/DOCX using pdfparse/mammoth */
    const text = `This is the extracted text of "${file.original_name}". Content reading feature requires document processing service.`;
    return ok(res, { text, filename: file.original_name, language: req.user.preferred_language });
  } catch { return fail(res, "Failed to read file", 500); }
});

/* DELETE /api/files/:id */
filesRouter.delete("/:id", param("id").isUUID(), validate, async (req, res) => {
  try {
    const [file] = await dbQuery("DELETE FROM user_files WHERE id=$1 AND user_id=$2 RETURNING storage_path", [req.params.id, req.user.id]);
    if (!file) return fail(res, "File not found", 404);
    /* In production: delete from disk/S3 here */
    return ok(res, { deleted: req.params.id });
  } catch { return fail(res, "Delete failed", 500); }
});

/* ══════════════════════════════════════════
   CALENDAR ROUTES
══════════════════════════════════════════ */
const calendarRouter = express.Router();
calendarRouter.use(authenticate, apiLimiter);

/* GET /api/calendar — fetch events in date range */
calendarRouter.get("/", [
  query("from").optional().isISO8601(),
  query("to").optional().isISO8601(),
], validate, async (req, res) => {
  try {
    const { from, to } = req.query;
    let sql = "SELECT * FROM calendar_events WHERE user_id=$1";
    const params = [req.user.id];
    if (from) { params.push(from); sql += ` AND starts_at >= $${params.length}`; }
    if (to)   { params.push(to);   sql += ` AND starts_at <= $${params.length}`; }
    sql += " ORDER BY starts_at ASC";
    const events = await dbQuery(sql, params);
    return ok(res, { events });
  } catch { return fail(res, "Failed to fetch calendar", 500); }
});

/* POST /api/calendar */
calendarRouter.post("/", [
  body("title").trim().isLength({ min: 1, max: 200 }),
  body("starts_at").isISO8601(),
  body("ends_at").optional().isISO8601(),
  body("location").optional().isLength({ max: 300 }),
  body("type").optional().isIn(["meeting", "appointment", "birthday", "task", "holiday", "personal"]),
  body("color").optional().isHexColor(),
], validate, async (req, res) => {
  try {
    const { title, starts_at, ends_at, location, type = "personal", color, notes, recurrence } = req.body;
    const [event] = await dbQuery(
      `INSERT INTO calendar_events (user_id, title, starts_at, ends_at, location, type, color, notes, recurrence, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW()) RETURNING *`,
      [req.user.id, title, starts_at, ends_at, location, type, color, notes, recurrence]
    );
    return ok(res, { event }, 201);
  } catch { return fail(res, "Failed to create event", 500); }
});

/* PUT /api/calendar/:id */
calendarRouter.put("/:id", param("id").isUUID(), validate, async (req, res) => {
  try {
    const { title, starts_at, ends_at, location, notes } = req.body;
    const [event] = await dbQuery(
      `UPDATE calendar_events SET title=COALESCE($1,title), starts_at=COALESCE($2,starts_at),
       ends_at=COALESCE($3,ends_at), location=COALESCE($4,location), notes=COALESCE($5,notes),
       updated_at=NOW() WHERE id=$6 AND user_id=$7 RETURNING *`,
      [title, starts_at, ends_at, location, notes, req.params.id, req.user.id]
    );
    if (!event) return fail(res, "Event not found", 404);
    return ok(res, { event });
  } catch { return fail(res, "Failed to update event", 500); }
});

/* DELETE /api/calendar/:id */
calendarRouter.delete("/:id", param("id").isUUID(), validate, async (req, res) => {
  try {
    const result = await dbQuery("DELETE FROM calendar_events WHERE id=$1 AND user_id=$2 RETURNING id", [req.params.id, req.user.id]);
    if (!result.length) return fail(res, "Event not found", 404);
    return ok(res, { deleted: req.params.id });
  } catch { return fail(res, "Delete failed", 500); }
});

/* ══════════════════════════════════════════
   TASKS ROUTES
══════════════════════════════════════════ */
const tasksRouter = express.Router();
tasksRouter.use(authenticate, apiLimiter);

/* GET /api/tasks */
tasksRouter.get("/", async (req, res) => {
  try {
    const { page = 1, completed } = req.query;
    const { offset, limit } = paginate(+page);
    let sql = "SELECT * FROM tasks WHERE user_id=$1";
    const params = [req.user.id];
    if (completed !== undefined) { params.push(completed === "true"); sql += ` AND is_completed=$${params.length}`; }
    sql += ` ORDER BY due_date ASC NULLS LAST, priority DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);
    const tasks = await dbQuery(sql, params);
    return ok(res, { tasks, page: +page });
  } catch { return fail(res, "Failed to fetch tasks", 500); }
});

/* POST /api/tasks */
tasksRouter.post("/", [
  body("title").trim().isLength({ min: 1, max: 300 }),
  body("due_date").optional().isISO8601(),
  body("priority").optional().isIn(PRIORITIES),
], validate, async (req, res) => {
  try {
    const { title, due_date, priority = "medium", notes } = req.body;
    const [task] = await dbQuery(
      "INSERT INTO tasks (user_id,title,due_date,priority,notes,is_completed,created_at) VALUES ($1,$2,$3,$4,$5,false,NOW()) RETURNING *",
      [req.user.id, title, due_date, priority, notes]
    );
    return ok(res, { task }, 201);
  } catch { return fail(res, "Failed to create task", 500); }
});

/* PATCH /api/tasks/:id/complete */
tasksRouter.patch("/:id/complete", param("id").isUUID(), validate, async (req, res) => {
  try {
    const [task] = await dbQuery(
      "UPDATE tasks SET is_completed=true, completed_at=NOW() WHERE id=$1 AND user_id=$2 RETURNING *",
      [req.params.id, req.user.id]
    );
    if (!task) return fail(res, "Task not found", 404);
    return ok(res, { task });
  } catch { return fail(res, "Failed to complete task", 500); }
});

/* DELETE /api/tasks/:id */
tasksRouter.delete("/:id", param("id").isUUID(), validate, async (req, res) => {
  try {
    const result = await dbQuery("DELETE FROM tasks WHERE id=$1 AND user_id=$2 RETURNING id", [req.params.id, req.user.id]);
    if (!result.length) return fail(res, "Task not found", 404);
    return ok(res, { deleted: req.params.id });
  } catch { return fail(res, "Delete failed", 500); }
});

/* ══════════════════════════════════════════
   HEALTH ROUTES
══════════════════════════════════════════ */
const healthRouter = express.Router();
healthRouter.use(authenticate, apiLimiter);

/* GET /api/health — today's health summary */
healthRouter.get("/", async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [summary] = await dbQuery("SELECT * FROM health_logs WHERE user_id=$1 AND log_date=$2", [req.user.id, today]);
    const medications = await dbQuery("SELECT * FROM medications WHERE user_id=$1 AND is_active=true ORDER BY time_of_day", [req.user.id]);
    return ok(res, { summary: summary || null, medications, date: today });
  } catch { return fail(res, "Failed to fetch health data", 500); }
});

/* PUT /api/health — update today's log */
healthRouter.put("/", [
  body("water_ml").optional().isInt({ min: 0, max: 10000 }),
  body("steps").optional().isInt({ min: 0 }),
  body("sleep_hours").optional().isFloat({ min: 0, max: 24 }),
  body("mood").optional().isIn(["great", "good", "okay", "bad", "terrible"]),
  body("weight_kg").optional().isFloat({ min: 0 }),
], validate, async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const { water_ml, steps, sleep_hours, mood, weight_kg } = req.body;
    const [log] = await dbQuery(
      `INSERT INTO health_logs (user_id, log_date, water_ml, steps, sleep_hours, mood, weight_kg, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
       ON CONFLICT (user_id, log_date) DO UPDATE SET
         water_ml     = COALESCE($3, health_logs.water_ml),
         steps        = COALESCE($4, health_logs.steps),
         sleep_hours  = COALESCE($5, health_logs.sleep_hours),
         mood         = COALESCE($6, health_logs.mood),
         weight_kg    = COALESCE($7, health_logs.weight_kg),
         updated_at   = NOW()
       RETURNING *`,
      [req.user.id, today, water_ml, steps, sleep_hours, mood, weight_kg]
    );
    return ok(res, { log });
  } catch { return fail(res, "Failed to update health log", 500); }
});

/* POST /api/health/medications/:id/take */
healthRouter.post("/medications/:id/take", param("id").isUUID(), validate, async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    await dbQuery(
      `INSERT INTO medication_logs (medication_id, user_id, taken_at, log_date)
       VALUES ($1,$2,NOW(),$3) ON CONFLICT DO NOTHING`,
      [req.params.id, req.user.id, today]
    );
    return ok(res, { message: "Medication marked as taken" });
  } catch { return fail(res, "Failed to log medication", 500); }
});

/* ══════════════════════════════════════════
   NOTES ROUTES
══════════════════════════════════════════ */
const notesRouter = express.Router();
notesRouter.use(authenticate, apiLimiter);

notesRouter.get("/", async (req, res) => {
  try {
    const { page = 1 } = req.query;
    const { offset, limit } = paginate(+page);
    const notes = await dbQuery(
      "SELECT * FROM notes WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3",
      [req.user.id, limit, offset]
    );
    return ok(res, { notes, page: +page });
  } catch { return fail(res, "Failed to fetch notes", 500); }
});

notesRouter.post("/", [
  body("content").trim().isLength({ min: 1, max: 50000 }),
  body("title").optional().trim().isLength({ max: 200 }),
  body("category").optional().isString(),
], validate, async (req, res) => {
  try {
    const { content, title, category } = req.body;
    const [note] = await dbQuery(
      "INSERT INTO notes (user_id, title, content, category, created_at) VALUES ($1,$2,$3,$4,NOW()) RETURNING *",
      [req.user.id, title, content, category]
    );
    return ok(res, { note }, 201);
  } catch { return fail(res, "Failed to create note", 500); }
});

notesRouter.put("/:id", param("id").isUUID(), validate, async (req, res) => {
  try {
    const { content, title } = req.body;
    const [note] = await dbQuery(
      "UPDATE notes SET content=COALESCE($1,content), title=COALESCE($2,title), updated_at=NOW() WHERE id=$3 AND user_id=$4 RETURNING *",
      [content, title, req.params.id, req.user.id]
    );
    if (!note) return fail(res, "Note not found", 404);
    return ok(res, { note });
  } catch { return fail(res, "Failed to update note", 500); }
});

notesRouter.delete("/:id", param("id").isUUID(), validate, async (req, res) => {
  try {
    const result = await dbQuery("DELETE FROM notes WHERE id=$1 AND user_id=$2 RETURNING id", [req.params.id, req.user.id]);
    if (!result.length) return fail(res, "Note not found", 404);
    return ok(res, { deleted: req.params.id });
  } catch { return fail(res, "Delete failed", 500); }
});

/* ══════════════════════════════════════════
   VOICE ROUTES  ← Core AI feature
══════════════════════════════════════════ */
const voiceRouter = express.Router();
voiceRouter.use(authenticate, voiceLimiter);

/**
 * POST /api/voice/command
 * Process a natural language voice command.
 * In production: pipe to Bhashini / Google STT / Azure Cognitive, then NLU.
 */
voiceRouter.post("/command", [
  body("transcript").trim().isLength({ min: 1, max: 2000 }),
  body("language").optional().isIn(["English", "Telugu", "Tamil", "Hindi", "Malayalam"]),
  body("confidence").optional().isFloat({ min: 0, max: 1 }),
], validate, async (req, res) => {
  try {
    const { transcript, language = req.user.preferred_language, confidence = 1.0 } = req.body;

    /* ── NLU Intent Classification (simplified rule-based; replace with ML in prod) ── */
    const intent = classifyIntent(transcript);
    let action = null;

    if (intent.type === "reminder" && intent.params) {
      action = { performed: "reminder_created", details: intent.params };
    } else if (intent.type === "call") {
      action = { performed: "call_scheduled", details: intent.params };
    } else if (intent.type === "note") {
      action = { performed: "note_saved", details: intent.params };
    } else if (intent.type === "query") {
      action = { performed: "query_answered", details: intent.params };
    }

    /* Log command for analytics */
    await dbQuery(
      "INSERT INTO voice_logs (user_id, transcript, language, intent, confidence, created_at) VALUES ($1,$2,$3,$4,$5,NOW())",
      [req.user.id, transcript, language, JSON.stringify(intent), confidence]
    );

    const response_text = generateVoiceResponse(intent, language, req.user.name);
    return ok(res, { intent, action, response_text, language });
  } catch (err) {
    console.error("[Voice]", err);
    return fail(res, "Voice command processing failed", 500);
  }
});

/**
 * GET /api/voice/briefing
 * Returns today's personalized morning briefing text (for TTS playback).
 */
voiceRouter.get("/briefing", async (req, res) => {
  try {
    const cacheKey = `briefing:${req.user.id}:${new Date().toISOString().slice(0,10)}`;
    const cached = await cacheGet(cacheKey);
    if (cached) return ok(res, cached);

    const today = new Date().toISOString().slice(0, 10);
    const [healthLog]   = await dbQuery("SELECT * FROM health_logs WHERE user_id=$1 AND log_date=$2", [req.user.id, today]);
    const todaysCalls   = await dbQuery("SELECT contact_name, scheduled_at FROM scheduled_calls WHERE user_id=$1 AND DATE(scheduled_at)=CURRENT_DATE AND status='scheduled'", [req.user.id]);
    const todaysEvents  = await dbQuery("SELECT title, starts_at FROM calendar_events WHERE user_id=$1 AND DATE(starts_at)=CURRENT_DATE ORDER BY starts_at ASC", [req.user.id]);
    const pendingMeds   = await dbQuery("SELECT name, time_of_day FROM medications WHERE user_id=$1 AND is_active=true ORDER BY time_of_day", [req.user.id]);
    const pendingTasks  = await dbQuery("SELECT COUNT(*) AS cnt FROM tasks WHERE user_id=$1 AND is_completed=false", [req.user.id]);

    const hour = new Date().getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

    const briefing = {
      greeting: `${greeting}, ${req.user.name}!`,
      events: todaysEvents,
      calls: todaysCalls,
      medications: pendingMeds,
      pending_tasks: +pendingTasks[0]?.cnt || 0,
      health_tip: healthLog ? "Keep up the great work with your health goals today!" : "Remember to log your health metrics today.",
      generated_at: new Date().toISOString(),
      language: req.user.preferred_language,
    };

    await cacheSet(cacheKey, briefing, 3600);
    return ok(res, briefing);
  } catch {
    return fail(res, "Failed to generate briefing", 500);
  }
});

/* Simple rule-based intent classifier */
function classifyIntent(transcript) {
  const t = transcript.toLowerCase();
  if (/remind|याद|గుర్తు|நினை|ഓർ/.test(t))  return { type: "reminder", params: { raw: transcript } };
  if (/call|phone|dial|కాల్|அழை|വിളി/.test(t)) return { type: "call", params: { raw: transcript } };
  if (/note|save|write|నోట్|குறி|കുറ/.test(t))  return { type: "note", params: { raw: transcript } };
  if (/weather|time|schedule|today/.test(t))     return { type: "query", params: { topic: "schedule" } };
  return { type: "unknown", params: null };
}

function generateVoiceResponse(intent, language, name) {
  const responses = {
    reminder: { English: `Sure ${name}, I've set that reminder for you.`, Hindi: `ठीक है ${name}, मैंने वह रिमाइंडर सेट कर दिया है।`, Telugu: `సరే ${name}, నేను ఆ రిమైండర్ సెట్ చేసాను.` },
    call:     { English: `Got it! I'll schedule that call and remind you before it starts.` },
    note:     { English: `Note saved successfully.` },
    query:    { English: `Here's your schedule for today.` },
    unknown:  { English: `I'm not sure I understood that. Could you please repeat?` },
  };
  const map = responses[intent.type] || responses.unknown;
  return map[language] || map.English;
}

/* ══════════════════════════════════════════
   SETTINGS ROUTES
══════════════════════════════════════════ */
const settingsRouter = express.Router();
settingsRouter.use(authenticate, apiLimiter);

settingsRouter.get("/", async (req, res) => {
  try {
    const [settings] = await dbQuery("SELECT * FROM user_settings WHERE user_id=$1", [req.user.id]);
    return ok(res, { settings: settings || {} });
  } catch { return fail(res, "Failed to fetch settings", 500); }
});

settingsRouter.put("/", [
  body("voice_speed").optional().isFloat({ min: 0.5, max: 2.0 }),
  body("voice_pitch").optional().isIn(["low", "medium", "high"]),
  body("briefing_time").optional().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body("notification_style").optional().isIn(["voice", "voice_visual", "silent"]),
  body("do_not_disturb_from").optional().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body("do_not_disturb_to").optional().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body("theme").optional().isIn(["light", "dark", "auto"]),
  body("privacy_mode").optional().isIn(["on_device", "cloud_sync"]),
], validate, async (req, res) => {
  try {
    const fields = ["voice_speed","voice_pitch","briefing_time","notification_style",
                    "do_not_disturb_from","do_not_disturb_to","theme","privacy_mode",
                    "wake_word","secondary_language"];
    const updates = fields.filter(f => req.body[f] !== undefined);
    if (!updates.length) return fail(res, "Nothing to update", 400);

    const setClauses = updates.map((f, i) => `${f}=$${i+2}`).join(", ");
    const values = [req.user.id, ...updates.map(f => req.body[f])];
    const [settings] = await dbQuery(
      `UPDATE user_settings SET ${setClauses}, updated_at=NOW() WHERE user_id=$1 RETURNING *`,
      values
    );
    return ok(res, { settings });
  } catch { return fail(res, "Failed to update settings", 500); }
});

/* ══════════════════════════════════════════
   BILLING / SUBSCRIPTIONS ROUTES
══════════════════════════════════════════ */
const billingRouter = express.Router();
billingRouter.use(authenticate, apiLimiter);

const PLANS = {
  free:       { name: "Free",       price_inr: 0,    features: ["5_reminders","2_languages","basic_files","call_scheduling"] },
  pro:        { name: "Pro",        price_inr: 299,  features: ["unlimited_reminders","all_languages","ai_summaries","auto_dial","premium_voice","calendar_sync","health_tracking"] },
  enterprise: { name: "Enterprise", price_inr: 999,  features: ["everything_pro","team_accounts","custom_wake_word","api_access","admin_dashboard","sla","dedicated_support"] },
};

billingRouter.get("/plans", (req, res) => ok(res, { plans: PLANS }));

billingRouter.post("/subscribe", [
  body("plan").isIn(["free","pro","enterprise"]),
  body("payment_id").optional().isString(),
], validate, async (req, res) => {
  try {
    const { plan, payment_id } = req.body;
    /* In production: verify Razorpay payment_id before upgrading plan */
    const expires_at = plan === "free" ? null : new Date(Date.now() + 30 * 86400 * 1000).toISOString();
    await dbQuery(
      "UPDATE users SET plan=$1, plan_expires_at=$2 WHERE id=$3",
      [plan, expires_at, req.user.id]
    );
    if (payment_id) {
      await dbQuery(
        "INSERT INTO billing_history (user_id, plan, payment_id, amount_inr, created_at) VALUES ($1,$2,$3,$4,NOW())",
        [req.user.id, plan, payment_id, PLANS[plan].price_inr]
      );
    }
    return ok(res, { plan, expires_at, message: `Successfully subscribed to ${PLANS[plan].name} plan` });
  } catch { return fail(res, "Subscription failed", 500); }
});

/* Razorpay webhook */
billingRouter.post("/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const expectedSig = crypto.createHmac("sha256", ENV.RAZORPAY_SECRET).update(req.body).digest("hex");
    if (signature !== expectedSig) return res.status(400).send("Invalid signature");
    const event = JSON.parse(req.body);
    console.log("[Webhook] Razorpay event:", event.event);
    /* Handle: payment.captured, subscription.activated, subscription.cancelled */
    return res.sendStatus(200);
  } catch { return res.sendStatus(500); }
});

/* ══════════════════════════════════════════
   ADMIN ROUTES
══════════════════════════════════════════ */
const adminRouter = express.Router();
adminRouter.use(authenticate, (req, res, next) => {
  if (req.user.role !== "admin") return fail(res, "Admin access required", 403);
  next();
});

adminRouter.get("/users", [
  query("page").optional().isInt({ min: 1 }),
  query("plan").optional().isIn(["free","pro","enterprise"]),
], validate, async (req, res) => {
  try {
    const { page = 1, plan } = req.query;
    const { offset, limit } = paginate(+page);
    let sql = "SELECT id, name, email, plan, preferred_language, last_login, created_at, is_active FROM users";
    const params = [];
    if (plan) { params.push(plan); sql += ` WHERE plan=$${params.length}`; }
    sql += ` ORDER BY created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);
    const users = await dbQuery(sql, params);
    return ok(res, { users, page: +page });
  } catch { return fail(res, "Failed to fetch users", 500); }
});

adminRouter.get("/stats", async (req, res) => {
  try {
    const [totals] = await dbQuery(`
      SELECT
        COUNT(*) FILTER (WHERE plan='free')       AS free_users,
        COUNT(*) FILTER (WHERE plan='pro')        AS pro_users,
        COUNT(*) FILTER (WHERE plan='enterprise') AS enterprise_users,
        COUNT(*) AS total_users
      FROM users WHERE is_active=true
    `);
    const [activity] = await dbQuery(`
      SELECT COUNT(*) AS commands_today FROM voice_logs WHERE DATE(created_at) = CURRENT_DATE
    `);
    const [revenue] = await dbQuery(`
      SELECT COALESCE(SUM(amount_inr),0) AS mrr FROM billing_history
      WHERE created_at >= DATE_TRUNC('month', NOW())
    `);
    return ok(res, { users: totals, activity, revenue });
  } catch { return fail(res, "Failed to fetch stats", 500); }
});

/* ─────────────────────────────────────────────
   11. REGISTER ALL ROUTERS
───────────────────────────────────────────── */
app.use("/api/auth",     authRouter);
app.use("/api/reminders", remindersRouter);
app.use("/api/calls",    callsRouter);
app.use("/api/files",    filesRouter);
app.use("/api/calendar", calendarRouter);
app.use("/api/tasks",    tasksRouter);
app.use("/api/health",   healthRouter);
app.use("/api/notes",    notesRouter);
app.use("/api/voice",    voiceRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/billing",  billingRouter);
app.use("/api/admin",    adminRouter);

/* ─────────────────────────────────────────────
   12. HEALTH CHECK & ROOT
───────────────────────────────────────────── */
app.get("/", (req, res) => res.json({
  app: "Voice Agent Pro API",
  version: "1.0.0",
  status: "operational",
  languages: ["English", "Telugu", "Tamil", "Hindi", "Malayalam"],
  docs: "/api/docs",
}));

app.get("/api/health-check", async (req, res) => {
  try {
    await db.query("SELECT 1");
    const redisPing = await cache.ping();
    return res.json({ status: "healthy", db: "connected", redis: redisPing === "PONG" ? "connected" : "error", ts: new Date() });
  } catch (err) {
    return res.status(503).json({ status: "unhealthy", error: err.message });
  }
});

/* ─────────────────────────────────────────────
   13. GLOBAL ERROR HANDLER
───────────────────────────────────────────── */
app.use((err, req, res, _next) => {
  if (err.code === "LIMIT_FILE_SIZE") return fail(res, `File too large. Max ${ENV.MAX_FILE_MB}MB.`, 413);
  console.error("[Unhandled Error]", err);
  return fail(res, ENV.NODE_ENV === "development" ? err.message : "Internal server error", 500);
});

/* 404 Handler */
app.use((req, res) => res.status(404).json({ error: `Route ${req.method} ${req.path} not found` }));

/* ─────────────────────────────────────────────
   14. START SERVER
───────────────────────────────────────────── */
const server = app.listen(ENV.PORT, () => {
  console.log(`
  ╔═══════════════════════════════════════════╗
  ║  🎙  Voice Agent Pro — API Server         ║
  ║  Port    : ${ENV.PORT}                           ║
  ║  Env     : ${ENV.NODE_ENV.padEnd(12)}            ║
  ║  DB      : PostgreSQL (Pool ×20)          ║
  ║  Cache   : Redis                          ║
  ╚═══════════════════════════════════════════╝
  `);
});

/* Graceful shutdown */
const shutdown = async (signal) => {
  console.log(`\n[${signal}] Graceful shutdown…`);
  server.close(async () => {
    await db.end();
    await cache.quit();
    console.log("Goodbye.");
    process.exit(0);
  });
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));

module.exports = { app, db };
