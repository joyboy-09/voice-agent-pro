import React, { useState, useEffect, useRef } from "react";

/* Helper — must be defined before components use it */
const var_radius = () => "var(--radius)";

/* ─── GLOBAL STYLES ─── */
const GlobalStyles = () => (
  <style>{`
    @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@300;400;500;600;700&display=swap');

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :root {
      --bg0: #06070F;
      --bg1: #0B0D1C;
      --bg2: #101328;
      --bg3: #161930;
      --card: rgba(255,255,255,0.04);
      --card-border: rgba(255,255,255,0.08);
      --gold: #F7C35F;
      --gold-dim: rgba(247,195,95,0.15);
      --blue: #5B9BF7;
      --blue-dim: rgba(91,155,247,0.15);
      --teal: #3DD6C0;
      --teal-dim: rgba(61,214,192,0.12);
      --coral: #F76E6E;
      --text1: #EEF0FF;
      --text2: #9BA3C4;
      --text3: #5C6380;
      --radius: 14px;
      --radius-sm: 8px;
      --font-display: 'Syne', sans-serif;
      --font-body: 'Plus Jakarta Sans', sans-serif;
    }

    body { background: var(--bg0); color: var(--text1); font-family: var(--font-body); overflow-x: hidden; }
    * { scrollbar-width: thin; scrollbar-color: var(--bg3) transparent; }
    ::-webkit-scrollbar { width: 4px; }
    ::-webkit-scrollbar-thumb { background: var(--bg3); border-radius: 2px; }

    @keyframes pulse-ring {
      0% { transform: scale(1); opacity: 0.6; }
      100% { transform: scale(2.2); opacity: 0; }
    }
    @keyframes wave-bar {
      0%, 100% { transform: scaleY(0.3); }
      50% { transform: scaleY(1); }
    }
    @keyframes float-orb {
      0%, 100% { transform: translateY(0px) rotate(0deg); }
      50% { transform: translateY(-24px) rotate(8deg); }
    }
    @keyframes ticker {
      0% { transform: translateX(0); }
      100% { transform: translateX(-50%); }
    }
    @keyframes glow-in {
      from { opacity: 0; transform: translateY(30px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes spin-slow {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes blink {
      0%, 100% { opacity: 1; } 50% { opacity: 0; }
    }
    @keyframes shimmer {
      0% { background-position: -200% center; }
      100% { background-position: 200% center; }
    }
    @keyframes slide-in-left {
      from { transform: translateX(-20px); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }

    .animate-in { animation: glow-in 0.6s ease forwards; }
    .animate-slide { animation: slide-in-left 0.4s ease forwards; }

    .glass {
      background: var(--card);
      border: 1px solid var(--card-border);
      backdrop-filter: blur(12px);
    }
    .gold-text {
      background: linear-gradient(135deg, #F7C35F, #F4A527);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }
    .blue-text {
      background: linear-gradient(135deg, #7BB8FF, #4F8EF7);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }
    .teal-text {
      background: linear-gradient(135deg, #3DD6C0, #1BBBA6);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }

    /* Buttons */
    .btn-primary {
      background: linear-gradient(135deg, #F7C35F, #F4A527);
      color: #0B0D1C;
      border: none;
      border-radius: 50px;
      padding: 14px 32px;
      font-family: var(--font-body);
      font-weight: 700;
      font-size: 15px;
      cursor: pointer;
      transition: all 0.25s;
      letter-spacing: 0.3px;
    }
    .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 8px 32px rgba(247,195,95,0.35); }
    .btn-secondary {
      background: transparent;
      color: var(--text1);
      border: 1px solid var(--card-border);
      border-radius: 50px;
      padding: 13px 28px;
      font-family: var(--font-body);
      font-weight: 500;
      font-size: 15px;
      cursor: pointer;
      transition: all 0.25s;
    }
    .btn-secondary:hover { border-color: var(--gold); color: var(--gold); }
    .btn-icon {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 50%;
      width: 40px; height: 40px;
      display: flex; align-items: center; justify-content: center;
      cursor: pointer;
      transition: all 0.2s;
      color: var(--text2);
    }
    .btn-icon:hover { border-color: var(--gold); color: var(--gold); }

    /* Sidebar nav */
    .nav-item {
      display: flex; align-items: center; gap: 12px;
      padding: 11px 14px; border-radius: var(--radius-sm);
      cursor: pointer; transition: all 0.2s;
      color: var(--text2); font-size: 14px; font-weight: 500;
      position: relative;
    }
    .nav-item:hover { background: var(--card); color: var(--text1); }
    .nav-item.active { background: var(--gold-dim); color: var(--gold); }
    .nav-item.active::before {
      content: '';
      position: absolute; left: 0; top: 50%;
      transform: translateY(-50%);
      width: 3px; height: 60%;
      background: var(--gold); border-radius: 0 3px 3px 0;
    }

    /* Feature card hover */
    .feature-card {
      transition: all 0.3s;
      cursor: default;
    }
    .feature-card:hover {
      transform: translateY(-4px);
      border-color: rgba(247,195,95,0.3) !important;
    }

    /* Input */
    input, select, textarea {
      background: var(--bg2);
      border: 1px solid var(--card-border);
      color: var(--text1);
      border-radius: var(--radius-sm);
      padding: 10px 14px;
      font-family: var(--font-body);
      font-size: 14px;
      outline: none;
      transition: border-color 0.2s;
    }
    input:focus, select:focus { border-color: var(--gold); }

    /* Badge */
    .badge {
      display: inline-flex; align-items: center;
      padding: 4px 12px; border-radius: 50px;
      font-size: 11px; font-weight: 600; letter-spacing: 0.5px;
      text-transform: uppercase;
    }
    .badge-gold { background: var(--gold-dim); color: var(--gold); border: 1px solid rgba(247,195,95,0.2); }
    .badge-blue { background: var(--blue-dim); color: var(--blue); border: 1px solid rgba(91,155,247,0.2); }
    .badge-teal { background: var(--teal-dim); color: var(--teal); border: 1px solid rgba(61,214,192,0.2); }
    .badge-coral { background: rgba(247,110,110,0.12); color: var(--coral); border: 1px solid rgba(247,110,110,0.2); }

    /* Scrollable */
    .scroll-y { overflow-y: auto; }
    .scroll-y::-webkit-scrollbar { width: 3px; }

    /* Pricing card glow */
    .pricing-featured {
      border: 1px solid rgba(247,195,95,0.4) !important;
      position: relative;
    }
    .pricing-featured::before {
      content: '';
      position: absolute; inset: -1px;
      border-radius: 15px;
      background: linear-gradient(135deg, rgba(247,195,95,0.15), transparent, rgba(91,155,247,0.1));
      pointer-events: none;
    }
  `}</style>
);

