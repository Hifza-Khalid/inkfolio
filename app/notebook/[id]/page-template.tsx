// Pure presentational component — renders the visual background for a page template.
// All styling uses inline styles only to avoid dynamic Tailwind class generation.

interface PageTemplateProps {
  template: string;
  width?: number;
  height?: number;
  scale?: number; // 0–1, used for thumbnails
}

export function PageTemplate({ template, scale = 1 }: PageTemplateProps) {
  const s: React.CSSProperties = {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
  };

  switch (template) {
    case "lined":
      return (
        <div style={s}>
          <div style={{
            ...s,
            backgroundImage: `repeating-linear-gradient(
              to bottom,
              transparent,
              transparent ${28 * scale}px,
              #e2e8f0 ${28 * scale}px,
              #e2e8f0 ${28 * scale + 1}px
            )`,
            backgroundPositionY: `${48 * scale}px`,
          }} />
          {/* Left margin rule */}
          <div style={{
            position: "absolute",
            top: 0, bottom: 0,
            left: `${64 * scale}px`,
            width: 1,
            background: "#fca5a5",
            opacity: 0.6,
          }} />
        </div>
      );

    case "grid":
      return (
        <div style={{
          ...s,
          backgroundImage: `
            linear-gradient(to right, #e2e8f0 1px, transparent 1px),
            linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)
          `,
          backgroundSize: `${28 * scale}px ${28 * scale}px`,
        }} />
      );

    case "dotted":
      return (
        <div style={{
          ...s,
          backgroundImage: `radial-gradient(circle, #94a3b8 ${1 * scale}px, transparent ${1 * scale}px)`,
          backgroundSize: `${24 * scale}px ${24 * scale}px`,
        }} />
      );

    // ── Planners ──────────────────────────────────────────────────────
    case "daily":
      return (
        <div style={s}>
          {/* Header band */}
          <div style={{ position:"absolute", top:0, left:0, right:0, height: 56 * scale, background:"#eef2ff", borderBottom:"1px solid #c7d2fe" }} />
          {/* Hour rows */}
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} style={{
              position:"absolute",
              top: (56 + i * 52) * scale,
              left: 0, right: 0,
              height: 52 * scale,
              borderBottom: "1px solid #e2e8f0",
              display: "flex",
              alignItems: "flex-start",
            }}>
              <div style={{ width: 56 * scale, flexShrink: 0, paddingTop: 4 * scale, paddingLeft: 8 * scale, color:"#94a3b8", fontSize: 10 * scale, fontFamily:"sans-serif" }}>
                {String(8 + i).padStart(2,"0")}:00
              </div>
              <div style={{ flex:1, borderLeft:"1px solid #e2e8f0" }} />
            </div>
          ))}
        </div>
      );

    case "weekly":
      return (
        <div style={s}>
          <div style={{ position:"absolute", top:0, left:0, right:0, height: 36 * scale, background:"#eef2ff", borderBottom:"1px solid #c7d2fe" }} />
          {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((d, i) => (
            <div key={i} style={{
              position:"absolute",
              top: 36 * scale,
              bottom: 0,
              left: `${(i / 7) * 100}%`,
              width: `${100 / 7}%`,
              borderRight: i < 6 ? "1px solid #e2e8f0" : "none",
            }}>
              <div style={{ padding: `${4 * scale}px`, fontSize: 9 * scale, color:"#64748b", fontFamily:"sans-serif", fontWeight:600 }}>{d}</div>
            </div>
          ))}
        </div>
      );

    case "monthly":
      return (
        <div style={s}>
          <div style={{ position:"absolute", top:0, left:0, right:0, height: 36 * scale, background:"#eef2ff", borderBottom:"1px solid #c7d2fe" }} />
          <div style={{ position:"absolute", top: 36 * scale, left:0, right:0, bottom:0, display:"grid", gridTemplateColumns:"repeat(7,1fr)", gridTemplateRows:"repeat(5,1fr)" }}>
            {Array.from({ length: 35 }).map((_, i) => (
              <div key={i} style={{ borderRight: i % 7 < 6 ? "1px solid #e2e8f0" : "none", borderBottom:"1px solid #e2e8f0" }}>
                <div style={{ padding: `${3 * scale}px`, fontSize: 9 * scale, color:"#94a3b8", fontFamily:"sans-serif" }}>{i + 1}</div>
              </div>
            ))}
          </div>
        </div>
      );

    // ── Creators ──────────────────────────────────────────────────────
    case "content-plan":
      return (
        <div style={s}>
          <div style={{ position:"absolute", top:0, left:0, right:0, height: 44 * scale, background:"#fdf2f8", borderBottom:"2px solid #f9a8d4" }} />
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} style={{
              position:"absolute", left:0, right:0,
              top: (44 + i * 36) * scale,
              height: 36 * scale,
              borderBottom:"1px solid #fce7f3",
              display:"flex",
            }}>
              <div style={{ width: 80 * scale, borderRight:"1px solid #fce7f3", background: i % 2 === 0 ? "#fdf2f8" : "transparent" }} />
              <div style={{ flex:1 }} />
            </div>
          ))}
        </div>
      );

    case "brainstorm":
      return (
        <div style={s}>
          {/* Central bubble */}
          <div style={{ position:"absolute", top:"42%", left:"50%", transform:"translate(-50%,-50%)", width:80*scale, height:48*scale, borderRadius:24*scale, background:"#fef3c7", border:"2px solid #fcd34d" }} />
          {/* Spoke lines */}
          {[[-120,-80],[-80,-120],[80,-120],[120,-80],[120,80],[80,120],[-80,120],[-120,80]].map(([dx,dy],i) => (
            <div key={i} style={{
              position:"absolute", top:"42%", left:"50%",
              width: Math.hypot(dx,dy) * scale,
              height: 1,
              background:"#d1d5db",
              transformOrigin:"0 0",
              transform:`rotate(${Math.atan2(dy,dx)}rad)`,
            }} />
          ))}
          {/* Satellite bubbles */}
          {[[-130,-90],[-90,-130],[90,-130],[130,-90],[130,90],[90,130],[-90,130],[-130,90]].map(([dx,dy],i) => (
            <div key={i} style={{
              position:"absolute",
              top:`calc(42% + ${dy * scale}px)`,
              left:`calc(50% + ${dx * scale}px)`,
              transform:"translate(-50%,-50%)",
              width: 56*scale, height:32*scale,
              borderRadius:16*scale,
              background:"#ede9fe",
              border:"1px solid #c4b5fd",
            }} />
          ))}
        </div>
      );

    case "idea-journal":
      return (
        <div style={s}>
          <div style={{ position:"absolute", top:0, left:0, right:0, height:52*scale, background:"#f5f3ff", borderBottom:"2px solid #c4b5fd" }} />
          <div style={{ position:"absolute", top:52*scale, left:0, right:0, bottom:0, display:"flex" }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column" }}>
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} style={{ flex:1, borderBottom:"1px solid #ede9fe" }} />
              ))}
            </div>
            <div style={{ width:2*scale, background:"#ddd6fe" }} />
            <div style={{ width:90*scale, background:"#faf5ff", padding:8*scale }}>
              <div style={{ fontSize:7*scale, color:"#8b5cf6", fontFamily:"sans-serif", fontWeight:600, marginBottom:4*scale }}>IDEAS</div>
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} style={{ height:1, background:"#ede9fe", marginBottom:8*scale }} />
              ))}
            </div>
          </div>
        </div>
      );

    // ── Learning ──────────────────────────────────────────────────────
    case "study-notes":
      return (
        <div style={s}>
          <div style={{ position:"absolute", top:0, left:0, right:0, height:52*scale, background:"#f0fdf4", borderBottom:"2px solid #86efac" }} />
          {Array.from({ length: 14 }).map((_, i) => (
            <div key={i} style={{
              position:"absolute", left:0, right:0,
              top:(52 + i * 32)*scale, height:32*scale,
              borderBottom:"1px solid #dcfce7",
              display:"flex",
            }}>
              <div style={{ width:8*scale, background:"#bbf7d0" }} />
            </div>
          ))}
        </div>
      );

    case "cornell":
      return (
        <div style={s}>
          {/* Top header */}
          <div style={{ position:"absolute", top:0, left:0, right:0, height:44*scale, background:"#f0fdf4", borderBottom:"2px solid #86efac" }} />
          {/* Left cue column */}
          <div style={{ position:"absolute", top:44*scale, left:0, width:160*scale, bottom:100*scale, borderRight:"2px solid #86efac", background:"#f7fdf9" }} />
          {/* Right notes area */}
          <div style={{ position:"absolute", top:44*scale, left:160*scale, right:0, bottom:100*scale }}>
            {Array.from({ length: 16 }).map((_, i) => (
              <div key={i} style={{ position:"absolute", left:0, right:0, top:i*32*scale, height:32*scale, borderBottom:"1px solid #dcfce7" }} />
            ))}
          </div>
          {/* Bottom summary */}
          <div style={{ position:"absolute", left:0, right:0, bottom:0, height:100*scale, borderTop:"2px solid #86efac", background:"#f0fdf4" }} />
        </div>
      );

    case "research":
      return (
        <div style={s}>
          <div style={{ position:"absolute", top:0, left:0, right:0, height:56*scale, background:"#eff6ff", borderBottom:"2px solid #93c5fd" }} />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} style={{
              position:"absolute", left:24*scale, right:24*scale,
              top:(72 + i*80)*scale, height:72*scale,
              borderRadius:8*scale, border:"1px solid #bfdbfe",
              background:"#f8fafc",
            }} />
          ))}
        </div>
      );

    // ── Developers ────────────────────────────────────────────────────
    case "project-plan":
      return (
        <div style={s}>
          {/* Header */}
          <div style={{ position:"absolute", top:0, left:0, right:0, height:40*scale, background:"#eef2ff", borderBottom:"1px solid #c7d2fe", display:"flex", alignItems:"center" }}>
            {["Task","Owner","Status","Due","Priority"].map((h,i) => (
              <div key={i} style={{ flex: i===0?3:1, padding:`0 ${8*scale}px`, fontSize:8*scale, fontWeight:700, color:"#4f46e5", fontFamily:"sans-serif", borderRight:i<4?"1px solid #c7d2fe":"none" }}>{h}</div>
            ))}
          </div>
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} style={{
              position:"absolute", left:0, right:0,
              top:(40+i*32)*scale, height:32*scale,
              background: i%2===0?"transparent":"#f8faff",
              borderBottom:"1px solid #e0e7ff",
              display:"flex", alignItems:"center",
            }}>
              {[3,1,1,1,1].map((flex,j) => (
                <div key={j} style={{ flex, height:"100%", borderRight:j<4?"1px solid #e0e7ff":"none" }} />
              ))}
            </div>
          ))}
        </div>
      );

    case "tech-notes":
      return (
        <div style={{ ...s, background:"#0f172a" }}>
          {/* Line numbers gutter */}
          <div style={{ position:"absolute", top:0, left:0, width:48*scale, bottom:0, background:"#1e293b", borderRight:"1px solid #334155" }}>
            {Array.from({ length: 30 }).map((_,i) => (
              <div key={i} style={{ height:20*scale, paddingRight:8*scale, display:"flex", alignItems:"center", justifyContent:"flex-end", color:"#475569", fontSize:7*scale, fontFamily:"monospace" }}>{i+1}</div>
            ))}
          </div>
          {/* Code area lines */}
          <div style={{ position:"absolute", top:0, left:48*scale, right:0, bottom:0 }}>
            {Array.from({ length: 30 }).map((_,i) => (
              <div key={i} style={{ height:20*scale, borderBottom:"1px solid #1e293b" }} />
            ))}
          </div>
        </div>
      );

    default: // blank
      return null;
  }
}

/** Returns a human-readable label for a template id */
export function templateLabel(id: string): string {
  const labels: Record<string, string> = {
    blank: "Blank", lined: "Lined", grid: "Grid", dotted: "Dotted",
    daily: "Daily Planner", weekly: "Weekly Planner", monthly: "Monthly Planner",
    "content-plan": "Content Plan", brainstorm: "Brainstorm", "idea-journal": "Idea Journal",
    "study-notes": "Study Notes", cornell: "Cornell Notes", research: "Research",
    "project-plan": "Project Plan", "tech-notes": "Technical Notes",
  };
  return labels[id] ?? id;
}
