"use strict";

const https        = require("https");
const fs           = require("fs");
const path         = require("path");
const express      = require("express");
const cors         = require("cors");
const helmet       = require("helmet");
const morgan       = require("morgan");
const rateLimit    = require("express-rate-limit");
const compression  = require("compression");
const bcrypt       = require("bcryptjs");
const jwt          = require("jsonwebtoken");
const crypto       = require("crypto");
const { body, param, query, validationResult } = require("express-validator");

/* ── Config ── */
const PORT       = 5443;
const JWT_SECRET = "vap_dev_jwt_secret_localhost_2025";
const JWT_EXP    = "15m";
const REFRESH_SECRET = "vap_dev_refresh_secret_localhost";
const REFRESH_EXP    = "7d";
const CERT_DIR   = path.join(__dirname, "..", "certs");

/* ── In-memory stores ── */
const db = {
  users:          new Map(),
  settings:       new Map(),
  reminders:      new Map(),
  calls:          new Map(),
  calendar:       new Map(),
  tasks:          new Map(),
  notes:          new Map(),
  healthLogs:     new Map(),
  voiceLogs:      [],
  billingHistory: [],
  resetTokens:    new Map(),
  blacklist:      new Set(),
};

const uuid = () => crypto.randomUUID();
const now  = () => new Date().toISOString();

/* ── Express app ── */
const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: "*", credentials: true, methods: ["GET","POST","PUT","PATCH","DELETE","OPTIONS"] }));
app.use(compression());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));

/* ── Rate limiters ── */
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50, standardHeaders: true, legacyHeaders: false });
const apiLimiter  = rateLimit({ windowMs: 60 * 1000,      max: 300, standardHeaders: true, legacyHeaders: false });

/* ── Validation helper ── */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });
  next();
};

/* ── JWT helpers ── */
const generateTokens = (user) => {
  const payload = { id: user.id, email: user.email, plan: user.plan, name: user.name };
  return {
    accessToken:  jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXP }),
    refreshToken: jwt.sign({ id: user.id }, REFRESH_SECRET, { expiresIn: REFRESH_EXP }),
  };
};

const authenticate = (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: "Authentication required" });
    const token = header.split(" ")[1];
    if (db.blacklist.has(token)) return res.status(401).json({ error: "Token revoked" });
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    const msg = err.name === "TokenExpiredError" ? "Token expired" : "Invalid token";
    return res.status(401).json({ error: msg });
  }
};

const ok   = (res, data, code = 200) => res.status(code).json({ success: true, ...data });
const fail = (res, msg, code = 400)  => res.status(code).json({ success: false, error: msg });
const paginate = (page = 1, limit = 20) => ({ offset: (page - 1) * limit, limit: Math.min(limit, 100) });
const userRows = (map) => Array.from(map.values());

/* ════════════════════════════════════
   AUTH
════════════════════════════════════ */
const authRouter = express.Router();

authRouter.post("/register", authLimiter, [
  body("name").trim().isLength({ min: 2, max: 80 }),
  body("email").isEmail().normalizeEmail(),
  body("password").isLength({ min: 8 }),
  body("language").optional().isIn(["English","Telugu","Tamil","Hindi","Malayalam"]),
], validate, async (req, res) => {
  try {
    const { name, email, password, language = "English" } = req.body;
    const existing = [...db.users.values()].find(u => u.email === email);
    if (existing) return fail(res, "Email already registered", 409);
    const id = uuid();
    const user = { id, name, email, password_hash: await bcrypt.hash(password, 10), plan: "free", preferred_language: language, is_active: true, created_at: now() };
    db.users.set(id, user);
    db.settings.set(id, { user_id: id, theme: "dark", voice_speed: 1, notification_style: "voice_visual" });
    const { password_hash, ...safe } = user;
    return ok(res, { user: safe, ...generateTokens(user) }, 201);
  } catch (err) {
    console.error("[Register]", err);
    return fail(res, "Registration failed", 500);
  }
});