/* ─── ICONS (SVG) ─── */
const Icon = ({ name, size = 20, color = "currentColor" }) => {
  const icons = {
    mic: <path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3zM5 10a7 7 0 0 0 14 0M12 19v3M9 22h6"/>,
    phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.19 12 19.79 19.79 0 0 1 1.15 3.5 2 2 0 0 1 3.12 1.5h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 21 16.92z"/>,
    bell: <><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></>,
    calendar: <><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>,
    folder: <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></>,
    home: <><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></>,
    check: <polyline points="20 6 9 12 4 9"/>,
    user: <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></>,
    plus: <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
    globe: <><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></>,
    zap: <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>,
    shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>,
    brain: <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.44-4.14L9.5 2M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.44-4.14L14.5 2"/>,
    music: <><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></>,
    shopping: <><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></>,
    clock: <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
    eye: <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>,
    trash: <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></>,
    menu: <><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></>,
    x: <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    sun: <><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></>,
    heart: <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>,
    star: <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>,
    arrow_right: <><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></>,
    check_circle: <><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></>,
    activity: <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>,
    news: <><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {icons[name]}
    </svg>
  );
};

/* ─── VOICE WAVE COMPONENT ─── */
const VoiceWave = ({ active, size = "md" }) => {
  const bars = size === "lg" ? 16 : 8;
  const heights = [0.3, 0.6, 0.9, 0.7, 1.0, 0.8, 0.5, 0.7, 0.9, 0.4, 0.8, 0.6, 1.0, 0.7, 0.5, 0.4];
  const barW = size === "lg" ? 5 : 3;
  const gap = size === "lg" ? 5 : 3;
  const maxH = size === "lg" ? 48 : 28;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: `${gap}px` }}>
      {Array.from({ length: bars }).map((_, i) => (
        <div key={i} style={{
          width: barW, borderRadius: barW,
          background: active ? "var(--gold)" : "var(--text3)",
          height: active ? maxH * heights[i] : maxH * 0.2,
          transformOrigin: "center",
          animation: active ? `wave-bar ${0.6 + (i % 4) * 0.15}s ease-in-out infinite` : "none",
          animationDelay: `${i * 0.05}s`,
          transition: "background 0.3s, height 0.3s",
        }} />
      ))}
    </div>
  );
};

