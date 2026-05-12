/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║   Voice Agent Pro — Background Worker / Cron Job Dispatcher     ║
 * ║   Handles: Reminders · Call Alerts · Health Check-ins           ║
 * ║   Schedule: Runs every minute via node-cron                     ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

"use strict";

require("dotenv").config();
const cron   = require("node-cron");
const { Pool } = require("pg");
const redis  = require("redis");

/* ── DB & Cache ── */
const db = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
const cache = redis.createClient({ url: process.env.REDIS_URL });
cache.connect();

const log = (tag, msg) => console.log(`[${new Date().toISOString()}] [${tag}] ${msg}`);

/* ══════════════════════════════════════════
   JOB 1: Fire Due Reminders (every minute)
══════════════════════════════════════════ */
cron.schedule("* * * * *", async () => {
  log("REMINDER", "Checking for due reminders…");
  try {
    const rows = await db.query(`
      SELECT r.*, u.name AS user_name, u.email, us.notification_style,
             us.do_not_disturb_from, us.do_not_disturb_to
      FROM reminders r
      JOIN users u ON u.id = r.user_id
      LEFT JOIN user_settings us ON us.user_id = r.user_id
      WHERE r.is_active = TRUE
        AND r.trigger_at <= NOW()
        AND r.trigger_at > NOW() - INTERVAL '2 minutes'
        AND (r.last_fired_at IS NULL OR r.last_fired_at < NOW() - INTERVAL '1 minute')
    `);

    for (const rem of rows.rows) {
      /* Respect Do Not Disturb window */
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;
      if (rem.do_not_disturb_from && rem.do_not_disturb_to) {
        if (hhmm >= rem.do_not_disturb_from && hhmm <= rem.do_not_disturb_to) {
          log("REMINDER", `Skipping (DND active): ${rem.title} for ${rem.user_name}`);
          continue;
        }
      }

      await fireReminder(rem);

      /* Update last_fired_at and increment counter */
      await db.query(
        "UPDATE reminders SET last_fired_at=NOW(), fired_count=fired_count+1 WHERE id=$1",
        [rem.id]
      );
    }
  } catch (err) {
    log("REMINDER:ERROR", err.message);
  }
});

/* ══════════════════════════════════════════
   JOB 2: Call Alerts (every minute)
══════════════════════════════════════════ */
cron.schedule("* * * * *", async () => {
  log("CALLS", "Checking upcoming calls…");
  try {
    /* 10-minute alert */
    const ten = await db.query(`
      SELECT sc.*, u.email, u.name
      FROM scheduled_calls sc JOIN users u ON u.id = sc.user_id
      WHERE sc.status='scheduled'
        AND sc.scheduled_at BETWEEN NOW() + INTERVAL '9 minutes' AND NOW() + INTERVAL '11 minutes'
        AND sc.reminded_10min = FALSE
    `);
    for (const call of ten.rows) {
      await sendCallAlert(call, 10);
      await db.query("UPDATE scheduled_calls SET reminded_10min=TRUE WHERE id=$1", [call.id]);
    }

    /* 1-minute alert */
    const one = await db.query(`
      SELECT sc.*, u.email, u.name
      FROM scheduled_calls sc JOIN users u ON u.id = sc.user_id
      WHERE sc.status='scheduled'
        AND sc.scheduled_at BETWEEN NOW() AND NOW() + INTERVAL '2 minutes'
        AND sc.reminded_1min = FALSE
    `);
    for (const call of one.rows) {
      await sendCallAlert(call, 1);
      await db.query("UPDATE scheduled_calls SET reminded_1min=TRUE WHERE id=$1", [call.id]);
    }

    /* Mark missed calls */
    await db.query(`
      UPDATE scheduled_calls
      SET status='missed', missed_at=NOW()
      WHERE status='scheduled' AND scheduled_at < NOW() - INTERVAL '5 minutes'
        AND reminded_1min = TRUE
    `);
  } catch (err) {
    log("CALLS:ERROR", err.message);
  }
});

/* ══════════════════════════════════════════
   JOB 3: Morning Briefing Cache Warm-up (6 AM daily)
══════════════════════════════════════════ */
cron.schedule("0 6 * * *", async () => {
  log("BRIEFING", "Warming up morning briefings for all active users…");
  try {
    const users = await db.query(`
      SELECT u.id, u.name, u.preferred_language, us.briefing_time
      FROM users u JOIN user_settings us ON us.user_id = u.id
      WHERE u.is_active = TRUE AND u.plan != 'free'
    `);
    for (const user of users.rows) {
      await cache.del(`briefing:${user.id}:${new Date().toISOString().slice(0,10)}`);
      log("BRIEFING", `Cleared stale briefing cache for ${user.name}`);
    }
  } catch (err) {
    log("BRIEFING:ERROR", err.message);
  }
});

