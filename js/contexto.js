/* ===================================================================
   Contexto — conocimiento del negocio
   DATOS: lo ve todo el equipo (cómo venimos / referencia).
   DIAGNÓSTICO: solo un admin (qué cambiar / cómo / por qué).
   El acceso al diagnóstico es REAL por RLS (sql/contexto.sql): un
   usuario no-admin ni siquiera lo recibe de la base.
   Se carga como <script> clásico desde index.html; comparte el ámbito
   global con los demás archivos js/.
   =================================================================== */

/* ── Mini-render de markdown (encabezados, listas, tablas, negrita) ── */
function renderMd(texto) {
  const h = React.createElement;
  const lines = String(texto || "").replace(/\r/g, "").split("\n");
  const out = []; let i = 0, key = 0;
  const inline = s => {
    const parts = []; let rest = String(s), m, k = 0;
    const re = /\*\*([^*]+)\*\*|`([^`]+)`/;
    while ((m = rest.match(re))) {
      if (m.index > 0) parts.push(rest.slice(0, m.index));
      if (m[1] != null) parts.push(h("b", { key: k++ }, m[1]));
      else parts.push(h("code", { key: k++, style: { background: C.soft, padding: "0 4px", borderRadius: 4, fontSize: "0.9em" } }, m[2]));
      rest = rest.slice(m.index + m[0].length);
    }
    if (rest) parts.push(rest);
    return parts;
  };
  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) { i++; continue; }
    const hm = t.match(/^(#{1,3})\s+(.*)$/);
    if (hm) {
      const lvl = hm[1].length;
      out.push(h(lvl === 1 ? "h2" : lvl === 2 ? "h3" : "h4", { key: key++,
        className: lvl === 1 ? "text-xl font-black fraunces mt-1 mb-2" : lvl === 2 ? "text-base font-black mt-4 mb-1.5" : "text-sm font-bold mt-3 mb-1",
        style: { color: C.ink } }, inline(hm[2])));
      i++; continue;
    }
    if (t.startsWith("|")) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) { rows.push(lines[i].trim()); i++; }
      const cells = r => r.replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      const header = cells(rows[0]);
      const body = rows.slice(rows[1] && /^\|?[-: |]+\|?$/.test(rows[1]) ? 2 : 1).map(cells);
      out.push(h("div", { key: key++, className: "overflow-auto my-2" }, h("table", { style: { borderCollapse: "collapse", fontSize: 13 } },
        h("thead", null, h("tr", null, header.map((c, j) => h("th", { key: j, className: "text-left font-bold px-3 py-1.5", style: { background: "#F6F7F9", color: C.gray, border: "1px solid " + C.line } }, inline(c))))),
        h("tbody", null, body.map((r, ri) => h("tr", { key: ri }, r.map((c, j) => h("td", { key: j, className: "px-3 py-1.5", style: { border: "1px solid " + C.line, color: C.ink } }, inline(c)))))))));
      continue;
    }
    if (/^[-*]\s+/.test(t)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) { items.push(lines[i].trim().replace(/^[-*]\s+/, "")); i++; }
      out.push(h("ul", { key: key++, className: "list-disc pl-5 space-y-1 text-sm my-1.5", style: { color: C.ink } }, items.map((it, j) => h("li", { key: j }, inline(it)))));
      continue;
    }
    out.push(h("p", { key: key++, className: "text-sm my-1.5 leading-relaxed", style: { color: C.ink } }, inline(t)));
    i++;
  }
  return out;
}

/* ── Contexto ── */
function Contexto({ esAdmin }) {
  const h = React.createElement;
  const [datos, setDatos] = useState("");
  const [diag, setDiag] = useState(null);       // null = no cargado / sin acceso (no-admin)
  const [ok, setOk] = useState(null);           // ¿existe la tabla?
  const [edit, setEdit] = useState("");         // "" | "datos" | "diagnostico"
  const [draft, setDraft] = useState("");
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const { data, error } = await supa.from("contexto").select("*");
      if (error) { setOk(false); return; }
      setOk(true);
      const d = (data || []).find(r => r.clave === "datos");
      setDatos(d ? d.contenido : "");
      const dg = (data || []).find(r => r.clave === "diagnostico");
      setDiag(dg ? dg.contenido : (esAdmin ? "" : null));
    } catch (e) { setOk(false); }
  }, [esAdmin]);
  useEffect(() => { cargar(); }, [cargar]);

  const abrir = (clave, contenido) => { setDraft(contenido || ""); setEdit(clave); };
  const guardar = async () => {
    setGuardando(true);
    try {
      const { error } = await supa.from("contexto").upsert({ clave: edit, contenido: draft, actualizado: new Date().toISOString() }, { onConflict: "clave" });
      if (error) throw error;
      if (edit === "datos") setDatos(draft); else setDiag(draft);
      setEdit("");
    } catch (e) { alert("No se pudo guardar: " + (e.message || e)); }
    setGuardando(false);
  };

  const editor = clave => h("div", { className: "space-y-2" },
    h("textarea", { value: draft, onChange: e => setDraft(e.target.value), spellCheck: false,
      className: "w-full rounded-xl border p-3 text-sm font-mono outline-none", style: { borderColor: C.line, minHeight: 360, lineHeight: 1.5 } }),
    h("div", { className: "flex items-center gap-2" },
      h("button", { onClick: guardar, disabled: guardando, className: "text-sm font-bold text-white px-4 py-2 rounded-xl disabled:opacity-40", style: { background: C.blue } }, guardando ? "Guardando…" : "Guardar"),
      h("button", { onClick: () => setEdit(""), className: "text-sm font-bold px-4 py-2 rounded-xl", style: { color: C.gray } }, "Cancelar"),
      h("span", { className: "text-[11px]", style: { color: C.gray } }, "Formato markdown: # título, ## subtítulo, - lista, | tablas |, **negrita**.")));

  const tarjeta = ({ clave, titulo, contenido, nota, acento, icono }) => h("div", { className: "bg-white rounded-2xl border overflow-hidden", style: { borderColor: C.line } },
    h("div", { className: "px-5 py-3 border-b flex items-center justify-between gap-2 flex-wrap", style: { borderColor: C.line, background: acento ? C.amberS : "transparent" } },
      h("div", { className: "flex items-center gap-2" },
        icono && h("span", { style: { color: acento ? C.amber : C.gray, display: "inline-flex" } }, icono),
        h("div", null,
          h("div", { className: "text-sm font-black fraunces", style: { color: C.ink } }, titulo),
          nota && h("div", { className: "text-[11px]", style: { color: acento ? C.amber : C.gray } }, nota))),
      esAdmin && edit !== clave && h("button", { onClick: () => abrir(clave, contenido), className: "text-xs font-bold px-3 py-1.5 rounded-lg", style: { background: C.soft, color: C.blue } }, "Editar")),
    h("div", { className: "p-5" }, edit === clave ? editor(clave)
      : (String(contenido || "").trim() ? renderMd(contenido)
        : h("div", { className: "text-sm text-center py-4", style: { color: C.gray } }, esAdmin ? "Vacío. Tocá “Editar” para cargar el contenido." : "Sin contenido todavía."))));

  return h("div", { className: "space-y-5 max-w-[1000px]" },
    h("div", null,
      h("div", { className: "text-sm font-black uppercase tracking-widest", style: { color: C.blue } }, "Contexto del negocio"),
      h("div", { className: "text-[13px] mt-1", style: { color: C.gray } }, "Cómo venimos y cómo trabajamos. Los ", h("b", { style: { color: C.ink } }, "Datos"), " los ve todo el equipo; el ", h("b", { style: { color: C.ink } }, "Diagnóstico"), " es reservado.")),
    ok === false && h("div", { className: "rounded-xl px-4 py-3 text-xs", style: { background: C.amberS, color: C.amber } }, "⚠ Falta crear la tabla contexto en Supabase (sql/contexto.sql)."),
    tarjeta({ clave: "datos", titulo: "Datos", contenido: datos, nota: "Lo ve todo el equipo", acento: false }),
    esAdmin && tarjeta({ clave: "diagnostico", titulo: "Diagnóstico — reservado", contenido: diag || "", nota: "Solo lo ves vos (admin). El resto del equipo no lo recibe.", acento: true, icono: Ic.lock }));
}