authRouter.post("/login", authLimiter, [
  body("email").isEmail().normalizeEmail(),
  body("password").notEmpty(),
], validate, async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = [...db.users.values()].find(u => u.email === email);
    if (!user || !user.is_active) return fail(res, "Invalid credentials", 401);
    if (!await bcrypt.compare(password, user.password_hash)) return fail(res, "Invalid credentials", 401);
    db.users.set(user.id, { ...user, last_login: now() });
    const { password_hash, ...safe } = user;
    return ok(res, { user: safe, ...generateTokens(user) });
  } catch (err) {
    console.error("[Login]", err);
    return fail(res, "Login failed", 500);
  }
});

authRouter.post("/refresh", (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return fail(res, "Refresh token required", 401);
    const decoded = jwt.verify(refreshToken, REFRESH_SECRET);
    const user = db.users.get(decoded.id);
    if (!user) return fail(res, "User not found", 401);
    return ok(res, generateTokens(user));
  } catch {
    return fail(res, "Invalid or expired refresh token", 401);
  }
});

authRouter.post("/logout", authenticate, (req, res) => {
  const token = req.headers.authorization.split(" ")[1];
  db.blacklist.add(token);
  return ok(res, { message: "Logged out successfully" });
});

authRouter.get("/me", authenticate, (req, res) => {
  const user = db.users.get(req.user.id);
  if (!user) return fail(res, "User not found", 404);
  const { password_hash, ...safe } = user;
  return ok(res, { user: safe });
});

authRouter.put("/me", authenticate, [
  body("name").optional().trim().isLength({ min: 2, max: 80 }),
  body("preferred_language").optional().isIn(["English","Telugu","Tamil","Hindi","Malayalam"]),
], validate, (req, res) => {
  const user = db.users.get(req.user.id);
  if (!user) return fail(res, "User not found", 404);
  const updated = { ...user, ...req.body, updated_at: now() };
  db.users.set(req.user.id, updated);
  const { password_hash, ...safe } = updated;
  return ok(res, { user: safe });
});

authRouter.post("/forgot-password", authLimiter, [body("email").isEmail().normalizeEmail()], validate, (req, res) => {
  const user = [...db.users.values()].find(u => u.email === req.body.email);
  if (user) {
    const token = crypto.randomBytes(32).toString("hex");
    db.resetTokens.set(token, { userId: user.id, exp: Date.now() + 15 * 60 * 1000 });
    console.log(`[Password Reset] Token: ${token}`);
  }
  return ok(res, { message: "If that email exists, a reset link has been sent." });
});

authRouter.post("/reset-password", authLimiter, [
  body("token").notEmpty(),
  body("password").isLength({ min: 8 }),
], validate, async (req, res) => {
  const entry = db.resetTokens.get(req.body.token);
  if (!entry || entry.exp < Date.now()) return fail(res, "Invalid or expired reset token", 400);
  const user = db.users.get(entry.userId);
  if (!user) return fail(res, "User not found", 404);
  db.users.set(user.id, { ...user, password_hash: await bcrypt.hash(req.body.password, 10) });
  db.resetTokens.delete(req.body.token);
  return ok(res, { message: "Password reset successful" });
});

/* ════════════════════════════════════
   REMINDERS
════════════════════════════════════ */
const remindersRouter = express.Router();
remindersRouter.use(authenticate, apiLimiter);

const REMINDER_TYPES = ["medication","meeting","birthday","task","location","recurring","call","custom"];
const PRIORITIES     = ["high","medium","low"];

remindersRouter.get("/", validate, (req, res) => {
  const { page = 1, type, active } = req.query;
  const { offset, limit } = paginate(+page);
  let rows = userRows(db.reminders).filter(r => r.user_id === req.user.id);
  if (type)             rows = rows.filter(r => r.type === type);
  if (active !== undefined) rows = rows.filter(r => r.is_active === (active === "true"));
  rows.sort((a, b) => (a.trigger_at || "").localeCompare(b.trigger_at || ""));
  return ok(res, { reminders: rows.slice(offset, offset + limit), page: +page, limit });
});