/* ─── VOICE BUTTON ─── */
const VoiceButton = ({ active, onToggle }) => (
  <div style={{ position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
    {active && [1.4, 1.8, 2.2].map((s, i) => (
      <div key={i} style={{
        position: "absolute", inset: 0,
        borderRadius: "50%",
        border: "2px solid rgba(247,195,95,0.4)",
        animation: `pulse-ring 2s ease-out infinite`,
        animationDelay: `${i * 0.5}s`,
        pointerEvents: "none",
      }} />
    ))}
    <button onClick={onToggle} style={{
      width: 80, height: 80,
      borderRadius: "50%",
      border: "none",
      background: active
        ? "linear-gradient(135deg, #F7C35F, #F4A527)"
        : "linear-gradient(135deg, rgba(247,195,95,0.2), rgba(244,165,39,0.1))",
      cursor: "pointer",
      display: "flex", alignItems: "center", justifyContent: "center",
      transition: "all 0.3s",
      boxShadow: active ? "0 0 40px rgba(247,195,95,0.5)" : "none",
    }}>
      <Icon name="mic" size={28} color={active ? "#0B0D1C" : "#F7C35F"} />
    </button>
  </div>
);

/* ─── ORBS BACKGROUND ─── */
const Orbs = () => (
  <div style={{ position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}>
    <div style={{
      position: "absolute", width: 600, height: 600,
      borderRadius: "50%",
      background: "radial-gradient(circle, rgba(247,195,95,0.06) 0%, transparent 70%)",
      top: "5%", left: "-10%",
      animation: "float-orb 8s ease-in-out infinite",
    }} />
    <div style={{
      position: "absolute", width: 500, height: 500,
      borderRadius: "50%",
      background: "radial-gradient(circle, rgba(91,155,247,0.07) 0%, transparent 70%)",
      top: "40%", right: "-10%",
      animation: "float-orb 10s ease-in-out infinite reverse",
    }} />
    <div style={{
      position: "absolute", width: 400, height: 400,
      borderRadius: "50%",
      background: "radial-gradient(circle, rgba(61,214,192,0.05) 0%, transparent 70%)",
      bottom: "5%", left: "30%",
      animation: "float-orb 12s ease-in-out infinite",
      animationDelay: "2s",
    }} />
  </div>
);

/* ─── LANGUAGE TICKER ─── */
const LanguageTicker = () => {
  const items = [
    "🇮🇳 English", "🟡 Telugu • తెలుగు", "🔴 Tamil • தமிழ்",
    "🟠 Hindi • हिंदी", "🟢 Malayalam • മലയാളം",
    "🇮🇳 English", "🟡 Telugu • తెలుగు", "🔴 Tamil • தமிழ்",
    "🟠 Hindi • हिंदी", "🟢 Malayalam • മലയാളം",
  ];
  return (
    <div style={{ overflow: "hidden", background: "rgba(247,195,95,0.06)", borderTop: "1px solid rgba(247,195,95,0.1)", borderBottom: "1px solid rgba(247,195,95,0.1)", padding: "12px 0" }}>
      <div style={{ display: "flex", gap: 48, animation: "ticker 18s linear infinite", width: "max-content" }}>
        {items.map((item, i) => (
          <span key={i} style={{ color: "var(--gold)", fontFamily: "var(--font-body)", fontSize: 14, fontWeight: 500, whiteSpace: "nowrap" }}>
            {item}
          </span>
        ))}
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
   LANDING PAGE
═══════════════════════════════════════════════════════════ */
const LandingPage = ({ onGetStarted, onLogin }) => {
  const features = [
    { icon: "mic", title: "Smart Voice AI", desc: "Advanced NLP that understands context, intent, and emotion across 5 Indian languages", color: "gold" },
    { icon: "bell", title: "Intelligent Reminders", desc: "Medication, meetings, birthdays — 8 reminder types with smart scheduling", color: "blue" },
    { icon: "phone", title: "Call Management", desc: "Auto-schedule, brief, and initiate calls. Your personal call secretary, always ready", color: "teal" },
    { icon: "folder", title: "File Access", desc: "Read-aloud PDFs, docs, notes by voice. Biometric-secured personal file manager", color: "gold" },
    { icon: "calendar", title: "Calendar Sync", desc: "Integrates with Google & Outlook. Travel-time estimates and smart suggestions", color: "blue" },
    { icon: "brain", title: "Contextual Memory", desc: "Remembers your preferences, relationships, and routines over time", color: "teal" },
    { icon: "shield", title: "Privacy First", desc: "AES-256 encryption, on-device processing, biometric lock. Zero ads, zero tracking", color: "gold" },
    { icon: "globe", title: "5-Language AI", desc: "Switch mid-conversation. Native accent synthesis for EN, TE, TA, HI, ML", color: "blue" },
    { icon: "zap", title: "Morning Briefing", desc: "Weather, schedule, news, tasks — a personalized daily briefing in your language", color: "teal" },
    { icon: "heart", title: "Health Tracking", desc: "Water intake, medication, exercise — wellness monitoring with gentle reminders", color: "gold" },
    { icon: "news", title: "News Briefings", desc: "Curated daily news in your preferred language, read aloud each morning", color: "blue" },
    { icon: "shopping", title: "Shopping Lists", desc: "Voice-add items, share lists, order from Swiggy/Zomato — all hands-free", color: "teal" },
  ];

  const pricing = [
    {
      name: "Free", price: "₹0", period: "/month",
      desc: "Perfect for individuals getting started",
      features: ["5 reminders/day", "2 languages", "Basic file access", "Call scheduling", "Standard voice"],
      cta: "Get Started Free", featured: false,
    },
    {
      name: "Pro", price: "₹299", period: "/month",
      desc: "For power users who want it all",
      features: ["Unlimited reminders", "All 5 languages", "AI file summaries", "Auto-dial calls", "Premium voice packs", "Calendar sync", "Health tracking", "Priority support"],
      cta: "Start Pro Trial", featured: true,
    },
    {
      name: "Enterprise", price: "₹999", period: "/month",
      desc: "For teams and businesses",
      features: ["Everything in Pro", "Team accounts (up to 20)", "Custom wake words", "API access", "Admin dashboard", "SLA guarantee", "Dedicated support"],
      cta: "Contact Sales", featured: false,
    },
  ];

  const languages = [
    { code: "EN", name: "English", sample: "Good morning! Your briefing is ready.", flag: "🇮🇳" },
    { code: "TE", name: "తెలుగు", sample: "శుభోదయం! మీ నిర్ఘంటువు సిద్ధంగా ఉంది.", flag: "🟡" },
    { code: "TA", name: "தமிழ்", sample: "காலை வணக்கம்! உங்கள் அட்டவணை தயார்.", flag: "🔴" },
    { code: "HI", name: "हिंदी", sample: "सुप्रभात! आपका ब्रीफिंग तैयार है।", flag: "🟠" },
    { code: "ML", name: "മലയാളം", sample: "ശുഭോദയം! നിങ്ങളുടെ ബ്രീഫിംഗ് തയ്യാർ.", flag: "🟢" },
  ];

  const [activeLang, setActiveLang] = useState(0);

  return (
    <div style={{ position: "relative", minHeight: "100vh" }}>
      <Orbs />

      {/* NAVBAR */}
      <nav style={{
        position: "sticky", top: 0, zIndex: 100,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "16px 40px",
        background: "rgba(6,7,15,0.8)", backdropFilter: "blur(20px)",
        borderBottom: "1px solid rgba(255,255,255,0.06)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: "linear-gradient(135deg, #F7C35F, #F4A527)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Icon name="mic" size={18} color="#0B0D1C" />
          </div>
          <span style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 700, color: "var(--text1)" }}>
            Voice Agent <span className="gold-text">Pro</span>
          </span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn-secondary" onClick={onLogin} style={{ padding: "10px 24px", fontSize: 14 }}>Log in</button>
          <button className="btn-primary" onClick={onGetStarted} style={{ padding: "10px 24px", fontSize: 14 }}>Get Started</button>
        </div>
      </nav>

      {/* HERO */}
      <section style={{ textAlign: "center", padding: "100px 40px 60px", position: "relative", zIndex: 1 }}>
        <div className="badge badge-gold" style={{ marginBottom: 24 }}>🎙 AI-Powered · 5 Languages · v1.0</div>
        <h1 style={{
          fontFamily: "var(--font-display)", fontSize: "clamp(40px, 6vw, 72px)",
          fontWeight: 800, lineHeight: 1.1, marginBottom: 24,
          color: "var(--text1)",
        }}>
          Your Intelligent<br />
          <span className="gold-text">Multilingual</span> Voice<br />
          Assistant
        </h1>
        <p style={{ color: "var(--text2)", fontSize: 18, maxWidth: 560, margin: "0 auto 40px", lineHeight: 1.7 }}>
          Speaks English, Telugu, Tamil, Hindi & Malayalam. Manages reminders, calls,
          files, and your entire day — hands-free with a warm, natural female voice.
        </p>
        <div style={{ display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap", marginBottom: 60 }}>
          <button className="btn-primary" onClick={onGetStarted} style={{ fontSize: 16, padding: "16px 40px" }}>
            Start Free — No Card Needed
          </button>
          <button className="btn-secondary" onClick={onLogin} style={{ fontSize: 16, padding: "16px 36px" }}>
            See Live Demo
          </button>
        </div>

        {/* Hero Voice Visual */}
        <div style={{
          width: "min(700px, 90vw)", margin: "0 auto",
          background: "var(--card)", border: "1px solid var(--card-border)",
          borderRadius: 24, padding: "40px 40px 30px",
          backdropFilter: "blur(20px)",
        }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 28 }}>
            <VoiceButton active={true} onToggle={() => {}} />
            <VoiceWave active={true} size="lg" />
            <div style={{
              background: "var(--bg2)", borderRadius: 12, padding: "16px 24px",
              width: "100%", textAlign: "left",
              border: "1px solid var(--card-border)",
            }}>
              <p style={{ color: "var(--text2)", fontSize: 13, marginBottom: 8 }}>Voice Agent Pro says:</p>
              <p style={{ color: "var(--text1)", fontSize: 16, fontStyle: "italic" }}>
                "Good morning Priya! It's 7 AM. You have 3 meetings today starting at 9 AM.
                Don't forget your 8 AM medication. Weather in Hyderabad: 28°C, partly cloudy."
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* LANGUAGE TICKER */}
      <LanguageTicker />

      {/* FEATURES */}
      <section style={{ padding: "100px 40px", position: "relative", zIndex: 1 }}>
        <div style={{ textAlign: "center", marginBottom: 64 }}>
          <div className="badge badge-blue" style={{ marginBottom: 16 }}>12 Powerful Features</div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 42, fontWeight: 700, marginBottom: 16 }}>
            Everything You Need,<br /><span className="blue-text">In Your Language</span>
          </h2>
          <p style={{ color: "var(--text2)", fontSize: 17, maxWidth: 500, margin: "0 auto" }}>
            From morning briefings to night wind-down, Voice Agent Pro handles your entire day.
          </p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 20, maxWidth: 1200, margin: "0 auto" }}>
          {features.map((f, i) => (
            <div key={i} className="glass feature-card" style={{ borderRadius: var_radius(), padding: "24px" }}>
              <div style={{
                width: 48, height: 48, borderRadius: 12, marginBottom: 16,
                background: f.color === "gold" ? "var(--gold-dim)" : f.color === "blue" ? "var(--blue-dim)" : "var(--teal-dim)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <Icon name={f.icon} size={22} color={f.color === "gold" ? "var(--gold)" : f.color === "blue" ? "var(--blue)" : "var(--teal)"} />
              </div>
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 600, marginBottom: 8, color: "var(--text1)" }}>{f.title}</h3>
              <p style={{ color: "var(--text2)", fontSize: 14, lineHeight: 1.6 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* LANGUAGE SHOWCASE */}
      <section style={{ padding: "80px 40px", background: "rgba(255,255,255,0.015)", position: "relative", zIndex: 1 }}>
        <div style={{ maxWidth: 900, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 48 }}>
            <div className="badge badge-teal" style={{ marginBottom: 16 }}>Native Voice Synthesis</div>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 38, fontWeight: 700 }}>
              Hear It In Your <span className="teal-text">Own Language</span>
            </h2>
          </div>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginBottom: 32 }}>
            {languages.map((l, i) => (
              <button key={i} onClick={() => setActiveLang(i)} style={{
                padding: "10px 20px", borderRadius: 50, border: "1px solid",
                borderColor: activeLang === i ? "var(--teal)" : "var(--card-border)",
                background: activeLang === i ? "var(--teal-dim)" : "transparent",
                color: activeLang === i ? "var(--teal)" : "var(--text2)",
                cursor: "pointer", fontSize: 14, fontWeight: 500,
                transition: "all 0.2s", fontFamily: "var(--font-body)",
              }}>
                {l.flag} {l.code} — {l.name}
              </button>
            ))}
          </div>
          <div className="glass" style={{ borderRadius: 20, padding: "32px 40px", textAlign: "center" }}>
            <div style={{ marginBottom: 16 }}>
              <VoiceWave active={true} size="lg" />
            </div>
            <p style={{ fontSize: 22, color: "var(--text1)", marginBottom: 8, fontStyle: "italic", lineHeight: 1.6 }}>
              "{languages[activeLang].sample}"
            </p>
            <p style={{ color: "var(--text2)", fontSize: 13 }}>
              {languages[activeLang].name} — Sweet Female Neural Voice
            </p>
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section style={{ padding: "100px 40px", position: "relative", zIndex: 1 }}>
        <div style={{ textAlign: "center", marginBottom: 64 }}>
          <div className="badge badge-gold" style={{ marginBottom: 16 }}>Simple Pricing</div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 42, fontWeight: 700 }}>
            Plans for <span className="gold-text">Every Need</span>
          </h2>
          <p style={{ color: "var(--text2)", marginTop: 12, fontSize: 16 }}>No hidden charges. Cancel anytime.</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 24, maxWidth: 960, margin: "0 auto" }}>
          {pricing.map((p, i) => (
            <div key={i} className={`glass ${p.featured ? "pricing-featured" : ""}`}
              style={{ borderRadius: 16, padding: "32px 28px", position: "relative" }}>
              {p.featured && (
                <div style={{ position: "absolute", top: -12, left: "50%", transform: "translateX(-50%)" }}>
                  <span className="badge badge-gold">Most Popular</span>
                </div>
              )}
              <div style={{ marginBottom: 24 }}>
                <p style={{ color: "var(--text2)", fontSize: 14, fontWeight: 600, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>{p.name}</p>
                <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
                  <span style={{ fontFamily: "var(--font-display)", fontSize: 44, fontWeight: 700, color: p.featured ? "var(--gold)" : "var(--text1)" }}>{p.price}</span>
                  <span style={{ color: "var(--text2)", fontSize: 14 }}>{p.period}</span>
                </div>
                <p style={{ color: "var(--text2)", fontSize: 14, marginTop: 8 }}>{p.desc}</p>
              </div>
              <ul style={{ listStyle: "none", marginBottom: 28, display: "flex", flexDirection: "column", gap: 10 }}>
                {p.features.map((f, j) => (
                  <li key={j} style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--text1)", fontSize: 14 }}>
                    <Icon name="check_circle" size={16} color={p.featured ? "var(--gold)" : "var(--teal)"} />
                    {f}
                  </li>
                ))}
              </ul>
              <button
                className={p.featured ? "btn-primary" : "btn-secondary"}
                onClick={onGetStarted}
                style={{ width: "100%", padding: "13px", fontSize: 15 }}>
                {p.cta}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer style={{
        padding: "40px", borderTop: "1px solid rgba(255,255,255,0.06)",
        display: "flex", justifyContent: "space-between", alignItems: "center",
        flexWrap: "wrap", gap: 16, position: "relative", zIndex: 1,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 28, height: 28, borderRadius: 8, background: "linear-gradient(135deg, #F7C35F, #F4A527)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Icon name="mic" size={14} color="#0B0D1C" />
          </div>
          <span style={{ fontFamily: "var(--font-display)", fontWeight: 700 }}>Voice Agent Pro</span>
        </div>
        <p style={{ color: "var(--text3)", fontSize: 13 }}>© 2025 Voice Agent Pro • support@voiceagentpro.in</p>
        <p style={{ color: "var(--text3)", fontSize: 13 }}>English • తెలుగు • தமிழ் • हिंदी • മലയാളം</p>
      </footer>
    </div>
  );
};

/* var_radius is defined at the top of this file */

/* ═══════════════════════════════════════════════════════════
   AUTH PAGE
═══════════════════════════════════════════════════════════ */
const AuthPage = ({ mode, onSuccess, onSwitch }) => {
  const [form, setForm] = useState({ name: "", email: "", password: "", language: "English" });
  const isLogin = mode === "login";

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, position: "relative" }}>
      <Orbs />
      <div className="glass" style={{ width: "100%", maxWidth: 440, borderRadius: 24, padding: "40px 36px", position: "relative", zIndex: 1 }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ width: 56, height: 56, borderRadius: 16, background: "linear-gradient(135deg, #F7C35F, #F4A527)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
            <Icon name="mic" size={26} color="#0B0D1C" />
          </div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 700, marginBottom: 6 }}>
            {isLogin ? "Welcome Back" : "Get Started Free"}
          </h2>
          <p style={{ color: "var(--text2)", fontSize: 14 }}>
            {isLogin ? "Sign in to your Voice Agent Pro account" : "Create your account — no credit card required"}
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {!isLogin && (
            <div>
              <label style={{ display: "block", fontSize: 13, color: "var(--text2)", marginBottom: 6 }}>Full Name</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                placeholder="Priya Sharma" style={{ width: "100%" }} />
            </div>
          )}
          <div>
            <label style={{ display: "block", fontSize: 13, color: "var(--text2)", marginBottom: 6 }}>Email Address</label>
            <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}
              placeholder="you@example.com" style={{ width: "100%" }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, color: "var(--text2)", marginBottom: 6 }}>Password</label>
            <input type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}
              placeholder="••••••••" style={{ width: "100%" }} />
          </div>
          {!isLogin && (
            <div>
              <label style={{ display: "block", fontSize: 13, color: "var(--text2)", marginBottom: 6 }}>Preferred Language</label>
              <select value={form.language} onChange={e => setForm({ ...form, language: e.target.value })} style={{ width: "100%" }}>
                <option>English</option>
                <option>Telugu</option>
                <option>Tamil</option>
                <option>Hindi</option>
                <option>Malayalam</option>
              </select>
            </div>
          )}
          <button className="btn-primary" onClick={onSuccess} style={{ width: "100%", padding: "15px", fontSize: 16, marginTop: 8 }}>
            {isLogin ? "Sign In" : "Create Account"}
          </button>
        </div>

        <p style={{ textAlign: "center", marginTop: 24, color: "var(--text2)", fontSize: 14 }}>
          {isLogin ? "Don't have an account? " : "Already have an account? "}
          <button onClick={onSwitch} style={{ background: "none", border: "none", color: "var(--gold)", cursor: "pointer", fontFamily: "var(--font-body)", fontSize: 14, fontWeight: 600 }}>
            {isLogin ? "Sign Up" : "Sign In"}
          </button>
        </p>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════════════════════ */
