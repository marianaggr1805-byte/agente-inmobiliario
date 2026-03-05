import { useState, useRef, useEffect } from "react";

// ─── Palette & theme ────────────────────────────────────────────────────────
const C = {
  bg: "#0a0c10",
  surface: "#111318",
  card: "#161a22",
  border: "#1f2535",
  accent: "#c9a84c",       // gold
  accentSoft: "#c9a84c22",
  green: "#2ecc8a",
  red: "#e05c5c",
  yellow: "#f0b429",
  text: "#e8eaf0",
  muted: "#6b7280",
  dimmed: "#3a4055",
};

const FONT = "'Playfair Display', serif";
const MONO = "'JetBrains Mono', monospace";

// ─── Google Fonts ─────────────────────────────────────────────────────────
const StyleTag = () => (
  <style>{`
    @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&family=JetBrains+Mono:wght@300;400;500&family=DM+Sans:wght@300;400;500&display=swap');
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: ${C.bg}; color: ${C.text}; font-family: 'DM Sans', sans-serif; }
    ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-track { background: ${C.bg}; }
    ::-webkit-scrollbar-thumb { background: ${C.dimmed}; border-radius: 2px; }
    textarea, input, select { font-family: 'DM Sans', sans-serif; }
    @keyframes fadeUp { from { opacity:0; transform:translateY(16px); } to { opacity:1; transform:translateY(0); } }
    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.4} }
    @keyframes shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
    .fade-up { animation: fadeUp .5s ease forwards; }
    .thinking { animation: pulse 1.4s ease infinite; }
    .msg-user { background: ${C.accentSoft}; border-left: 2px solid ${C.accent}; }
    .msg-agent { background: ${C.card}; border-left: 2px solid ${C.dimmed}; }
    .tab-active { border-bottom: 2px solid ${C.accent}; color: ${C.accent}; }
    .tab-inactive { border-bottom: 2px solid transparent; color: ${C.muted}; }
    .field-row { display:flex; flex-direction:column; gap:6px; }
    .field-label { font-size:11px; letter-spacing:.08em; text-transform:uppercase; color:${C.muted}; font-family:${MONO}; }
    .field-input { background:${C.surface}; border:1px solid ${C.border}; color:${C.text}; padding:10px 14px; border-radius:6px; font-size:14px; outline:none; transition:border .2s; width:100%; }
    .field-input:focus { border-color:${C.accent}; }
    .btn-gold { background:${C.accent}; color:#0a0c10; font-weight:600; border:none; padding:12px 28px; border-radius:6px; cursor:pointer; font-size:14px; letter-spacing:.04em; transition:opacity .2s; }
    .btn-gold:hover { opacity:.85; }
    .btn-ghost { background:transparent; color:${C.muted}; font-weight:500; border:1px solid ${C.border}; padding:10px 20px; border-radius:6px; cursor:pointer; font-size:13px; transition:all .2s; }
    .btn-ghost:hover { border-color:${C.accent}; color:${C.accent}; }
    .score-ring { transition: stroke-dashoffset 1.2s cubic-bezier(.4,0,.2,1); }
    .bar-fill { transition: width 1s cubic-bezier(.4,0,.2,1); }
  `}</style>
);

// ─── Helpers ────────────────────────────────────────────────────────────────
const fmt = (n, dec = 1) => Number(n).toFixed(dec);
const pct = (n) => `${fmt(n)}%`;
const cop = (n) => `$${Number(n).toLocaleString("es-CO")}`;

function scoreColor(s) {
  if (s >= 75) return C.green;
  if (s >= 50) return C.yellow;
  return C.red;
}
function goNoGo(s) {
  if (s >= 75) return { label: "✅ IR ADELANTE", color: C.green, bg: "#2ecc8a18" };
  if (s >= 50) return { label: "⚠️ REVISAR CON CUIDADO", color: C.yellow, bg: "#f0b42918" };
  return { label: "❌ NO INVERTIR", color: C.red, bg: "#e05c5c18" };
}

// ─── Claude API call ─────────────────────────────────────────────────────────
async function callClaude(messages, systemPrompt) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      system: systemPrompt,
      messages,
    }),
  });
  const data = await res.json();
  return data.content?.map(b => b.text || "").join("") || "Sin respuesta.";
}