remindersRouter.post("/", [
  body("title").trim().isLength({ min: 1, max: 200 }),
  body("type").isIn(REMINDER_TYPES),
  body("trigger_at").optional().isISO8601(),
  body("priority").optional().isIn(PRIORITIES),
  body("notes").optional().isLength({ max: 1000 }),
], validate, (req, res) => {
  const { title, type, trigger_at, recurrence, priority = "medium", language, notes } = req.body;
  const rem = { id: uuid(), user_id: req.user.id, title, type, trigger_at: trigger_at || null, recurrence, priority, language: language || req.user.preferred_language, notes, is_active: true, created_at: now() };
  db.reminders.set(rem.id, rem);
  return ok(res, { reminder: rem }, 201);
});

remindersRouter.get("/:id", (req, res) => {
  const rem = db.reminders.get(req.params.id);
  if (!rem || rem.user_id !== req.user.id) return fail(res, "Reminder not found", 404);
  return ok(res, { reminder: rem });
});

remindersRouter.put("/:id", [
  body("title").optional().trim().isLength({ min: 1, max: 200 }),
  body("priority").optional().isIn(PRIORITIES),
], validate, (req, res) => {
  const rem = db.reminders.get(req.params.id);
  if (!rem || rem.user_id !== req.user.id) return fail(res, "Reminder not found", 404);
  const updated = { ...rem, ...req.body, updated_at: now() };
  db.reminders.set(rem.id, updated);
  return ok(res, { reminder: updated });
});

remindersRouter.patch("/:id/toggle", (req, res) => {
  const rem = db.reminders.get(req.params.id);
  if (!rem || rem.user_id !== req.user.id) return fail(res, "Reminder not found", 404);
  const updated = { ...rem, is_active: !rem.is_active, updated_at: now() };
  db.reminders.set(rem.id, updated);
  return ok(res, { reminder: updated });
});

remindersRouter.delete("/:id", (req, res) => {
  const rem = db.reminders.get(req.params.id);
  if (!rem || rem.user_id !== req.user.id) return fail(res, "Reminder not found", 404);
  db.reminders.delete(req.params.id);
  return ok(res, { deleted: req.params.id });
});

/* ════════════════════════════════════
   CALLS
════════════════════════════════════ */
const callsRouter = express.Router();
callsRouter.use(authenticate, apiLimiter);

callsRouter.get("/", (req, res) => {
  const { page = 1, status } = req.query;
  const { offset, limit } = paginate(+page);
  let rows = userRows(db.calls).filter(c => c.user_id === req.user.id);
  if (status) rows = rows.filter(c => c.status === status);
  rows.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  return ok(res, { calls: rows.slice(offset, offset + limit), page: +page, limit });
});

callsRouter.post("/", [
  body("contact_name").trim().isLength({ min: 1, max: 100 }),
  body("scheduled_at").isISO8601(),
  body("purpose").optional().isLength({ max: 500 }),
], validate, (req, res) => {
  const { contact_name, contact_phone, scheduled_at, purpose, recurrence } = req.body;
  const call = { id: uuid(), user_id: req.user.id, contact_name, contact_phone, scheduled_at, purpose, recurrence, status: "scheduled", created_at: now() };
  db.calls.set(call.id, call);
  return ok(res, { call }, 201);
});

/* ════════════════════════════════════
   CALENDAR
════════════════════════════════════ */
const calendarRouter = express.Router();
calendarRouter.use(authenticate, apiLimiter);

calendarRouter.get("/", (req, res) => {
  const { from, to } = req.query;
  let events = userRows(db.calendar).filter(e => e.user_id === req.user.id);
  if (from) events = events.filter(e => e.starts_at >= from);
  if (to)   events = events.filter(e => e.starts_at <= to);
  events.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return ok(res, { events });
});