/* ══════════════════════════════════════════
   JOB 4: Health Check-in Prompts (8 PM daily)
══════════════════════════════════════════ */
cron.schedule("0 20 * * *", async () => {
  log("HEALTH", "Sending evening health check-in prompts…");
  try {
    const today = new Date().toISOString().slice(0, 10);
    const users = await db.query(`
      SELECT u.id, u.name, u.email
      FROM users u
      LEFT JOIN health_logs hl ON hl.user_id=u.id AND hl.log_date=$1
      WHERE u.is_active=TRUE AND u.plan='pro' AND hl.id IS NULL
    `, [today]);
    for (const user of users.rows) {
      log("HEALTH", `Sending health check-in nudge to ${user.name}`);
      /* In production: send push notification or email */
    }
  } catch (err) {
    log("HEALTH:ERROR", err.message);
  }
});

/* ══════════════════════════════════════════
   JOB 5: Expire Plans (daily midnight)
══════════════════════════════════════════ */
cron.schedule("0 0 * * *", async () => {
  log("BILLING", "Checking expired subscriptions…");
  try {
    const result = await db.query(`
      UPDATE users SET plan='free', plan_expires_at=NULL
      WHERE plan != 'free' AND plan_expires_at < NOW()
      RETURNING id, name, email, plan
    `);
    log("BILLING", `Downgraded ${result.rowCount} expired subscriptions to Free`);
  } catch (err) {
    log("BILLING:ERROR", err.message);
  }
});

/* ══════════════════════════════════════════
   JOB 6: Cleanup old voice logs (weekly Sunday)
══════════════════════════════════════════ */
cron.schedule("0 2 * * 0", async () => {
  log("CLEANUP", "Archiving old voice logs (> 90 days)…");
  try {
    const result = await db.query(`DELETE FROM voice_logs WHERE created_at < NOW() - INTERVAL '90 days'`);
    log("CLEANUP", `Deleted ${result.rowCount} old voice log records`);
  } catch (err) {
    log("CLEANUP:ERROR", err.message);
  }
});

/* ─────────────────────────────────────────
   DISPATCH FUNCTIONS
───────────────────────────────────────────── */
async function fireReminder(rem) {
  const msg = buildReminderMessage(rem);
  log("FIRE", `Reminder: "${rem.title}" → ${rem.user_name} [${rem.language || "English"}]`);

  /* Push notification via FCM (production) */
  const tokens = await db.query(
    "SELECT token, platform FROM push_tokens WHERE user_id=$1 AND is_active=TRUE",
    [rem.user_id]
  );
  if (tokens.rows.length) {
    log("FCM", `Would push to ${tokens.rows.length} device(s): "${msg}"`);
    /* await fcm.sendMulticast({ tokens: tokens.rows.map(t => t.token), notification: { title: "Voice Agent Pro", body: msg } }); */
  }
}

async function sendCallAlert(call, minutesBefore) {
  log("ALERT", `Call alert (${minutesBefore}min): ${call.contact_name} @ ${call.scheduled_at} → ${call.name}`);
  const msg = minutesBefore === 1
    ? `Your call with ${call.contact_name} starts in 1 minute!`
    : `Reminder: Call with ${call.contact_name} in 10 minutes.`;
  /* In production: send push, SMS (Twilio), or in-app notification */
}

function buildReminderMessage(rem) {
  const messages = {
    medication: { English: `Time to take your medication: ${rem.title}`, Hindi: `दवाई लेने का समय: ${rem.title}`, Telugu: `మందు తీసుకోవాల్సిన సమయం: ${rem.title}` },
    meeting:    { English: `Upcoming meeting: ${rem.title}`, Hindi: `मीटिंग शुरू होने वाली है: ${rem.title}` },
    call:       { English: `Scheduled call: ${rem.title}` },
    task:       { English: `Task reminder: ${rem.title}` },
    birthday:   { English: `Birthday reminder: ${rem.title} 🎂` },
  };
  const lang = rem.language || "English";
  const type = rem.type || "custom";
  const map = messages[type] || { English: rem.title };
  return map[lang] || map.English || rem.title;
}

/* ─────────────────────────────────────────
   GRACEFUL SHUTDOWN
───────────────────────────────────────────── */
process.on("SIGTERM", async () => {
  log("WORKER", "Shutting down worker…");
  await db.end();
  await cache.quit();
  process.exit(0);
});

log("WORKER", "Voice Agent Pro Background Worker started. All cron jobs active.");