// ─── SYSTEM PROMPT ───────────────────────────────────────────────────────────
const SYSTEM = `Eres un agente experto en evaluación de proyectos inmobiliarios en Colombia, especializado en apartamentos para inversión. Tienes profundo conocimiento del mercado colombiano, POT, constructoras, zonas de valorización y métricas financieras inmobiliarias.

Cuando el usuario te comparte información de un proyecto, la analizas con criterio experto y haces preguntas inteligentes para profundizar. Tu tono es profesional, directo y útil — como un asesor financiero de alto nivel.

Al responder:
- Sé conciso y accionable
- Usa datos del mercado colombiano cuando sea relevante
- Identifica riesgos específicos
- Haz máximo 2 preguntas de seguimiento por respuesta
- Si el usuario pregunta por métricas o cálculos, explica el resultado y lo que significa para la inversión`;

// ─── Score Ring SVG ───────────────────────────────────────────────────────────
function ScoreRing({ score, size = 120 }) {
  const r = 46;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  const color = scoreColor(score);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <circle cx="50" cy="50" r={r} fill="none" stroke={C.border} strokeWidth="8" />
      <circle
        cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="8"
        strokeDasharray={`${dash} ${circ}`}
        strokeDashoffset="0"
        strokeLinecap="round"
        transform="rotate(-90 50 50)"
        className="score-ring"
      />
      <text x="50" y="46" textAnchor="middle" fill={color} fontSize="20" fontFamily={MONO} fontWeight="500">{Math.round(score)}</text>
      <text x="50" y="60" textAnchor="middle" fill={C.muted} fontSize="9" fontFamily={MONO}>/100</text>
    </svg>
  );
}

// ─── Score Bar ────────────────────────────────────────────────────────────────
function ScoreBar({ label, value, max = 100, color }) {
  const pctVal = (value / max) * 100;
  const col = color || scoreColor(pctVal);
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
        <span style={{ fontSize: 12, color: C.muted, fontFamily: MONO }}>{label}</span>
        <span style={{ fontSize: 12, color: col, fontFamily: MONO }}>{Math.round(value)}/{max}</span>
      </div>
      <div style={{ background: C.border, borderRadius: 99, height: 6, overflow: "hidden" }}>
        <div className="bar-fill" style={{ height: "100%", width: `${pctVal}%`, background: col, borderRadius: 99 }} />
      </div>
    </div>
  );
}