const Dashboard = ({ onLogout }) => {
  const [activeTab, setActiveTab] = useState("home");
  const [listening, setListening] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [language, setLanguage] = useState("English");
  const [transcript, setTranscript] = useState("");

  const userName = "Priya";
  const now = new Date();
  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 17 ? "Good afternoon" : "Good evening";

  const navItems = [
    { id: "home", icon: "home", label: "Home" },
    { id: "reminders", icon: "bell", label: "Reminders" },
    { id: "calls", icon: "phone", label: "Calls" },
    { id: "files", icon: "folder", label: "Files" },
    { id: "calendar", icon: "calendar", label: "Calendar" },
    { id: "health", icon: "heart", label: "Health" },
    { id: "settings", icon: "settings", label: "Settings" },
  ];

  const handleListen = () => {
    setListening(!listening);
    if (!listening) {
      setTimeout(() => {
        setTranscript("Remind me to take my blood pressure medicine every morning at 8 AM");
        setTimeout(() => setListening(false), 2000);
      }, 1500);
    } else {
      setTranscript("");
    }
  };

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden", background: "var(--bg0)" }}>
      {/* SIDEBAR */}
      <aside style={{
        width: sidebarOpen ? 220 : 68,
        background: "var(--bg1)",
        borderRight: "1px solid var(--card-border)",
        display: "flex", flexDirection: "column",
        transition: "width 0.3s",
        overflow: "hidden",
        flexShrink: 0, zIndex: 10,
      }}>
        {/* Logo */}
        <div style={{ padding: "20px 16px", display: "flex", alignItems: "center", gap: 10, borderBottom: "1px solid var(--card-border)" }}>
          <div style={{ width: 34, height: 34, borderRadius: 10, background: "linear-gradient(135deg, #F7C35F, #F4A527)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Icon name="mic" size={16} color="#0B0D1C" />
          </div>
          {sidebarOpen && <span style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 15, whiteSpace: "nowrap" }}>Voice Agent <span className="gold-text">Pro</span></span>}
        </div>

        {/* Nav */}
        <nav style={{ padding: "12px 10px", flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
          {navItems.map(item => (
            <div key={item.id} className={`nav-item ${activeTab === item.id ? "active" : ""}`}
              onClick={() => setActiveTab(item.id)}
              style={{ justifyContent: sidebarOpen ? "flex-start" : "center" }}>
              <Icon name={item.icon} size={19} color={activeTab === item.id ? "var(--gold)" : "var(--text2)"} />
              {sidebarOpen && <span>{item.label}</span>}
            </div>
          ))}
        </nav>

        {/* User + Logout */}
        <div style={{ padding: "12px 10px", borderTop: "1px solid var(--card-border)" }}>
          {sidebarOpen ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px" }}>
              <div style={{ width: 32, height: 32, borderRadius: "50%", background: "linear-gradient(135deg, #F7C35F, #F4A527)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: "#0B0D1C" }}>P</span>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text1)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Priya Sharma</p>
                <p style={{ fontSize: 11, color: "var(--text3)" }}>Pro Plan</p>
              </div>
              <div onClick={onLogout} className="btn-icon" style={{ width: 30, height: 30 }}>
                <Icon name="logout" size={14} />
              </div>
            </div>
          ) : (
            <div className="nav-item" onClick={onLogout} style={{ justifyContent: "center" }}>
              <Icon name="logout" size={19} color="var(--text2)" />
            </div>
          )}
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>

        {/* TOP BAR */}
        <header style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "14px 24px",
          background: "var(--bg1)", borderBottom: "1px solid var(--card-border)",
          flexShrink: 0,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button className="btn-icon" onClick={() => setSidebarOpen(!sidebarOpen)}>
              <Icon name="menu" size={18} />
            </button>
            <div>
              <p style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 700 }}>{greeting}, {userName}! 👋</p>
              <p style={{ fontSize: 12, color: "var(--text2)" }}>{now.toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <select value={language} onChange={e => setLanguage(e.target.value)}
              style={{ fontSize: 13, padding: "7px 12px", borderRadius: 50, cursor: "pointer" }}>
              <option>English</option>
              <option>Telugu</option>
              <option>Tamil</option>
              <option>Hindi</option>
              <option>Malayalam</option>
            </select>
            <div className="btn-icon"><Icon name="bell" size={18} /></div>
            <div style={{ width: 34, height: 34, borderRadius: "50%", background: "linear-gradient(135deg, #F7C35F, #F4A527)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "#0B0D1C" }}>P</span>
            </div>
          </div>
        </header>

        {/* SCROLL AREA */}
        <div className="scroll-y" style={{ flex: 1, padding: "24px", background: "var(--bg0)" }}>
          {activeTab === "home" && <HomeView listening={listening} onListen={handleListen} transcript={transcript} />}
          {activeTab === "reminders" && <RemindersView />}
          {activeTab === "calls" && <CallsView />}
          {activeTab === "files" && <FilesView />}
          {activeTab === "calendar" && <CalendarView />}
          {activeTab === "health" && <HealthView />}
          {activeTab === "settings" && <SettingsView language={language} setLanguage={setLanguage} />}
        </div>
      </div>
    </div>
  );
};

/* ─── HOME VIEW ─── */
const HomeView = ({ listening, onListen, transcript }) => {
  const stats = [
    { label: "Reminders Today", value: 4, icon: "bell", color: "gold" },
    { label: "Calls Scheduled", value: 2, icon: "phone", color: "blue" },
    { label: "Tasks Pending", value: 7, icon: "activity", color: "teal" },
    { label: "Files Accessed", value: 3, icon: "folder", color: "gold" },
  ];

  const briefing = [
    { time: "9:00 AM", item: "Team standup meeting", type: "meeting" },
    { time: "11:00 AM", item: "Call with Ravi — Project update", type: "call" },
    { time: "1:00 PM", item: "Lunch reminder — Don't skip!", type: "health" },
    { time: "3:00 PM", item: "Doctor appointment — Apollo Hospital", type: "appointment" },
    { time: "6:00 PM", item: "Evening walk — 30 minutes", type: "health" },
    { time: "8:00 PM", item: "Family call — Mom & Dad", type: "call" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>

      {/* Voice Interface */}
      <div className="glass" style={{ borderRadius: 20, padding: "36px", textAlign: "center" }}>
        <p style={{ color: "var(--text2)", fontSize: 14, marginBottom: 24 }}>
          {listening ? "Listening... Speak your command" : "Tap the mic to activate Voice Agent Pro"}
        </p>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 24 }}>
          <VoiceButton active={listening} onToggle={onListen} />
          <VoiceWave active={listening} size="lg" />
          {transcript && (
            <div style={{ background: "var(--bg2)", borderRadius: 12, padding: "14px 20px", maxWidth: 500, border: "1px solid var(--card-border)" }}>
              <p style={{ fontSize: 13, color: "var(--text2)", marginBottom: 4 }}>You said:</p>
              <p style={{ fontSize: 15, color: "var(--text1)" }}>"{transcript}"</p>
            </div>
          )}
          {!transcript && !listening && (
            <p style={{ color: "var(--text3)", fontSize: 13 }}>Try: "Hey Agent, what's on my schedule today?"</p>
          )}
        </div>
      </div>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px,1fr))", gap: 16 }}>
        {stats.map((s, i) => (
          <div key={i} className="glass" style={{ borderRadius: var_radius(), padding: "20px", display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12, flexShrink: 0,
              background: s.color === "gold" ? "var(--gold-dim)" : s.color === "blue" ? "var(--blue-dim)" : "var(--teal-dim)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <Icon name={s.icon} size={20} color={s.color === "gold" ? "var(--gold)" : s.color === "blue" ? "var(--blue)" : "var(--teal)"} />
            </div>
            <div>
              <p style={{ fontFamily: "var(--font-display)", fontSize: 28, fontWeight: 700, color: "var(--text1)", lineHeight: 1 }}>{s.value}</p>
              <p style={{ fontSize: 12, color: "var(--text2)", marginTop: 4 }}>{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Today's Schedule */}
      <div className="glass" style={{ borderRadius: 20, padding: "24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <h3 style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 700 }}>Today's Briefing</h3>
          <span className="badge badge-gold">Monday</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          {briefing.map((b, i) => (
            <div key={i} style={{
              display: "flex", gap: 16, alignItems: "flex-start",
              padding: "14px 0",
              borderBottom: i < briefing.length - 1 ? "1px solid var(--card-border)" : "none",
            }}>
              <span style={{ fontSize: 12, color: "var(--text3)", minWidth: 60, paddingTop: 2, fontFamily: "var(--font-display)" }}>{b.time}</span>
              <div style={{
                width: 6, height: 6, borderRadius: "50%", marginTop: 6, flexShrink: 0,
                background: b.type === "meeting" ? "var(--blue)" : b.type === "call" ? "var(--gold)" : b.type === "appointment" ? "var(--coral)" : "var(--teal)",
              }} />
              <p style={{ fontSize: 14, color: "var(--text1)", flex: 1 }}>{b.item}</p>
              <span className={`badge ${b.type === "meeting" ? "badge-blue" : b.type === "call" ? "badge-gold" : b.type === "appointment" ? "badge-coral" : "badge-teal"}`}>
                {b.type}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ─── REMINDERS VIEW ─── */
const RemindersView = () => {
  const [reminders, setReminders] = useState([
    { id: 1, title: "Blood Pressure Medicine", time: "8:00 AM", type: "medication", priority: "high", active: true, repeat: "Daily" },
    { id: 2, title: "Team Standup Meeting", time: "9:00 AM", type: "meeting", priority: "high", active: true, repeat: "Mon–Fri" },
    { id: 3, title: "Drink Water (2L goal)", time: "Every 2 hrs", type: "health", priority: "medium", active: true, repeat: "Daily" },
    { id: 4, title: "Call Mom", time: "7:00 PM", type: "call", priority: "medium", active: false, repeat: "Sunday" },
    { id: 5, title: "Evening Walk", time: "6:30 PM", type: "health", priority: "low", active: true, repeat: "Daily" },
    { id: 6, title: "Project Deadline — Q4 Report", time: "Dec 31, 5:00 PM", type: "task", priority: "high", active: true, repeat: "Once" },
  ]);

  const toggle = (id) => setReminders(r => r.map(x => x.id === id ? { ...x, active: !x.active } : x));

  const typeColor = { medication: "coral", meeting: "blue", health: "teal", call: "gold", task: "blue" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700 }}>Reminders</h2>
          <p style={{ color: "var(--text2)", fontSize: 14, marginTop: 4 }}>{reminders.filter(r => r.active).length} active reminders</p>
        </div>
        <button className="btn-primary" style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", fontSize: 14 }}>
          <Icon name="plus" size={16} color="#0B0D1C" /> Add Reminder
        </button>
      </div>

      {/* Voice command hint */}
      <div style={{ background: "var(--gold-dim)", border: "1px solid rgba(247,195,95,0.2)", borderRadius: 12, padding: "14px 18px", display: "flex", alignItems: "center", gap: 12 }}>
        <Icon name="mic" size={18} color="var(--gold)" />
        <p style={{ fontSize: 13, color: "var(--gold)" }}>Voice command: <strong>"Remind me to take medicine every morning at 8 AM"</strong></p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {reminders.map(r => (
          <div key={r.id} className="glass" style={{ borderRadius: var_radius(), padding: "18px 20px", display: "flex", alignItems: "center", gap: 16, opacity: r.active ? 1 : 0.5 }}>
            <div style={{
              width: 42, height: 42, borderRadius: 10, flexShrink: 0,
              background: r.type === "medication" ? "rgba(247,110,110,0.12)" : r.type === "health" ? "var(--teal-dim)" : r.type === "call" ? "var(--gold-dim)" : "var(--blue-dim)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <Icon name={r.type === "medication" || r.type === "health" ? "heart" : r.type === "call" ? "phone" : r.type === "meeting" ? "calendar" : "bell"} size={18}
                color={r.type === "medication" ? "var(--coral)" : r.type === "health" ? "var(--teal)" : r.type === "call" ? "var(--gold)" : "var(--blue)"} />
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 15, fontWeight: 600, color: "var(--text1)", marginBottom: 4 }}>{r.title}</p>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <span style={{ fontSize: 13, color: "var(--text2)" }}><Icon name="clock" size={12} color="var(--text3)" style={{ display: "inline" }} /> {r.time}</span>
                <span style={{ fontSize: 13, color: "var(--text3)" }}>· {r.repeat}</span>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className={`badge ${r.priority === "high" ? "badge-coral" : r.priority === "medium" ? "badge-gold" : "badge-teal"}`}>{r.priority}</span>
              {/* Toggle */}
              <div onClick={() => toggle(r.id)} style={{
                width: 44, height: 24, borderRadius: 12,
                background: r.active ? "var(--gold)" : "var(--bg3)",
                cursor: "pointer", position: "relative", transition: "background 0.2s",
                flexShrink: 0,
              }}>
                <div style={{
                  position: "absolute", top: 3, left: r.active ? "calc(100% - 21px)" : 3,
                  width: 18, height: 18, borderRadius: "50%",
                  background: "#fff", transition: "left 0.2s",
                }} />
              </div>
              <div className="btn-icon" style={{ width: 32, height: 32 }}><Icon name="trash" size={14} /></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ─── CALLS VIEW ─── */
const CallsView = () => {
  const calls = [
    { name: "Ravi Kumar", time: "11:00 AM", date: "Today", purpose: "Project update", status: "upcoming" },
    { name: "Mom", time: "7:00 PM", date: "Today", purpose: "Weekly family call", status: "upcoming" },
    { name: "Dr. Mehta", time: "3:00 PM", date: "Yesterday", purpose: "Health checkup follow-up", status: "completed" },
    { name: "Office Meeting", time: "9:00 AM", date: "Yesterday", purpose: "Q4 planning", status: "completed" },
    { name: "Bank — HDFC", time: "2:00 PM", date: "Tomorrow", purpose: "Loan enquiry", status: "scheduled" },
  ];

  const statusColor = { upcoming: "gold", completed: "teal", scheduled: "blue" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700 }}>Call Schedule</h2>
          <p style={{ color: "var(--text2)", fontSize: 14, marginTop: 4 }}>2 upcoming calls today</p>
        </div>
        <button className="btn-primary" style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", fontSize: 14 }}>
          <Icon name="plus" size={16} color="#0B0D1C" /> Schedule Call
        </button>
      </div>

      <div style={{ background: "var(--blue-dim)", border: "1px solid rgba(91,155,247,0.2)", borderRadius: 12, padding: "14px 18px", display: "flex", alignItems: "center", gap: 12 }}>
        <Icon name="mic" size={18} color="var(--blue)" />
        <p style={{ fontSize: 13, color: "var(--blue)" }}>Voice command: <strong>"Schedule a call with Ravi at 4 PM tomorrow and remind me 15 minutes before"</strong></p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {calls.map((c, i) => (
          <div key={i} className="glass" style={{ borderRadius: var_radius(), padding: "18px 20px", display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{
              width: 44, height: 44, borderRadius: "50%", flexShrink: 0,
              background: "var(--blue-dim)", display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 15, fontWeight: 700, color: "var(--blue)",
            }}>
              {c.name[0]}
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 15, fontWeight: 600, color: "var(--text1)", marginBottom: 4 }}>{c.name}</p>
              <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontSize: 13, color: "var(--text2)" }}>{c.date}, {c.time}</span>
                <span style={{ fontSize: 13, color: "var(--text3)" }}>— {c.purpose}</span>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className={`badge badge-${statusColor[c.status]}`}>{c.status}</span>
              {c.status !== "completed" && (
                <button className="btn-icon" style={{ width: 36, height: 36, borderRadius: 10, background: "var(--gold-dim)", border: "1px solid rgba(247,195,95,0.2)", color: "var(--gold)" }}>
                  <Icon name="phone" size={16} color="var(--gold)" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ─── FILES VIEW ─── */
const FilesView = () => {
  const files = [
    { name: "Project Proposal Q4.pdf", size: "2.3 MB", modified: "Today", type: "pdf" },
    { name: "Blood Test Report — Nov.pdf", size: "1.1 MB", modified: "Yesterday", type: "pdf" },
    { name: "Meeting Notes — Ravi.txt", size: "12 KB", modified: "2 days ago", type: "txt" },
    { name: "Shopping List — December.txt", size: "4 KB", modified: "3 days ago", type: "txt" },
    { name: "Passport Copy.pdf", size: "890 KB", modified: "Last week", type: "pdf" },
    { name: "Family Photos — Diwali", size: "Folder", modified: "Last month", type: "folder" },
  ];

  const typeColor = { pdf: "coral", txt: "blue", folder: "gold" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700 }}>Personal Files</h2>
          <p style={{ color: "var(--text2)", fontSize: 14, marginTop: 4 }}>Voice-accessible document storage</p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <input placeholder="Search files by voice or text..." style={{ width: 260, padding: "9px 14px", borderRadius: 10 }} />
          <button className="btn-primary" style={{ padding: "9px 18px", fontSize: 14, display: "flex", gap: 6, alignItems: "center" }}>
            <Icon name="plus" size={15} color="#0B0D1C" /> Upload
          </button>
        </div>
      </div>

      <div style={{ background: "var(--teal-dim)", border: "1px solid rgba(61,214,192,0.2)", borderRadius: 12, padding: "14px 18px", display: "flex", alignItems: "center", gap: 12 }}>
        <Icon name="mic" size={18} color="var(--teal)" />
        <p style={{ fontSize: 13, color: "var(--teal)" }}>Voice command: <strong>"Open my project proposal document"</strong> or <strong>"Read my meeting notes from yesterday"</strong></p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
        {files.map((f, i) => (
          <div key={i} className="glass feature-card" style={{ borderRadius: var_radius(), padding: "18px 20px" }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <div style={{
                width: 40, height: 40, borderRadius: 10, flexShrink: 0,
                background: f.type === "pdf" ? "rgba(247,110,110,0.12)" : f.type === "folder" ? "var(--gold-dim)" : "var(--blue-dim)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <Icon name={f.type === "folder" ? "folder" : "folder"} size={18}
                  color={f.type === "pdf" ? "var(--coral)" : f.type === "folder" ? "var(--gold)" : "var(--blue)"} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text1)", marginBottom: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</p>
                <p style={{ fontSize: 12, color: "var(--text3)" }}>{f.size} · {f.modified}</p>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button className="btn-secondary" style={{ flex: 1, padding: "8px", fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                <Icon name="eye" size={13} /> Read Aloud
              </button>
              <div className="btn-icon" style={{ width: 34, height: 34 }}><Icon name="trash" size={14} /></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ─── CALENDAR VIEW ─── */
const CalendarView = () => {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const today = new Date();
  const startDay = new Date(today.getFullYear(), today.getMonth(), 1).getDay();
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();

  const events = {
    [today.getDate()]: [{ title: "Team Standup", time: "9 AM", color: "blue" }, { title: "Doctor Visit", time: "3 PM", color: "coral" }],
    [today.getDate() + 1]: [{ title: "HDFC Bank Call", time: "2 PM", color: "gold" }],
    [today.getDate() + 3]: [{ title: "Family Video Call", time: "7 PM", color: "teal" }],
    [today.getDate() - 2]: [{ title: "Gym Session", time: "6:30 AM", color: "teal" }],
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700 }}>Calendar</h2>
          <p style={{ color: "var(--text2)", fontSize: 14, marginTop: 4 }}>{today.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>
        </div>
        <button className="btn-primary" style={{ padding: "10px 20px", fontSize: 14, display: "flex", gap: 8, alignItems: "center" }}>
          <Icon name="plus" size={15} color="#0B0D1C" /> Add Event
        </button>
      </div>

      <div className="glass" style={{ borderRadius: 20, padding: "24px" }}>
        {/* Day headers */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 8 }}>
          {days.map(d => (
            <div key={d} style={{ textAlign: "center", fontSize: 12, fontWeight: 600, color: "var(--text3)", padding: "4px 0" }}>{d}</div>
          ))}
        </div>
        {/* Calendar grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
          {Array.from({ length: startDay }).map((_, i) => <div key={`e${i}`} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const isToday = day === today.getDate();
            const hasEvents = events[day];
            return (
              <div key={day} style={{
                padding: "8px 4px", borderRadius: 8, textAlign: "center",
                background: isToday ? "var(--gold)" : hasEvents ? "var(--card)" : "transparent",
                cursor: "pointer", transition: "background 0.2s", minHeight: 52,
              }}>
                <span style={{ fontSize: 14, fontWeight: isToday ? 700 : 400, color: isToday ? "#0B0D1C" : "var(--text1)" }}>{day}</span>
                {hasEvents && (
                  <div style={{ display: "flex", gap: 2, justifyContent: "center", marginTop: 4 }}>
                    {hasEvents.slice(0, 2).map((ev, ei) => (
                      <div key={ei} style={{ width: 5, height: 5, borderRadius: "50%", background: `var(--${ev.color})` }} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Today's events */}
      <div className="glass" style={{ borderRadius: 20, padding: "24px" }}>
        <h3 style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Today's Events</h3>
        {(events[today.getDate()] || []).map((ev, i) => (
          <div key={i} style={{ display: "flex", gap: 14, alignItems: "center", padding: "12px 0", borderBottom: i < (events[today.getDate()]?.length - 1) ? "1px solid var(--card-border)" : "none" }}>
            <div style={{ width: 4, height: 40, borderRadius: 2, background: `var(--${ev.color})`, flexShrink: 0 }} />
            <div>
              <p style={{ fontSize: 15, fontWeight: 600, color: "var(--text1)" }}>{ev.title}</p>
              <p style={{ fontSize: 13, color: "var(--text2)" }}>{ev.time}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ─── HEALTH VIEW ─── */
const HealthView = () => {
  const metrics = [
    { label: "Water Intake", value: "1.4L", goal: "2L", percent: 70, color: "blue", icon: "activity" },
    { label: "Steps Today", value: "5,832", goal: "10,000", percent: 58, color: "teal", icon: "activity" },
    { label: "Sleep Last Night", value: "7.2h", goal: "8h", percent: 90, color: "gold", icon: "star" },
    { label: "Meditation", value: "10 min", goal: "20 min", percent: 50, color: "teal", icon: "heart" },
  ];

  const meds = [
    { name: "Blood Pressure Tablet", time: "8:00 AM", taken: true },
    { name: "Vitamin D3", time: "8:00 AM", taken: true },
    { name: "Evening Supplement", time: "8:00 PM", taken: false },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div>
        <h2 style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700 }}>Health & Wellness</h2>
        <p style={{ color: "var(--text2)", fontSize: 14, marginTop: 4 }}>Your daily wellness snapshot</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16 }}>
        {metrics.map((m, i) => (
          <div key={i} className="glass" style={{ borderRadius: var_radius(), padding: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <p style={{ fontSize: 13, color: "var(--text2)" }}>{m.label}</p>
              <Icon name={m.icon} size={16} color={`var(--${m.color})`} />
            </div>
            <p style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 700, color: "var(--text1)", marginBottom: 4 }}>{m.value}</p>
            <p style={{ fontSize: 12, color: "var(--text3)", marginBottom: 10 }}>Goal: {m.goal}</p>
            <div style={{ height: 4, background: "var(--bg3)", borderRadius: 2 }}>
              <div style={{ height: "100%", width: `${m.percent}%`, borderRadius: 2, background: `var(--${m.color})`, transition: "width 0.5s" }} />
            </div>
            <p style={{ fontSize: 11, color: "var(--text3)", marginTop: 6 }}>{m.percent}% of goal</p>
          </div>
        ))}
      </div>

      <div className="glass" style={{ borderRadius: 20, padding: "24px" }}>
        <h3 style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Medications Today</h3>
        {meds.map((m, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 0", borderBottom: i < meds.length - 1 ? "1px solid var(--card-border)" : "none" }}>
            <div style={{
              width: 32, height: 32, borderRadius: "50%", flexShrink: 0,
              background: m.taken ? "var(--teal-dim)" : "var(--card)",
              display: "flex", alignItems: "center", justifyContent: "center",
              border: `2px solid ${m.taken ? "var(--teal)" : "var(--card-border)"}`,
            }}>
              {m.taken && <Icon name="check" size={14} color="var(--teal)" />}
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text1)" }}>{m.name}</p>
              <p style={{ fontSize: 12, color: "var(--text2)" }}>{m.time}</p>
            </div>
            <span className={`badge ${m.taken ? "badge-teal" : "badge-coral"}`}>{m.taken ? "Taken" : "Pending"}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ─── SETTINGS VIEW ─── */
const SettingsView = ({ language, setLanguage }) => {
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState("Medium");
  const [briefingTime, setBriefingTime] = useState("07:00");
  const [privacy, setPrivacy] = useState("on-device");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 640 }}>
      <div>
        <h2 style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700 }}>Settings</h2>
        <p style={{ color: "var(--text2)", fontSize: 14, marginTop: 4 }}>Personalize your Voice Agent Pro experience</p>
      </div>

      {[
        {
          title: "Language & Voice", items: [
            { label: "Primary Language", type: "select", value: language, options: ["English", "Telugu", "Tamil", "Hindi", "Malayalam"], onChange: e => setLanguage(e.target.value) },
            { label: "Voice Speed", type: "select", value: String(speed), options: ["0.5", "0.75", "1.0", "1.25", "1.5", "2.0"], onChange: e => setSpeed(parseFloat(e.target.value)) },
            { label: "Voice Pitch", type: "select", value: pitch, options: ["Low", "Medium", "High"], onChange: e => setPitch(e.target.value) },
          ]
        },
        {
          title: "Daily Briefing", items: [
            { label: "Morning Briefing Time", type: "time", value: briefingTime, onChange: e => setBriefingTime(e.target.value) },
          ]
        },
        {
          title: "Privacy & Security", items: [
            { label: "Data Processing", type: "select", value: privacy, options: ["on-device", "cloud-sync"], onChange: e => setPrivacy(e.target.value) },
          ]
        },
      ].map((section, si) => (
        <div key={si} className="glass" style={{ borderRadius: 20, padding: "24px" }}>
          <h3 style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 700, marginBottom: 20, color: "var(--gold)" }}>{section.title}</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {section.items.map((item, ii) => (
              <div key={ii} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
                <label style={{ fontSize: 14, color: "var(--text2)", flex: 1 }}>{item.label}</label>
                {item.type === "select" ? (
                  <select value={item.value} onChange={item.onChange} style={{ minWidth: 160 }}>{item.options.map(o => <option key={o} value={o}>{o}</option>)}</select>
                ) : (
                  <input type={item.type} value={item.value} onChange={item.onChange} style={{ minWidth: 160 }} />
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      <button className="btn-primary" style={{ alignSelf: "flex-start", padding: "12px 32px" }}>Save Settings</button>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
   ROOT APP
═══════════════════════════════════════════════════════════ */
export default function App() {
  const [page, setPage] = useState("landing"); // landing | login | signup | dashboard

  return (
    <>
      <GlobalStyles />
      {page === "landing" && (
        <LandingPage
          onGetStarted={() => setPage("signup")}
          onLogin={() => setPage("login")}
        />
      )}
      {page === "login" && (
        <AuthPage
          mode="login"
          onSuccess={() => setPage("dashboard")}
          onSwitch={() => setPage("signup")}
        />
      )}
      {page === "signup" && (
        <AuthPage
          mode="signup"
          onSuccess={() => setPage("dashboard")}
          onSwitch={() => setPage("login")}
        />
      )}
      {page === "dashboard" && (
        <Dashboard onLogout={() => setPage("landing")} />
      )}
    </>
  );
}