calendarRouter.post("/", [
  body("title").trim().isLength({ min: 1, max: 200 }),
  body("starts_at").isISO8601(),
  body("ends_at").optional().isISO8601(),
  body("type").optional().isIn(["meeting","appointment","birthday","task","holiday","personal"]),
], validate, (req, res) => {
  const { title, starts_at, ends_at, location, type = "personal", color, notes, recurrence } = req.body;
  const event = { id: uuid(), user_id: req.user.id, title, starts_at, ends_at, location, type, color, notes, recurrence, created_at: now() };
  db.calendar.set(event.id, event);
  return ok(res, { event }, 201);
});

calendarRouter.put("/:id", (req, res) => {
  const event = db.calendar.get(req.params.id);
  if (!event || event.user_id !== req.user.id) return fail(res, "Event not found", 404);
  const updated = { ...event, ...req.body, updated_at: now() };
  db.calendar.set(event.id, updated);
  return ok(res, { event: updated });
});

calendarRouter.delete("/:id", (req, res) => {
  const event = db.calendar.get(req.params.id);
  if (!event || event.user_id !== req.user.id) return fail(res, "Event not found", 404);
  db.calendar.delete(req.params.id);
  return ok(res, { deleted: req.params.id });
});

/* ════════════════════════════════════
   TASKS
════════════════════════════════════ */
const tasksRouter = express.Router();
tasksRouter.use(authenticate, apiLimiter);

tasksRouter.get("/", (req, res) => {
  const { page = 1, completed } = req.query;
  const { offset, limit } = paginate(+page);
  let rows = userRows(db.tasks).filter(t => t.user_id === req.user.id);
  if (completed !== undefined) rows = rows.filter(t => t.is_completed === (completed === "true"));
  rows.sort((a, b) => (a.due_date || "").localeCompare(b.due_date || ""));
  return ok(res, { tasks: rows.slice(offset, offset + limit), page: +page });
});

tasksRouter.post("/", [
  body("title").trim().isLength({ min: 1, max: 300 }),
  body("due_date").optional().isISO8601(),
  body("priority").optional().isIn(PRIORITIES),
], validate, (req, res) => {
  const { title, due_date, priority = "medium", notes } = req.body;
  const task = { id: uuid(), user_id: req.user.id, title, due_date, priority, notes, is_completed: false, created_at: now() };
  db.tasks.set(task.id, task);
  return ok(res, { task }, 201);
});

tasksRouter.patch("/:id/complete", (req, res) => {
  const task = db.tasks.get(req.params.id);
  if (!task || task.user_id !== req.user.id) return fail(res, "Task not found", 404);
  const updated = { ...task, is_completed: true, completed_at: now() };
  db.tasks.set(task.id, updated);
  return ok(res, { task: updated });
});

tasksRouter.delete("/:id", (req, res) => {
  const task = db.tasks.get(req.params.id);
  if (!task || task.user_id !== req.user.id) return fail(res, "Task not found", 404);
  db.tasks.delete(req.params.id);
  return ok(res, { deleted: req.params.id });
});

/* ════════════════════════════════════
   NOTES
════════════════════════════════════ */
const notesRouter = express.Router();
notesRouter.use(authenticate, apiLimiter);