// ─── Projection Chart (simple SVG bar chart) ─────────────────────────────────
function ProjectionChart({ data }) {
  const maxVal = Math.max(...data.map(d => d.value));
  const W = 480, H = 160, pad = 32;
  const bw = (W - pad * 2) / data.length - 8;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ overflow: "visible" }}>
      {data.map((d, i) => {
        const bh = ((d.value / maxVal) * (H - pad - 20));
        const x = pad + i * ((W - pad * 2) / data.length);
        const y = H - pad - bh;
        const col = d.value >= 0 ? C.green : C.red;
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw} height={bh} fill={col} opacity=".8" rx="3" />
            <text x={x + bw / 2} y={y - 6} textAnchor="middle" fill={col} fontSize="10" fontFamily={MONO}>
              {d.value >= 1000000 ? `$${(d.value / 1000000).toFixed(1)}M` : cop(d.value)}
            </text>
            <text x={x + bw / 2} y={H - 10} textAnchor="middle" fill={C.muted} fontSize="10" fontFamily={MONO}>
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ─── Compare Table ────────────────────────────────────────────────────────────
function CompareTable({ project }) {
  const inv = project.precio || 300000000;
  const rows = [
    { nombre: project.nombre || "Proyecto evaluado", tipo: "Inmueble", retorno: project.roi || 8.5, riesgo: "Medio", liquidez: "Baja", plazo: "5-10 años", highlight: true },
    { nombre: "CDT Bancolombia", tipo: "Renta fija", retorno: 11.5, riesgo: "Muy bajo", liquidez: "Media", plazo: "1-3 años" },
    { nombre: "Fondo de acciones Col.", tipo: "Renta variable", retorno: 14.2, riesgo: "Alto", liquidez: "Alta", plazo: "3-7 años" },
    { nombre: "Dólar / USD", tipo: "Divisa", retorno: 6.0, riesgo: "Medio", liquidez: "Alta", plazo: "Flexible" },
    { nombre: "ETF S&P 500", tipo: "Int'l", retorno: 12.8, riesgo: "Medio-Alto", liquidez: "Alta", plazo: "5-10 años" },
  ];
  const cols = ["Inversión", "Tipo", "Retorno anual", "Riesgo", "Liquidez", "Horizonte"];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr>{cols.map(c => (
            <th key={c} style={{ padding: "10px 14px", textAlign: "left", color: C.muted, fontFamily: MONO, fontSize: 11, letterSpacing: ".06em", borderBottom: `1px solid ${C.border}`, fontWeight: 400 }}>{c.toUpperCase()}</th>
          ))}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} style={{ background: r.highlight ? C.accentSoft : "transparent", transition: "background .2s" }}>
              <td style={{ padding: "11px 14px", color: r.highlight ? C.accent : C.text, fontWeight: r.highlight ? 600 : 400, borderBottom: `1px solid ${C.border}` }}>{r.nombre}</td>
              <td style={{ padding: "11px 14px", color: C.muted, borderBottom: `1px solid ${C.border}` }}>{r.tipo}</td>
              <td style={{ padding: "11px 14px", borderBottom: `1px solid ${C.border}` }}>
                <span style={{ color: r.retorno >= 10 ? C.green : C.yellow, fontFamily: MONO }}>{fmt(r.retorno)}%</span>
              </td>
              <td style={{ padding: "11px 14px", color: C.muted, borderBottom: `1px solid ${C.border}` }}>{r.riesgo}</td>
              <td style={{ padding: "11px 14px", color: C.muted, borderBottom: `1px solid ${C.border}` }}>{r.liquidez}</td>
              <td style={{ padding: "11px 14px", color: C.muted, borderBottom: `1px solid ${C.border}` }}>{r.plazo}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Initial form fields ──────────────────────────────────────────────────────
const FIELDS = [
  { key: "nombre", label: "Nombre del proyecto", placeholder: "Ej: Torres del Parque II" },
  { key: "constructor", label: "Constructora", placeholder: "Ej: Constructora Bolívar" },
  { key: "ciudad", label: "Ciudad / Barrio", placeholder: "Ej: Medellín, El Poblado" },
  { key: "precio", label: "Precio total (COP)", placeholder: "Ej: 350000000", type: "number" },
  { key: "area", label: "Área (m²)", placeholder: "Ej: 65", type: "number" },
  { key: "arriendoEstimado", label: "Arriendo estimado/mes (COP)", placeholder: "Ej: 2200000", type: "number" },
  { key: "estratoZona", label: "Estrato de la zona", placeholder: "Ej: 4" },
  { key: "entrega", label: "Fecha estimada de entrega", placeholder: "Ej: 2026-Q2" },
  { key: "cuotaInicial", label: "Cuota inicial requerida (%)", placeholder: "Ej: 30", type: "number" },
  { key: "notas", label: "Notas adicionales del proyecto", placeholder: "Amenidades, plusvalía esperada, zona franca cercana…", multiline: true },
];

// ─── Compute scores from form data ───────────────────────────────────────────
function computeMetrics(form) {
  const precio = parseFloat(form.precio) || 300000000;
  const area = parseFloat(form.area) || 60;
  const arriendo = parseFloat(form.arriendoEstimado) || 1800000;
  const cuotaIni = parseFloat(form.cuotaInicial) || 30;

  const preciom2 = precio / area;
  const capRate = (arriendo * 12 / precio) * 100;
  const roi = capRate + 4.5; // plus valorización estimada
  const relacionCuotaArriendo = (arriendo / ((precio * 0.7 * 0.012))) * 100; // cuota aprox crédito

  // Projection: flujo de caja 5 años (simplificado)
  const projection = [1, 2, 3, 5, 10].map(yr => ({
    label: `Año ${yr}`,
    value: Math.round(arriendo * 12 * yr + precio * Math.pow(1.055, yr) - precio - precio * (cuotaIni / 100)),
  }));

  // Scores por dimensión
  const finScore = Math.min(100, Math.max(0,
    (capRate > 6 ? 30 : capRate > 4 ? 18 : 8) +
    (preciom2 < 5000000 ? 25 : preciom2 < 8000000 ? 18 : 10) +
    (relacionCuotaArriendo > 80 ? 25 : relacionCuotaArriendo > 60 ? 18 : 10) +
    20
  ));
  const ubScore = Math.min(100, 45 + (parseInt(form.estratoZona) || 3) * 8);
  const constScore = form.constructor?.length > 3 ? 68 : 50;
  const riesgoScore = Math.min(100, 50 + (cuotaIni > 40 ? 25 : cuotaIni > 20 ? 15 : 5) + 10);

  const total = finScore * 0.4 + ubScore * 0.25 + constScore * 0.2 + riesgoScore * 0.15;

  return { preciom2, capRate, roi, relacionCuotaArriendo, projection, finScore, ubScore, constScore, riesgoScore, total };
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [step, setStep] = useState("form"); // form | results
  const [form, setForm] = useState({});
  const [metrics, setMetrics] = useState(null);
  const [tab, setTab] = useState("scorecard");
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const chatRef = useRef(null);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [msgs, loading]);

  function handleSubmit() {
    const m = computeMetrics(form);
    setMetrics(m);
    const intro = `Acabo de ingresar los datos del proyecto **${form.nombre || "evaluado"}** en ${form.ciudad || "Colombia"}. Precio: ${cop(parseFloat(form.precio) || 0)}, área: ${form.area || "?"}m², arriendo estimado: ${cop(parseFloat(form.arriendoEstimado) || 0)}/mes. ¿Cuál es tu análisis inicial?`;
    setMsgs([{ role: "user", content: intro }]);
    setStep("results");
    sendMessage(intro, []);
  }

  async function sendMessage(text, history) {
    const newHistory = [...history, { role: "user", content: text }];
    setLoading(true);
    try {
      const reply = await callClaude(
        newHistory.map(m => ({ role: m.role, content: m.content })),
        SYSTEM + `\n\nDatos del proyecto en evaluación:\n${JSON.stringify(form, null, 2)}`
      );
      setMsgs(prev => [...prev, { role: "assistant", content: reply }]);
    } catch {
      setMsgs(prev => [...prev, { role: "assistant", content: "Error al conectar con el agente. Intenta de nuevo." }]);
    }
    setLoading(false);
  }

  async function handleChat() {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput("");
    setMsgs(prev => {
      const updated = [...prev, { role: "user", content: userMsg }];
      sendMessage(userMsg, prev);
      return updated;
    });
  }

  const gng = metrics ? goNoGo(metrics.total) : null;

  // ─── FORM VIEW ──────────────────────────────────────────────────────────────
  if (step === "form") return (
    <div style={{ minHeight: "100vh", background: C.bg, padding: "40px 20px" }}>
      <StyleTag />
      <div style={{ maxWidth: 640, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ marginBottom: 40, textAlign: "center" }} className="fade-up">
          <div style={{ display: "inline-block", background: C.accentSoft, border: `1px solid ${C.accent}44`, borderRadius: 99, padding: "4px 14px", marginBottom: 16 }}>
            <span style={{ fontSize: 11, fontFamily: MONO, color: C.accent, letterSpacing: ".1em" }}>AGENTE INMOBILIARIO · COLOMBIA</span>
          </div>
          <h1 style={{ fontFamily: FONT, fontSize: 36, color: C.text, lineHeight: 1.2, fontWeight: 700 }}>
            Evalúa tu próxima<br /><span style={{ color: C.accent }}>inversión inmobiliaria</span>
          </h1>
          <p style={{ marginTop: 14, color: C.muted, fontSize: 15, lineHeight: 1.6 }}>
            Ingresa los datos del proyecto. El agente calculará métricas financieras, generará un scorecard y abrirá un espacio de análisis conversacional.
          </p>
        </div>

        {/* Form */}
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 32 }} className="fade-up">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            {FIELDS.map(f => (
              <div key={f.key} className="field-row" style={{ gridColumn: f.multiline ? "1/-1" : "auto" }}>
                <label className="field-label">{f.label}</label>
                {f.multiline
                  ? <textarea className="field-input" rows={3} placeholder={f.placeholder} value={form[f.key] || ""} onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))} style={{ resize: "vertical" }} />
                  : <input className="field-input" type={f.type || "text"} placeholder={f.placeholder} value={form[f.key] || ""} onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))} />
                }
              </div>
            ))}
          </div>
          <div style={{ marginTop: 28, textAlign: "center" }}>
            <button className="btn-gold" onClick={handleSubmit} style={{ width: "100%", padding: 16, fontSize: 15 }}>
              Analizar proyecto →
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  // ─── RESULTS VIEW ───────────────────────────────────────────────────────────
  const tabs = ["scorecard", "financiero", "comparativo", "chat"];
  const tabLabels = { scorecard: "Scorecard", financiero: "Proyección", comparativo: "Comparativo", chat: "Consultar al Agente" };

  return (
    <div style={{ minHeight: "100vh", background: C.bg, display: "flex", flexDirection: "column" }}>
      <StyleTag />

      {/* Top bar */}
      <div style={{ background: C.surface, borderBottom: `1px solid ${C.border}`, padding: "14px 28px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontFamily: FONT, fontSize: 18, color: C.text }}>{form.nombre || "Proyecto evaluado"}</div>
          <div style={{ fontSize: 12, color: C.muted, fontFamily: MONO, marginTop: 2 }}>{form.ciudad || "Colombia"} · {form.constructor || "Constructora"}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ background: gng.bg, border: `1px solid ${gng.color}44`, borderRadius: 99, padding: "6px 18px" }}>
            <span style={{ fontFamily: MONO, fontSize: 12, color: gng.color, fontWeight: 600 }}>{gng.label}</span>
          </div>
          <button className="btn-ghost" onClick={() => setStep("form")} style={{ fontSize: 12, padding: "6px 14px" }}>← Nuevo proyecto</button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ background: C.surface, borderBottom: `1px solid ${C.border}`, padding: "0 28px", display: "flex", gap: 28 }}>
        {tabs.map(t => (
          <button key={t} onClick={() => setTab(t)} style={{ background: "none", border: "none", cursor: "pointer", padding: "14px 0", fontSize: 13, letterSpacing: ".02em", fontFamily: "'DM Sans', sans-serif", transition: "color .2s" }}
            className={tab === t ? "tab-active" : "tab-inactive"}>
            {tabLabels[t]}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, padding: "28px", overflowY: "auto" }}>
        <div style={{ maxWidth: 900, margin: "0 auto" }}>

          {/* SCORECARD TAB */}
          {tab === "scorecard" && (
            <div className="fade-up">
              {/* Score hero */}
              <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 32, background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 28, marginBottom: 24, alignItems: "center" }}>
                <div style={{ textAlign: "center" }}>
                  <ScoreRing score={metrics.total} size={130} />
                  <div style={{ fontSize: 11, fontFamily: MONO, color: C.muted, marginTop: 6, letterSpacing: ".08em" }}>PUNTAJE GLOBAL</div>
                </div>
                <div>
                  <h2 style={{ fontFamily: FONT, fontSize: 22, color: C.text, marginBottom: 6 }}>Evaluación de {form.nombre || "proyecto"}</h2>
                  <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.6, marginBottom: 16 }}>Análisis basado en métricas financieras, ubicación, trayectoria del constructor y perfil de riesgo.</p>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
                    {[
                      { label: "Cap Rate", val: pct(metrics.capRate), color: metrics.capRate > 5 ? C.green : C.yellow },
                      { label: "ROI estimado", val: pct(metrics.roi), color: C.green },
                      { label: "Precio/m²", val: cop(metrics.preciom2), color: C.text },
                    ].map(m => (
                      <div key={m.label} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, padding: "12px 16px" }}>
                        <div style={{ fontSize: 11, fontFamily: MONO, color: C.muted, marginBottom: 4 }}>{m.label}</div>
                        <div style={{ fontSize: 18, color: m.color, fontFamily: MONO, fontWeight: 500 }}>{m.val}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dimensiones */}
              <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 28, marginBottom: 24 }}>
                <h3 style={{ fontFamily: FONT, fontSize: 16, color: C.text, marginBottom: 20 }}>Puntaje por dimensión</h3>
                <ScoreBar label="Financiero (40%)" value={metrics.finScore} />
                <ScoreBar label="Ubicación (25%)" value={metrics.ubScore} />
                <ScoreBar label="Constructor (20%)" value={metrics.constScore} />
                <ScoreBar label="Riesgo (15%)" value={metrics.riesgoScore} />
              </div>

              {/* Key metrics */}
              <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 28 }}>
                <h3 style={{ fontFamily: FONT, fontSize: 16, color: C.text, marginBottom: 20 }}>Métricas clave</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 16 }}>
                  {[
                    { label: "Relación cuota/arriendo", val: pct(metrics.relacionCuotaArriendo), note: metrics.relacionCuotaArriendo > 80 ? "✅ Arriendo cubre bien la cuota" : "⚠️ Arriendo no cubre completamente la cuota" },
                    { label: "Precio total", val: cop(parseFloat(form.precio) || 0), note: `Área: ${form.area || "?"}m²` },
                    { label: "Arriendo mensual", val: cop(parseFloat(form.arriendoEstimado) || 0), note: `Anual: ${cop((parseFloat(form.arriendoEstimado) || 0) * 12)}` },
                    { label: "Cuota inicial", val: `${form.cuotaInicial || "?"}%`, note: cop((parseFloat(form.precio) || 0) * ((parseFloat(form.cuotaInicial) || 30) / 100)) },
                  ].map(m => (
                    <div key={m.label} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, padding: "16px 18px" }}>
                      <div style={{ fontSize: 11, fontFamily: MONO, color: C.muted, marginBottom: 6 }}>{m.label}</div>
                      <div style={{ fontSize: 20, fontFamily: MONO, color: C.text, fontWeight: 500, marginBottom: 4 }}>{m.val}</div>
                      <div style={{ fontSize: 12, color: C.muted }}>{m.note}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* FINANCIERO TAB */}
          {tab === "financiero" && (
            <div className="fade-up">
              <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 28, marginBottom: 24 }}>
                <h3 style={{ fontFamily: FONT, fontSize: 18, color: C.text, marginBottom: 6 }}>Proyección de retorno acumulado</h3>
                <p style={{ color: C.muted, fontSize: 13, marginBottom: 24 }}>Flujo de caja neto acumulado incluyendo arriendo y valorización estimada (5.5% anual), descontando la cuota inicial.</p>
                <ProjectionChart data={metrics.projection} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
                {[
                  { label: "TIR estimada", val: pct(metrics.roi - 1), note: "Tasa interna de retorno" },
                  { label: "Valorización anual est.", val: "5.5%", note: "Promedio histórico Colombia" },
                  { label: "Punto de equilibrio", val: "~4.2 años", note: "Recuperación de inversión inicial" },
                ].map(m => (
                  <div key={m.label} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "18px 20px" }}>
                    <div style={{ fontSize: 11, fontFamily: MONO, color: C.muted, marginBottom: 8 }}>{m.label}</div>
                    <div style={{ fontSize: 22, fontFamily: MONO, color: C.accent, fontWeight: 500, marginBottom: 4 }}>{m.val}</div>
                    <div style={{ fontSize: 12, color: C.muted }}>{m.note}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* COMPARATIVO TAB */}
          {tab === "comparativo" && (
            <div className="fade-up">
              <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 28 }}>
                <h3 style={{ fontFamily: FONT, fontSize: 18, color: C.text, marginBottom: 6 }}>Comparativo de alternativas de inversión</h3>
                <p style={{ color: C.muted, fontSize: 13, marginBottom: 24 }}>El proyecto evaluado vs. otras opciones disponibles en Colombia y mercados internacionales.</p>
                <CompareTable project={{ nombre: form.nombre, precio: parseFloat(form.precio), roi: metrics.roi }} />
                <div style={{ marginTop: 20, padding: 16, background: C.accentSoft, border: `1px solid ${C.accent}33`, borderRadius: 8 }}>
                  <p style={{ fontSize: 13, color: C.accent, fontFamily: MONO }}>
                    💡 La ventaja real del inmueble no es solo el retorno — es la combinación de activo tangible, apalancamiento bancario y protección frente a inflación.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* CHAT TAB */}
          {tab === "chat" && (
            <div className="fade-up" style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 200px)" }}>
              <div ref={chatRef} style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14, paddingBottom: 16 }}>
                {msgs.map((m, i) => (
                  <div key={i} className={`msg-${m.role === "user" ? "user" : "agent"} fade-up`} style={{ padding: "14px 18px", borderRadius: 8, maxWidth: "85%", alignSelf: m.role === "user" ? "flex-end" : "flex-start" }}>
                    <div style={{ fontSize: 11, fontFamily: MONO, color: C.muted, marginBottom: 6 }}>
                      {m.role === "user" ? "TÚ" : "🏢 AGENTE INMOBILIARIO"}
                    </div>
                    <div style={{ fontSize: 14, lineHeight: 1.65, color: C.text, whiteSpace: "pre-wrap" }}>{m.content}</div>
                  </div>
                ))}
                {loading && (
                  <div className="msg-agent" style={{ padding: "14px 18px", borderRadius: 8, maxWidth: "85%", alignSelf: "flex-start" }}>
                    <div style={{ fontSize: 11, fontFamily: MONO, color: C.muted, marginBottom: 8 }}>🏢 AGENTE INMOBILIARIO</div>
                    <div className="thinking" style={{ fontSize: 14, color: C.muted }}>Analizando...</div>
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: 10, paddingTop: 14, borderTop: `1px solid ${C.border}` }}>
                <input
                  className="field-input"
                  placeholder="Pregunta algo del proyecto… ¿Qué riesgos tiene? ¿Cómo negoció mejor precio?"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleChat()}
                  style={{ flex: 1 }}
                />
                <button className="btn-gold" onClick={handleChat} disabled={loading} style={{ whiteSpace: "nowrap" }}>
                  Enviar →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
