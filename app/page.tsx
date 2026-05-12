"use client";

import { useEffect, useState, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";

const API = "/api";

interface VibeData {
  week_ending: string;
  scores: { vibe_score: number; hard_data_score: number; delta: number; interpretation: string };
  soft_signals: { food_news_score: number; employment_score: number; general_anxiety_score: number; search_anxiety: number; market_confidence: number };
  hard_data: { cpi_score: number; unemployment_score: number; nifty_score: number };
  biggest_driver: string;
  brief: { headline: string; body: string; top_drivers: string[] } | null;
}

interface StateData {
  state: string;
  scores: { vibe_score: number; vs_national: number; interpretation: string };
  signals: { food_news_score: number; employment_score: number; general_anxiety_score: number };
  article_counts: { food: number; employment: number; general: number; total: number };
  top_queries: [string, number][];
  profile_note?: string;
  methodology?: string;
  data_source?: string;
}

interface HistoryPoint { week_ending: string; vibe_score: number; hard_data_score: number; delta: number }
interface NewsItem { keyword: string; total_articles: number }
interface StateOption { slug: string; name: string }

const STATES: StateOption[] = [
  { slug: "maharashtra", name: "Maharashtra" },
  { slug: "karnataka", name: "Karnataka" },
  { slug: "delhi", name: "Delhi" },
  { slug: "tamil-nadu", name: "Tamil Nadu" },
  { slug: "uttar-pradesh", name: "Uttar Pradesh" },
  { slug: "gujarat", name: "Gujarat" },
  { slug: "west-bengal", name: "West Bengal" },
  { slug: "rajasthan", name: "Rajasthan" },
  { slug: "telangana", name: "Telangana" },
  { slug: "kerala", name: "Kerala" },
  { slug: "punjab", name: "Punjab" },
  { slug: "haryana", name: "Haryana" },
];

const sc = (v: number) => v > 65 ? "#E05252" : v > 55 ? "#E8913A" : v < 40 ? "#4CAF82" : "#6B7A8D";
const dc = (d: number) => d < -10 ? "#E05252" : d > 10 ? "#4CAF82" : "#8FA3B1";

const FACTS = [
  { fact: "Onion prices have caused three Indian governments to lose elections since 1980.", tag: "Food politics" },
  { fact: "India has 600M people under 25. Their job anxiety is a macro signal unlike any other economy.", tag: "Demographics" },
  { fact: "When tomato prices cross ₹100/kg, #TomatoPrice trends nationally within 24 hours.", tag: "Food sensitivity" },
  { fact: "Hindi searches for 'mehangai' spike 2–3 days before English media covers the same story.", tag: "Signal lag" },
  { fact: "Nifty 50 has a 0.67 correlation with urban consumer confidence but rural sentiment moves independently.", tag: "Market signal" },
  { fact: "The term 'vibecession' was coined by Kyla Scanlon in 2022. We adapted it for India.", tag: "Origin" },
];

const DATA_SOURCES = [
  { icon: "📰", name: "Google News India", tracks: "Tomato/onion headlines, job loss, EMI stories — Hindi + English", color: "#E8913A", updates: "Daily" },
  { icon: "📈", name: "Nifty 50 / Sensex", tracks: "Weekly index performance + USD/INR exchange rate", color: "#4CAF82", updates: "Daily" },
  { icon: "🔍", name: "Google Trends", tracks: "Searches for mehangai, petrol price, naukri nahi", color: "#5B9BD5", updates: "Weekly" },
  { icon: "🤖", name: "Groq AI (Free)", tracks: "Llama 8B scores signals · Llama 70B writes the brief", color: "#9B7FD4", updates: "Weekly" },
];

const EXPLAINERS = [
  { label: "Vibe Score", sub: "0–100 · higher = more anxious", desc: "What people feel based on news headlines and search patterns.", thresholds: [{ r: "> 65", l: "High anxiety", c: "#E05252" }, { r: "45–65", l: "Neutral", c: "#8FA3B1" }, { r: "< 45", l: "Calm / optimistic", c: "#4CAF82" }] },
  { label: "Hard Data Score", sub: "0–100 · higher = economy worse", desc: "CPI inflation, unemployment rate, Nifty performance.", thresholds: [{ r: "> 65", l: "Economy stressed", c: "#E05252" }, { r: "45–65", l: "Economy stable", c: "#8FA3B1" }, { r: "< 45", l: "Economy strong", c: "#4CAF82" }] },
  { label: "Delta", sub: "Vibe minus Hard Data", desc: "The gap between feeling and reality. The core of this index.", thresholds: [{ r: "< −10", l: "Vibecession", c: "#E05252" }, { r: "−10 to +10", l: "Aligned", c: "#8FA3B1" }, { r: "> +10", l: "Irrational optimism", c: "#4CAF82" }] },
];

function Ring({ value, label, size = 110 }: { value: number; label: string; size?: number }) {
  const r = size * 0.38, circ = 2 * Math.PI * r, fill = (value / 100) * circ, color = sc(value);
  return (
    <div style={{ textAlign: "center" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="5" />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth="5"
          strokeDasharray={`${fill} ${circ}`} strokeLinecap="round"
          transform={`rotate(-90 ${size/2} ${size/2})`} style={{ transition: "stroke-dasharray 1s ease" }} />
        <text x={size/2} y={size/2-4} textAnchor="middle" fill="#ECF0F1" fontSize={size*.21} fontWeight="700" fontFamily="'DM Serif Display',serif">{value.toFixed(0)}</text>
        <text x={size/2} y={size/2+size*.14} textAnchor="middle" fill="rgba(255,255,255,0.35)" fontSize={size*.1} fontFamily="'DM Sans',sans-serif">/100</text>
      </svg>
      <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.4)", marginTop: "2px", textTransform: "uppercase", letterSpacing: "0.08em", fontFamily: "'DM Sans',sans-serif" }}>{label}</div>
    </div>
  );
}

function Bar({ label, value, source }: { label: string; value: number; source: string }) {
  const color = sc(value);
  const level = value > 65 ? "High" : value > 55 ? "Elevated" : value < 45 ? "Low" : "Neutral";
  return (
    <div style={{ marginBottom: "12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
        <span style={{ fontSize: "12px", color: "#C5CDD6" }}>{label}</span>
        <span style={{ fontSize: "11px", color, fontWeight: 600 }}>{level} · {value.toFixed(0)}</span>
      </div>
      <div style={{ height: "5px", borderRadius: "3px", background: "rgba(255,255,255,0.07)", overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${value}%`, background: color, borderRadius: "3px", transition: "width 1.2s ease" }} />
      </div>
      <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.25)", marginTop: "3px" }}>{source}</div>
    </div>
  );
}

function SideCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "rgba(255,255,255,0.025)", border: "0.5px solid rgba(255,255,255,0.07)", borderRadius: "10px", padding: "14px" }}>
      <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "12px", fontFamily: "'DM Sans',sans-serif" }}>{title}</div>
      {children}
    </div>
  );
}

export default function Home() {
  const [data, setData] = useState<VibeData | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [selectedState, setSelectedState] = useState<string>("");
  const [stateData, setStateData] = useState<StateData | null>(null);
  const [stateLoading, setStateLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"overview" | "signals" | "brief">("overview");
  const [factIdx, setFactIdx] = useState(0);

  useEffect(() => {
    async function load() {
      try {
        const [v, h, n] = await Promise.all([
          fetch(`${API}/vibe/latest`).then(r => r.json()),
          fetch(`${API}/vibe/history?weeks=12`).then(r => r.json()),
          fetch(`${API}/news/signals`).then(r => r.json()),
        ]);
        setData(v); setHistory(h.history || []); setNews(n.top_keywords || []);
      } catch(e) { console.error(e); }
      setLoading(false);
    }
    load();
    const t = setInterval(() => setFactIdx(i => (i+1) % FACTS.length), 6000);
    return () => clearInterval(t);
  }, []);

  const fetchStateData = useCallback(async (slug: string) => {
    if (!slug) { setStateData(null); return; }
    setStateLoading(true);
    try {
      const r = await fetch(`/api/vibe/state/${slug}`);
      const d = await r.json();
      if (!d.error) setStateData(d);
    } catch(e) { console.error(e); }
    setStateLoading(false);
  }, []);

  const handleStateChange = (slug: string) => {
    setSelectedState(slug);
    fetchStateData(slug);
  };

  if (loading) return (
    <div style={{ minHeight: "100vh", background: "#0D1117", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'DM Serif Display',serif", fontSize: "22px", color: "rgba(255,255,255,0.2)", letterSpacing: "0.1em" }}>
      READING THE VIBES...
    </div>
  );

  if (!data) return (
    <div style={{ minHeight: "100vh", background: "#0D1117", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'DM Sans',sans-serif", color: "#E05252", fontSize: "14px" }}>
      API not reachable — run: uvicorn api:app --reload --port 8000
    </div>
  );

  const { scores, soft_signals, hard_data, brief } = data;
  const deltaC = dc(scores.delta);
  const fact = FACTS[factIdx];

  // Use state signals if state selected, else national
  const displaySignals = stateData ? stateData.signals : {
    food_news_score: soft_signals.food_news_score,
    employment_score: soft_signals.employment_score,
    general_anxiety_score: soft_signals.general_anxiety_score,
  };
  const displayVibe = stateData ? stateData.scores.vibe_score : scores.vibe_score;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap');
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
        html,body{background:#0D1117;color:#ECF0F1;min-height:100vh}
        ::-webkit-scrollbar{width:3px}::-webkit-scrollbar-thumb{background:#1E2A38}
        .tab{background:transparent;border:0.5px solid rgba(255,255,255,0.1);color:rgba(255,255,255,0.4);padding:6px 14px;border-radius:999px;cursor:pointer;font-size:11px;font-family:'DM Sans',sans-serif;transition:all .2s;letter-spacing:0.04em}
        .tab.active{background:rgba(255,255,255,0.07);border-color:rgba(255,255,255,0.2);color:#ECF0F1}
        .card{background:rgba(255,255,255,0.03);border:0.5px solid rgba(255,255,255,0.08);border-radius:12px;padding:18px}
        .driver-tag{display:inline-block;font-size:11px;padding:3px 9px;border-radius:999px;background:rgba(255,255,255,0.05);border:0.5px solid rgba(255,255,255,0.1);color:rgba(255,255,255,0.55);margin:3px 3px 3px 0;font-family:'DM Sans',sans-serif}
        .fact-fade{animation:fadeIn 0.6s ease}
        @keyframes fadeIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
        .state-select{background:rgba(255,255,255,0.05);border:0.5px solid rgba(255,255,255,0.15);color:#ECF0F1;padding:8px 12px;border-radius:8px;font-size:13px;font-family:'DM Sans',sans-serif;cursor:pointer;width:100%;outline:none;appearance:none;-webkit-appearance:none}
        .state-select:focus{border-color:rgba(255,255,255,0.3)}
        .state-select option{background:#1A2332;color:#ECF0F1}
        .news-row{display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:0.5px solid rgba(255,255,255,0.05)}
        .news-row:last-child{border-bottom:none}
        .src-item{padding:8px 0;border-bottom:0.5px solid rgba(255,255,255,0.05)}
        .src-item:last-child{border-bottom:none}
        .exp-item{padding:9px 0;border-bottom:0.5px solid rgba(255,255,255,0.05)}
        .exp-item:last-child{border-bottom:none}
        .step-row{display:flex;gap:10px;padding:7px 0;border-bottom:0.5px solid rgba(255,255,255,0.05)}
        .step-row:last-child{border-bottom:none}
        .step-num{width:20px;height:20px;border-radius:50%;background:rgba(255,255,255,0.06);border:0.5px solid rgba(255,255,255,0.1);display:flex;align-items:center;justify-content:center;font-size:10px;color:rgba(255,255,255,0.4);flex-shrink:0;margin-top:1px}
        .dot{width:5px;height:5px;border-radius:50%;cursor:pointer;transition:background .3s}
      `}</style>

      <div style={{ minHeight: "100vh", padding: "28px 20px", fontFamily: "'DM Sans',sans-serif" }}>
        <div style={{ display: "flex", gap: "20px", maxWidth: "1300px", margin: "0 auto", alignItems: "flex-start" }}>

          {/* LEFT */}
          <div style={{ width: "220px", flexShrink: 0, display: "flex", flexDirection: "column", gap: "12px" }}>

            {/* State selector */}
            <SideCard title="Filter by state">
              <div style={{ position: "relative" }}>
                <select className="state-select" value={selectedState} onChange={e => handleStateChange(e.target.value)}>
                  <option value="">🇮🇳 All India</option>
                  {STATES.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}
                </select>
                <div style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", fontSize: "10px", color: "rgba(255,255,255,0.3)", pointerEvents: "none" }}>▾</div>
              </div>

              {/* State result */}
              {stateLoading && (
                <div style={{ marginTop: "12px", fontSize: "11px", color: "rgba(255,255,255,0.3)", fontStyle: "italic", textAlign: "center" }}>
                  Fetching {STATES.find(s => s.slug === selectedState)?.name} data...
                </div>
              )}
              {stateData && !stateLoading && (
                <div style={{ marginTop: "12px" }}>
                  {stateData.data_source && (
                    <div style={{ textAlign: "center", marginBottom: "6px" }}>
                      <span style={{ fontSize: "10px", padding: "2px 8px", borderRadius: "999px", background: stateData.data_source === "real" ? "rgba(76,175,130,0.15)" : "rgba(232,145,58,0.15)", border: `0.5px solid ${stateData.data_source === "real" ? "rgba(76,175,130,0.4)" : "rgba(232,145,58,0.4)"}`, color: stateData.data_source === "real" ? "#4CAF82" : "#E8913A" }}>
                        {stateData.data_source === "real" ? "✓ Real news data" : "~ Estimated data"}
                      </span>
                    </div>
                  )}
                  <div style={{ fontSize: "28px", fontFamily: "'DM Serif Display',serif", color: sc(stateData.scores.vibe_score), marginBottom: "4px", textAlign: "center" }}>
                    {stateData.scores.vibe_score.toFixed(0)}
                  </div>
                  <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.4)", textAlign: "center", marginBottom: "8px" }}>Vibe Score</div>
                  <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.5)", lineHeight: 1.5, textAlign: "center", padding: "8px", background: "rgba(255,255,255,0.03)", borderRadius: "7px" }}>
                    {stateData.scores.interpretation}
                  </div>
                  <div style={{ marginTop: "10px", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "6px", textAlign: "center" }}>
                    {[
                      { l: "Food", v: stateData.article_counts.food },
                      { l: "Jobs", v: stateData.article_counts.employment },
                      { l: "General", v: stateData.article_counts.general },
                    ].map(item => (
                      <div key={item.l} style={{ background: "rgba(255,255,255,0.03)", borderRadius: "6px", padding: "6px 4px" }}>
                        <div style={{ fontSize: "14px", fontWeight: 600, color: "#ECF0F1" }}>{item.v}</div>
                        <div style={{ fontSize: "9px", color: "rgba(255,255,255,0.3)" }}>{item.l}</div>
                      </div>
                    ))}
                  </div>
                  {stateData.profile_note && (
                    <div style={{ marginTop: '10px', fontSize: '10px', color: 'rgba(255,255,255,0.3)', lineHeight: 1.5, fontStyle: 'italic', padding: '6px 8px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                      {stateData.profile_note}
                    </div>
                  )}
                  {stateData.top_queries?.length > 0 && (
                    <div style={{ marginTop: "10px" }}>
                      <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.25)", marginBottom: "6px" }}>Top stories this week</div>
                      {stateData.top_queries.slice(0, 3).map(([q, n]) => (
                        <div key={q} style={{ fontSize: "10px", color: "rgba(255,255,255,0.4)", padding: "3px 0", borderBottom: "0.5px solid rgba(255,255,255,0.04)", display: "flex", justifyContent: "space-between" }}>
                          <span style={{ maxWidth: "140px", lineHeight: 1.3 }}>{q}</span>
                          <span style={{ color: "rgba(255,255,255,0.25)" }}>{n}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {!selectedState && (
                <div style={{ marginTop: "10px", fontSize: "11px", color: "rgba(255,255,255,0.25)", fontStyle: "italic", lineHeight: 1.5 }}>
                  Select a state to see region-specific news anxiety scores
                </div>
              )}
            </SideCard>

            {/* Data sources */}
            <SideCard title="Data sources">
              {DATA_SOURCES.map(src => (
                <div key={src.name} className="src-item">
                  <div style={{ display: "flex", alignItems: "center", gap: "7px", marginBottom: "3px" }}>
                    <span style={{ fontSize: "14px" }}>{src.icon}</span>
                    <span style={{ fontSize: "11px", color: src.color, fontWeight: 500 }}>{src.name}</span>
                  </div>
                  <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.35)", lineHeight: 1.5, paddingLeft: "21px" }}>{src.tracks}</div>
                  <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.2)", paddingLeft: "21px", marginTop: "2px" }}>Updates: {src.updates}</div>
                </div>
              ))}
            </SideCard>

            {/* Live news */}
            {news.length > 0 && (
              <SideCard title="This week's top signals">
                {news.slice(0, 7).map(item => (
                  <div key={item.keyword} className="news-row">
                    <span style={{ fontSize: "10px", color: "rgba(255,255,255,0.5)", maxWidth: "130px", lineHeight: 1.3 }}>{item.keyword}</span>
                    <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                      <div style={{ width: `${Math.min(item.total_articles * 2, 36)}px`, height: "3px", background: "#E8913A", borderRadius: "2px", opacity: 0.6 }} />
                      <span style={{ fontSize: "10px", color: "rgba(255,255,255,0.3)" }}>{item.total_articles}</span>
                    </div>
                  </div>
                ))}
                <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.2)", marginTop: "6px" }}>articles · last 7 days</div>
              </SideCard>
            )}
          </div>

          {/* CENTRE */}
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "12px" }}>

            {/* Header */}
            <div>
              <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.25)", letterSpacing: "0.15em", textTransform: "uppercase", marginBottom: "6px" }}>
                Week of {new Date(data.week_ending).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
                {selectedState && stateData && (
                  <span style={{ marginLeft: "8px", color: "#E8913A" }}>· {stateData.state}</span>
                )}
              </div>
              <h1 style={{ fontFamily: "'DM Serif Display',serif", fontSize: "clamp(24px,4vw,36px)", fontWeight: 400, lineHeight: 1.1, color: "#ECF0F1", marginBottom: "6px" }}>
                India Vibe<br /><em style={{ color: "rgba(255,255,255,0.35)" }}>Economy Index</em>
              </h1>
              <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.35)", fontStyle: "italic" }}>
                {stateData ? stateData.scores.interpretation : scores.interpretation}
              </div>
            </div>

            {/* Delta */}
            <div className="card" style={{ borderColor: `${deltaC}25`, background: `${deltaC}0A` }}>
              <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
                <div style={{ fontSize: "clamp(40px,7vw,60px)", fontFamily: "'DM Serif Display',serif", color: deltaC, lineHeight: 1 }}>
                  {scores.delta > 0 ? "+" : ""}{scores.delta.toFixed(1)}
                </div>
                <div>
                  <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "3px" }}>Vibecession Delta (All India)</div>
                  <div style={{ fontSize: "13px", color: "#ECF0F1" }}>
                    {scores.delta < 0 ? "People feel worse than data justifies" : "People feel better than data suggests"}
                  </div>
                </div>
              </div>
            </div>

            {/* Score rings */}
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-around", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                <Ring value={displayVibe} label={selectedState && stateData ? `${stateData.state} Vibe` : "Vibe Score"} size={110} />
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.25)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "6px" }}>vs</div>
                  <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.3)", fontStyle: "italic", lineHeight: 1.5 }}>How people feel<br />vs what data says</div>
                  {stateData && (
                    <div style={{ marginTop: "8px", fontSize: "11px", padding: "4px 8px", borderRadius: "999px", background: `${dc(stateData.scores.vs_national)}15`, border: `0.5px solid ${dc(stateData.scores.vs_national)}40`, color: dc(stateData.scores.vs_national) }}>
                      {stateData.scores.vs_national > 0 ? "+" : ""}{stateData.scores.vs_national.toFixed(1)} vs national
                    </div>
                  )}
                </div>
                <Ring value={scores.hard_data_score} label="Hard Data" size={110} />
              </div>
            </div>

            {/* Tabs */}
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {(["overview", "signals", "brief"] as const).map(tab => (
                <button key={tab} className={`tab ${activeTab === tab ? "active" : ""}`} onClick={() => setActiveTab(tab)}>
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              ))}
              {selectedState && (
                <button className="tab" onClick={() => handleStateChange(selectedState)} style={{ borderColor: "#E8913A40", color: "#E8913A" }}>
                  ↻ Refresh {STATES.find(s => s.slug === selectedState)?.name}
                </button>
              )}
            </div>

            {/* Overview */}
            {activeTab === "overview" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {history.length > 1 && (
                  <div className="card">
                    <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.25)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "14px" }}>12-week trend · All India</div>
                    <ResponsiveContainer width="100%" height={140}>
                      <LineChart data={history} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                        <XAxis dataKey="week_ending" tick={{ fontSize: 9, fill: "rgba(255,255,255,0.25)" }}
                          tickFormatter={v => new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} />
                        <YAxis domain={[20, 80]} tick={{ fontSize: 9, fill: "rgba(255,255,255,0.25)" }} />
                        <Tooltip contentStyle={{ background: "#141D27", border: "0.5px solid rgba(255,255,255,0.1)", borderRadius: "8px", fontSize: "11px" }} labelStyle={{ color: "rgba(255,255,255,0.4)" }} />
                        <ReferenceLine y={50} stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
                        <Line dataKey="vibe_score" stroke="#E8913A" strokeWidth={2} dot={false} name="Vibe" />
                        <Line dataKey="hard_data_score" stroke="#5B9BD5" strokeWidth={2} dot={false} name="Hard Data" strokeDasharray="4 4" />
                      </LineChart>
                    </ResponsiveContainer>
                    <div style={{ display: "flex", gap: "14px", marginTop: "6px" }}>
                      <span style={{ fontSize: "10px", color: "#E8913A" }}>— Vibe Score</span>
                      <span style={{ fontSize: "10px", color: "#5B9BD5" }}>--- Hard Data</span>
                    </div>
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "10px" }}>
                  {[
                    { label: "CPI Score", value: hard_data.cpi_score, note: "MOSPI" },
                    { label: "Employment", value: hard_data.unemployment_score, note: "CMIE" },
                    { label: "Nifty Score", value: hard_data.nifty_score, note: "NSE" },
                  ].map(item => (
                    <div key={item.label} className="card" style={{ textAlign: "center" }}>
                      <div style={{ fontSize: "24px", fontFamily: "'DM Serif Display',serif", color: sc(item.value), marginBottom: "3px" }}>{item.value.toFixed(0)}</div>
                      <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.45)" }}>{item.label}</div>
                      <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.2)", marginTop: "1px" }}>{item.note}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Signals */}
            {activeTab === "signals" && (
              <div className="card">
                <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.25)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "16px" }}>
                  Soft signals — {selectedState && stateData ? `${stateData.state} specific` : "All India"}
                  {stateLoading && <span style={{ marginLeft: "8px", color: "#E8913A" }}>Loading...</span>}
                </div>
                <Bar label="Food price anxiety" value={displaySignals.food_news_score} source={`Google News — tomato, onion, dal headlines${stateData ? ` in ${stateData.state}` : " · Hindi + English"}`} />
                <Bar label="Employment anxiety" value={displaySignals.employment_score} source={`Google News — job loss, layoffs${stateData ? ` in ${stateData.state}` : ", rozgar nahi"}`} />
                <Bar label="General economic worry" value={displaySignals.general_anxiety_score} source={`Google News — recession, EMI, rent${stateData ? ` in ${stateData.state}` : ""}`} />
                {!stateData && (
                  <>
                    <Bar label="Search anxiety" value={soft_signals.search_anxiety} source="Google Trends — mehangai, petrol price, naukri" />
                    <Bar label="Market confidence" value={soft_signals.market_confidence} source="Nifty 50 + Sensex weekly performance" />
                  </>
                )}
                <div style={{ marginTop: "14px", padding: "10px 12px", background: "rgba(255,255,255,0.025)", borderRadius: "7px", fontSize: "11px", color: "rgba(255,255,255,0.35)", fontStyle: "italic", lineHeight: 1.6 }}>
                  50 = neutral · Above 60 = elevated anxiety · Below 40 = unusually calm
                </div>
              </div>
            )}

            {/* Brief */}
            {activeTab === "brief" && (
              <div className="card">
                {brief && brief.top_drivers[0] !== "Data unavailable" ? (
                  <>
                    <div style={{ fontFamily: "'DM Serif Display',serif", fontSize: "clamp(17px,3vw,22px)", color: "#ECF0F1", marginBottom: "14px", lineHeight: 1.35 }}>{brief.headline}</div>
                    <div style={{ fontSize: "13px", color: "rgba(255,255,255,0.65)", lineHeight: 1.85, marginBottom: "18px", borderLeft: "2px solid rgba(255,255,255,0.08)", paddingLeft: "14px" }}>{brief.body}</div>
                    <div>{brief.top_drivers.map((d, i) => <span key={i} className="driver-tag">{d}</span>)}</div>
                  </>
                ) : (
                  <div style={{ textAlign: "center", padding: "20px 0" }}>
                    <div style={{ fontSize: "13px", color: "rgba(255,255,255,0.3)", fontStyle: "italic", marginBottom: "12px" }}>Run the pipeline to generate this week's brief</div>
                    <code style={{ fontSize: "11px", background: "rgba(255,255,255,0.04)", padding: "8px 12px", borderRadius: "6px", color: "rgba(255,255,255,0.4)" }}>python pipeline.py</code>
                  </div>
                )}
              </div>
            )}

            <div style={{ textAlign: "center", fontSize: "10px", color: "rgba(255,255,255,0.15)", lineHeight: 1.8, marginTop: "4px" }}>
              Data: Google News India · Nifty 50 · Google Trends · AI: Groq Llama 3.3 70B<br />Updated weekly · 100% free · Not financial advice
            </div>
          </div>

          {/* RIGHT */}
          <div style={{ width: "220px", flexShrink: 0, display: "flex", flexDirection: "column", gap: "12px" }}>

            <SideCard title="What each score means">
              {EXPLAINERS.map(exp => (
                <div key={exp.label} className="exp-item">
                  <div style={{ fontSize: "12px", color: "#C5CDD6", fontWeight: 500, marginBottom: "2px" }}>{exp.label}</div>
                  <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.25)", fontStyle: "italic", marginBottom: "5px" }}>{exp.sub}</div>
                  <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.4)", lineHeight: 1.5, marginBottom: "6px" }}>{exp.desc}</div>
                  {exp.thresholds.map(t => (
                    <div key={t.r} style={{ display: "flex", alignItems: "flex-start", gap: "6px", marginTop: "4px" }}>
                      <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: t.c, flexShrink: 0, marginTop: "3px" }} />
                      <span style={{ fontSize: "10px", color: "rgba(255,255,255,0.35)", lineHeight: 1.4 }}><span style={{ color: t.c }}>{t.r}</span> — {t.l}</span>
                    </div>
                  ))}
                </div>
              ))}
            </SideCard>

            <SideCard title="Did you know?">
              <div key={factIdx} className="fact-fade">
                <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.55)", lineHeight: 1.7, marginBottom: "10px" }}>{fact.fact}</div>
                <div style={{ display: "inline-block", fontSize: "10px", padding: "2px 8px", borderRadius: "999px", background: "rgba(255,255,255,0.05)", border: "0.5px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.3)" }}>{fact.tag}</div>
              </div>
              <div style={{ display: "flex", gap: "5px", marginTop: "12px", justifyContent: "center" }}>
                {FACTS.map((_, i) => (
                  <div key={i} className="dot" onClick={() => setFactIdx(i)} style={{ background: i === factIdx ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.1)" }} />
                ))}
              </div>
            </SideCard>

            <SideCard title="How it works">
              {[
                { s: "1", l: "Collect", d: "4 agents fetch news, trends, market data in parallel" },
                { s: "2", l: "Score", d: "Groq 8B computes weighted vibe + hard data scores" },
                { s: "3", l: "Gap", d: "Delta = Vibe − Data. Negative = vibecession" },
                { s: "4", l: "Narrate", d: "Groq 70B writes a plain-English brief from the scores" },
              ].map(item => (
                <div key={item.s} className="step-row">
                  <div className="step-num">{item.s}</div>
                  <div>
                    <div style={{ fontSize: "11px", color: "#C5CDD6", fontWeight: 500, marginBottom: "2px" }}>{item.l}</div>
                    <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.35)", lineHeight: 1.4 }}>{item.d}</div>
                  </div>
                </div>
              ))}
              <div style={{ paddingTop: "7px", fontSize: "10px", color: "rgba(255,255,255,0.2)", fontStyle: "italic", paddingLeft: "30px" }}>Total cost: ₹0/week</div>
            </SideCard>

          </div>
        </div>
      </div>
    </>
  );
}