notesRouter.get("/", (req, res) => {
  const { page = 1 } = req.query;
  const { offset, limit } = paginate(+page);
  const rows = userRows(db.notes)
    .filter(n => n.user_id === req.user.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return ok(res, { notes: rows.slice(offset, offset + limit), page: +page });
});

notesRouter.post("/", [
  body("content").trim().isLength({ min: 1, max: 50000 }),
  body("title").optional().trim().isLength({ max: 200 }),
], validate, (req, res) => {
  const { content, title, category } = req.body;
  const note = { id: uuid(), user_id: req.user.id, title, content, category, created_at: now() };
  db.notes.set(note.id, note);
  return ok(res, { note }, 201);
});

notesRouter.put("/:id", (req, res) => {
  const note = db.notes.get(req.params.id);
  if (!note || note.user_id !== req.user.id) return fail(res, "Note not found", 404);
  const updated = { ...note, ...req.body, updated_at: now() };
  db.notes.set(note.id, updated);
  return ok(res, { note: updated });
});

notesRouter.delete("/:id", (req, res) => {
  const note = db.notes.get(req.params.id);
  if (!note || note.user_id !== req.user.id) return fail(res, "Note not found", 404);
  db.notes.delete(req.params.id);
  return ok(res, { deleted: req.params.id });
});

/* ════════════════════════════════════
   HEALTH
════════════════════════════════════ */
const healthRouter = express.Router();
healthRouter.use(authenticate, apiLimiter);

healthRouter.get("/", (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const key   = `${req.user.id}:${today}`;
  const summary = db.healthLogs.get(key) || null;
  return ok(res, { summary, date: today });
});

healthRouter.put("/", [
  body("water_ml").optional().isInt({ min: 0, max: 10000 }),
  body("steps").optional().isInt({ min: 0 }),
  body("sleep_hours").optional().isFloat({ min: 0, max: 24 }),
  body("mood").optional().isIn(["great","good","okay","bad","terrible"]),
], validate, (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const key   = `${req.user.id}:${today}`;
  const existing = db.healthLogs.get(key) || { user_id: req.user.id, log_date: today };
  const updated = { ...existing, ...req.body, updated_at: now() };
  db.healthLogs.set(key, updated);
  return ok(res, { log: updated });
});

/* ════════════════════════════════════
   VOICE
════════════════════════════════════ */
const voiceRouter = express.Router();
voiceRouter.use(authenticate);

function classifyIntent(t) {
  const s = t.toLowerCase();
  if (/remind|याद|గుర్తు|நினை|ഓർ/.test(s))  return { type: "reminder", params: { raw: t } };
  if (/call|phone|dial|కాల్|அழை|വിളി/.test(s)) return { type: "call",     params: { raw: t } };
  if (/note|save|write|నోట్|குறி|കുറ/.test(s))  return { type: "note",     params: { raw: t } };
  if (/weather|time|schedule|today/.test(s))    return { type: "query",    params: { topic: "schedule" } };
  return { type: "unknown", params: null };
}

function voiceReply(intent, language, name) {
  const map = {
    reminder: { English: `Sure ${name}, reminder set!`, Hindi: `ठीक है ${name}, रिमाइंडर सेट हो गया।`, Telugu: `సరే ${name}, రిమైండర్ సెట్ అయింది.` },
    call:     { English: `Call scheduled and you'll be reminded before it starts.` },
    note:     { English: `Note saved successfully.` },
    query:    { English: `Here's your schedule for today.` },
    unknown:  { English: `I'm not sure I understood. Could you repeat?` },
  };
  const r = map[intent.type] || map.unknown;
  return r[language] || r.English;
}

voiceRouter.post("/command", [
  body("transcript").trim().isLength({ min: 1, max: 2000 }),
  body("language").optional().isIn(["English","Telugu","Tamil","Hindi","Malayalam"]),
], validate, (req, res) => {
  const { transcript, language = req.user.preferred_language || "English", confidence = 1.0 } = req.body;
  const intent = classifyIntent(transcript);
  db.voiceLogs.push({ user_id: req.user.id, transcript, language, intent, confidence, created_at: now() });
  const response_text = voiceReply(intent, language, req.user.name);
  return ok(res, { intent, response_text, language });
});

voiceRouter.get("/briefing", (req, res) => {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Date().toISOString().slice(0, 10);
  const events  = userRows(db.calendar).filter(e => e.user_id === req.user.id && e.starts_at?.startsWith(today));
  const calls   = userRows(db.calls).filter(c => c.user_id === req.user.id && c.scheduled_at?.startsWith(today) && c.status === "scheduled");
  const pending = userRows(db.tasks).filter(t => t.user_id === req.user.id && !t.is_completed).length;
  return ok(res, {
    greeting: `${greeting}, ${req.user.name}!`,
    events, calls,
    pending_tasks: pending,
    health_tip: "Remember to log your health metrics today.",
    generated_at: now(),
    language: req.user.preferred_language || "English",
  });
});

/* ════════════════════════════════════
   SETTINGS
════════════════════════════════════ */
const settingsRouter = express.Router();
settingsRouter.use(authenticate, apiLimiter);

settingsRouter.get("/", (req, res) => {
  return ok(res, { settings: db.settings.get(req.user.id) || {} });
});

settingsRouter.put("/", (req, res) => {
  const current = db.settings.get(req.user.id) || { user_id: req.user.id };
  const updated = { ...current, ...req.body, updated_at: now() };
  db.settings.set(req.user.id, updated);
  return ok(res, { settings: updated });
});

/* ════════════════════════════════════
   BILLING
════════════════════════════════════ */
const PLANS = {
  free:       { name: "Free",       price_inr: 0,   features: ["5 reminders","2 languages","basic files","call scheduling"] },
  pro:        { name: "Pro",        price_inr: 299, features: ["Unlimited reminders","All languages","AI summaries","Auto dial","Calendar sync","Health tracking"] },
  enterprise: { name: "Enterprise", price_inr: 999, features: ["Everything in Pro","Team accounts","Custom wake word","API access","Admin dashboard","SLA","Dedicated support"] },
};

const billingRouter = express.Router();
billingRouter.use(authenticate, apiLimiter);

billingRouter.get("/plans", (req, res) => ok(res, { plans: PLANS }));

billingRouter.post("/subscribe", [
  body("plan").isIn(["free","pro","enterprise"]),
], validate, (req, res) => {
  const { plan } = req.body;
  const user = db.users.get(req.user.id);
  const expires_at = plan === "free" ? null : new Date(Date.now() + 30 * 86400 * 1000).toISOString();
  db.users.set(req.user.id, { ...user, plan, plan_expires_at: expires_at });
  return ok(res, { plan, expires_at, message: `Successfully subscribed to ${PLANS[plan].name} plan` });
});

/* ════════════════════════════════════
   REGISTER ROUTERS
════════════════════════════════════ */
app.use("/api/auth",      authRouter);
app.use("/api/reminders", remindersRouter);
app.use("/api/calls",     callsRouter);
app.use("/api/calendar",  calendarRouter);
app.use("/api/tasks",     tasksRouter);
app.use("/api/notes",     notesRouter);
app.use("/api/health",    healthRouter);
app.use("/api/voice",     voiceRouter);
app.use("/api/settings",  settingsRouter);
app.use("/api/billing",   billingRouter);

/* ── Health check & root ── */
app.get("/", (req, res) => res.json({ app: "Voice Agent Pro API", version: "1.0.0", status: "operational", mode: "in-memory-dev" }));
app.get("/api/health-check", (req, res) => res.json({ status: "healthy", db: "in-memory", redis: "n/a", ts: new Date() }));

/* ── Error handler ── */
app.use((err, req, res, _next) => {
  console.error("[Error]", err);
  return fail(res, process.env.NODE_ENV === "development" ? err.message : "Internal server error", 500);
});
app.use((req, res) => res.status(404).json({ error: `Route ${req.method} ${req.path} not found` }));

/* ── HTTPS server ── */
const server = https.createServer(
  { key: fs.readFileSync(path.join(CERT_DIR, "key.pem")), cert: fs.readFileSync(path.join(CERT_DIR, "cert.pem")) },
  app
);

server.listen(PORT, () => {
  console.log(`
  ╔═══════════════════════════════════════════════╗
  ║  Voice Agent Pro — Backend API (HTTPS)        ║
  ║  https://localhost:${PORT}                      ║
  ║  Mode: In-Memory (no DB/Redis required)       ║
  ╚═══════════════════════════════════════════════╝
  `);
});

process.on("SIGTERM", () => { server.close(() => process.exit(0)); });
process.on("SIGINT",  () => { server.close(() => process.exit(0)); });

module.exports = { app };
