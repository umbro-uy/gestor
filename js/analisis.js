/* ===================================================================
   Análisis — cruce BAS/Fenicio/WMS, facturación y metas mensuales
   Parte del Gestor del Equipo. Se carga como <script> clásico desde
   index.html; comparte el ámbito global con los demás archivos js/.
   =================================================================== */


/* ── ResultadoCruce (componente separado para evitar hooks en IIFE) ── */
function ResultadoCruce({
  pendientes
}) {
  if (!pendientes) return null;
  const {
    grupos,
    factDuplicadas,
    pedDuplicados,
    porTienda,
    tieneCuponInfo,
    fenCols
  } = pendientes;
  const sumImporte = arr => arr.reduce((a, r) => a + (r.importe || 0), 0);
  const exportarXLSX = (rows, nombre) => {
    if (!rows || !rows.length) {
      alert("No hay datos para exportar.");
      return;
    }
    try {
      const limpias = rows.map(r => {
        const o = {};
        Object.entries(r).forEach(([k, v]) => {
          if (typeof v !== "object" && typeof v !== "function") o[k] = v;
        });
        return o;
      });
      const ws = XLSX.utils.json_to_sheet(limpias);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Datos");
      XLSX.writeFile(wb, `${nombre}.xlsx`);
    } catch (e) {
      alert("Error al exportar: " + e.message);
    }
  };
  // Una fila del export COMPLETO: todos los datos del cruce de un pedido, con su clasificación y el porqué,
  // en columnas ordenadas para poder auditar a mano (qué vino de Fenicio, qué del WMS, si tiene factura, etc.).
  const filaExport = (r, clasificacion) => ({
    "Nro pedido": r.nro,
    "Tienda": r.tienda || "—",
    "Fecha compra": r.fecha,
    "Clasificación": clasificacion,
    "Motivo": r.razon || "",
    "Estado entrega (Fenicio)": r.estadoFen || "",
    "Estado (Fenicio)": r.estadoPago || "",
    "Estado de pago (Fenicio)": r.estadoPago2 || "",
    "Estado WMS (Encuentra)": r.estadoWMS || "",
    "Importe": r.importe != null ? r.importe : "",
    "PCN": r.pcn ? "Sí" : "",
    "Click & Collect": r.clickCollect ? "Sí" : "",
    "Pago Después": r.pagoDespues ? "Sí" : "",
    "Con cupón": r.conCupon ? "Sí" : "",
    "Cupón": r.cupon || "",
    "SKUs PCN": r.skusPcn || "",
    "N° facturas": r.nFact != null ? r.nFact : "",
    "N° notas de crédito": r.nNCs != null ? r.nNCs : ""
  });
  // Export de TODO el cruce: cada pedido analizado (de cualquier categoría), una sola vez, sin filtros, para
  // validar manualmente que la clasificación es correcta. Los `grupos` particionan todos los pedidos, así que
  // recorrerlos todos = el cruce completo. Orden: primero lo accionable, después lo ya resuelto.
  const ORDEN_EXPORT = [
    ["revisar", "Falta factura (revisar)"],
    ["ccForzar", "C&C a forzar"],
    ["pagoDespues", "Pago Después"],
    ["pcnManual", "PCN (manual)"],
    ["facturaDup", "Facturado (posible duplicado)"],
    ["pendienteOK", "En proceso (no se factura aún)"],
    ["facturado", "Facturado"],
    ["canceladoConFactura", "Cancelado c/factura"],
    ["canceladoCupon", "Cancelado c/cupón (manual)"],
    ["cancelado", "Cancelado"]
  ];
  const totalCruce = ORDEN_EXPORT.reduce((n, [k]) => n + ((grupos[k] || []).length), 0);
  const exportarTodo = () => {
    const filas = [];
    ORDEN_EXPORT.forEach(([k, label]) => (grupos[k] || []).forEach(r => filas.push(filaExport(r, label))));
    if (!filas.length) { alert("No hay pedidos para exportar. Cargá el BAS y el reporte de Fenicio y cruzá primero."); return; }
    exportarXLSX(filas, "cruce-completo-" + new Date().toISOString().slice(0, 10));
  };
  const fmtI = n => "$" + Math.round(n || 0).toLocaleString("es-UY");
  const TABS = [{
    id: "revisar",
    l: "⚠ Revisar",
    c: C.red,
    s: C.redS,
    arr: grupos.revisar
  }, {
    id: "ccForzar",
    l: "C&C a forzar",
    c: "#0891B2",
    s: "#CFFAFE",
    arr: grupos.ccForzar || []
  }, {
    id: "pagoDespues",
    l: "Pago Después",
    c: "#0D9488",
    s: "#CCFBF1",
    arr: grupos.pagoDespues || []
  }, {
    id: "facturaDup",
    l: "Facturas duplicadas",
    c: "#7C3AED",
    s: "#F3F0FF",
    arr: factDuplicadas || []
  }, {
    id: "pcnManual",
    l: "PCN (manual)",
    c: "#B45309",
    s: "#FEF3C7",
    arr: grupos.pcnManual || []
  }, {
    id: "pendienteOK",
    l: "Pendiente OK",
    c: C.blue,
    s: C.soft,
    arr: grupos.pendienteOK
  }, {
    id: "facturado",
    l: "Facturado",
    c: C.green,
    s: C.greenS,
    arr: grupos.facturado
  }, {
    id: "canceladoCupon",
    l: "Cancelado c/cupón (manual)",
    c: "#C2410C",
    s: "#FFEDD5",
    arr: grupos.canceladoCupon || []
  }, {
    id: "canceladoFactura",
    l: "Cancelado c/factura",
    c: "#BE123C",
    s: "#FFE4E6",
    arr: grupos.canceladoConFactura || []
  }, {
    id: "cancelado",
    l: "Cancelados",
    c: C.gray,
    s: "#EEF1F5",
    arr: grupos.cancelado
  }];
  const pcnArr = grupos.pcnManual || [];
  const tabInicial = grupos.revisar.length > 0 ? "revisar" : (grupos.canceladoConFactura || []).length > 0 ? "canceladoFactura" : (grupos.canceladoCupon || []).length > 0 ? "canceladoCupon" : (factDuplicadas || []).length > 0 ? "facturaDup" : pcnArr.length > 0 ? "pcnManual" : "facturado";
  // Selección ACUMULABLE de categorías: se pueden marcar varias tarjetas y la lista/export muestran la UNIÓN.
  // Cada clic agrega o saca esa categoría. `soloTab` = la única seleccionada (o null si hay 0 o varias): se usa
  // para conservar los estilos/columnas especiales de una sola categoría (p.ej. la tabla de duplicados).
  const [tabsSel, setTabsSel] = useState([tabInicial]);
  const POR_PAGINA = 25;
  const [pagina, setPagina] = useState(0);
  // Filtro por tienda: se activa al clickear una fila de "Vendido vs. facturado por tienda".
  const [filtroTienda, setFiltroTienda] = useState(null);
  const toggleTab = id => { setTabsSel(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]); setPagina(0); };
  const estaSel = id => tabsSel.includes(id);
  const soloTab = tabsSel.length === 1 ? tabsSel[0] : null;
  const filtrarTienda = t => { setFiltroTienda(f => f === t ? null : t); setPagina(0); };
  // La lista mostrada y los conteos de las solapas respetan el filtro de tienda.
  const arrDe = t => filtroTienda ? t.arr.filter(r => (r.tienda || "—") === filtroTienda) : t.arr;
  // Categorías seleccionadas y la UNIÓN de sus pedidos (sin repetir por Nº de pedido), guardando la etiqueta
  // de categoría de cada uno para el export. Respeta el filtro de tienda.
  const tabsSeleccionadas = TABS.filter(t => tabsSel.includes(t.id));
  const catPorNro = new Map();
  const arr = (() => {
    const out = [], vis = new Set();
    tabsSeleccionadas.forEach(t => { const lbl = t.l.replace("⚠ ", ""); arrDe(t).forEach(r => { const k = String(r.nro); if (!vis.has(k)) { vis.add(k); catPorNro.set(k, lbl); out.push(r); } }); });
    return out;
  })();
  const tituloSel = tabsSeleccionadas.length === 1 ? tabsSeleccionadas[0].l.replace("⚠ ", "") : tabsSeleccionadas.length === 0 ? "Sin categoría seleccionada" : tabsSeleccionadas.length + " categorías seleccionadas";
  const colorSel = tabsSeleccionadas.length === 1 ? tabsSeleccionadas[0].c : C.blue;
  const totalPags = Math.max(1, Math.ceil(arr.length / POR_PAGINA));
  const pagActual = Math.min(pagina, totalPags - 1);
  const filasPagina = arr.slice(pagActual * POR_PAGINA, pagActual * POR_PAGINA + POR_PAGINA);
  const ccArr = grupos.ccForzar || [];
  const sinFacturaTotal = grupos.revisar.length + ccArr.length + grupos.pendienteOK.length + pcnArr.length;
  const sinFacturaUrgente = grupos.revisar.length + ccArr.length;
  const sinFacturaMonto = sumImporte(grupos.revisar) + sumImporte(ccArr) + sumImporte(grupos.pendienteOK) + sumImporte(pcnArr);
  const fmtSigno = n => (n < 0 ? "−" : "") + "$" + Math.abs(Math.round(n || 0)).toLocaleString("es-UY");
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, (porTienda && porTienda.some(t => (t.pendCount || 0) > 0)) && /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-2xl border overflow-hidden",
    style: { borderColor: C.line }
  }, /*#__PURE__*/React.createElement("div", {
    className: "px-4 py-3 border-b",
    style: { borderColor: C.line }
  }, /*#__PURE__*/React.createElement("span", { className: "text-sm font-bold", style: { color: C.ink } }, "Pendientes sin factura por tienda"),
    /*#__PURE__*/React.createElement("span", { className: "text-xs ml-2", style: { color: C.gray } }, "Lo que falta facturar en cada tienda (la facturación está en Metas por tienda y Progreso anual) · "), /*#__PURE__*/React.createElement("span", { className: "text-xs font-bold", style: { color: C.blue } }, "clic en una tienda para filtrar los pendientes")),
  /*#__PURE__*/React.createElement("div", { className: "overflow-x-auto" }, /*#__PURE__*/React.createElement("table", {
    className: "w-full", style: { fontSize: 12 }
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", { style: { background: "#F6F7F9" } },
    ["Tienda", "Sin factura (pend.)"].map((hh, i) => /*#__PURE__*/React.createElement("th", {
      key: hh, className: "px-3 py-2 font-bold uppercase", style: { color: C.gray, fontSize: 10, textAlign: i === 0 ? "left" : "right" }
    }, hh)))),
  /*#__PURE__*/React.createElement("tbody", null, porTienda.map(t => /*#__PURE__*/React.createElement("tr", { key: t.tienda, onClick: () => filtrarTienda(t.tienda), title: "Filtrar pedidos sin factura de " + t.tienda, style: { borderTop: `1px solid ${C.line}`, cursor: "pointer", background: filtroTienda === t.tienda ? C.soft : "transparent" } },
    /*#__PURE__*/React.createElement("td", { className: "px-3 py-2 font-bold", style: { color: C.ink } }, t.tienda),
    /*#__PURE__*/React.createElement("td", { className: "px-3 py-2 tabular-nums text-right", style: { color: (t.pendCount || 0) > 0 ? C.red : C.gray } }, (t.pendCount || 0) > 0 ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", { className: "font-bold" }, t.pendCount), " · ", fmtI(t.pendMonto)) : "—"))),
  /*#__PURE__*/React.createElement("tr", { style: { borderTop: `2px solid ${C.line}`, background: "#FAFBFC" } },
    /*#__PURE__*/React.createElement("td", { className: "px-3 py-2 font-black", style: { color: C.ink } }, "Total"),
    /*#__PURE__*/React.createElement("td", { className: "px-3 py-2 tabular-nums text-right font-black", style: { color: C.red } }, porTienda.reduce((a, t) => a + (t.pendCount || 0), 0) > 0 ? porTienda.reduce((a, t) => a + (t.pendCount || 0), 0) + " · " + fmtI(porTienda.reduce((a, t) => a + (t.pendMonto || 0), 0)) : "—"))))),
  !tieneCuponInfo && (grupos.cancelado.length > 0) && /*#__PURE__*/React.createElement("div", {
    className: "rounded-xl px-4 py-2 text-xs font-semibold",
    style: { background: C.amberS, color: C.amber }
  }, "ℹ El reporte de Fenicio cargado no trae columna de cupón, así que no se pueden separar los cancelados con cupón web. Exportá el reporte de ventas que incluye \"Cupón\" (el de Nacional/TimeOut) para verlos.")),
  (grupos.revisar.length + (grupos.ccForzar || []).length + (grupos.pagoDespues || []).length + (grupos.pcnManual || []).length + (grupos.canceladoCupon || []).length) > 0 && /*#__PURE__*/React.createElement("div", { className: "space-y-2" },
    /*#__PURE__*/React.createElement("div", { className: "text-xs font-black uppercase tracking-wide", style: { color: C.gray } }, "Falta por facturar · a revisar"),
    /*#__PURE__*/React.createElement("div", { className: "grid sm:grid-cols-3 lg:grid-cols-5 gap-3" },
      [
        { id: "revisar", l: "Automática", sub: "Ya entregados — emitir factura", arr: grupos.revisar, c: C.red, s: C.redS },
        { id: "ccForzar", l: "Click & Collect", sub: "No se autofacturan — forzar en el WMS", arr: grupos.ccForzar || [], c: "#0891B2", s: "#CFFAFE" },
        { id: "pagoDespues", l: "Pago Después", sub: "Revisar caso a caso — puede no faltar factura", arr: grupos.pagoDespues || [], c: "#0D9488", s: "#CCFBF1" },
        { id: "pcnManual", l: "Manual · PCN", sub: "Personalizadas — solicitar al WMS", arr: grupos.pcnManual || [], c: "#B45309", s: "#FEF3C7" },
        { id: "canceladoCupon", l: "Manual · Cupón", sub: "Cupón web — facturar a mano", arr: grupos.canceladoCupon || [], c: "#C2410C", s: "#FFEDD5" }
      ].map(k => /*#__PURE__*/React.createElement("button", {
        key: k.id, onClick: () => toggleTab(k.id),
        className: "text-left rounded-2xl p-4 border transition-all", style: { background: k.s, borderColor: k.c + "55", boxShadow: estaSel(k.id) ? "inset 0 0 0 2px " + k.c : "none" }
      },
        /*#__PURE__*/React.createElement("div", { className: "text-2xl font-black fraunces tabular-nums", style: { color: k.c } }, arrDe(k).length),
        /*#__PURE__*/React.createElement("div", { className: "text-xs font-bold mt-0.5", style: { color: k.c } }, k.l),
        /*#__PURE__*/React.createElement("div", { className: "text-[11px] mt-0.5", style: { color: C.gray } }, k.sub, arrDe(k).length > 0 ? " · " + fmtI(sumImporte(arrDe(k))) : "")))),
    grupos.pendienteOK.length > 0 && /*#__PURE__*/React.createElement("div", { className: "text-[11px]", style: { color: C.gray } }, grupos.pendienteOK.length, " pedidos aún en proceso (no se facturan todavía)")), /*#__PURE__*/React.createElement("div", { className: "text-[11px] px-1 flex items-center gap-2 flex-wrap", style: { color: C.gray } }, /*#__PURE__*/React.createElement("span", null, "Tip: tocá varias categorías para acumularlas y exportarlas juntas."), tabsSel.length > 1 && /*#__PURE__*/React.createElement("button", { onClick: () => setTabsSel([tabInicial]), className: "font-bold underline", style: { color: C.blue } }, "Limpiar (" + tabsSel.length + " seleccionadas)")), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-8 gap-2"
  }, TABS.map(t => /*#__PURE__*/React.createElement("button", {
    key: t.id,
    onClick: () => toggleTab(t.id),
    className: "rounded-2xl p-3 text-left transition-all border",
    style: {
      background: estaSel(t.id) ? t.c : "#fff",
      color: estaSel(t.id) ? "#fff" : t.c,
      borderColor: estaSel(t.id) ? t.c : C.line
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-xl font-black tabular-nums fraunces"
  }, arrDe(t).length), /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] font-bold uppercase tracking-wide mt-0.5 leading-tight opacity-90"
  }, t.l.replace("⚠ ", "")), arrDe(t)[0]?.importe != null && /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] mt-0.5 opacity-75"
  }, fmtI(sumImporte(arrDe(t))))))), ((grupos.canceladoConFactura || []).length + (factDuplicadas || []).length) > 0 && /*#__PURE__*/React.createElement("div", {
    className: "text-xs px-1 flex flex-wrap items-center gap-x-2 gap-y-1", style: { color: C.gray }
  }, /*#__PURE__*/React.createElement("span", { className: "font-bold uppercase tracking-wide text-[10px]" }, "A revisar:"),
    (grupos.canceladoConFactura || []).length > 0 && /*#__PURE__*/React.createElement("button", {
      onClick: () => toggleTab("canceladoFactura"), className: "font-bold underline", style: { color: "#BE123C" }
    }, grupos.canceladoConFactura.length, " cancelados con factura (anular)"),
    (factDuplicadas || []).length > 0 && /*#__PURE__*/React.createElement("button", {
      onClick: () => toggleTab("facturaDup"), className: "font-bold underline", style: { color: "#7C3AED" }
    }, factDuplicadas.length, " facturados de más sin NC")), /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-2xl border overflow-hidden",
    style: {
      borderColor: C.line
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "px-4 py-3 border-b flex items-center justify-between gap-2",
    style: {
      borderColor: C.line
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-sm font-bold",
    style: {
      color: colorSel
    }
  }, tituloSel, " — ", arr.length, " pedido", arr.length !== 1 ? "s" : "", filtroTienda && /*#__PURE__*/React.createElement("span", { className: "ml-2 text-xs font-bold px-2 py-0.5 rounded-full", style: { background: C.soft, color: C.blue } }, filtroTienda, " ✕")), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-2"
  }, filtroTienda && /*#__PURE__*/React.createElement("button", {
    onClick: () => setFiltroTienda(null), className: "text-xs font-bold", style: { color: C.blue }
  }, "Ver todas"), arr[0]?.importe != null && /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-bold",
    style: {
      color: C.gray
    }
  }, fmtI(sumImporte(arr))), arr.length > 0 && /*#__PURE__*/React.createElement("button", {
    onClick: () => exportarXLSX(arr.map(r => filaExport(r, catPorNro.get(String(r.nro)) || "")), `facturacion-${tabsSel.length === 1 ? tabsSel[0] : "seleccion"}${filtroTienda ? "-" + filtroTienda : ""}`),
    className: "text-xs font-bold px-2.5 py-1 rounded-lg flex items-center gap-1",
    style: {
      background: C.soft,
      color: C.blue
    }
  }, "↓ Exportar XLSX", tabsSeleccionadas.length > 1 ? " (" + tabsSeleccionadas.length + " categorías)" : ""), totalCruce > 0 && /*#__PURE__*/React.createElement("button", {
    onClick: exportarTodo,
    title: "Exporta TODOS los pedidos analizados (todas las categorías, sin filtros) con su clasificación y motivo, para validar el cruce a mano",
    className: "text-xs font-bold px-2.5 py-1 rounded-lg flex items-center gap-1",
    style: {
      background: C.blue,
      color: "#fff"
    }
  }, "↓ Exportar TODO el cruce (", totalCruce, ")"))), /*#__PURE__*/React.createElement("div", {
    className: "overflow-x-auto"
  }, /*#__PURE__*/React.createElement("table", {
    className: "w-full",
    style: {
      fontSize: 12
    }
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", {
    style: {
      background: "#F6F7F9"
    }
  }, soloTab === "pedDup" ? ["Pedido", "Apariciones"].map(h => /*#__PURE__*/React.createElement("th", {
    key: h,
    className: "px-3 py-2 text-left font-bold uppercase",
    style: {
      color: C.gray,
      fontSize: 10
    }
  }, h)) : soloTab === "facturaDup" ? ["Pedido", "Tienda", "Facturas (importe s/IVA)", "NC", "Duplicado neto"].map(h => /*#__PURE__*/React.createElement("th", {
    key: h,
    className: "px-3 py-2 text-left font-bold uppercase",
    style: {
      color: C.gray,
      fontSize: 10
    }
  }, h)) : ["Pedido", "Tienda", "Fecha", "Estado Fenicio", "Estado WMS", "Motivo", "Importe"].map(h => /*#__PURE__*/React.createElement("th", {
    key: h,
    className: "px-3 py-2 text-left font-bold uppercase",
    style: {
      color: C.gray,
      fontSize: 10
    }
  }, h)))), /*#__PURE__*/React.createElement("tbody", null, filasPagina.map((r, i) => /*#__PURE__*/React.createElement("tr", {
    key: pagActual * POR_PAGINA + i,
    style: {
      borderTop: `1px solid ${C.line}`,
      background: soloTab === "revisar" ? "#FFF8F8" : soloTab === "facturaDup" ? "#FAF8FF" : "#fff"
    }
  }, soloTab === "pedDup" ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2 font-bold tabular-nums"
  }, r.nro), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2 font-bold",
    style: {
      color: C.red
    }
  }, r.apariciones, "×")) : soloTab === "facturaDup" ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2 font-bold tabular-nums"
  }, r.nro), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2",
    style: {
      color: C.gray
    }
  }, r.tienda), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2 tabular-nums",
    style: {
      color: C.ink, fontSize: 11
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "font-bold", style: { color: "#7C3AED" }
  }, r.facturas, " facturas: "), r.detalle), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2 tabular-nums",
    style: {
      color: C.gray
    }
  }, r.ncs || "—"), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2 font-bold tabular-nums",
    style: {
      color: r.dupNeto > 0 ? C.red : C.green
    }
  }, r.dupNeto > 0 ? "$" + Math.round(r.dupNeto).toLocaleString("es-UY") : "acreditado ✓")) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2 font-bold tabular-nums"
  }, r.nro), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2 whitespace-nowrap",
    style: {
      fontSize: 11,
      color: C.gray
    }
  }, r.tienda || "—"), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2 whitespace-nowrap",
    style: {
      color: C.gray
    }
  }, String(r.fecha || "").slice(0, 10)), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2",
    style: {
      fontSize: 11
    }
  }, r.estadoFen), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2",
    style: {
      fontSize: 11,
      color: /no est/i.test(r.estadoWMS || "") ? C.amber : C.gray
    }
  }, r.estadoWMS), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2",
    style: {
      fontSize: 11,
      color: soloTab === "revisar" ? C.red : soloTab === "pendienteOK" ? C.blue : C.gray
    }
  }, r.razon || "—"), /*#__PURE__*/React.createElement("td", {
    className: "px-3 py-2 font-bold tabular-nums"
  }, "$", (r.importe || 0).toLocaleString("es-UY")))))))), arr.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "px-4 py-2.5 flex items-center justify-between gap-2 text-xs",
    style: {
      color: C.gray,
      borderTop: `1px solid ${C.line}`
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "tabular-nums"
  }, "Mostrando ", pagActual * POR_PAGINA + 1, "–", Math.min((pagActual + 1) * POR_PAGINA, arr.length), " de ", arr.length), totalPags > 1 && /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-1"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setPagina(p => Math.max(0, p - 1)),
    disabled: pagActual === 0,
    className: "px-2.5 py-1 rounded-lg font-bold disabled:opacity-30",
    style: { background: C.soft, color: C.blue }
  }, "‹ Anterior"), /*#__PURE__*/React.createElement("span", {
    className: "px-2 font-bold tabular-nums",
    style: { color: C.ink }
  }, pagActual + 1, " / ", totalPags), /*#__PURE__*/React.createElement("button", {
    onClick: () => setPagina(p => Math.min(totalPags - 1, p + 1)),
    disabled: pagActual >= totalPags - 1,
    className: "px-2.5 py-1 rounded-lg font-bold disabled:opacity-30",
    style: { background: C.soft, color: C.blue }
  }, "Siguiente ›"))), arr.length === 0 && /*#__PURE__*/React.createElement("div", {
    className: "px-4 py-6 text-sm text-center",
    style: {
      color: soloTab === "pcnManual" || soloTab === "pagoDespues" ? C.gray : C.green
    }
  }, tabsSel.length === 0 ? "Seleccioná una o más categorías de arriba para ver los pedidos." : filtroTienda ? "Sin pedidos de " + filtroTienda + " en esta categoría." : soloTab === "pcnManual" ? "Los pedidos PCN (prendas personalizadas) se detectan desde el Monitor WMS (columna \"Articulo\", prefijo PCN). Si esto está vacío, cargá el Monitor Ecommerce o no hay PCN sin facturar." : soloTab === "pagoDespues" ? "No encontré el método de pago \"Pago Después\" en tu reporte de Fenicio, así que no puedo separarlos. Para detectarlos, el export tiene que traer una columna con el medio de pago (buscamos el texto \"Pago Después\" en cualquier columna). Columnas de tu reporte actual: " + ((fenCols || []).join(" · ") || "—") + ". Agregá el medio de pago al export (o decime en qué columna/valor figura) y los separo." : "✓ Sin casos en esta categoría.")));
}

/* ── MesesAnio: componente separado para poder usar useState ── */
function MesesAnio({
  dataMeses,
  anio,
  fmtUSD,
  colMeta,
  fmtM
}) {
  const [expandido, setExpandido] = useState(false);
  const mesActual = new Date().toISOString().slice(0, 7);
  const visibles = expandido ? dataMeses : dataMeses.filter(d => d.tieneDatos || d.m === mesActual);
  const C2 = {
    blue: "var(--ac)",
    soft: "var(--ac-s)",
    ink: "var(--hd)",
    gray: "#64748B",
    line: "#E5E9F0"
  };
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-xs font-black uppercase tracking-wide",
    style: {
      color: C2.gray
    }
  }, "Mes a mes ", anio), /*#__PURE__*/React.createElement("button", {
    onClick: () => setExpandido(v => !v),
    className: "text-xs font-bold px-3 py-1 rounded-lg",
    style: {
      color: C2.blue,
      background: C2.soft
    }
  }, expandido ? "Contraer ↑" : "Ver todos los meses ↓")), /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-2xl border overflow-hidden",
    style: {
      borderColor: C2.line
    }
  }, visibles.map((d, i) => {
    // Sin meta cargada no se puede calcular cumplimiento: no inventamos un 100%.
    const sinMeta = !(d.mMeta > 0);
    const pct = sinMeta ? null : Math.round(d.mReal / d.mMeta * 100);
    const col = sinMeta ? C2.gray : colMeta(pct);
    const esMesActual = d.m === mesActual;
    return /*#__PURE__*/React.createElement("div", {
      key: d.m,
      className: "flex items-center gap-3 px-4 py-2.5",
      style: {
        borderTop: i ? `1px solid ${C2.line}` : "none",
        background: esMesActual ? "#F8FAFF" : "#fff"
      }
    }, /*#__PURE__*/React.createElement("div", {
      className: "w-16 shrink-0 flex items-center gap-1.5"
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-xs font-bold",
      style: {
        color: esMesActual ? C2.blue : C2.ink
      }
    }, fmtM(d.m)), esMesActual && /*#__PURE__*/React.createElement("span", {
      className: "text-[9px] font-black px-1 rounded-full",
      style: {
        background: C2.soft,
        color: C2.blue
      }
    }, "HOY")), /*#__PURE__*/React.createElement("div", {
      className: "flex-1"
    }, d.tieneDatos && !sinMeta ? /*#__PURE__*/React.createElement(Bar, {
      pct: Math.min(pct || 0, 100),
      color: col,
      h: 6
    }) : /*#__PURE__*/React.createElement("div", {
      className: "h-1.5 rounded-full",
      style: {
        background: "#EDF0F5"
      }
    })), /*#__PURE__*/React.createElement("div", {
      className: "w-32 shrink-0 text-right"
    }, d.tieneDatos ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      className: "text-xs font-black tabular-nums",
      style: {
        color: col
      }
    }, sinMeta ? "Sin meta" : `${pct}%`), /*#__PURE__*/React.createElement("div", {
      className: "text-[10px] tabular-nums",
      style: {
        color: C2.gray
      }
    }, sinMeta ? "facturado " + fmtUSD(d.mReal) : fmtUSD(d.mReal) + "/" + fmtUSD(d.mMeta))) : /*#__PURE__*/React.createElement("div", {
      className: "text-[10px]",
      style: {
        color: "#C5CBD6"
      }
    }, "Sin datos")));
  })));
}

/* ── ProgresoAnual: componente separado ── */
function ProgresoAnual({
  metas,
  porMesNeto,
  fmtUSD,
  colMeta,
  fmtM
}) {
  const anio = new Date().getFullYear();
  const TIENDAS_META2 = ["TimeOut", "Tienda Nacional", "Classico", "MercadoLibre"];
  const MESES_ANIO = Array.from({
    length: 12
  }, (_, i) => `${anio}-${String(i + 1).padStart(2, "0")}`);
  const OBJ_ANUAL = 100000000;
  let totalRealAnio = 0,
    totalMetaAnio = 0;
  const dataMeses = MESES_ANIO.map(m => {
    // Real = facturación neta del BAS (fuente de verdad) para cada tienda; si el BAS cargado no
    // trae ese mes/tienda, cae al real guardado en la fila de metas (p.ej. MercadoLibre, que es
    // manual). Antes solo se contaba el real de las tiendas que tenían fila de meta → el total
    // anual quedaba corto. Ahora se suman las 4 tiendas siempre.
    let mReal = 0, mMeta = 0;
    TIENDAS_META2.forEach(t => {
      const row = metas.find(x => x.mes === m && x.tienda === t);
      const realBAS = porMesNeto && porMesNeto[m] ? porMesNeto[m][t] : undefined;
      mReal += realBAS != null ? Number(realBAS) : Number((row && row.real) || 0);
      mMeta += Number((row && row.meta) || 0);
    });
    totalRealAnio += mReal;
    totalMetaAnio += mMeta;
    return {
      m,
      mReal,
      mMeta,
      tieneDatos: mReal > 0 || mMeta > 0
    };
  });
  const pctAnual = Math.round(totalRealAnio / OBJ_ANUAL * 100);
  const colAnual = colMeta(pctAnual);
  const C2 = {
    blue: "var(--ac)",
    soft: "var(--ac-s)",
    ink: "var(--hd)",
    gray: "#64748B",
    line: "#E5E9F0"
  };
  return /*#__PURE__*/React.createElement("section", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-2xl border p-5",
    style: {
      borderColor: C2.line
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-start justify-between gap-3 flex-wrap mb-3"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-xs font-black uppercase tracking-wide",
    style: {
      color: C2.gray
    }
  }, "Objetivo anual ", anio), /*#__PURE__*/React.createElement("div", {
    className: "text-3xl font-black fraunces tabular-nums mt-0.5",
    style: {
      color: colAnual
    }
  }, fmtUSD(totalRealAnio)), /*#__PURE__*/React.createElement("div", {
    className: "text-xs mt-0.5",
    style: {
      color: C2.gray
    }
  }, "de ", /*#__PURE__*/React.createElement("span", {
    className: "font-bold",
    style: {
      color: C2.ink
    }
  }, "$100.000.000"), " objetivo · ", pctAnual, "% acumulado")), /*#__PURE__*/React.createElement("div", {
    className: "text-right"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-xs font-bold uppercase tracking-wide",
    style: {
      color: C2.gray
    }
  }, "Ritmo necesario / mes"), /*#__PURE__*/React.createElement("div", {
    className: "text-xl font-black fraunces tabular-nums",
    style: {
      color: C2.blue
    }
  }, fmtUSD(OBJ_ANUAL / 12)))), /*#__PURE__*/React.createElement(Bar, {
    pct: pctAnual,
    color: colAnual,
    h: 12
  })), /*#__PURE__*/React.createElement(MesesAnio, {
    dataMeses: dataMeses,
    anio: anio,
    fmtUSD: fmtUSD,
    colMeta: colMeta,
    fmtM: fmtM
  }));
}

/* ── Metas mensuales de facturación ── */
const TIENDAS_META = ["TimeOut", "Tienda Nacional", "Classico", "MercadoLibre"];
const MAPA_SUC = {
  "WEB Time Out": "TimeOut",
  "WEB Nacional": "Tienda Nacional",
  "WEB Clásico": "Classico",
  "WEB Clasico": "Classico"
};
// Lookup tolerante: primero exact match, luego palabras clave (case-insensitive, sin tildes)
const mapearTienda = suc => {
  const s = String(suc || "").trim();
  if (MAPA_SUC[s]) return MAPA_SUC[s];
  const sl = s.toLowerCase()
    .replace(/[áàä]/g,"a").replace(/[éèë]/g,"e")
    .replace(/[íìï]/g,"i").replace(/[óòö]/g,"o").replace(/[úùü]/g,"u");
  if (sl.includes("time") || sl.includes("timeout")) return "TimeOut";
  if (sl.includes("nacional")) return "Tienda Nacional";
  if (sl.includes("clasico") || sl.includes("classico")) return "Classico";
  return null;
};
// Clasificación de comprobantes del BAS por PREFIJO (fuente de verdad indicada por operaciones):
//   Notas de crédito → 5004 / 5104 / 5102 / 5204   ·   Facturas → 5011 / 5111 / 5211 / 5001 / 5101 / 5201
// Si el archivo no trae Prefijo se cae al "Abreviado" (NCD… / FA…) como respaldo.
// Fusiona el resumen de facturación NUEVO con el ya guardado (memoria acumulada del año). Los meses que
// ya estaban se conservan; los meses presentes en el archivo nuevo se REEMPLAZAN (para re-cargar un mes
// corregido). Así no hay que volver a cargar enero (ni los meses viejos) en cada actualización.
const mergeResumen = (viejo, nuevo) => {
  if (!viejo) return nuevo;
  const mm = (a, b) => { const r = { ...(a || {}) }; Object.keys(b || {}).forEach(k => { r[k] = b[k]; }); return r; };
  const out = { ...nuevo };  // metadata/columnas: las del archivo más reciente
  ["porMes", "porMesConIVA", "porMesNeto", "ncdPorMes", "ncdPorMesTienda", "cantPedMes", "cantFacMes"].forEach(k => { out[k] = mm(viejo[k], nuevo[k]); });
  out.meses = Array.from(new Set([...(viejo.meses || []), ...(nuevo.meses || [])])).sort();
  // Totales acumulados recomputados desde los mapas fusionados (no doble-cuentan meses re-cargados).
  out.fabTotal = Object.values(out.cantFacMes || {}).reduce((a, tt) => a + Object.values(tt || {}).reduce((x, y) => x + (Number(y) || 0), 0), 0);
  out.ncdTotal = Object.values(out.ncdPorMes || {}).reduce((a, o) => a + ((o && o.cant) || 0), 0);
  return out;
};
const NCD_PREFIJOS = new Set(["5004", "5104", "5102", "5204"]);
const FAC_PREFIJOS = new Set(["5011", "5111", "5211", "5001", "5101", "5201"]);
const esNCDrow = r => {
  const p = String(r.Prefijo || "").trim();
  if (NCD_PREFIJOS.has(p)) return true;
  if (FAC_PREFIJOS.has(p)) return false;
  const a = String(r.Abreviado || "").trim().toUpperCase();
  return a.startsWith("NCD") || a.startsWith("NTC") || a === "NC";
};
const esFABrow = r => {
  if (String(r.Anulado || "0").trim() === "1") return false;
  const p = String(r.Prefijo || "").trim();
  if (NCD_PREFIJOS.has(p)) return false;
  if (FAC_PREFIJOS.has(p)) return true;
  const a = String(r.Abreviado || "").trim().toUpperCase();
  return a === "FAB" || a === "FA" || a === "FAC" || a.startsWith("FA");
};
// Clave única de comprobante (Prefijo+Numero). BA/BB vienen repetidos en cada renglón del mismo
// comprobante, así que hay que quedarse con UN renglón por comprobante antes de sumar importes.
const claveComprobante = r => {
  const num = String(r.Numero || "").trim();
  return num ? String(r.Prefijo || "").trim() + "-" + num : "OBS:" + String(r.Observacion || "").trim();
};

/* ── Facturación por período: cuánto se facturó y en qué fechas, con filtro Desde/Hasta ── */
function Facturado({ resumenBAS, fmtUSD, fmtM }) {
  const h = React.createElement;
  const meses = resumenBAS.meses || [];
  const [desde, setDesde] = useState(meses[0] || "");
  const [hasta, setHasta] = useState(meses[meses.length - 1] || "");
  // Al recargar un BAS nuevo, reencuadrar el filtro al rango disponible.
  useEffect(() => {
    if (meses.length) { setDesde(meses[0]); setHasta(meses[meses.length - 1]); }
  }, [resumenBAS]);
  const TIENDAS = ["TimeOut", "Tienda Nacional", "Classico"];
  const enRango = m => (!desde || m >= desde) && (!hasta || m <= hasta);
  const mesesSel = meses.filter(enRango);
  const tot = {}; TIENDAS.forEach(t => tot[t] = { neto: 0, ncd: 0, ped: 0, fac: 0 });
  let nNcd = 0;
  mesesSel.forEach(m => {
    TIENDAS.forEach(t => {
      tot[t].neto += resumenBAS.porMesNeto?.[m]?.[t] || 0;
      tot[t].ncd += resumenBAS.ncdPorMesTienda?.[m]?.[t] || 0;
      tot[t].ped += resumenBAS.cantPedMes?.[m]?.[t] || 0;
      tot[t].fac += resumenBAS.cantFacMes?.[m]?.[t] || 0;
    });
    nNcd += resumenBAS.ncdPorMes?.[m]?.cant || 0;
  });
  const totalNeto = TIENDAS.reduce((a, t) => a + tot[t].neto, 0);
  const totalFac = TIENDAS.reduce((a, t) => a + tot[t].fac, 0);
  const inpMes = (val, setV) => h("input", {
    type: "month", value: val, min: meses[0], max: meses[meses.length - 1],
    onChange: e => setV(e.target.value),
    className: "text-sm rounded-lg border px-2 py-1 outline-none", style: { borderColor: C.line }
  });
  return h("div", { className: "bg-white rounded-2xl border p-5", style: { borderColor: C.line } },
    h("div", { className: "flex items-start justify-between gap-3 flex-wrap mb-4" },
      h("div", null,
        h("div", { className: "text-xs font-black uppercase tracking-wide", style: { color: C.gray } }, "Facturado en el período", h("span", { className: "font-normal normal-case ml-1" }, "(sin IVA, neto de NC · 3 tiendas del BAS)")),
        h("div", { className: "text-3xl font-black fraunces tabular-nums mt-0.5", style: { color: C.ink } }, fmtUSD(totalNeto)),
        h("div", { className: "text-xs mt-0.5", style: { color: C.gray } }, totalFac.toLocaleString("es-UY"), " facturas", nNcd > 0 ? " · " + nNcd + " NCD" : "")),
      h("div", { className: "flex items-end gap-2" },
        h("div", null, h("div", { className: "text-[10px] font-bold uppercase tracking-wide mb-0.5", style: { color: C.gray } }, "Desde"), inpMes(desde, setDesde)),
        h("div", null, h("div", { className: "text-[10px] font-bold uppercase tracking-wide mb-0.5", style: { color: C.gray } }, "Hasta"), inpMes(hasta, setHasta)))),
    h("div", { className: "grid sm:grid-cols-3 gap-3" },
      TIENDAS.map(t => h("div", { key: t, className: "rounded-xl p-3", style: { background: "#F6F7F9" } },
        h("div", { className: "text-xs font-bold uppercase tracking-wide mb-1", style: { color: C.gray } }, t),
        h("div", { className: "text-xl font-black tabular-nums fraunces", style: { color: C.ink } }, fmtUSD(tot[t].neto)),
        tot[t].ncd > 0 && h("div", { className: "text-xs", style: { color: C.amber } }, "−", fmtUSD(tot[t].ncd), " NCD"),
        h("div", { className: "text-xs", style: { color: C.gray } }, tot[t].fac.toLocaleString("es-UY"), " facturas · ", tot[t].ped.toLocaleString("es-UY"), " pedidos")))),
    mesesSel.length === 0 && h("div", { className: "text-xs mt-3", style: { color: C.gray } }, "No hay facturación en el rango elegido."));
}

function Metas({
  data,
  recargar,
  esAdmin
}) {
  const mesActual = new Date().toISOString().slice(0, 7);
  const [mes, setMes] = useState(mesActual);
  const [metas, setMetas] = useState([]);
  const [formMeta, setFormMeta] = useState(null);
  const [subAn, setSubAn] = useState(null); // null = automático (según haya datos o no)
  const [archivoBAS, setArchivoBAS] = useState(null);
  const [rowsBAS, setRowsBAS] = useState([]);
  const TIENDAS_FEN_AN = [{
    k: "TimeOut",
    l: "TimeOut"
  }, {
    k: "TiendaNacional",
    l: "Tienda Nacional"
  }, {
    k: "Classico",
    l: "Classico"
  }];
  const INIT_OBJ_AN = {
    TimeOut: null,
    TiendaNacional: null,
    Classico: null
  };
  const [archivosFenAn, setArchivosFenAn] = useState({
    ...INIT_OBJ_AN
  });
  const [rowsFenAn, setRowsFenAn] = useState({
    TimeOut: [],
    TiendaNacional: [],
    Classico: []
  });
  const [cargandoFenAn, setCargandoFenAn] = useState({
    TimeOut: false,
    TiendaNacional: false,
    Classico: false
  });
  const rowsFen = [].concat(rowsFenAn.TimeOut.map(r => ({
    ...r,
    _tiendaFen: "TimeOut"
  })), rowsFenAn.TiendaNacional.map(r => ({
    ...r,
    _tiendaFen: "Tienda Nacional"
  })), rowsFenAn.Classico.map(r => ({
    ...r,
    _tiendaFen: "Classico"
  })));
  const [archivoWMS, setArchivoWMS] = useState(null);
  const [rowsWMS, setRowsWMS] = useState([]);
  // Stock de los depósitos de FACTURACIÓN (8101 Nacional · 8001 TimeOut · 8201 Classico), persistido/compartido.
  const [stockDepos, setStockDepos] = useState(null); // { actualizado, archivo, filas:[{sku,dep,act,disp,item}] }
  const [cargandoStock, setCargandoStock] = useState(false);
  // ── FRAUDE ──
  // rowsFraude: reporte de ventas cargado, YA sin el PAN completo (sólo hash + BIN + últimos 4). Vive SÓLO en
  // memoria del navegador, NO se guarda en Supabase (es info sensible del cliente). La lista negra sí se
  // persiste (compartida entre tiendas), pero guarda apenas atributos de fraudes confirmados.
  const binFenAn = useRef({});                                   // clave tienda -> { bin, archivo }: reporte de Fenicio de facturación, para analizar fraude con el mismo archivo
  const [avisoFraude, setAvisoFraude] = useState([]);            // tiendas cuyo reporte de facturación no trae las columnas que necesita fraude: [{ tienda, faltan }]
  const [avisoMail, setAvisoMail] = useState(null);              // resultado del mail de alertas a Monica: { ok, texto }
  const [rowsFraude, setRowsFraude] = useState([]);              // filas de TODAS las tiendas cargadas (cada fila lleva .tienda)
  const [archivosFraude, setArchivosFraude] = useState({});      // tienda -> nombre de archivo cargado
  const [cargandoFraude, setCargandoFraude] = useState(false);
  const [blocklist, setBlocklist] = useState([]);   // filas de fraude_blocklist (compartida)
  const [blSnapOK, setBlSnapOK] = useState(null);    // null=sin chequear, true=tabla ok, false=falta crear
  const [redConteo, setRedConteo] = useState({});    // red histórica hasheada: { "card:hash"|"mail:hash"|"ip:hash" : nºdocs }
  const [listaBlanca, setListaBlanca] = useState([]); // clientes conocidos (no se marcan como sospechosos)
  const [zonasRiesgo, setZonasRiesgo] = useState([]); // localidades de entrega marcadas como riesgosas
  const [zonaNueva, setZonaNueva] = useState("");      // input para agregar una zona
  const [motivosFraude, setMotivosFraude] = useState(null);    // { archivos:[], mapa:{ "tienda|pedido": motivo } } opcional p/ sembrar
  const [marcando, setMarcando] = useState(false);
  const [filtroFraude, setFiltroFraude] = useState(null);      // nivel seleccionado en los chips (null = la cola de riesgo)
  const [buscarFraude, setBuscarFraude] = useState("");        // buscador de pedidos (nº, nombre, doc, mail, tel)
  const [historialHits, setHistorialHits] = useState([]);      // resultados de la búsqueda en el historial persistido
  const [buscandoHist, setBuscandoHist] = useState(false);     // hay una búsqueda en curso contra el historial
  const [histCount, setHistCount] = useState(null);            // nº de pedidos en el historial (null = sin chequear)
  const [histOK, setHistOK] = useState(null);                  // null=sin chequear, true=tabla ok, false=falta crear fraude_historial
  const [fraudeResumen, setFraudeResumen] = useState(null);    // resumen persistido del último análisis (solo números)
  const [fraudeColaGuardada, setFraudeColaGuardada] = useState(null); // cola de revisión persistida (compartida, se ve sin recargar)
  const [detalleFraude, setDetalleFraude] = useState(null);    // pedido abierto en el modal de detalle
  const [detalleBloque, setDetalleBloque] = useState(null);    // fraude confirmado (agrupado) abierto en su modal
  const [alertaFraude, setAlertaFraude] = useState(null);      // pop-up de alerta: fraudes confirmados (lista negra) detectados al analizar
  const [cargandoBAS, setCargandoBAS] = useState(false);
  const [cargandoWMS, setCargandoWMS] = useState(false);
  const [resumenBAS, setResumenBAS] = useState(null);
  const [pendientes, setPendientes] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [snapOK, setSnapOK] = useState(null); // null=sin chequear, true=tabla ok, false=falta crear analisis_snapshot
  const cargarMetas = useCallback(async () => {
    const {
      data: d
    } = await supa.from("metas_mensuales").select("*").order("mes", {
      ascending: false
    });
    setMetas(d || []);
  }, []);
  // Auto-cargar el ÚLTIMO análisis guardado (resumen del BAS + pedidos del cruce), para verlo
  // al entrar sin tener que volver a subir los archivos (se comparte entre personas).
  const cargarSnapshot = useCallback(async () => {
    try {
      const { data, error } = await supa.from("analisis_snapshot").select("*").eq("id", "ultimo").maybeSingle();
      if (error) { setSnapOK(false); return; } // tabla no creada → persistencia del análisis inactiva
      setSnapOK(true);
      if (!data) return; // tabla ok pero todavía sin snapshot guardado
      if (data.resumen) setResumenBAS(data.resumen);
      if (data.pendientes) setPendientes(data.pendientes);
      if (data.stock_depos) setStockDepos(data.stock_depos);
      if (data.fraude_resumen) setFraudeResumen(data.fraude_resumen);
      if (data.fraude_cola) setFraudeColaGuardada(data.fraude_cola);
      if (data.mes) setMes(data.mes);
    } catch (_) { setSnapOK(false); }
  }, []);
  // Guarda (upsert) el snapshot del último análisis. Solo se pasan los campos que cambian,
  // así guardar el cruce no pisa el resumen del BAS ni al revés.
  const guardarSnapshot = async campos => {
    try { await supa.from("analisis_snapshot").upsert({ id: "ultimo", actualizado: new Date().toISOString(), ...campos }, { onConflict: "id" }); } catch (_) {}
  };
  // Trae TODAS las filas de una consulta. Supabase corta cada respuesta en 1.000 filas SIN avisar, y a fraude eso
  // le hacía perder vínculos (y alertas). Recibe una función que arma la consulta, con un orden ESTABLE para que
  // las páginas no se pisen. Si una página falla devuelve error: nunca datos a medias.
  const traerTodo = async armar => {
    const PAG = 1000; let todas = [];
    for (let desde = 0; ; desde += PAG) {
      const { data, error } = await armar().range(desde, desde + PAG - 1);
      if (error) return { data: null, error };
      todas = todas.concat(data || []);
      if (!data || data.length < PAG) return { data: todas, error: null };
    }
  };
  // Lista negra de fraude (compartida entre tiendas). Se carga al entrar.
  const cargarBlocklist = useCallback(async () => {
    try {
      const { data, error } = await traerTodo(() => supa.from("fraude_blocklist").select("*").order("creado", { ascending: false }).order("id"));
      if (error) { setBlSnapOK(false); return; }
      setBlSnapOK(true); setBlocklist(data || []);
    } catch (_) { setBlSnapOK(false); }
  }, []);
  // Red histórica (hasheada): conteo de documentos distintos por tarjeta/mail/IP, de TODO el histórico.
  const cargarRed = useCallback(async () => {
    try {
      const { data, error } = await traerTodo(() => supa.from("fraude_red_multi").select("pivote,docs").order("pivote"));
      if (error) return;
      const m = {}; (data || []).forEach(r => { m[r.pivote] = r.docs; });
      setRedConteo(m);
    } catch (_) { /* red opcional */ }
  }, []);
  // Lista blanca (clientes conocidos). Compartida.
  const cargarListaBlanca = useCallback(async () => {
    try {
      const { data, error } = await traerTodo(() => supa.from("fraude_lista_blanca").select("*").order("creado", { ascending: false }).order("id"));
      if (error) return;
      setListaBlanca(data || []);
    } catch (_) { /* opcional */ }
  }, []);
  // Historial de pedidos (persistido/compartido): sólo el CONTEO, para mostrar cuántos pedidos hay cargados y
  // saber si la tabla existe. La búsqueda real se hace bajo demanda (buscarHistorial).
  const cargarHistCount = useCallback(async () => {
    try {
      const { count, error } = await supa.from("fraude_historial").select("tienda", { count: "exact", head: true });
      if (error) { setHistOK(false); return; }
      setHistOK(true); setHistCount(count || 0);
    } catch (_) { setHistOK(false); }
  }, []);
  // Zonas de entrega riesgosas (geolocalización). Compartidas.
  const cargarZonas = useCallback(async () => {
    try {
      const { data, error } = await supa.from("fraude_zonas_riesgo").select("*").order("etiqueta");
      if (error) return;
      setZonasRiesgo(data || []);
    } catch (_) { /* opcional */ }
  }, []);
  useEffect(() => {
    cargarMetas();
    cargarSnapshot();
    cargarBlocklist();
    cargarRed();
    cargarListaBlanca();
    cargarZonas();
    cargarHistCount();
  }, [cargarMetas, cargarSnapshot, cargarBlocklist, cargarRed, cargarListaBlanca, cargarZonas, cargarHistCount]);
  // Buscar en el historial con un pequeño retardo (debounce) mientras se escribe en el buscador de Fraude.
  useEffect(() => {
    const t = setTimeout(() => { buscarHistorial(buscarFraude); }, 350);
    return () => clearTimeout(t);
  }, [buscarFraude]);
  // metasDeMes: real viene del BAS cargado (neto = FABs-NCDs) cuando está disponible,
  // y cae a Supabase si no hay BAS en esta sesión.
  const metasDeMes = TIENDAS_META.map(t => {
    const base = metas.find(m => m.mes === mes && m.tienda === t) || { mes, tienda: t, meta: 0, real: 0, notas: "" };
    const realBAS = resumenBAS?.porMesNeto?.[mes]?.[t];
    return realBAS != null ? { ...base, real: realBAS } : base;
  });
  const guardarMeta = async f => {
    await supa.from("metas_mensuales").upsert({
      mes: f.mes,
      tienda: f.tienda,
      meta: Number(f.meta || 0),
      real: Number(f.real || 0),
      notas: f.notas || ""
    }, {
      onConflict: "mes,tienda"
    });
    setFormMeta(null);
    cargarMetas();
  };
  const leerBAS = e => {
    const file = e && e.target && e.target.files ? e.target.files[0] : null;
    if (!file) return;
    setCargandoBAS(true); setArchivoBAS(file.name);
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = new Uint8Array(ev.target.result);
        const wb = XLSX.read(data, {type:"array"});
        const ws = wb.Sheets[wb.SheetNames[0]];
        const ref = ws["!ref"];
        if(!ref){setRowsBAS([]);setCargandoBAS(false);return;}
        const rng = XLSX.utils.decode_range(ref);
        const hdrs = [];
        for(let C=rng.s.c;C<=Math.min(rng.e.c,200);C++){
          const cell=ws[XLSX.utils.encode_cell({r:rng.s.r,c:C})];
          hdrs.push(cell?String(cell.v||""):"");
        }
        const hdrsNoVacios=hdrs.filter(h=>h.trim().length>0);
        // Buscar columna por nombre EXACTO primero, luego por patrón (fallback)
        const exact=name=>hdrs.findIndex(h=>h.trim().toLowerCase()===name.toLowerCase());
        const fi=pts=>hdrs.findIndex(h=>pts.some(p=>p.test(h)));
        const pick=(name,pats)=>{const e=exact(name);return e>=0?e:fi(pats);};
        const iA=pick("Abreviado",[/abrevi/i]);
        const iN=pick("Anulado",[/anulad/i]);
        const iPref=pick("Prefijo",[/^prefijo$/i]);                    // 5004/5104/5102/5204 = notas de crédito
        const iNum=pick("Numero",[/^numero$/i,/^nro$/i,/comprob/i]);   // nº de factura/comprobante
        const iItm=pick("Coditm",[/^coditm$/i,/^sku$/i,/^codart/i]);   // SKU del artículo
        const iDesc=pick("Descripcion",[/^descripcion$/i]);
        const iImp=pick("Importe",[/^importe$/i,/^monto$/i]);          // monto por renglón (CON IVA)
        const iIva=pick("IVA",[/^iva$/i,/^i\.?\s*v\.?\s*a\.?$/i,/^imp.*iva$/i]); // IVA por renglón → facturación neta = Importe − IVA
        const iTG=pick("TotGravado",[/totgravad/i,/gravado/i]);        // BA (col amarilla): total de la venta SIN IVA (por comprobante)
        const iO=pick("Observacion",[/^observacion$/i,/observ/i]);     // contiene nº de pedido Fenicio
        const iT=pick("Total",[/^total$/i]);                           // BB (col verde): total de la factura CON IVA (por comprobante)
        const iS=pick("Sucursal",[/sucursal/i,/local/i]);
        const iF=pick("Fecha",[/^fecha$/i]);
        console.log("BAS cols:",{iA,iN,iPref,iNum,iItm,iImp,iIva,iTG,iO,iT,iS,iF});
        if(iA<0){alert("Col Abreviado no encontrada.\nColumnas del archivo: "+hdrsNoVacios.slice(0,25).join(", "));setCargandoBAS(false);return;}
        const cl2=C=>{let s='',n=C;do{s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)-1;}while(n>=0);return s;};
        const L=i=>i>=0?cl2(i):null;
        const lA=L(iA),lN=L(iN),lPref=L(iPref),lNum=L(iNum),lItm=L(iItm),lDesc=L(iDesc),lImp=L(iImp),lIva=L(iIva),lTG=L(iTG),lO=L(iO),lT=L(iT),lS=L(iS),lF=L(iF);
        const gv=(l,R)=>{if(!l)return'';const cl=ws[l+R];if(!cl)return'';return String(cl.w!==undefined&&cl.w!==''?cl.w:cl.v!==undefined?cl.v:'')||"";};
        // Para columnas numéricas leer el valor raw de Excel (no el texto formateado)
        const gvn=(l,R)=>{if(!l)return 0;const cl=ws[l+R];if(!cl)return 0;if(typeof cl.v==='number')return cl.v;const s=String(cl.w||cl.v||'0').trim().replace(/\s/g,'');if(!s||s==='-')return 0;if(s.includes('.')&&s.includes(',')){const li=s.lastIndexOf(',');return li>s.lastIndexOf('.')?parseFloat(s.replace(/\./g,'').replace(',','.'))||0:parseFloat(s.replace(/,/g,''))||0;}if(s.includes('.')&&!s.includes(',')){const p=s.split('.');return p.length>2||p[1]?.length===3?parseFloat(s.replace(/\./g,''))||0:parseFloat(s)||0;}if(s.includes(',')&&!s.includes('.')){const p=s.split(',');return p.length>2||p[1]?.length===3?parseFloat(s.replace(/,/g,''))||0:parseFloat(s.replace(',','.'))||0;}return parseFloat(s)||0;};
        // Fecha: preferir el número de serie de Excel (cl.v) — evita ambigüedad D/M vs M/D del texto formateado
        const gvd=(l,R)=>{if(!l)return'';const cl=ws[l+R];if(!cl)return'';if(typeof cl.v==='number')return cl.v;return String(cl.w||cl.v||'');};
        const colLetras=hdrs.map((_,i)=>cl2(i));
        const rows=[];
        let primeraFAB=null;
        for(let R=rng.s.r+2;R<=rng.e.r+1;R++){
          const ab=lA?gv(lA,R).trim():'';
          if(!ab)continue;
          const row={Abreviado:ab,Anulado:lN?gv(lN,R):'0',Prefijo:lPref?gv(lPref,R).trim():'',Numero:lNum?gv(lNum,R):'',Sku:lItm?gv(lItm,R):'',Descripcion:lDesc?gv(lDesc,R):'',Importe:lImp?gvn(lImp,R):0,Iva:lIva?gvn(lIva,R):0,TotGravado:lTG?gvn(lTG,R):0,Observacion:lO?gv(lO,R):'',Total:lT?gvn(lT,R):0,Sucursal:lS?gv(lS,R):'',Fecha:lF?gvd(lF,R):''};
          rows.push(row);
          if(!primeraFAB && (ab==="FAB"||ab==="FA")){
            const raw={};
            hdrs.forEach((h,i)=>{if(h.trim())raw[h]=gv(colLetras[i],R);});
            primeraFAB=raw;
          }
        }
        console.log("BAS: "+rows.length+" filas. FAB:"+rows.filter(r=>r.Abreviado==="FAB").length);
        rows._colImporte=iImp>=0?hdrs[iImp]:null;
        rows._colIva=iIva>=0?hdrs[iIva]:null;
        rows._colTotGrav=iTG>=0?hdrs[iTG]:null;   // BA sin IVA
        rows._colTotal=iT>=0?hdrs[iT]:null;       // BB con IVA
        rows._colPref=iPref>=0?hdrs[iPref]:null;
        rows._tieneBA=iTG>=0;                      // si el BAS trae TotGravado usamos importes por comprobante
        rows._hdrs=hdrsNoVacios.slice(0,25);
        rows._primeraFAB=primeraFAB;
        setRowsBAS(rows);
      }catch(err){alert("Error BAS: "+err.message);}
      setCargandoBAS(false);
    };
    reader.readAsArrayBuffer(file);
  };
  const leerFenicio = tienda => e => {
    const file = e && e.target && e.target.files ? e.target.files[0] : null;
    if (!file) return;
    const k = tienda.replace(" ", "");
    setCargandoFenAn(p => ({...p, [k]: true}));
    setArchivosFenAn(p => ({...p, [k]: file.name}));
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const wb = XLSX.read(FenicioLector.unirCeldas(ev.target.result), {type: "binary"});
        const ws = wb.Sheets[wb.SheetNames[0]];
        // Los .xls de Fenicio son HTML; SheetJS deja etiquetas <td> dentro de cada celda → limpiarlas
        const clean = v => String(v == null ? "" : v).replace(/<[^>]*>/g, "").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&#?\w+;/g, "").trim();
        const data = XLSX.utils.sheet_to_json(ws, {header: 1, raw: false, defval: ""}).map(r => (r || []).map(clean));
        let hIdx = -1;
        for (let i = 0; i < Math.min(8, data.length); i++) {
          if ((data[i] || []).some(c => String(c || "").toLowerCase().includes("pedido"))) {
            hIdx = i; break;
          }
        }
        if (hIdx < 0) {
          alert("⚠ " + tienda + ": este archivo no contiene los datos del reporte (parece ser solo el “cascarón” de exportación de " + (file.name||"") + ", 10 KB).\n\nVolvé a exportar desde Fenicio y guardá el reporte como UN SOLO archivo (no “página web completa”).");
          const kErr = tienda.replace(" ", "");
          setRowsFenAn(p => ({...p, [kErr]: []}));
          delete binFenAn.current[kErr];
          setCargandoFenAn(p => ({...p, [kErr]: false}));
          return;
        }
        const headers = data[hIdx].map(String);
        const rows = data.slice(hIdx + 1).map(r => {
          const o = {};
          headers.forEach((h, i) => o[h] = r[i] || "");
          return o;
        }).filter(r => /^\d+$/.test(String(Object.values(r)[0] || "").trim()));
        const k2 = tienda.replace(" ", "");
        if (!rows.length) alert("⚠ " + tienda + ": no se encontraron pedidos en el archivo. Verificá que sea el reporte de ventas correcto.");
        setRowsFenAn(p => ({...p, [k2]: rows}));
        if (rows.length) binFenAn.current[k2] = { bin: ev.target.result, archivo: file.name };
        else delete binFenAn.current[k2];
      } catch (err) {
        alert("Error Fenicio: " + err.message);
      }
      const k3 = tienda.replace(" ", "");
      setCargandoFenAn(p => ({...p, [k3]: false}));
    };
    reader.readAsBinaryString(file);
  };
  const extraerNroPedido = obs => {
    const s = String(obs || "").trim();
    // "123456/texto" o "123456 texto"
    const m1 = s.match(/^(\d{4,10})[/\s]/);
    if (m1) return m1[1];
    // Solo número (4-10 dígitos)
    const m2 = s.match(/^(\d{4,10})$/);
    if (m2) return m2[1];
    // Número de 5-8 dígitos en cualquier parte del string
    const m3 = s.match(/\b(\d{5,8})\b/);
    if (m3) return m3[1];
    return null;
  };
  const leerWMS = e => {
    const file = e.target.files[0];
    if (!file) return;
    setCargandoWMS(true);
    setArchivoWMS(file.name);
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const wb = XLSX.read(ev.target.result, {
          type: "binary",
          cellText: true
        });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json(ws, {
          header: 1,
          raw: false,
          defval: ""
        });
        const headers = data[0].map(String);
        setRowsWMS(data.slice(1).map(r => {
          const o = {};
          headers.forEach((h, i) => o[h] = r[i] || "");
          return o;
        }));
      } catch (err) {
        alert("Error WMS: " + err.message);
      }
      setCargandoWMS(false);
    };
    reader.readAsBinaryString(file);
  };
  // Lee el archivo de STOCK de los depósitos de facturación (8101/8001/8201). Arma el SKU como
  // Codigo+Codcol+Codtal (mismo formato del "Articulo" del Monitor) y guarda el stock por depósito.
  // Se persiste (compartido) para cruzarlo con la última info de facturación aunque no se recargue.
  const leerStock = e => {
    const file = e.target.files[0];
    if (!file) return;
    setCargandoStock(true);
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const wb = XLSX.read(ev.target.result, { type: "binary", cellText: true });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" });
        const headers = (data[0] || []).map(String);
        const rows = data.slice(1).map(r => { const o = {}; headers.forEach((h, i) => o[h] = r[i] || ""); return o; });
        const fc = pats => headers.find(h => pats.some(p => p.test(h))) || "";
        const cCod = fc([/^codigo$/i, /c[oó]digo.*art/i, /^cod$/i]) || "Codigo";
        const cCol = fc([/^codcol$/i, /c[oó]d.*col/i]) || "Codcol";
        const cTal = fc([/^codtal$/i, /c[oó]d.*tal/i, /talle/i]) || "Codtal";
        const cDep = fc([/^coddep$/i, /c[oó]d.*dep/i, /dep[oó]sito/i]) || "Coddep";
        const cAct = fc([/stk\s*actual/i, /stock\s*actual/i]) || "StkActual";
        const cDisp = fc([/stk\s*disp/i, /disponible/i]);
        const cItem = fc([/^item$/i, /descrip/i, /nombre/i]);
        const n = v => { const x = parseFloat(String(v).replace(/\./g, "").replace(",", ".").replace(/[^0-9.-]/g, "")); return isNaN(x) ? 0 : x; };
        const norm = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const filas = rows.filter(r => String(r[cCod] || "").trim()).map(r => ({
          sku: norm(String(r[cCod]) + String(r[cCol]) + String(r[cTal])),
          dep: String(r[cDep] || "").replace(/\.0+$/, "").trim(),
          act: n(r[cAct]), disp: cDisp ? n(r[cDisp]) : n(r[cAct]),
          item: cItem ? String(r[cItem] || "").trim() : ""
        }));
        const snap = { actualizado: new Date().toISOString(), archivo: file.name, filas };
        setStockDepos(snap);
        guardarSnapshot({ stock_depos: snap });
      } catch (err) { alert("Error stock: " + err.message); }
      setCargandoStock(false);
    };
    reader.readAsBinaryString(file);
  };

  // ── FRAUDE: lectura del reporte de ventas + scoring + lista negra ──
  // Hash SHA-256 (hex) en el navegador. Sirve para comparar tarjetas SIN guardar el PAN completo.
  const sha256Hex = async str => {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(str)));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  };
  const impNum = v => { const x = parseFloat(String(v == null ? "" : v).replace(/[^\d.,-]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", ".")); return isNaN(x) ? 0 : x; };
  const soloDig = v => String(v == null ? "" : v).replace(/\D/g, "");
  const leerArchivo = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => resolve(ev.target.result);
    reader.onerror = () => reject(new Error("no se pudo leer " + file.name));
    reader.readAsBinaryString(file);
  });
  // Detecta la tienda por el nombre del archivo (así se cargan las 3 en el mismo análisis). Si no la reconoce,
  // devuelve null y el archivo se saltea avisando (no hay "tienda por defecto": el nombre tiene que indicarla).
  const detectarTienda = nombre => {
    const n = String(nombre || "").toLowerCase();
    if (/time.?out/.test(n)) return "TimeOut";
    if (/nacional/.test(n)) return "Tienda Nacional";
    if (/cl[aá]s+ico/.test(n)) return "Classico";
    return null;
  };
  // Parsea un reporte de ventas de Fenicio (.xls HTML, .xlsx o .csv). HASHEA el PAN al vuelo y DESCARTA el número
  // completo: en memoria sólo quedan hash + BIN + últimos 4. Devuelve las filas, cada una con su tienda.
  const parsearVentas = async (bin0, tienda) => {
    const wb = XLSX.read(FenicioLector.unirCeldas(bin0), { type: "binary" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const clean = v => String(v == null ? "" : v).replace(/<[^>]*>/g, "").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&#?\w+;/g, "").trim();
    const data = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" }).map(r => (r || []).map(clean));
    let hIdx = -1;
    for (let i = 0; i < Math.min(8, data.length); i++) if ((data[i] || []).some(c => String(c || "").toLowerCase().includes("pedido"))) { hIdx = i; break; }
    if (hIdx < 0) throw new Error("no encontré la fila de encabezados");
    const headers = data[hIdx].map(String);
    const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    // Detección por patrón PRIORIZADO: prueba los patrones en orden y se queda con el primero que encuentra
    // columna. Así el patrón específico gana aunque el reporte tenga columnas "señuelo" en otro orden (p.ej.
    // Classico trae "Nombre artículo" antes que "Comprador nombre", e "Importe original" antes que "Importe de pago").
    const colP = pats => { for (const p of pats) { const i = headers.findIndex(h => p.test(norm(h))); if (i >= 0) return i; } return -1; };
    const iPed = colP([/nro\.?\s*pedido/, /^pedido$/]),
      iDoc = colP([/comprador\s*documento/, /^documento$/]),
      iMail = colP([/comprador\s*email/, /^email$/, /correo/]),
      iBin = colP([/tarjeta.*bin/]), iL4 = colP([/tarjeta.*last\s*4/, /ultimos?\s*4/]), iCard = colP([/^numero de tarjeta$/, /^tarjeta$/]),
      iIp = colP([/^ip$/]), iImp = colP([/importe de pago/, /importe total pedido/, /^importe\b/]),
      iFecha = colP([/fecha\s*pago/, /^fecha$/]), iNom = colP([/comprador\s*nombre/, /^cliente$/, /destinatario/]),
      iApe = colP([/comprador\s*apellido/, /^apellido$/]), iTel = colP([/comprador\s*tel/, /^tel[eé]fono$/, /celular/]),
      iLoc = colP([/localidad\s*entrega/, /localidad/]), iDep = colP([/departamento\s*entrega/, /departamento/]),
      iEstEnt = colP([/estado\s*entrega/]), iEst = colP([/^estado$/]);
    if (iPed < 0) throw new Error("no encontré la columna de Nro. de pedido");
    const g = (r, i) => i >= 0 ? clean(r[i]) : "";
    const filas = data.slice(hIdx + 1).filter(r => /^\d+$/.test(String(g(r, iPed)).trim()));
    const out = await Promise.all(filas.map(async r => {
      const panFull = soloDig(g(r, iCard));
      const bin = g(r, iBin) ? soloDig(g(r, iBin)).slice(0, 6) : (panFull ? panFull.slice(0, 6) : "");
      const last4 = g(r, iL4) ? soloDig(g(r, iL4)).slice(-4) : (panFull ? panFull.slice(-4) : "");
      let cardHash = "";
      if (panFull.length >= 8) cardHash = await sha256Hex(panFull);
      else if (bin && last4) cardHash = await sha256Hex("bl|" + bin + "|" + last4); // sin PAN: huella débil BIN+last4
      const doc = FraudeReglas.normAttr(g(r, iDoc)), mail = FraudeReglas.normAttr(g(r, iMail)), ip = FraudeReglas.normAttr(g(r, iIp));
      const tel = FraudeReglas.normAttr(g(r, iTel));
      // hashes para la red histórica (vínculos hasheados, sin PII legible)
      const docHash = doc ? await sha256Hex(doc) : "", mailHash = mail ? await sha256Hex(mail) : "", ipHash = ip ? await sha256Hex(ip) : "", telHash = tel ? await sha256Hex(tel) : "";
      const loc = g(r, iLoc), dep = g(r, iDep);
      // Estado del pedido: para frenarlo a tiempo importa el "Estado entrega" (preparando / listo / en tránsito /
      // entregado). Si el pedido está cancelado/anulado (col "Estado"), eso manda (ya está frenado).
      const estEnt = g(r, iEstEnt), estGen = g(r, iEst);
      const estado = /cancel|anul/i.test(estGen) ? "Cancelado" : (estEnt || estGen || "");
      return {
        pedido: String(g(r, iPed)).trim(), tienda, nombre: [g(r, iNom), g(r, iApe)].filter(Boolean).join(" ").trim(),
        doc, mail, ip, tel, docHash, mailHash, ipHash, telHash,
        bin, last4, cardHash, importe: impNum(g(r, iImp)), fecha: g(r, iFecha),
        localidad: loc, departamento: dep, estado: estado
      };
    }));
    // Columnas sin las que el análisis de fraude queda ciego (el reporte de facturación puede no traerlas).
    out._faltan = [["Comprador documento", iDoc], ["Comprador email", iMail], ["Comprador teléfono", iTel], ["IP", iIp]].filter(x => x[1] < 0).map(x => x[0]);
    return out;
  };
  // Suma al análisis de fraude los reportes ya parseados ([{ tienda, archivo, rows }]) y los guarda en la red y
  // en el historial. Vuelve a cargar una tienda reemplaza SOLO sus filas.
  const aplicarFraude = async resultados => {
    if (!resultados.length) return;
    const tiendas = new Set(resultados.map(r => r.tienda));
    const todas = [].concat(...resultados.map(r => r.rows));
    // Primero la red: así el puntaje (y con él la cola compartida y el mail) ya cuenta los vínculos entre lo que
    // se carga ahora y los períodos anteriores.
    await ingestarRed(todas);        // sumar vínculos (hasheados) al histórico y refrescar conteos
    setArchivosFraude(prev => { const n = { ...prev }; resultados.forEach(r => n[r.tienda] = r.archivo); return n; });
    setRowsFraude(prev => prev.filter(r => !tiendas.has(r.tienda)).concat(...resultados.map(r => r.rows)));
    await ingestarHistorial(todas);  // guardar una fila por pedido en el historial compartido (para buscar después)
  };
  // Analiza fraude con los MISMOS reportes de Fenicio cargados para facturación (al tocar "Analizar"). Si a una
  // tienda le faltan columnas del comprador NO se analiza a medias: se avisa qué agregar al export, para no dar
  // por limpio un pedido que en realidad no se pudo revisar (ni pisar la cola compartida con ese resultado).
  const analizarFraudeDesdeFacturacion = async () => {
    const resultados = [], avisos = [];
    for (const t of TIENDAS_FEN_AN) {
      const f = binFenAn.current[t.k];
      if (!f) continue;
      try {
        const rows = await parsearVentas(f.bin, t.l);
        if (rows._faltan.length) avisos.push({ tienda: t.l, faltan: rows._faltan });
        else if (rows.length) resultados.push({ tienda: t.l, archivo: f.archivo, rows });
      } catch (err) { alert("Fraude — “" + f.archivo + "”: " + err.message + "."); }
    }
    setAvisoFraude(avisos);
    await aplicarFraude(resultados);
  };
  // Carga UNO O VARIOS reportes de ventas a la vez (una por tienda, o las 3 juntas). La tienda se detecta por
  // el nombre del archivo. Vuelve a cargar una tienda reemplaza SOLO sus filas.
  const leerFraude = async e => {
    const files = e && e.target && e.target.files ? Array.from(e.target.files) : [];
    if (!files.length) return;
    setCargandoFraude(true);
    try {
      const resultados = [];
      for (const file of files) {
        const tienda = detectarTienda(file.name);
        if (!tienda) { alert("“" + file.name + "”: no pude detectar la tienda. El nombre del archivo tiene que contener timeout, nacional o classico."); continue; }
        try { const rows = await parsearVentas(await leerArchivo(file), tienda); resultados.push({ tienda, archivo: file.name, rows }); }
        catch (err) { alert("“" + file.name + "”: " + err.message + "."); }
      }
      const vacios = resultados.filter(r => !r.rows.length).map(r => r.tienda);
      if (vacios.length) alert("Sin ventas en: " + vacios.join(", ") + ".");
      await aplicarFraude(resultados);
    } catch (err) { alert("Error leyendo reportes: " + err.message); }
    setCargandoFraude(false);
  };
  // Sube los vínculos (hasheados) de un lote a la red histórica y refresca los conteos. Cada par (pivote,doc)
  // entra una sola vez (dedupe por clave primaria), así cargar un mes SUMA al histórico sin recargar nada.
  const ingestarRed = async rows => {
    try {
      const vistos = {}; const pares = [];
      rows.forEach(r => {
        if (!r.docHash) return;
        const add = piv => { const k = piv + "|" + r.docHash; if (!vistos[k]) { vistos[k] = 1; pares.push({ pivote: piv, doc: r.docHash }); } };
        if (r.cardHash) add("card:" + r.cardHash);
        if (r.mailHash) add("mail:" + r.mailHash);
        if (r.telHash) add("tel:" + r.telHash);
        if (r.ipHash) add("ip:" + r.ipHash);
      });
      for (let i = 0; i < pares.length; i += 1000) {
        const { error } = await supa.from("fraude_red").upsert(pares.slice(i, i + 1000), { onConflict: "pivote,doc", ignoreDuplicates: true });
        if (error) throw error;
      }
      await cargarRed();
    } catch (err) { /* la red es un plus; si falla, el análisis sigue con los conteos del lote */ }
  };
  // Guarda (upsert) en el HISTORIAL compartido una fila por pedido (tienda+pedido). Así, cargando los reportes
  // una vez, después se puede BUSCAR cualquier pedido y marcarlo como fraude aunque no esté el reporte cargado.
  // NO guarda el PAN completo (sólo hash + BIN + últimos 4), igual que la lista negra.
  const ingestarHistorial = async rows => {
    try {
      const porPed = {};
      rows.forEach(r => {
        const k = r.tienda + "|" + r.pedido;
        const e = porPed[k];
        if (!e) porPed[k] = { tienda: r.tienda, pedido: String(r.pedido), fecha: r.fecha || "", nombre: r.nombre || "", doc: r.doc || "", mail: r.mail || "", tel: r.tel || "", ip: r.ip || "", bin: r.bin || "", last4: r.last4 || "", card_hash: r.cardHash || "", importe: r.importe || 0, localidad: r.localidad || "", departamento: r.departamento || "", estado: r.estado || "" };
        else { if ((r.importe || 0) > (e.importe || 0)) e.importe = r.importe || 0; if (!e.card_hash && r.cardHash) { e.card_hash = r.cardHash; e.bin = r.bin || ""; e.last4 = r.last4 || ""; } }
      });
      const regs = Object.values(porPed);
      for (let i = 0; i < regs.length; i += 500) {
        const { error } = await supa.from("fraude_historial").upsert(regs.slice(i, i + 500), { onConflict: "tienda,pedido" });
        if (error) throw error;
      }
      await cargarHistCount();
    } catch (err) { /* el historial es un plus; si falla (tabla sin crear), el análisis en vivo sigue igual */ }
  };
  // Busca pedidos en el HISTORIAL persistido por nº de pedido / nombre / documento / mail / teléfono. Corre
  // contra Supabase (no sólo el lote cargado) para poder encontrar cualquier pedido histórico y marcarlo.
  const buscarHistorial = async texto => {
    const t = String(texto || "").trim();
    if (t.length < 3) { setHistorialHits([]); setBuscandoHist(false); return; }
    setBuscandoHist(true);
    try {
      const safe = t.replace(/[,()*%]/g, " ").trim();                 // evita romper la sintaxis de .or()
      const norm = FraudeReglas.normAttr(t).replace(/[,()*%]/g, "");    // doc/mail/tel normalizados
      const ors = [];
      if (safe) { ors.push("pedido.ilike.%" + safe + "%", "nombre.ilike.%" + safe + "%"); }
      if (norm) { ors.push("doc.ilike.%" + norm + "%", "mail.ilike.%" + norm + "%", "tel.ilike.%" + norm + "%"); }
      const { data, error } = await supa.from("fraude_historial").select("*").or(ors.join(",")).limit(100);
      if (error) throw error;
      setHistorialHits(data || []);
    } catch (err) { setHistorialHits([]); }
    setBuscandoHist(false);
  };
  // Lee UNO O VARIOS reportes de MOTIVOS de cancelación para sembrar la lista negra. El mapa se arma por
  // "tienda|pedido" (los números de pedido se repiten entre tiendas). Sólo se usan los motivos de fraude.
  const leerMotivos = async e => {
    const files = e && e.target && e.target.files ? Array.from(e.target.files) : [];
    if (!files.length) return;
    try {
      const mapa = {}; const nombres = [];
      for (const file of files) {
        const tienda = detectarTienda(file.name);
        if (!tienda) { alert("“" + file.name + "”: no pude detectar la tienda (el nombre debe contener timeout, nacional o classico)."); continue; }
        nombres.push(file.name);
        const wb = XLSX.read(FenicioLector.unirCeldas(await leerArchivo(file)), { type: "binary" });
        const clean = v => String(v == null ? "" : v).replace(/<[^>]*>/g, "").replace(/&nbsp;/gi, " ").replace(/&#?\w+;/g, "").trim();
        const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" }).map(r => (r || []).map(clean));
        data.forEach(r => { const ped = String(r[0] || "").trim(); const mot = String(r[1] || "").trim(); if (/^\d+$/.test(ped) && mot) mapa[tienda + "|" + ped] = mot; });
      }
      setMotivosFraude({ archivos: nombres, mapa });
    } catch (err) { alert("Error leyendo motivos: " + err.message); }
  };
  const esMotivoFraude = m => /fraud|robo|robad|tarjeta\s*robada|compra\s*fraudulenta/i.test(String(m || ""));
  // Inserta (upsert) en la lista negra compartida los atributos de un pedido confirmado como fraude.
  const atributosDe = (row, motivo) => {
    const base = { tienda: row.tienda, pedido: row.pedido, motivo: motivo || "Fraude confirmado" };
    const out = [];
    if (row.cardHash) out.push({ ...base, tipo: "card", valor: row.cardHash, bin: row.bin, last4: row.last4 });
    if (row.doc) out.push({ ...base, tipo: "doc", valor: row.doc });
    if (row.mail) out.push({ ...base, tipo: "mail", valor: row.mail });
    if (row.tel) out.push({ ...base, tipo: "tel", valor: row.tel });
    if (row.ip) out.push({ ...base, tipo: "ip", valor: row.ip });
    return out;
  };
  const marcarFraude = async row => {
    const regs = atributosDe(row);
    if (!regs.length) { alert("Este pedido no tiene datos (tarjeta/documento/mail/teléfono/IP) para agregar a la lista negra."); return; }
    setMarcando(true);
    try {
      const { error } = await supa.from("fraude_blocklist").upsert(regs, { onConflict: "tipo,valor" });
      if (error) throw error;
      await cargarBlocklist();
    } catch (err) { alert("No se pudo marcar como fraude: " + err.message); }
    setMarcando(false);
  };
  const quitarBlocklist = async id => {
    try { await supa.from("fraude_blocklist").delete().eq("id", id); await cargarBlocklist(); } catch (err) { alert("No se pudo quitar: " + err.message); }
  };
  const quitarGrupoBloque = async grupo => {
    if (!confirm("Quitar de la lista negra los " + grupo.items.length + " dato(s) del pedido " + (grupo.pedido || "?") + "? Afecta a todas las tiendas.")) return;
    try { await supa.from("fraude_blocklist").delete().in("id", grupo.items.map(b => b.id)); await cargarBlocklist(); setDetalleBloque(null); } catch (err) { alert("No se pudo quitar: " + err.message); }
  };
  // Lista blanca: marca un pedido/cliente como CONOCIDO (no se marca como sospechoso). Agrega su documento,
  // mail y tarjeta (hasheada) con el nombre del cliente. Compartida entre tiendas.
  const marcarBlanca = async row => {
    const base = { cliente: row.nombre || "", nota: row.tienda || "" };
    const regs = [];
    if (row.cardHash) regs.push({ ...base, tipo: "card", valor: row.cardHash, bin: row.bin, last4: row.last4 });
    if (row.doc) regs.push({ ...base, tipo: "doc", valor: row.doc });
    if (row.mail) regs.push({ ...base, tipo: "mail", valor: row.mail });
    if (!regs.length) { alert("Este pedido no tiene datos (tarjeta/documento/mail) para agregar a la lista blanca."); return; }
    if (!confirm("Agregar a " + (row.nombre || "este cliente") + " a la lista blanca? No se va a marcar como sospechoso en próximas compras (en todas las tiendas).")) return;
    setMarcando(true);
    try {
      const { error } = await supa.from("fraude_lista_blanca").upsert(regs, { onConflict: "tipo,valor" });
      if (error) throw error;
      await cargarListaBlanca();
    } catch (err) { alert("No se pudo agregar a lista blanca: " + err.message); }
    setMarcando(false);
  };
  const quitarGrupoBlanca = async grupo => {
    if (!confirm("Quitar de la lista blanca a " + (grupo.cliente || "este cliente") + " (" + grupo.items.length + " dato(s))? Vuelve a analizarse normalmente.")) return;
    try { await supa.from("fraude_lista_blanca").delete().in("id", grupo.items.map(b => b.id)); await cargarListaBlanca(); } catch (err) { alert("No se pudo quitar: " + err.message); }
  };
  // Zonas de riesgo: agrega/quita una localidad de entrega. La clave es la localidad normalizada.
  const agregarZona = async () => {
    const etiqueta = String(zonaNueva || "").trim();
    const loc = FraudeReglas.normAttr(etiqueta);
    if (!loc) return;
    try {
      const { error } = await supa.from("fraude_zonas_riesgo").upsert({ localidad: loc, etiqueta }, { onConflict: "localidad" });
      if (error) throw error;
      setZonaNueva(""); await cargarZonas();
    } catch (err) { alert("No se pudo agregar la zona: " + err.message); }
  };
  const quitarZona = async loc => {
    try { await supa.from("fraude_zonas_riesgo").delete().eq("localidad", loc); await cargarZonas(); } catch (err) { alert("No se pudo quitar: " + err.message); }
  };
  // Desbloquear un pedido: quita de la lista negra SÓLO las entradas que hicieron que este pedido matcheara
  // (p.ej. una IP compartida que dio un falso positivo). Afecta a todas las tiendas, así que pide confirmación.
  const desbloquearPedido = async row => {
    const quitar = blocklist.filter(b =>
      (b.tipo === "card" && b.valor === row.cardHash) ||
      (b.tipo === "doc" && b.valor === row.doc) ||
      (b.tipo === "mail" && b.valor === row.mail) ||
      (b.tipo === "tel" && b.valor === row.tel) ||
      (b.tipo === "ip" && b.valor === row.ip));
    if (!quitar.length) { alert("No hay entradas de lista negra que coincidan con este pedido."); return; }
    const detalle = quitar.map(b => b.tipo + (b.tipo === "card" ? " " + (b.bin || "") + "…" + (b.last4 || "") : " " + b.valor)).join(", ");
    if (!confirm("Desbloquear quitará de la lista negra COMPARTIDA (afecta a todas las tiendas): " + detalle + ".\n¿Continuar?")) return;
    setMarcando(true);
    try {
      const { error } = await supa.from("fraude_blocklist").delete().in("id", quitar.map(b => b.id));
      if (error) throw error;
      await cargarBlocklist();
    } catch (err) { alert("No se pudo desbloquear: " + err.message); }
    setMarcando(false);
  };
  // Siembra masiva: toma los pedidos del reporte de ventas cuyo motivo (en el archivo de motivos) es fraude,
  // y agrega sus atributos a la lista negra de una sola vez.
  const sembrarDesdeMotivos = async () => {
    if (!motivosFraude || !rowsFraude.length) return;
    // Las claves del mapa y de ventas son "tienda|pedido" (los números se repiten entre tiendas).
    const fraudesCSV = Object.keys(motivosFraude.mapa).filter(k => esMotivoFraude(motivosFraude.mapa[k]));
    const pedsVentas = new Set(rowsFraude.map(r => r.tienda + "|" + r.pedido));
    const cruzan = fraudesCSV.filter(k => pedsVentas.has(k));
    const regsRaw = [];
    cruzan.forEach(k => { const r = rowsFraude.find(x => (x.tienda + "|" + x.pedido) === k); if (r) regsRaw.push(...atributosDe(r, motivosFraude.mapa[k])); });
    // Dedupe por (tipo,valor): varios fraudes pueden compartir un dato (misma IP/tarjeta/mail) y el upsert
    // falla ("ON CONFLICT ... cannot affect row a second time") si el mismo par llega dos veces en el lote.
    const vistos = {};
    const regs = regsRaw.filter(r => { const k = r.tipo + "|" + r.valor; if (vistos[k]) return false; vistos[k] = 1; return true; });
    if (!regs.length) {
      alert("El archivo de motivos tiene " + fraudesCSV.length + " pedido(s) con motivo de fraude, pero " + cruzan.length + " cruzan con el reporte de ventas cargado.\n\n" +
        (fraudesCSV.length === 0 ? "Ese CSV no tiene motivos de fraude (o están escritos de otra forma)."
          : "Los fraudes del CSV no aparecen en este reporte de ventas (suelen ser pedidos cancelados que el export de ventas no incluye, o de otro período). Probá con un reporte de ventas que incluya esos pedidos."));
      return;
    }
    setMarcando(true);
    try {
      const { error } = await supa.from("fraude_blocklist").upsert(regs, { onConflict: "tipo,valor" });
      if (error) throw error;
      await cargarBlocklist();
      alert("Lista negra sembrada: " + cruzan.length + " fraude(s) confirmado(s) del CSV cruzaron con el reporte → " + regs.length + " atributo(s) agregados.");
    } catch (err) { alert("No se pudo sembrar: " + err.message); }
    setMarcando(false);
  };

  // ── Lógica core separada para poder combinarla ──
  const parseMesBAS = f => {
    if (!f) return null;
    const s = String(f).trim();
    const iso = s.match(/^(\d{4})-(\d{2})/);              // 2026-05-02
    if (iso) return `${iso[1]}-${iso[2]}`;
    const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // DD/MM/YYYY
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}`;
    const n = parseFloat(s);                               // serial Excel
    if (!isNaN(n) && n > 40000 && n < 50000) {
      const d = new Date(Math.round((n - 25569) * 86400 * 1000));
      const y = d.getUTCFullYear(), m = String(d.getUTCMonth() + 1).padStart(2, "0");
      if (y >= 2020 && y <= 2030) return `${y}-${m}`;
    }
    return null;
  };
  const _coreBAS = async () => {
    console.log('_coreBAS inicio. rowsBAS:',rowsBAS.length);
    if(!rowsBAS.length)return;
    const tieneBA = !!rowsBAS._tieneBA;   // el BAS trae TotGravado (BA) y Total (BB) por comprobante
    const fabLineas = rowsBAS.filter(esFABrow);
    const ncdLineas = rowsBAS.filter(esNCDrow);
    // BA/BB vienen repetidos en todos los renglones de un mismo comprobante → colapsar a UN renglón por
    // comprobante (Prefijo+Numero). Si el archivo no trae BA, se cae a sumar (Importe − IVA) por renglón.
    const porComprobante = lineas => {
      if (!tieneBA) return null;
      const m = new Map();
      lineas.forEach(r => { const k = claveComprobante(r); if (!m.has(k)) m.set(k, r); });
      return [...m.values()];
    };
    const fabDoc = porComprobante(fabLineas);
    const ncdDoc = porComprobante(ncdLineas);
    const sucSinMapa = new Set();
    // Facturación por MES y tienda. "SIN IVA" (para las metas) = TotGravado/BA por comprobante (o, si no
    // hay BA, Importe−IVA por renglón). "CON IVA" = Total/BB por comprobante (o Importe por renglón) — se
    // usa para comparar contra lo VENDIDO en Fenicio (que viene con IVA). El archivo puede abarcar meses.
    const porMes = {};        // sin IVA (BA)  { "2026-06": { TimeOut: 123, ... } }
    const porMesConIVA = {};  // con IVA (BB)  { "2026-06": { TimeOut: 150, ... } }
    const pedMesTienda = {};  // { "2026-06": { TimeOut: Set(pedidos) } }
    const facMesTienda = {};  // { "2026-06": { TimeOut: Set(numeroFactura) } } para CONTAR facturas únicas
    const fabAgg = fabDoc || fabLineas;
    fabAgg.forEach(r => {
      const suc = String(r.Sucursal || "").trim();
      const tienda = mapearTienda(suc);
      if (!tienda) { if (suc) sucSinMapa.add(suc); return; }
      const m = parseMesBAS(r.Fecha) || mes;
      const sinIVA = tieneBA ? (Number(r.TotGravado) || 0) : ((Number(r.Importe) || 0) - (Number(r.Iva) || 0));
      const conIVA = tieneBA ? (Number(r.Total) || 0) : (Number(r.Importe) || 0);
      if (!porMes[m]) porMes[m] = {};
      porMes[m][tienda] = (porMes[m][tienda] || 0) + sinIVA;
      if (!porMesConIVA[m]) porMesConIVA[m] = {};
      porMesConIVA[m][tienda] = (porMesConIVA[m][tienda] || 0) + conIVA;
      const numero = claveComprobante(r) + "|" + tienda;
      if (!facMesTienda[m]) facMesTienda[m] = {};
      if (!facMesTienda[m][tienda]) facMesTienda[m][tienda] = new Set();
      facMesTienda[m][tienda].add(numero);
      const nro = extraerNroPedido(r.Observacion);
      if (nro) {
        if (!pedMesTienda[m]) pedMesTienda[m] = {};
        if (!pedMesTienda[m][tienda]) pedMesTienda[m][tienda] = new Set();
        pedMesTienda[m][tienda].add(nro);
      }
    });
    // Cantidad de facturas únicas por mes/tienda (para mostrar)
    const cantFacMes = {};
    Object.entries(facMesTienda).forEach(([m, tt]) => {
      cantFacMes[m] = {};
      Object.entries(tt).forEach(([t, s]) => { cantFacMes[m][t] = s.size; });
    });
    // NCD por mes (cantidad, monto sin IVA, y por tienda para descontar del real)
    const ncdPorMes = {};
    const ncdPorMesTienda = {};  // { "2026-06": { TimeOut: 340063, ... } }
    const ncdAgg = ncdDoc || ncdLineas;
    ncdAgg.forEach(r => {
      const suc = String(r.Sucursal || "").trim();
      const tienda = mapearTienda(suc);
      const m = parseMesBAS(r.Fecha) || mes;
      const imp = Math.abs(tieneBA ? (Number(r.TotGravado) || 0) : ((Number(r.Importe) || 0) - (Number(r.Iva) || 0)));  // nota de crédito neta (sin IVA)
      if (!ncdPorMes[m]) ncdPorMes[m] = {cant:0, monto:0};
      ncdPorMes[m].cant++;
      ncdPorMes[m].monto += imp;
      if (tienda) {
        if (!ncdPorMesTienda[m]) ncdPorMesTienda[m] = {};
        ncdPorMesTienda[m][tienda] = (ncdPorMesTienda[m][tienda] || 0) + imp;
      }
    });
    const meses = Object.keys(porMes).sort();
    // cantidad de pedidos únicos por mes/tienda (para mostrar)
    const cantPedMes = {};
    Object.entries(pedMesTienda).forEach(([m,tt])=>{ cantPedMes[m]={}; Object.entries(tt).forEach(([t,s])=>cantPedMes[m][t]=s.size); });
    const primeraFAB = rowsBAS._primeraFAB || null;
    const basCols = rowsBAS._hdrs || [];
    // Real NETO por mes/tienda = FABs - NCDs (sin IVA, para mostrar en Metas y guardar en Supabase)
    const porMesNeto = {};
    Object.entries(porMes).forEach(([m,tt]) => {
      porMesNeto[m] = {};
      Object.entries(tt).forEach(([t,fabT]) => {
        porMesNeto[m][t] = Math.max(0, fabT - (ncdPorMesTienda[m]?.[t] || 0));
      });
    });
    const fabTotal = fabDoc ? fabDoc.length : fabLineas.length;
    const ncdTotal = ncdDoc ? ncdDoc.length : ncdLineas.length;
    const resumen = {porMes, porMesConIVA, porMesNeto, ncdPorMes, ncdPorMesTienda, cantPedMes, cantFacMes, meses, fabTotal, ncdTotal, tieneBA, sucSinMapa:Array.from(sucSinMapa), colImporte:tieneBA?rowsBAS._colTotGrav:rowsBAS._colImporte, colIva:rowsBAS._colIva, colTotGrav:rowsBAS._colTotGrav, colTotal:rowsBAS._colTotal, basCols, primeraFAB};
    // MEMORIA ACUMULADA: fusionar con lo ya guardado. Los meses que ya estaban se conservan; los meses
    // del archivo actual se actualizan. Así no hay que recargar enero (ni meses viejos) en cada carga.
    let resumenFinal = resumen;
    try {
      const { data: snapPrev } = await supa.from("analisis_snapshot").select("resumen").eq("id", "ultimo").maybeSingle();
      if (snapPrev && snapPrev.resumen) resumenFinal = mergeResumen(snapPrev.resumen, resumen);
    } catch (_) {}
    setResumenBAS(resumenFinal);
    // Posicionar la vista de metas en el mes más reciente del archivo
    const mesReciente = meses[meses.length-1];
    if (mesReciente && mes !== mesReciente) setMes(mesReciente);
    guardarSnapshot({ mes: mesReciente || mes, resumen: resumenFinal });
    // Guardar en Supabase: una fila por (mes, tienda)
    if (esAdmin && supa) {
      try {
        for (const [m, tt] of Object.entries(porMesNeto)) {
          for (const [tienda, real] of Object.entries(tt)) {
            await supa.from('metas_mensuales').upsert({mes:m, tienda, real:Math.round(real)}, {onConflict:'mes,tienda'});
          }
        }
        const {data:kpisG} = await supa.from('kpis_globales').select('id,nombre');
        const kpiNC = kpisG?.find(k=>k.nombre.toLowerCase().includes('nota')&&k.nombre.toLowerCase().includes('cr'));
        const ncdReciente = mesReciente && ncdPorMes[mesReciente] ? ncdPorMes[mesReciente].cant : ncdTotal;
        if(kpiNC) await supa.from('kpis_globales').update({valor:String(ncdReciente)}).eq('id',kpiNC.id);
        cargarMetas();
      } catch(e) { console.warn('Supabase _coreBAS:',e.message); }
    }
  };
  const _coreCruce = async () => {
    const findCol = (sample, patterns) => Object.keys(sample).find(k => patterns.some(p => p.test(k))) || "";
    const num = v => { const n = parseFloat(String(v == null ? "" : v).replace(/[^\d.-]/g, "")); return isNaN(n) ? 0 : n; };
    const sF = rowsFen[0] || {};
    const colNro = findCol(sF, [/nro\.?\s*ped/i, /ped.*nro/i]) || "Nro. pedido";
    const colFechF = findCol(sF, [/fecha.*pago/i, /fecha.*com/i, /comienzo/i, /^fecha/i]) || "Fecha pago";
    const colEstF = findCol(sF, [/estado.*entr/i, /entr.*estado/i]) || "Estado entrega";
    const colEstPago = findCol(sF, [/^estado$/i]) || "Estado";
    // Columna "Estado de pago" (distinta de "Estado"): acá aparece "Pago reversado" vs "Pago aprobado".
    // Antes no se leía, por eso nunca se detectaba el reverso del pago.
    const colEstPago2 = findCol(sF, [/estado\s*de\s*pago/i, /estado.*pago/i]);
    const colImp = findCol(sF, [/importe.*total.*pedido/i, /importe.*pedido/i]) || findCol(sF, [/importe/i]) || "Importe total pedido";
    const colSku = findCol(sF, [/^sku$/i, /sku/i, /c[oó]d.*art/i]) || "SKU";
    // Cupón / personalizada: sólo vienen en algunos exports de Fenicio (Nacional/TimeOut, no en el "clásico")
    const colCupon = findCol(sF, [/^cup[oó]n$/i, /c[oó]digo.*cup[oó]n/i]);
    const colMontoCup = findCol(sF, [/monto.*cup[oó]n/i]);
    const colPers = findCol(sF, [/personalizada/i]);
    // Método de pago "Pago Después" (Fenicio): no reversan el pago y a veces no necesitan factura/seña.
    // Se separan para revisarlos caso a caso en vez de marcarlos siempre como "falta factura".
    // Buscamos el texto en CUALQUIER columna del reporte (no solo en una "forma de pago"), porque la
    // etiqueta puede venir en distintas columnas según el export de Fenicio.
    const RE_PAGODESP = /pago\s*(despu[eé]s|posterior|diferid)|paga[rs]?\s*despu[eé]s|contra\s*entrega|pago\s*contra/i;
    const esPagoDespues = r => Object.values(r).some(v => RE_PAGODESP.test(String(v || "")));
    const tieneCuponInfo = !!(colCupon || colMontoCup);
    const hayCupon = r => {
      const c = String(r[colCupon] || "").trim();
      const mc = num(r[colMontoCup]);
      return (!!c && c !== "0" && !/^no$/i.test(c)) || mc !== 0;
    };

    // Comprobantes del BAS (BA/BB por documento). Se colapsa a un renglón por comprobante porque BA/BB
    // se repiten en cada línea. Importes de nota de crédito en valor absoluto (vienen negativos).
    const tieneBA = !!rowsBAS._tieneBA;
    const docMonto = r => ({ ba: Math.abs(tieneBA ? (Number(r.TotGravado) || 0) : ((Number(r.Importe) || 0) - (Number(r.Iva) || 0))), bb: Math.abs(tieneBA ? (Number(r.Total) || 0) : (Number(r.Importe) || 0)) });
    const dedupDocs = lineas => { const m = new Map(); lineas.forEach(r => { const k = claveComprobante(r); if (!m.has(k)) m.set(k, r); }); return [...m.values()]; };
    const fab = dedupDocs(rowsBAS.filter(esFABrow));   // facturas (un renglón por comprobante)
    const ncd = dedupDocs(rowsBAS.filter(esNCDrow));   // notas de crédito (prefijos 5004/5104/5102/5204)

    // Facturas por pedido: con su importe SIN IVA (BA) por comprobante, para revisar duplicados.
    const factsXPed = {};
    fab.forEach(r => {
      const nro = extraerNroPedido(r.Observacion);
      if (!nro) return;
      const { ba, bb } = docMonto(r);
      if (!factsXPed[nro]) factsXPed[nro] = { invoices: [], sumBA: 0, sumBB: 0, tienda: mapearTienda(r.Sucursal) };
      factsXPed[nro].invoices.push({ label: String(r.Prefijo || "") + "/" + String(r.Numero || ""), prefijo: String(r.Prefijo || "").trim(), ba, bb });
      factsXPed[nro].sumBA += ba; factsXPed[nro].sumBB += bb;
    });
    const ncsXPed = {};
    ncd.forEach(r => { const nro = extraerNroPedido(r.Observacion); if (!nro) return; const { ba } = docMonto(r); if (!ncsXPed[nro]) ncsXPed[nro] = { n: 0, ba: 0, labels: [] }; ncsXPed[nro].n++; ncsXPed[nro].ba += ba; ncsXPed[nro].labels.push(String(r.Prefijo || "") + "/" + String(r.Numero || "")); });
    const nInvoices = nro => factsXPed[nro] ? factsXPed[nro].invoices.length : 0;
    // Un pedido puede tener varias facturas legítimas (distinto prefijo/serie o distinto importe: envíos
    // o ítems facturados por separado). Una factura DUPLICADA de verdad es la MISMA repetida: mismo
    // pedido + mismo PREFIJO + mismo IMPORTE. Solo esas copias repetidas cuentan como exceso.
    const dupInfoXPed = nro => {
      const f = factsXPed[nro];
      if (!f) return { copiasDup: 0, exceso: 0, dupNeto: 0 };
      const g = {};
      f.invoices.forEach(x => { const k = x.prefijo + "|" + Math.round(x.ba); (g[k] = g[k] || { ba: x.ba, count: 0 }).count++; });
      let exceso = 0, copiasDup = 0;
      Object.values(g).forEach(v => { if (v.count > 1) { exceso += (v.count - 1) * v.ba; copiasDup += v.count - 1; } });
      const nc = ncsXPed[nro] || { ba: 0 };
      // Si el duplicado ya tiene su NC (prefijos 5004/5104/5102/5204), el neto queda en 0 → resuelto.
      return { copiasDup, exceso, dupNeto: Math.max(0, exceso - nc.ba) };
    };
    const factDuplicadas = Object.keys(factsXPed)
      .map(nro => {
        const f = factsXPed[nro];
        const nc = ncsXPed[nro] || { n: 0, ba: 0 };
        const di = dupInfoXPed(nro);
        return { nro, facturas: nInvoices(nro), copiasDup: di.copiasDup, ncs: nc.n, ncMonto: nc.ba, total: f.sumBA, dupNeto: di.dupNeto, tienda: f.tienda || "—", detalle: f.invoices.map(x => x.label + " $" + Math.round(x.ba).toLocaleString("es-UY")).join("  ·  "),
          // Campos base para que rinda bien también cuando se combina con otras categorías (vista/export unificados).
          nFact: nInvoices(nro), nNCs: nc.n, importe: di.dupNeto, razon: "Facturado de más sin NC — " + di.copiasDup + " copia(s) repetida(s), duplicado neto $" + Math.round(di.dupNeto).toLocaleString("es-UY") };
      })
      .filter(d => d.copiasDup > 0 && d.dupNeto > 0.5)   // solo copias repetidas reales, aún sin NC
      .sort((a, b) => b.dupNeto - a.dupNeto);
    // Facturado por tienda (BA sin IVA y BB con IVA, netos de nota de crédito)
    const factXTienda = {};
    fab.forEach(r => { const t = mapearTienda(r.Sucursal); if (!t) return; const { ba, bb } = docMonto(r); const o = factXTienda[t] = factXTienda[t] || { facBA: 0, facBB: 0, ncdBA: 0, ncdBB: 0, nFac: 0 }; o.facBA += ba; o.facBB += bb; o.nFac++; });
    ncd.forEach(r => { const t = mapearTienda(r.Sucursal); if (!t) return; const { ba, bb } = docMonto(r); const o = factXTienda[t] = factXTienda[t] || { facBA: 0, facBB: 0, ncdBA: 0, ncdBB: 0, nFac: 0 }; o.ncdBA += ba; o.ncdBB += bb; });

    // ── PCN (prendas personalizadas): sus SKU con prefijo "PCN" SÓLO viven en el Monitor WMS
    //    (columna "Articulo"), NO en los reportes de Fenicio. Se detectan acá, no en Fenicio.
    const wmsMap = {};
    const pcnXVenta = {};   // { venta: { arts:[], estadoEnc, estadoEco, importe, deposito, fecha } }
    const ccByVenta = {};   // { venta: true } → pedido Click & Collect (retiro en tienda), detectado en Encuentra
    const artsXVenta = {};  // { venta: [{ sku, desc, u }] } → artículos+unidades del Monitor (para el control de stock de facturación)
    if (rowsWMS.length) {
      const sW = rowsWMS[0] || {};
      const colArt = findCol(sW, [/art[ií]culo/i, /^sku$/i, /c[oó]d.*art/i]) || "Articulo";
      const colVenta = findCol(sW, [/^venta$/i, /venta/i]) || "Venta";
      const colEstEnc = findCol(sW, [/estado.*encuentra/i]) || "Estado Encuentra";
      const colEstEco = findCol(sW, [/estado.*ecom/i]) || "Estado ecommerce";
      const colDep = findCol(sW, [/dep[oó]sito/i]) || "Deposito pedido";
      const colImpW = findCol(sW, [/^importe$/i, /importe/i]) || "Importe";
      const colFechW = findCol(sW, [/fecha.*ped/i, /^fecha/i]) || "Fecha pedido";
      // Forma de entrega en el Monitor de Encuentra: Click & Collect / retiro en tienda (no se autofacturan).
      const colFormaW = findCol(sW, [/forma.*entr/i, /m[eé]todo.*entr/i, /tipo.*entr/i, /modalidad/i]);
      // Unidades por línea (para el control de stock): preferimos "procesadas", si no "pedidas".
      const colUnidW = findCol(sW, [/unidades.*procesad/i, /unidades.*ped/i, /unidades.*confirm/i, /^unidades$/i, /^cantidad/i, /unidades/i]);
      const colDescW = findCol(sW, [/descrip.*art/i, /descrip/i, /nombre.*art/i]);
      rowsWMS.forEach(r => {
        const k = String(r[colVenta] || "").trim();
        if (k && !wmsMap[k]) wmsMap[k] = r;
        // Artículos + unidades del pedido (todas las líneas), para cruzar contra el stock de facturación.
        if (k) {
          const skuW = String(r[colArt] || "").trim();
          if (skuW) {
            const uW = colUnidW ? num(r[colUnidW]) : 1;
            (artsXVenta[k] || (artsXVenta[k] = [])).push({ sku: skuW, desc: colDescW ? String(r[colDescW] || "").trim() : "", u: uW > 0 ? uW : 1 });
          }
        }
        if (k) {
          const forma = colFormaW ? String(r[colFormaW] || "").toLowerCase() : "";
          const estados = (String(r[colEstEnc] || "") + " " + String(r[colEstEco] || "")).toLowerCase();
          if (/click|collect|retir/i.test(forma) || /listo.*retir|retir.*(tienda|local)/i.test(estados)) ccByVenta[k] = true;
        }
        const art = String(r[colArt] || "").trim();
        if (k && art.toUpperCase().startsWith("PCN")) {
          if (!pcnXVenta[k]) pcnXVenta[k] = { arts: [], estadoEnc: String(r[colEstEnc]||""), estadoEco: String(r[colEstEco]||""), importe: num(r[colImpW]), deposito: String(r[colDep]||""), fecha: String(r[colFechW]||"").slice(0,10) };
          if (!pcnXVenta[k].arts.includes(art)) pcnXVenta[k].arts.push(art);
        }
      });
    }

    // Agrupar líneas de Fenicio por pedido (Fenicio trae 1 fila por SKU)
    const fenPed = {};
    rowsFen.forEach(r => {
      const nro = String(r[colNro] || "").trim();
      if (!nro) return;
      if (!fenPed[nro]) fenPed[nro] = { nro, fecha: String(r[colFechF]||"").slice(0,10), estadoFen: String(r[colEstF]||""), estadoPago: String(r[colEstPago]||""), estadoPago2: colEstPago2 ? String(r[colEstPago2]||"") : "", importe: num(r[colImp]), tienda: r._tiendaFen || "", cupon: colCupon ? String(r[colCupon]||"").trim() : "", montoCupon: colMontoCup ? num(r[colMontoCup]) : 0, conCupon: hayCupon(r), pagoDespues: esPagoDespues(r), personalizada: colPers ? /^s[ií]$/i.test(String(r[colPers]||"").trim()) : false, lineas: 0, pcn: false, skusPcn: [] };
      fenPed[nro].lineas++;
    });
    // Marcar como PCN los pedidos de Fenicio que el WMS identifica con artículo personalizado
    Object.keys(pcnXVenta).forEach(v => { if (fenPed[v]) { fenPed[v].pcn = true; fenPed[v].skusPcn = pcnXVenta[v].arts.slice(); } });
    const pedDuplicados = []; // en export por línea, un pedido con varias filas es normal; no es duplicado

    // Vendido por tienda (según Fenicio, CON IVA) — para contrastar con lo facturado en el BAS.
    const ventaXTienda = {};
    Object.values(fenPed).forEach(p => {
      const t = p.tienda; if (!t) return;
      const o = ventaXTienda[t] = ventaXTienda[t] || { vendido: 0, pedidos: 0, cancelado: 0, canc: 0 };
      const canc = /cancel|anul/i.test(p.estadoPago) || /cancel|anul/i.test(p.estadoFen) || /revers/i.test(p.estadoPago2 || "");
      if (canc) { o.cancelado += p.importe; o.canc++; } else { o.vendido += p.importe; o.pedidos++; }
    });
    // Resumen por tienda: Vendido (Fenicio, c/IVA) vs Facturado (BAS) vs lo que falta facturar.
    const porTienda = TIENDAS_META.filter(t => t !== "MercadoLibre").map(t => {
      const v = ventaXTienda[t] || { vendido: 0, pedidos: 0, cancelado: 0, canc: 0 };
      const f = factXTienda[t] || { facBA: 0, facBB: 0, ncdBA: 0, ncdBB: 0, nFac: 0 };
      const facturadoConIVA = f.facBB - f.ncdBB;
      const facturadoSinIVA = f.facBA - f.ncdBA;   // el número que va a las metas
      const falta = v.vendido - facturadoConIVA;   // vendido (c/IVA) − facturado (c/IVA)
      return { tienda: t, vendido: v.vendido, pedidosVend: v.pedidos, canceladoVend: v.cancelado, nCanc: v.canc, facturadoConIVA, facturadoSinIVA, nFac: f.nFac, ncdBA: f.ncdBA, falta };
    });

    // La clasificación de la rama "sin factura" vive centralizada y testeada en js/facturacion-reglas.js
    // (FacturacionReglas.clasificarSinFactura) para que todas las reglas convivan y no se rompan entre sí.
    const grupos = { facturado: [], facturaDup: [], pendienteOK: [], pcnManual: [], revisar: [], cancelado: [], canceladoConFactura: [], canceladoCupon: [], ccForzar: [], pagoDespues: [] };

    Object.values(fenPed).forEach(p => {
      const { nro, fecha, estadoFen, estadoPago, estadoPago2, importe, pcn, personalizada, conCupon, cupon, montoCupon, skusPcn, pagoDespues } = p;
      const wms = wmsMap[nro];
      const estadoWMS = wms ? (wms["Estado Encuentra"] || wms["Estado ecommerce"] || "—") : "No está en WMS";
      const clickCollect = !!ccByVenta[nro];
      const tieneF = nInvoices(nro) > 0;
      const esDupF = dupInfoXPed(nro).dupNeto > 0.5;   // duplicado real (mismo prefijo+importe) sin NC
      const esPcn = pcn || personalizada;
      const base = { nro, tienda: p.tienda || "—", fecha, estadoFen, estadoPago, estadoPago2, estadoWMS, importe, pcn: esPcn, conCupon, cupon, montoCupon, clickCollect, pagoDespues, skusPcn: (skusPcn||[]).join(", ") };
      // "Pago reversado" vive en la columna "Estado de pago" (no en "Estado"). Cancelado = orden anulada.
      // OJO: el reporte a veces trae ese pedido SIN estado de pago (columna vacía) — la cancelación se
      // detecta por el WMS. En ese caso no sabemos si se reversó o no, así que NO inventamos "falta seña".
      const reversado = /revers/i.test(estadoPago2 || "") || /revers/i.test(estadoPago) || /revers/i.test(estadoWMS);
      const pagoAprobado = /aprobad/i.test(estadoPago2 || "");   // col16 confirma que el pago sigue registrado (seña)
      const cancelado = /cancelad|anulad/i.test(estadoWMS) || /cancelad|anulad/i.test(estadoFen) || /cancelad|anulad/i.test(estadoPago);
      if (cancelado || reversado) {
        const nNC = ncsXPed[nro] ? ncsXPed[nro].n : 0;
        const netF = nInvoices(nro) - nNC;   // facturas todavía activas (no anuladas por una NC)
        if (reversado) {
          // Pago REVERSADO → el pago se devolvió, NO debe quedar factura activa. Si la hay, generar NC.
          if (netF > 0) grupos.canceladoConFactura.push({ ...base, nFact: nInvoices(nro), razon: "Pago reversado CON factura activa — generar nota de crédito para anularla ⚠️" });
          else grupos.cancelado.push({ ...base, razon: nNC ? "Pago reversado — factura ya anulada con NC ✓" : "Pago reversado sin factura — correcto ✓" });
        } else if (pagoAprobado) {
          // Cancelado con el pago AÚN aprobado (seña web registrada) → DEBE existir la factura de la seña.
          if (tieneF) grupos.cancelado.push({ ...base, razon: "Cancelado, pago aprobado — factura de la seña web OK ✓" });
          else if (pagoDespues) grupos.pagoDespues.push({ ...base, razon: "Cancelado con método Pago Después — revisar caso a caso: no reversan el pago y puede NO requerir factura ni seña" });
          else if (conCupon) grupos.canceladoCupon.push({ ...base, razon: "Cancelado, pago aprobado con cupón web (" + (cupon || "cupón") + ") — facturar la seña manualmente ⚠️" });
          else grupos.revisar.push({ ...base, razon: "Cancelado con pago aprobado SIN factura — falta emitir la factura de la seña web ⚠️" });
        } else {
          // Sin estado de pago en el reporte: no se puede saber si se reversó. Solo avisamos si quedó una
          // factura activa (por si hay que anular); si no hay factura, es un cancelado normal (sin acción).
          if (netF > 0) grupos.canceladoConFactura.push({ ...base, nFact: nInvoices(nro), razon: "Cancelado CON factura — revisar: si el pago se reversó, anular con NC; si es la seña, está OK ⚠️" });
          else grupos.cancelado.push({ ...base, razon: "Cancelado" });
        }
        return;
      }
      if (tieneF) {
        if (esDupF) grupos.facturaDup.push({ ...base, nFact: nInvoices(nro), nNCs: ncsXPed[nro] ? ncsXPed[nro].n : 0 });
        else grupos.facturado.push(base);
        return;
      }
      // Sin factura → reglas centralizadas (js/facturacion-reglas.js, testeadas en test/facturacion.mjs).
      // Pago Después se separa SIEMPRE; el resto depende de si el WMS ya PROCESÓ (orden liberada; no hace
      // falta despacho). Ver ese archivo para el orden y el porqué de cada regla.
      const cl = FacturacionReglas.clasificarSinFactura({ estadoWMS, estadoFen, esPcn, clickCollect, pagoDespues });
      grupos[cl.grupo].push({ ...base, razon: cl.razon });
    });

    // Pedidos PCN presentes en el WMS pero ausentes del reporte de Fenicio
    // (p.ej. cuando no se cargó el Fenicio de Tienda Nacional). Igual deben analizarse.
    Object.entries(pcnXVenta).forEach(([v, info]) => {
      if (fenPed[v]) return; // ya procesado arriba
      const tieneF = nInvoices(v) > 0;
      const estadoWMS = info.estadoEnc || info.estadoEco || "—";
      const base = { nro: v, tienda: "—", fecha: info.fecha, estadoFen: "— (sólo en WMS)", estadoPago: "", estadoWMS, importe: info.importe, pcn: true, conCupon: false, cupon: "", montoCupon: 0, skusPcn: info.arts.join(", ") };
      if (/cancelad|anulad/i.test(estadoWMS) || /cancelad|anulad/i.test(info.estadoEco)) {
        if (tieneF) grupos.canceladoConFactura.push({ ...base, nFact: nInvoices(v), razon: "Cancelado CON factura — anular la factura manualmente ⚠️" });
        else grupos.cancelado.push({ ...base, razon: "Cancelado" });
        return;
      }
      if (tieneF) { grupos.facturado.push(base); return; }
      // PCN que sólo están en el WMS (no vino su Fenicio): no tenemos el estado de Fenicio para guiarnos, así
      // que los mostramos igual en su filtro "PCN" para no perderlos (son personalizados, facturación manual).
      grupos.pcnManual.push({ ...base, razon: `Prenda personalizada (PCN) sin factura — forzar manualmente${info.arts.length ? " · " + info.arts.length + " art." : ""}` });
    });

    // Pendientes sin factura POR TIENDA. Cuenta SOLO "revisar" (automática) para que coincida
    // exactamente con el listado al que lleva el clic (la solapa Revisar filtrada por tienda).
    // Los PCN y cupones tienen su propia tarjeta/solapa (el filtro por tienda se mantiene al cambiar).
    const pendXTienda = {};
    grupos.revisar.forEach(r => {
      const t = r.tienda || "—";
      const o = pendXTienda[t] = pendXTienda[t] || { count: 0, monto: 0 };
      o.count++; o.monto += r.importe || 0;
    });
    porTienda.forEach(pt => { const o = pendXTienda[pt.tienda] || { count: 0, monto: 0 }; pt.pendCount = o.count; pt.pendMonto = o.monto; });

    const totalPedidos = Object.keys(fenPed).length + Object.keys(pcnXVenta).filter(v => !fenPed[v]).length;
    const pend = { grupos, factDuplicadas, pedDuplicados, totalPedidos, porTienda, tieneCuponInfo, fenCols: Object.keys(sF), artsXPedido: artsXVenta };
    setPendientes(pend);
    guardarSnapshot({ pendientes: pend });
    if (esAdmin) {
      const pendCount = grupos.revisar.length + (grupos.ccForzar || []).length + grupos.pcnManual.length + grupos.facturaDup.length;
      const { data: kpisG } = await supa.from("kpis_globales").select("id,nombre");
      const kpi = kpisG?.find(k => k.nombre.toLowerCase().includes("factur") && k.nombre.toLowerCase().includes("pendiente"));
      if (kpi) await supa.from("kpis_globales").update({ valor: String(pendCount) }).eq("id", kpi.id);
    }
  };
  const procesarTodo = async () => {
    if (!rowsBAS.length) {
      alert("Cargá el BAS primero.");
      return;
    }
    setProcesando(true);
    try {
      await _coreBAS();
      if (rowsFen.length || rowsWMS.length) await _coreCruce();
      await analizarFraudeDesdeFacturacion();
    } finally {
      setProcesando(false);
    }
  };
  const fmtUSD = n => "$" + Math.round(n || 0).toLocaleString("es-UY");
  const fmtM = m => {
    if (!m) return "";
    const [y, mo] = m.split("-");
    const ns = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
    return `${ns[Number(mo) - 1]} ${y}`;
  };
  const colMeta = pct => pct == null ? C.gray : pct >= 100 ? C.green : pct >= 70 ? C.amber : C.red;
  const h = React.createElement;
  const avisoMailEl = avisoMail && h("div", { className: "rounded-xl px-4 py-3 text-xs mt-3 font-semibold", style: { background: avisoMail.ok ? C.greenS : C.amberS, color: avisoMail.ok ? C.green : C.amber } }, (avisoMail.ok ? "✉ " : "⚠ ") + avisoMail.texto);
  const avisoFraudeEl = avisoFraude.length > 0 && h("div", { className: "rounded-xl px-4 py-3 text-xs mt-3 space-y-1", style: { background: C.amberS, color: C.amber } },
    h("div", { className: "font-bold" }, "⚠ Fraude no se pudo analizar con estos reportes de Fenicio: les faltan columnas del comprador."),
    avisoFraude.map(a => h("div", { key: a.tienda }, h("b", null, a.tienda), ": falta ", a.faltan.join(", "))),
    h("div", null, "Agregá esas columnas al reporte que exportás de Fenicio (el orden no importa) y volvé a cargarlo. La facturación se analizó igual."));
  // ── KPIs del mes seleccionado ──
  const realMes = metasDeMes.reduce((a, m) => a + Number(m.real || 0), 0);
  const metaMes = metasDeMes.reduce((a, m) => a + Number(m.meta || 0), 0);
  const pctMes = metaMes > 0 ? Math.round(realMes / metaMes * 100) : null;
  const colMes = colMeta(pctMes);
  const pedidosMes = resumenBAS ? Object.values(resumenBAS.cantPedMes?.[mes] || {}).reduce((a, b) => a + b, 0) : null;
  const facturasMes = resumenBAS ? Object.values(resumenBAS.cantFacMes?.[mes] || {}).reduce((a, b) => a + b, 0) : null;
  const pcnArrM = pendientes ? (pendientes.grupos.pcnManual || []) : [];
  const ccArrM = pendientes ? (pendientes.grupos.ccForzar || []) : [];
  const pendUrg = pendientes ? (pendientes.grupos.revisar.length + ccArrM.length) : null;
  const pendTot = pendientes ? (pendientes.grupos.revisar.length + ccArrM.length + pendientes.grupos.pendienteOK.length + pcnArrM.length) : null;
  const kpi = (eyebrow, valor, sub, color, extra) => h("div", {
    className: "bg-white rounded-2xl border p-4 flex flex-col",
    style: { borderColor: C.line }
  }, h("div", {
    className: "text-[11px] font-bold uppercase tracking-wide",
    style: { color: C.gray }
  }, eyebrow), h("div", {
    className: "text-3xl font-black fraunces tabular-nums mt-1",
    style: { color: color || C.ink }
  }, valor), extra, sub && h("div", {
    className: "text-xs mt-1",
    style: { color: C.gray }
  }, sub));
  // ── Menú lateral de subsecciones (reutiliza el patrón de Operativa) ──
  const hayDatos = !!(resumenBAS || pendientes || metas.length);
  // ── Control de stock de facturación ──────────────────────────────────────────────────────────────
  // Los depósitos de FACTURACIÓN (8101 Nacional · 8001 TimeOut · 8201 Classico) deben contener ÚNICAMENTE
  // las unidades PENDIENTES de facturar. Cualquier unidad de un pedido en otro estado no debería estar ahí
  // (si está en otro estado, que falte stock no importa). Por eso NO cruzamos pedido por pedido, sino que
  // reconciliamos por DEPÓSITO + SKU lo que está pendiente contra lo que hay físicamente (StkActual):
  //   · FALTANTE = unidades pendientes de facturar que NO están en el depósito (el egreso no se hizo).
  //   · SOBRANTE = unidades en el depósito que NO corresponden a ningún pedido pendiente (deberían haber
  //     salido: ya se facturaron, se cancelaron o están en otro estado) → hay que sacarlas / ajustar.
  const DEPO_FACT = { "tienda nacional": "8101", "nacional": "8101", "timeout": "8001", "classico": "8201", "clasico": "8201", "clásico": "8201" };
  const DEP_TIENDA = { "8101": "Tienda Nacional", "8001": "TimeOut", "8201": "Classico" };
  const depoDeTienda = t => DEPO_FACT[String(t || "").toLowerCase().trim()] || "";
  const normSku = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const stockCross = (() => {
    if (!stockDepos || !stockDepos.filas || !stockDepos.filas.length || !pendientes || !pendientes.grupos) return null;
    const artsXPed = pendientes.artsXPedido || {};
    const GR = ["revisar", "ccForzar", "pagoDespues", "pcnManual", "pendienteOK"];
    // DEMANDA pendiente por depósito+SKU (unidades que SÍ deben estar en el depósito). Se excluyen los PCN
    // (personalizaciones: se hacen a pedido, no viven en stock) para no inventar faltantes.
    const pend = {}; let sinArts = 0;
    GR.forEach(gk => (pendientes.grupos[gk] || []).forEach(p => {
      const dep = depoDeTienda(p.tienda);
      if (!dep) return;
      const arts0 = artsXPed[String(p.nro)] || [];
      const arts = arts0.filter(a => !/^PCN/i.test(String(a.sku || "").trim()));
      if (arts0.length && !arts.length) return;      // pedido todo-PCN → fuera del control de stock
      if (!arts.length) { sinArts++; return; }        // pendiente sin artículos en el Monitor cargado
      arts.forEach(a => {
        const sk = normSku(a.sku); if (!sk) return;
        const d = pend[dep] || (pend[dep] = {});
        const e = d[sk] || (d[sk] = { u: 0, desc: a.desc || "", pedidos: new Set() });
        e.u += (a.u || 1); e.pedidos.add(String(p.nro));
        if (!e.desc && a.desc) e.desc = a.desc;
      });
    }));
    // STOCK físico por depósito+SKU (solo los 3 depósitos de facturación).
    const stk = {}, desc = {};
    stockDepos.filas.forEach(f => {
      if (!DEP_TIENDA[f.dep]) return;
      (stk[f.dep] || (stk[f.dep] = {}))[f.sku] = (stk[f.dep][f.sku] || 0) + (f.act || 0);
      if (f.item) (desc[f.dep] || (desc[f.dep] = {}))[f.sku] = f.item;
    });
    // RECONCILIACIÓN por depósito+SKU (unión de SKUs de ambos lados).
    const porDep = {}; const detalle = [];
    const deps = new Set(Object.keys(pend).concat(Object.keys(stk)).filter(d => DEP_TIENDA[d]));
    deps.forEach(dep => {
      const tienda = DEP_TIENDA[dep];
      const row = porDep[dep] = { dep, tienda, uPend: 0, uStock: 0, uFaltante: 0, uSobrante: 0, skuFaltante: 0, skuSobrante: 0 };
      const skus = new Set(Object.keys(pend[dep] || {}).concat(Object.keys(stk[dep] || {})));
      skus.forEach(sk => {
        const pe = pend[dep] && pend[dep][sk];
        const need = pe ? pe.u : 0;
        const have = (stk[dep] && stk[dep][sk]) || 0;
        const falt = Math.max(0, need - have), sob = Math.max(0, have - need);
        row.uPend += need; row.uStock += have;
        if (falt > 0) { row.uFaltante += falt; row.skuFaltante++; }
        if (sob > 0) { row.uSobrante += sob; row.skuSobrante++; }
        if (falt > 0 || sob > 0) detalle.push({
          Tienda: tienda, "Depósito fact.": dep, "Artículo (SKU)": sk,
          Descripción: (pe && pe.desc) || (desc[dep] && desc[dep][sk]) || "",
          "Unid. pendientes": need, "Stock depósito": have, Faltante: falt, Sobrante: sob,
          "Pedidos pend.": pe ? pe.pedidos.size : 0
        });
      });
    });
    detalle.sort((a, b) => (b.Faltante + b.Sobrante) - (a.Faltante + a.Sobrante));
    return { porDep: Object.values(porDep).sort((a, b) => (b.uFaltante + b.uSobrante) - (a.uFaltante + a.uSobrante)), detalle, sinArts };
  })();
  const exportStock = () => {
    if (!stockCross || !stockCross.detalle.length) { alert("No hay faltantes ni sobrantes para exportar (o todavía no cargaste el stock y el análisis de facturación)."); return; }
    try {
      const ws = XLSX.utils.json_to_sheet(stockCross.detalle);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Stock fact. (ajustes)");
      XLSX.writeFile(wb, "stock-facturacion-ajustes-" + new Date().toISOString().slice(0, 10) + ".xlsx");
    } catch (e) { alert("Error al exportar: " + e.message); }
  };
  // Cola de fraude: cruza el reporte cargado con la lista negra compartida y puntúa cada pedido.
  const fraudeResult = (() => {
    if (!rowsFraude.length) return null;
    // sets de la lista negra por tipo (comparación O(1))
    const bl = { card: new Set(), doc: new Set(), mail: new Set(), tel: new Set(), ip: new Set() };
    blocklist.forEach(b => { if (bl[b.tipo]) bl[b.tipo].add(String(b.valor)); });
    // sets de la lista blanca (clientes conocidos)
    const wl = { card: new Set(), doc: new Set(), mail: new Set() };
    listaBlanca.forEach(b => { if (wl[b.tipo]) wl[b.tipo].add(String(b.valor)); });
    // zonas de entrega riesgosas (localidad normalizada)
    const zonaSet = new Set(zonasRiesgo.map(z => z.localidad));
    // conteos dentro de lo cargado: documentos distintos por tarjeta / mail / IP
    const docsPor = { card: {}, mail: {}, tel: {}, ip: {} };
    const add = (m, key, doc) => { if (!key || !doc) return; (m[key] || (m[key] = new Set())).add(doc); };
    rowsFraude.forEach(r => { add(docsPor.card, r.cardHash, r.doc); add(docsPor.mail, r.mail, r.doc); add(docsPor.tel, r.tel, r.doc); add(docsPor.ip, r.ip, r.doc); });
    const nd = (m, k) => (k && m[k]) ? m[k].size : 0;
    // Conteo de documentos distintos: el MAYOR entre el histórico (red hasheada) y el lote cargado.
    const ndCard = r => Math.max(redConteo["card:" + r.cardHash] || 0, nd(docsPor.card, r.cardHash));
    const ndMail = r => Math.max(r.mailHash ? (redConteo["mail:" + r.mailHash] || 0) : 0, nd(docsPor.mail, r.mail));
    const ndTel = r => Math.max(r.telHash ? (redConteo["tel:" + r.telHash] || 0) : 0, nd(docsPor.tel, r.tel));
    const ndIp = r => Math.max(r.ipHash ? (redConteo["ip:" + r.ipHash] || 0) : 0, nd(docsPor.ip, r.ip));
    // Un reporte trae VARIAS filas por pedido (una por ítem/pago). Agrupamos a UNA fila por pedido:
    // los atributos del comprador (doc/mail/tarjeta/IP) son los mismos, el importe se toma el mayor y
    // se guarda el detalle de líneas para el modal.
    const porPed = {};
    rowsFraude.forEach(r => { const k = r.tienda + "|" + r.pedido; (porPed[k] || (porPed[k] = [])).push(r); });
    const filas = Object.keys(porPed).map(k => {
      const rs = porPed[k], r0 = rs[0], ped = r0.pedido;
      const importe = Math.max.apply(null, rs.map(x => x.importe || 0));
      const enBlocklist = (r0.cardHash && bl.card.has(r0.cardHash)) || (r0.doc && bl.doc.has(r0.doc)) || (r0.mail && bl.mail.has(r0.mail)) || (r0.tel && bl.tel.has(r0.tel)) || (r0.ip && bl.ip.has(r0.ip));
      const enBlanca = (r0.doc && wl.doc.has(r0.doc)) || (r0.mail && wl.mail.has(r0.mail)) || (r0.cardHash && wl.card.has(r0.cardHash));
      const zonaRiesgo = !!(r0.localidad && zonaSet.has(FraudeReglas.normAttr(r0.localidad)));
      let ev = FraudeReglas.evaluar({ enBlocklist, docsPorTarjeta: ndCard(r0), docsPorMail: ndMail(r0), docsPorTel: ndTel(r0), docsPorIp: ndIp(r0), zonaRiesgo, importe });
      // Lista blanca: cliente conocido → no se marca como sospechoso (salvo que esté en lista negra, que manda).
      if (enBlanca && !enBlocklist) ev = { score: 0, nivel: "bajo", motivos: ["Cliente en lista blanca (conocido)"], bloqueado: false };
      return {
        pedido: ped, tienda: r0.tienda, nombre: r0.nombre, doc: r0.doc, mail: r0.mail, tel: r0.tel, ip: r0.ip,
        bin: r0.bin, last4: r0.last4, cardHash: r0.cardHash, importe, lineas: rs.length, importes: rs.map(x => x.importe || 0),
        fecha: r0.fecha, localidad: r0.localidad, departamento: r0.departamento, estado: r0.estado || "", blanca: enBlanca,
        score: ev.score, nivel: ev.nivel, motivos: ev.motivos, bloqueado: ev.bloqueado
      };
    }).sort((a, b) => b.score - a.score);
    const cuenta = { bloquear: 0, alto: 0, medio: 0, bajo: 0 };
    filas.forEach(f => cuenta[f.nivel]++);
    return { filas, cuenta, total: filas.length };
  })();
  // Detalle de un pedido para el modal: con qué fraudes confirmados cruza (lista negra) y qué otros
  // pedidos del reporte comparten su mail / tarjeta / IP (posibles identidades del mismo comprador).
  const detalleDe = f => {
    if (!f) return null;
    const cruces = blocklist.filter(b =>
      (b.tipo === "card" && b.valor === f.cardHash) || (b.tipo === "doc" && b.valor === f.doc) ||
      (b.tipo === "mail" && b.valor === f.mail) || (b.tipo === "tel" && b.valor === f.tel) || (b.tipo === "ip" && b.valor === f.ip));
    const peersDe = (campo, val) => {
      if (!val) return [];
      const m = {};
      rowsFraude.forEach(r => { const k = r.tienda + "|" + r.pedido; if (r[campo] === val && k !== (f.tienda + "|" + f.pedido)) m[k] = { pedido: r.pedido, doc: r.doc, nombre: r.nombre, tienda: r.tienda }; });
      return Object.values(m);
    };
    return { cruces, porMail: peersDe("mail", f.mail), porTarjeta: peersDe("cardHash", f.cardHash), porIp: peersDe("ip", f.ip) };
  };
  // Lista negra AGRUPADA por pedido de origen (un fraude confirmado = varios atributos): una fila por fraude.
  const blocklistPorPedido = (() => {
    const g = {};
    blocklist.forEach(b => { const k = (b.tienda || "") + "|" + (b.pedido || ""); (g[k] || (g[k] = { pedido: b.pedido, tienda: b.tienda, motivo: b.motivo, items: [] })).items.push(b); });
    return Object.values(g).sort((a, b) => String(b.pedido).localeCompare(String(a.pedido)));
  })();
  // Lista blanca agrupada por cliente (nombre + documento, para no mezclar homónimos).
  const listaBlancaPorCliente = (() => {
    const g = {};
    listaBlanca.forEach(b => { const k = b.cliente || "—"; (g[k] || (g[k] = { cliente: b.cliente || "—", items: [] })).items.push(b); });
    return Object.values(g).sort((a, b) => String(a.cliente).localeCompare(String(b.cliente)));
  })();
  // Cola ACTIVA: en vivo si hay reporte cargado; si no, la cola compartida persistida (para verla sin recargar).
  const fraudeColaActiva = fraudeResult
    ? { filas: fraudeResult.filas, cuenta: fraudeResult.cuenta, vivo: true }
    : (fraudeColaGuardada ? { filas: fraudeColaGuardada.filas || [], cuenta: { bloquear: (fraudeResumen && fraudeResumen.bloquear) || 0, alto: (fraudeResumen && fraudeResumen.alto) || 0, medio: (fraudeResumen && fraudeResumen.medio) || 0, bajo: (fraudeResumen && fraudeResumen.bajo) || 0 }, vivo: false } : null);
  // Filas que se muestran en la cola: si hay un chip seleccionado, ese nivel; si no, los de riesgo (todo menos "bajo").
  // Buscador: si hay texto, busca sobre TODAS las filas (incluidos los "bajo", que no aparecen en la cola)
  // por nº de pedido, nombre, documento, mail o teléfono. Si no, muestra la cola normal (chip o riesgo).
  const qFraude = FraudeReglas ? FraudeReglas.normAttr(buscarFraude) : String(buscarFraude || "").toLowerCase().replace(/\s+/g, "");
  const matchFraude = f => {
    if (!qFraude) return true;
    return [f.pedido, f.nombre, f.doc, f.mail, f.tel].some(v => FraudeReglas.normAttr(v).includes(qFraude));
  };
  // Orden de la cola: por FECHA de compra, del más reciente al más viejo (los sin fecha, al final). El formato
  // "YYYY-MM-DD HH:MM:SS" ordena bien como texto. Los fraudes confirmados igual saltan en el pop-up de alerta.
  const porFechaDesc = (a, b) => { const fa = a.fecha || "", fb = b.fecha || ""; if (!fa && !fb) return 0; if (!fa) return 1; if (!fb) return -1; return fb.localeCompare(fa); };
  // Color del estado del pedido: ámbar = todavía en casa (se puede frenar) · gris = ya salió / entregado, o
  // compra abandonada (nunca se concretó) · verde = cancelado (ya frenado).
  const colorEstado = e => /cancel|anul/i.test(String(e || "")) ? C.green : FraudeReglas.esFrenable(e) ? C.amber : C.gray;
  const fraudeVisibles = !fraudeColaActiva ? []
    : (filtroFraude ? fraudeColaActiva.filas.filter(f => f.nivel === filtroFraude)
      : fraudeColaActiva.filas.filter(f => f.nivel !== "bajo")).slice().sort(porFechaDesc);
  // Resultados del HISTORIAL persistido (búsqueda server-side). Se arman como filas para poder abrir el detalle
  // y usar los mismos botones (marcar fraude / seguro / desbloquear). Se excluyen los que ya aparecen en la
  // cola en vivo para no duplicar. Marcamos si ya están en lista negra / blanca.
  const enBlocklistRow = r0 => blocklist.some(b =>
    (b.tipo === "card" && b.valor === r0.cardHash) || (b.tipo === "doc" && b.valor === r0.doc) ||
    (b.tipo === "mail" && b.valor === r0.mail) || (b.tipo === "tel" && b.valor === r0.tel) || (b.tipo === "ip" && b.valor === r0.ip));
  const enBlancaRow = r0 => listaBlanca.some(b =>
    (b.tipo === "doc" && b.valor === r0.doc) || (b.tipo === "mail" && b.valor === r0.mail) || (b.tipo === "card" && b.valor === r0.cardHash));
  const vivoKeys = new Set((fraudeColaActiva ? fraudeColaActiva.filas : []).map(f => f.tienda + "|" + f.pedido));
  const historialFilas = historialHits
    .filter(r => !vivoKeys.has(r.tienda + "|" + String(r.pedido)))
    .map(r => {
      const f = { pedido: String(r.pedido), tienda: r.tienda, nombre: r.nombre || "", doc: r.doc || "", mail: r.mail || "", tel: r.tel || "", ip: r.ip || "", bin: r.bin || "", last4: r.last4 || "", cardHash: r.card_hash || "", importe: Number(r.importe) || 0, lineas: 1, importes: [Number(r.importe) || 0], fecha: r.fecha || "", localidad: r.localidad || "", departamento: r.departamento || "", estado: r.estado || "" };
      const enBl = enBlocklistRow(f), enBlanca = enBlancaRow(f);
      f.blanca = enBlanca; f.bloqueado = enBl; f.histOnly = true;
      f.nivel = enBl ? "bloquear" : "bajo"; f.score = enBl ? 100 : 0;
      f.motivos = enBl ? ["Reusa datos de un fraude YA confirmado (lista negra)"] : enBlanca ? ["Cliente en lista blanca (conocido)"] : ["Pedido del historial (sin señales automáticas)"];
      return f;
    });
  // Resultados del buscador = coincidencias en la cola en vivo (incluye nivel bajo) + las del historial persistido.
  const liveMatches = (qFraude && fraudeColaActiva) ? fraudeColaActiva.filas.filter(matchFraude) : [];
  // Ordenados por fecha de compra, del más reciente al más viejo (los sin fecha, al final). El formato de
  // fecha es "YYYY-MM-DD HH:MM:SS", así que ordena bien como texto.
  const buscarResultados = qFraude
    ? liveMatches.concat(historialFilas).sort((a, b) => {
        const fa = a.fecha || "", fb = b.fecha || "";
        if (!fa && !fb) return 0; if (!fa) return 1; if (!fb) return -1;   // sin fecha → al final
        return fb.localeCompare(fa);                                        // más reciente primero
      })
    : [];
  // Mail a Monica con las alertas (lista negra + alto) que todavía se pueden frenar. La Edge Function
  // alerta-fraude define el destinatario y no repite pedidos ya avisados. No se mandan datos del comprador.
  const avisarPorMail = async filas => {
    setAvisoMail(null);
    if (!filas.length) return;
    const nombreDato = { card: "tarjeta", doc: "documento", mail: "mail", tel: "teléfono", ip: "IP" };
    const pedidos = filas.map(f => {
      const datos = Array.from(new Set(detalleDe(f).cruces.map(b => nombreDato[b.tipo] || b.tipo)));
      const motivos = datos.length ? ["Coincide " + datos.join(", ") + " con un fraude confirmado"].concat(f.motivos.filter(m => !/lista negra/i.test(m))) : f.motivos;
      return { tienda: f.tienda, pedido: f.pedido, nivel: f.nivel, estado: f.estado, fecha: (f.fecha || "").slice(0, 16), importe: f.importe, motivo: motivos.join(" · ") };
    });
    try {
      const { data, error } = await supa.functions.invoke("alerta-fraude", { body: { pedidos } });
      if (error) throw error;
      if (data && data.sinConfigurar) setAvisoMail({ ok: false, texto: "Hay " + filas.length + " pedido(s) para frenar, pero el envío de mails todavía no está configurado: avisale a Monica." });
      else if (data && data.enviados) setAvisoMail({ ok: true, texto: "Se le avisó a Monica por mail: " + data.enviados + " pedido(s) nuevo(s) para frenar." });
      else setAvisoMail({ ok: true, texto: "Sin mail nuevo: los " + filas.length + " pedido(s) para frenar ya se le habían avisado a Monica." });
    } catch (err) {
      setAvisoMail({ ok: false, texto: "No salió el mail a Monica (" + filas.length + " pedido(s) para frenar): avisale vos. Detalle: " + (err.message || err) });
    }
  };
  // Persistir el resumen (números) y la COLA de revisión del último análisis, para compartirlos sin recargar.
  useEffect(() => {
    if (!rowsFraude.length || !fraudeResult) return;
    const resumen = { tienda: Object.keys(archivosFraude).join(", ") || "—", fecha: new Date().toISOString(), total: fraudeResult.total, bloquear: fraudeResult.cuenta.bloquear, alto: fraudeResult.cuenta.alto, medio: fraudeResult.cuenta.medio, bajo: fraudeResult.cuenta.bajo };
    const cola = { fecha: resumen.fecha, tiendas: resumen.tienda, filas: fraudeResult.filas.filter(f => f.nivel !== "bajo").slice(0, 2000) };
    setFraudeResumen(resumen); setFraudeColaGuardada(cola);
    guardarSnapshot({ fraude_resumen: resumen, fraude_cola: cola });
    // ALERTA: si el análisis detectó fraudes CONFIRMADos (lista negra), avisar con un pop-up — requieren acción
    // inmediata (cancelar el pedido antes de despachar para evitar la pérdida).
    const confirmados = fraudeResult.filas.filter(f => f.nivel === "bloquear");
    if (confirmados.length) setAlertaFraude({ filas: confirmados });
    avisarPorMail(fraudeResult.filas.filter(f => (f.nivel === "bloquear" || f.nivel === "alto") && FraudeReglas.esFrenable(f.estado)));
  }, [rowsFraude]);
  // Métricas a mostrar siempre: en vivo si hay reporte cargado, si no las del último análisis persistido.
  const fraudeStats = fraudeResult
    ? { total: fraudeResult.total, bloquear: fraudeResult.cuenta.bloquear, alto: fraudeResult.cuenta.alto, medio: fraudeResult.cuenta.medio, fuente: "en vivo · " + (Object.keys(archivosFraude).join(", ") || "—") }
    : (fraudeResumen ? { total: fraudeResumen.total || 0, bloquear: fraudeResumen.bloquear || 0, alto: fraudeResumen.alto || 0, medio: fraudeResumen.medio || 0, fuente: "último: " + (fraudeResumen.tienda || "—") + " · " + (() => { try { return new Date(fraudeResumen.fecha).toLocaleDateString("es-UY"); } catch (e) { return ""; } })() } : null);
  const tiendasFraudeCargadas = Object.keys(archivosFraude);
  const exportFraude = () => {
    const rev = fraudeVisibles;
    if (!rev.length) { alert("No hay pedidos para exportar en esta vista."); return; }
    try {
      const ws = XLSX.utils.json_to_sheet(rev.map(f => ({
        Pedido: f.pedido, Tienda: f.tienda, Fecha: f.fecha || "", Cliente: f.nombre, Zona: [f.localidad, f.departamento].filter(Boolean).join(", "), Estado: f.estado || "", Importe: f.importe, Nivel: f.nivel, Score: f.score,
        Documento: f.doc, Mail: f.mail, "Teléfono": f.tel, IP: f.ip, Tarjeta: (f.bin ? f.bin + "…" + f.last4 : ""), Motivos: f.motivos.join(" · ")
      })));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Revisar fraude");
      XLSX.writeFile(wb, "fraude-revisar-" + new Date().toISOString().slice(0, 10) + ".xlsx");
    } catch (e) { alert("Error al exportar: " + e.message); }
  };
  const SUBS_AN = [
    { id: "resumen", l: "Metas por tienda" },
    { id: "facturacion", l: "Facturación" },
    { id: "stock", l: "Stock facturación" },
    { id: "fraude", l: "Fraude" },
    { id: "anual", l: "Progreso anual" },
    { id: "cargar", l: "Cargar archivos" }
  ];
  const subAnEff = subAn || (hayDatos ? "resumen" : "cargar");
  const sidebar = h(SubMenuNav, { items: SUBS_AN.map(s => ({ id: s.id, label: s.l })), active: subAnEff, onSelect: setSubAn });
  return h("div", { className: "space-y-4" },
    h(Title, {
      eyebrow: "Análisis",
      title: "Facturación y metas",
      right: (subAnEff !== "stock" && subAnEff !== "fraude") ? h("div", { className: "flex items-center gap-2" },
        h("span", { className: "text-[11px] font-bold uppercase tracking-wide", style: { color: C.gray } }, "Período"),
        h("input", {
          type: "month",
          value: mes,
          onChange: e => setMes(e.target.value),
          className: "text-sm rounded-xl border px-3 py-1.5 outline-none",
          style: { borderColor: C.line }
        })) : null
    }),
    snapOK === false && h("div", {
      className: "rounded-xl px-4 py-3 text-xs font-medium",
      style: { background: C.amberS, color: C.amber }
    }, "⚠ La persistencia del análisis no está activa: falta crear la tabla en Supabase, así que lo que cargás (resumen del BAS y cruce) NO se guarda ni lo ven los demás al entrar. Ejecutá el SQL de sql/analisis_snapshot.sql en Supabase → SQL Editor."),
    // ── KPIs grandes arriba (sólo en vistas de facturación/metas; Stock y Fraude tienen su propio resumen) ──
    subAnEff !== "stock" && subAnEff !== "fraude" && h("div", { className: "grid sm:grid-cols-3 gap-3" },
      kpi("Facturación neta · " + fmtM(mes), fmtUSD(realMes),
        pctMes != null ? pctMes + "% de " + fmtUSD(metaMes) : "Meta sin definir",
        colMes,
        h("div", { className: "mt-2" }, h(Bar, { pct: pctMes, color: colMes, h: 8 }))),
      kpi("Pedidos del mes", pedidosMes != null ? pedidosMes.toLocaleString("es-UY") : "—",
        resumenBAS ? (facturasMes + " facturas únicas") : "Cargá el BAS para ver pedidos",
        C.ink),
      kpi("Pendientes sin factura", pendUrg != null ? pendUrg.toLocaleString("es-UY") : "—",
        null,
        pendUrg > 0 ? C.red : (pendientes ? C.green : C.ink),
        pendientes
          ? h("div", { className: "mt-1 space-y-0.5" },
              h("div", { className: "text-xs font-semibold", style: { color: pendUrg > 0 ? C.red : C.green } }, pendUrg > 0 ? "a facturar ya · entregados o C&C sin factura" : "Nada urgente ✓"),
              (pendTot - pendUrg) > 0 && h("div", { className: "text-[11px]", style: { color: C.gray } }, "+" + (pendTot - pendUrg).toLocaleString("es-UY") + " en proceso · aún no se facturan"))
          : h("div", { className: "text-xs mt-1", style: { color: C.gray } }, "Cargá Fenicio para cruzar"))),
    // ── Menú lateral + contenido por subsección ──
    h("div", { className: "flex flex-col lg:flex-row gap-6 lg:gap-8 items-start" }, sidebar, h("div", { className: "flex-1 min-w-0 space-y-4" },
    // ── Metas por tienda ──
    subAnEff === "resumen" && h("div", { className: "space-y-3" }, h("div", { className: "grid sm:grid-cols-2 xl:grid-cols-4 gap-3" },
      metasDeMes.map(m => {
        const pct = m.meta > 0 ? Math.round((m.real || 0) / m.meta * 100) : null;
        const col = colMeta(pct);
        return h("div", { key: m.tienda, className: "rounded-2xl border p-4", style: { borderColor: C.line } },
          h("div", { className: "flex items-start justify-between mb-3" },
            h("div", null,
              h("div", { className: "text-xs font-black uppercase tracking-wide", style: { color: C.gray } }, m.tienda),
              h("div", { className: "text-2xl font-black fraunces tabular-nums", style: { color: col } }, pct != null ? pct + "%" : "—")),
            esAdmin && h("button", {
              onClick: () => setFormMeta({ mes: m.mes, tienda: m.tienda, meta: m.meta || "", real: m.real || "", notas: m.notas || "" }),
              className: "p-1.5 rounded-lg hover:bg-slate-100",
              style: { color: C.gray }
            }, Ic.edit)),
          h(Bar, { pct: pct, color: col }),
          h("div", { className: "flex justify-between text-xs mt-1.5", style: { color: C.gray } },
            h("span", null, "Real: ", h("b", { style: { color: C.ink } }, fmtUSD(m.real))),
            h("span", null, "Meta: ", fmtUSD(m.meta))),
          m.tienda === "MercadoLibre" && h("div", { className: "text-[10px] mt-1", style: { color: C.gray } }, "Actualización manual (no está en BAS)"));
      }))),
    // ── Progreso anual ──
    subAnEff === "anual" && (metas.length > 0 || resumenBAS) && h("div", { className: "space-y-3" }, h(ProgresoAnual, {
      metas: metas,
      porMesNeto: resumenBAS ? resumenBAS.porMesNeto : null,
      fmtUSD: fmtUSD,
      colMeta: colMeta,
      fmtM: fmtM
    })),
    // ── Cargar archivos y analizar ──
    subAnEff === "cargar" && h("div", { className: "space-y-3" }, h("p", { className: "text-xs mb-3", style: { color: C.gray } },
        "Subí el archivo de facturación del ERP (BAS): la app calcula el total facturado de TimeOut, Tienda Nacional y Classico y actualiza las barras. MercadoLibre se actualiza manualmente."),
      h("div", { className: "space-y-3" },
        h("div", { className: "rounded-2xl border p-4 space-y-2", style: { borderColor: C.line } },
          h("div", { className: "font-bold text-sm" }, "BAS — ERP de facturación ",
            h("span", { className: "text-xs font-normal", style: { color: C.gray } }, "(actualiza los reales de las 3 tiendas)")),
          h("label", {
            className: "flex items-center gap-2 p-3 rounded-xl border-2 border-dashed cursor-pointer",
            style: { borderColor: archivoBAS ? "#86EFAC" : C.line, background: archivoBAS ? C.greenS : "transparent" }
          }, h("span", { style: { color: archivoBAS ? C.green : C.blue, display: "inline-flex" } }, archivoBAS ? Ic.ok : Ic.upload),
            h("span", { className: "text-sm font-semibold", style: { color: archivoBAS ? C.green : C.gray } }, cargandoBAS ? "Leyendo..." : archivoBAS || "Subí el archivo (.xlsx)"),
            h("input", { type: "file", accept: ".xlsx,.xls", className: "hidden", onChange: leerBAS }))),
        h("div", null,
          h("div", { className: "text-sm font-bold mb-2", style: { color: C.ink } }, "Fenicio — Reportes de ventas ",
            h("span", { className: "text-xs font-normal", style: { color: C.gray } }, "(opcional · uno por tienda, se concatenan)")),
          h("div", { className: "grid sm:grid-cols-3 gap-3" },
            TIENDAS_FEN_AN.map(t => h("div", { key: t.k, className: "rounded-2xl border p-3 space-y-2", style: { borderColor: C.line } },
              h("div", { className: "text-xs font-bold" }, t.l),
              h("label", {
                className: "flex items-center gap-2 p-2.5 rounded-xl border-2 border-dashed cursor-pointer",
                style: { borderColor: archivosFenAn[t.k] ? "#86EFAC" : C.line, background: archivosFenAn[t.k] ? C.greenS : "transparent" }
              }, h("span", { style: { color: archivosFenAn[t.k] ? C.green : C.blue, display: "inline-flex" } }, archivosFenAn[t.k] ? Ic.ok : Ic.upload),
                h("span", { className: "text-xs font-semibold truncate", style: { color: archivosFenAn[t.k] ? C.green : C.gray } }, cargandoFenAn[t.k] ? "Leyendo..." : archivosFenAn[t.k] || "Subí el .xls"),
                h("input", { type: "file", accept: ".xlsx,.xls,.csv", className: "hidden", onChange: leerFenicio(t.k) })),
              rowsFenAn[t.k] && rowsFenAn[t.k].length > 0 && h("div", { className: "text-[10px] font-semibold", style: { color: C.gray } }, rowsFenAn[t.k].length, " pedidos")))),
          rowsFen.length > 0 && h("div", { className: "text-xs font-semibold mt-2", style: { color: C.green } }, "Total: ", rowsFen.length, " pedidos cargados")),
        h("div", { className: "rounded-2xl border p-4 space-y-3", style: { borderColor: C.line } },
          h("div", { className: "font-bold text-sm" }, "Encuentra — Monitor WMS ",
            h("span", { className: "text-xs font-normal", style: { color: C.gray } }, "(opcional, agrega el estado del depósito a cada pendiente)")),
          h("label", {
            className: "flex items-center gap-2 p-3 rounded-xl border-2 border-dashed cursor-pointer",
            style: { borderColor: archivoWMS ? "#86EFAC" : C.line, background: archivoWMS ? C.greenS : "transparent" }
          }, h("span", { style: { color: archivoWMS ? C.green : C.blue, display: "inline-flex" } }, archivoWMS ? Ic.ok : Ic.upload),
            h("span", { className: "text-sm font-semibold", style: { color: archivoWMS ? C.green : C.gray } }, cargandoWMS ? "Leyendo..." : archivoWMS || "Subí el Monitor Ecommerce (.xlsx)"),
            h("input", { type: "file", accept: ".xlsx,.xls", className: "hidden", onChange: leerWMS })),
          h("div", { className: "text-xs", style: { color: C.gray } }, "Columnas usadas: ",
            h("span", { className: "px-1.5 py-px rounded-md", style: { background: "#F1F4F8" } }, "Venta"), " ",
            h("span", { className: "px-1.5 py-px rounded-md", style: { background: "#F1F4F8" } }, "Estado Encuentra"),
            " — permite ver en qué estado está cada pendiente en el depósito."))),
      h("div", { className: "flex gap-2 mt-4 flex-wrap" },
        h("button", {
          onClick: procesarTodo,
          disabled: !rowsBAS.length || procesando,
          className: "text-sm font-bold text-white px-6 py-2.5 rounded-xl disabled:opacity-40",
          style: { background: C.blue }
        }, procesando ? "Analizando..." : "Analizar")), avisoMailEl, avisoFraudeEl),
    // ── Facturado por período (BAS) — dentro de Progreso anual ──
    subAnEff === "anual" && resumenBAS && h("div", { className: "space-y-3" }, h(Facturado, { resumenBAS, fmtUSD, fmtM })),
    // Avisos de datos sólo cuando algo no cuadra (no en el flujo normal)
    resumenBAS && resumenBAS.sucSinMapa && resumenBAS.sucSinMapa.length > 0 && h("div", {
      className: "rounded-xl px-4 py-2 text-xs font-semibold",
      style: { background: C.amberS, color: C.amber }
    }, "⚠ Sucursales no reconocidas (no se suman a ninguna tienda): ", resumenBAS.sucSinMapa.join(" · "), "."),
    resumenBAS && !resumenBAS.tieneBA && !resumenBAS.colIva && h("div", {
      className: "rounded-xl px-4 py-2 text-xs font-semibold",
      style: { background: C.redS, color: C.red }
    }, "⚠ No encontré la columna TotGravado (BA) ni la de IVA en el BAS: la facturación quedó CON IVA. Columnas: ", (resumenBAS.basCols || []).join(", "), "."),
    // ── Facturación: pedidos (paginado) ──
    subAnEff === "facturacion" && (pendientes
      ? h(ResultadoCruce, { pendientes: pendientes })
      : h("div", { className: "bg-white rounded-2xl border p-6 text-sm text-center", style: { borderColor: C.line, color: C.gray } }, "Cargá el BAS y el reporte de Fenicio en “Cargar archivos” para ver los pedidos a facturar.")),
    subAnEff === "stock" && h("div", { className: "space-y-3" },
      h("div", { className: "bg-white rounded-2xl border p-4", style: { borderColor: C.line } },
        h("div", { className: "flex items-center justify-between flex-wrap gap-2" },
          h("div", null,
            h("div", { className: "text-sm font-black fraunces", style: { color: C.ink } }, "Stock de depósitos de facturación"),
            h("div", { className: "text-[11px] mt-0.5", style: { color: C.gray } }, "Cargá el stock de los depósitos 8101 (Nacional) · 8001 (TimeOut) · 8201 (Classico). Se guarda y se cruza con los pedidos pendientes de facturar del último análisis.")),
          h("label", { className: "text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap", style: { background: C.blue, color: "#fff" } },
            cargandoStock ? "Leyendo…" : "Subir stock (.xlsx)",
            h("input", { type: "file", accept: ".xlsx,.xls,.csv", className: "hidden", onChange: leerStock }))),
        stockDepos && h("div", { className: "text-[11px] mt-2", style: { color: C.gray } },
          "Último stock cargado: ", h("b", { style: { color: C.ink } }, stockDepos.archivo || "archivo"), " · ", (stockDepos.filas || []).length, " líneas · ", (() => { try { return new Date(stockDepos.actualizado).toLocaleString("es-UY"); } catch (e) { return ""; } })())),
      !stockDepos ? h("div", { className: "bg-white rounded-2xl border p-6 text-sm text-center", style: { borderColor: C.line, color: C.gray } }, "Subí el archivo de stock para empezar el control.")
      : !pendientes ? h("div", { className: "bg-white rounded-2xl border p-6 text-sm text-center", style: { borderColor: C.line, color: C.gray } }, "Falta el análisis de facturación: cargá el BAS + Fenicio + Monitor de Encuentra en “Cargar archivos” y cruzá, así tengo los pedidos pendientes y sus artículos.")
      : !stockCross ? h("div", { className: "bg-white rounded-2xl border p-6 text-sm text-center", style: { borderColor: C.line, color: C.gray } }, "No pude cruzar el stock con la facturación.")
      : h("div", { className: "space-y-3" },
          stockCross.sinArts > 0 && h("div", { className: "rounded-xl px-4 py-2 text-[11px]", style: { background: C.amberS, color: C.amber } }, stockCross.sinArts + " pedido(s) pendiente(s) sin artículos en el Monitor cargado (no se pueden verificar). Cargá el Monitor de Encuentra del período y volvé a cruzar la facturación."),
          h("div", { className: "bg-white rounded-2xl border overflow-hidden", style: { borderColor: C.line } },
            h("div", { className: "px-4 py-3 border-b flex items-center justify-between gap-2 flex-wrap", style: { borderColor: C.line } },
              h("span", { className: "text-sm font-bold", style: { color: C.ink } }, "Ajustes por depósito — faltantes y sobrantes vs. lo pendiente de facturar"),
              stockCross.detalle.length > 0 && h("button", { onClick: exportStock, className: "text-xs font-bold px-2.5 py-1 rounded-lg", style: { background: C.soft, color: C.blue } }, "↓ Exportar detalle por SKU (" + stockCross.detalle.length + ")")),
            h("div", { className: "overflow-auto" }, h("table", { className: "w-full", style: { fontSize: 12 } },
              h("thead", null, h("tr", { style: { background: "#F6F7F9" } }, ["Tienda", "Depósito", "U. pendientes", "Stock", "Faltantes", "Sobrantes"].map((hh, i) => h("th", { key: i, className: "px-3 py-2 font-bold uppercase", style: { color: C.gray, fontSize: 10, textAlign: i < 2 ? "left" : "right", whiteSpace: "nowrap" } }, hh)))),
              h("tbody", null, stockCross.porDep.map((t, i) => h("tr", { key: i, style: { borderTop: "1px solid " + C.line } },
                h("td", { className: "px-3 py-1.5 font-semibold" }, t.tienda),
                h("td", { className: "px-3 py-1.5", style: { color: C.gray } }, t.dep),
                h("td", { className: "px-3 py-1.5 tabular-nums", style: { textAlign: "right" } }, t.uPend),
                h("td", { className: "px-3 py-1.5 tabular-nums", style: { textAlign: "right" } }, t.uStock),
                h("td", { className: "px-3 py-1.5 tabular-nums font-black", style: { textAlign: "right", color: t.uFaltante > 0 ? C.red : C.green }, title: t.skuFaltante + " SKU con faltante" }, t.uFaltante),
                h("td", { className: "px-3 py-1.5 tabular-nums font-black", style: { textAlign: "right", color: t.uSobrante > 0 ? C.amber : C.green }, title: t.skuSobrante + " SKU con sobrante" }, t.uSobrante))))))),
          h("div", { className: "text-[11px]", style: { color: C.gray } }, "Se reconcilia por depósito y SKU: las unidades PENDIENTES de facturar (de cualquier estado pendiente) contra el StkActual del depósito de facturación de esa tienda. ", h("b", { style: { color: C.red } }, "Faltante"), " = unidades pendientes que no están en el depósito (el egreso no se hizo). ", h("b", { style: { color: C.amber } }, "Sobrante"), " = unidades en el depósito que no corresponden a ningún pedido pendiente (ya se facturaron/cancelaron o están en otro estado → hay que sacarlas). Los artículos PCN (personalizaciones) se excluyen. El detalle SKU por SKU está en “Exportar”."))),
    // ── Fraude: red de detección entre tiendas ──
    subAnEff === "fraude" && h("div", { className: "space-y-3" },
      h("div", { className: "bg-white rounded-2xl border p-4 space-y-3", style: { borderColor: C.line } },
        h("div", { className: "flex items-center justify-between flex-wrap gap-2" },
          h("div", null,
            h("div", { className: "text-sm font-black fraunces", style: { color: C.ink } }, "Detección de fraude — red entre tiendas"),
            h("div", { className: "text-[11px] mt-0.5", style: { color: C.gray } }, "Se analiza solo con los reportes de Fenicio que cargás en “Cargar archivos” al tocar Analizar. Acá abajo podés sumar otros reportes de ventas (p. ej. períodos viejos); la tienda se detecta por el nombre del archivo. El número de tarjeta no se guarda completo; documento, mail, teléfono e IP sí quedan guardados en el historial compartido, para poder buscarlos. Cada pedido se cruza con la lista negra compartida y con la red histórica (tarjeta/mail/IP usados por varios documentos a lo largo de todos los períodos cargados).")),
          h("div", { className: "text-right" },
            h("div", { className: "text-2xl font-black tabular-nums", style: { color: C.ink } }, blocklist.length),
            h("div", { className: "text-[10px] font-bold uppercase", style: { color: C.gray } }, "en lista negra"))),
        avisoMailEl,
        avisoFraudeEl,
        blSnapOK === false && h("div", { className: "rounded-xl px-3 py-2 text-[11px]", style: { background: C.amberS, color: C.amber } }, "⚠ Falta crear la tabla fraude_blocklist en Supabase (sql/fraude_blocklist.sql). Sin eso la lista negra no se guarda ni se comparte entre tiendas."),
        h("div", { className: "flex flex-wrap items-end gap-3" },
          h("label", { className: "flex items-center gap-2 p-2.5 rounded-xl border-2 border-dashed cursor-pointer", style: { borderColor: tiendasFraudeCargadas.length ? "#86EFAC" : C.line, background: tiendasFraudeCargadas.length ? C.greenS : "transparent" } },
            h("span", { style: { color: tiendasFraudeCargadas.length ? C.green : C.blue, display: "inline-flex" } }, tiendasFraudeCargadas.length ? Ic.ok : Ic.upload),
            h("span", { className: "text-sm font-semibold", style: { color: tiendasFraudeCargadas.length ? C.green : C.gray } }, cargandoFraude ? "Leyendo…" : (tiendasFraudeCargadas.length ? tiendasFraudeCargadas.length + " tienda(s) cargada(s) — agregá más" : "Agregar reporte(s) de ventas")),
            h("input", { type: "file", accept: ".xlsx,.xls,.csv", multiple: true, className: "hidden", onChange: leerFraude })),
          h("label", { className: "flex items-center gap-2 p-2.5 rounded-xl border-2 border-dashed cursor-pointer", style: { borderColor: motivosFraude ? "#86EFAC" : C.line, background: motivosFraude ? C.greenS : "transparent" } },
            h("span", { style: { color: motivosFraude ? C.green : C.blue, display: "inline-flex" } }, motivosFraude ? Ic.ok : Ic.upload),
            h("span", { className: "text-xs font-semibold", style: { color: motivosFraude ? C.green : C.gray } }, motivosFraude ? (motivosFraude.archivos.length + " archivo(s) de motivos") : "Motivos de cancelación (opcional)"),
            h("input", { type: "file", accept: ".xlsx,.xls,.csv", multiple: true, className: "hidden", onChange: leerMotivos })),
          motivosFraude && rowsFraude.length > 0 && h("button", { onClick: sembrarDesdeMotivos, disabled: marcando, className: "text-xs font-bold px-3 py-2 rounded-xl text-white disabled:opacity-40", style: { background: C.ink } }, marcando ? "Sembrando…" : "Sembrar lista negra con los fraudes")),
        tiendasFraudeCargadas.length > 0 && h("div", { className: "text-[11px] flex flex-wrap gap-x-3 gap-y-1", style: { color: C.gray } }, tiendasFraudeCargadas.map(t => h("span", { key: t }, h("b", { style: { color: C.ink } }, t), ": ", archivosFraude[t])))),
      // Métricas fijas (se ven siempre, aunque no haya reporte cargado)
      h("div", { className: "grid grid-cols-2 sm:grid-cols-4 gap-2" },
        kpi("Fraudes en lista negra", String(blocklistPorPedido.length), blocklist.length + " datos · histórico compartido", C.red),
        kpi("Pedidos analizados", (fraudeStats ? fraudeStats.total : 0).toLocaleString("es-UY"), fraudeStats ? fraudeStats.fuente : "sin análisis aún", C.ink),
        kpi("Alertas (lista negra)", String(fraudeStats ? fraudeStats.bloquear : 0), "reusan datos de fraude", (fraudeStats && fraudeStats.bloquear > 0) ? C.red : C.green),
        kpi("Para revisar", String(fraudeStats ? (fraudeStats.alto + fraudeStats.medio) : 0), "alto + medio", C.amber)),
      // Buscador en el HISTORIAL completo (persistido): encontrar cualquier pedido y marcarlo, sin recargar.
      h("div", { className: "bg-white rounded-2xl border p-4 space-y-3", style: { borderColor: C.line } },
        h("div", { className: "flex items-center justify-between gap-3 flex-wrap" },
          h("div", { style: { flex: "1 1 240px" } },
            h("div", { className: "text-sm font-bold", style: { color: C.ink } }, "Buscar pedido en el historial"),
            h("div", { className: "text-[11px] mt-0.5", style: { color: C.gray } }, histOK === false
              ? "⚠ Falta crear la tabla fraude_historial en Supabase (sql/fraude_historial.sql). Sin eso el historial no se guarda ni se puede buscar."
              : (histCount != null ? histCount.toLocaleString("es-UY") + " pedidos en el historial. " : "") + "Cargá los reportes de ventas una vez (desde 2020); después buscás cualquier pedido y lo marcás, aunque no esté cargado en esta sesión.")),
          h("input", { type: "search", value: buscarFraude, onChange: e => setBuscarFraude(e.target.value), placeholder: "Nº de pedido, cliente, documento, mail o teléfono…", className: "text-sm px-3 py-2 rounded-xl border", style: { borderColor: C.line, width: 340, maxWidth: "72vw" } })),
        qFraude && (buscandoHist && !buscarResultados.length
          ? h("div", { className: "text-[11px]", style: { color: C.gray } }, "Buscando…")
          : buscarResultados.length === 0
            ? h("div", { className: "text-sm", style: { color: C.gray } }, "No encontré pedidos que coincidan con “" + buscarFraude.trim() + "”. Probá con el nº exacto, el documento, el mail o el teléfono." + (histCount === 0 ? " (El historial está vacío: cargá primero los reportes de ventas.)" : ""))
            : h("div", { className: "overflow-auto", style: { maxHeight: 440 } }, h("table", { className: "w-full", style: { fontSize: 12 } },
                h("thead", null, h("tr", null, ["Estado", "Pedido", "Fecha", "Tienda", "Cliente", "Importe", ""].map((hh, i) => h("th", { key: i, className: "px-3 py-2 font-bold uppercase", style: { color: C.gray, fontSize: 10, textAlign: hh === "Importe" ? "right" : "left", whiteSpace: "nowrap", position: "sticky", top: 0, background: "#F6F7F9" } }, hh)))),
                h("tbody", null, buscarResultados.slice(0, 200).map((f, i) =>
                  h("tr", { key: f.tienda + "|" + f.pedido + "_" + i, onClick: () => setDetalleFraude(f), className: "cursor-pointer", style: { borderTop: "1px solid " + C.line } },
                    h("td", { className: "px-3 py-1.5" }, f.bloqueado
                      ? h("span", { className: "text-[10px] font-black uppercase px-2 py-0.5 rounded-full", style: { background: C.redS, color: C.red } }, "lista negra")
                      : f.blanca
                        ? h("span", { className: "text-[10px] font-black uppercase px-2 py-0.5 rounded-full", style: { background: C.greenS, color: C.green } }, "seguro")
                        : f.histOnly
                          ? h("span", { className: "text-[10px] font-bold uppercase px-2 py-0.5 rounded-full", style: { background: C.soft, color: C.gray } }, "historial")
                          : h("span", { className: "text-[10px] font-black uppercase px-2 py-0.5 rounded-full", style: { background: f.nivel === "medio" ? C.amberS : f.nivel === "bajo" ? C.greenS : C.redS, color: f.nivel === "medio" ? C.amber : f.nivel === "bajo" ? C.green : C.red } }, f.nivel)),
                    h("td", { className: "px-3 py-1.5 font-semibold" }, f.pedido),
                    h("td", { className: "px-3 py-1.5 whitespace-nowrap", style: { color: C.gray } }, (f.fecha || "").slice(0, 10) || "—"),
                    h("td", { className: "px-3 py-1.5", style: { color: C.gray } }, f.tienda),
                    h("td", { className: "px-3 py-1.5", style: { maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, f.nombre || "—"),
                    h("td", { className: "px-3 py-1.5 tabular-nums", style: { textAlign: "right" } }, f.importe ? "$" + f.importe.toLocaleString("es-UY") : "—"),
                    h("td", { className: "px-3 py-1.5 whitespace-nowrap" },
                      (f.bloqueado
                        ? h("button", { onClick: e => { e.stopPropagation(); desbloquearPedido(f); }, disabled: marcando, className: "text-[11px] font-bold px-2 py-1 rounded-lg disabled:opacity-40", style: { background: C.soft, color: C.gray } }, "Desbloquear")
                        : h("button", { onClick: e => { e.stopPropagation(); marcarFraude(f); }, disabled: marcando, className: "text-[11px] font-bold px-2 py-1 rounded-lg text-white disabled:opacity-40", style: { background: C.red } }, "Marcar fraude")),
                      !f.blanca && h("button", { onClick: e => { e.stopPropagation(); marcarBlanca(f); }, disabled: marcando, className: "text-[11px] font-bold px-2 py-1 rounded-lg disabled:opacity-40 ml-1", style: { background: C.greenS, color: C.green } }, "✓ Seguro"),
                      h("span", { className: "text-[10px] ml-2", style: { color: C.blue } }, "ver ›"))))))))),
      !fraudeColaActiva ? h("div", { className: "bg-white rounded-2xl border p-6 text-sm text-center", style: { borderColor: C.line, color: C.gray } }, "Subí un reporte de ventas para empezar. (Opcional: subí también el reporte de motivos de cancelación y tocá “Sembrar” para cargar de golpe los fraudes ya confirmados.)")
      : h("div", { className: "space-y-3" },
          !fraudeColaActiva.vivo && h("div", { className: "rounded-xl px-3 py-2 text-[11px]", style: { background: C.soft, color: C.gray } }, "Mostrando la última cola compartida" + (fraudeResumen ? " (" + (fraudeResumen.tienda || "") + " · " + (() => { try { return new Date(fraudeResumen.fecha).toLocaleString("es-UY"); } catch (e) { return ""; } })() + ")" : "") + ". Cargá un reporte para analizar en vivo."),
          h("div", { className: "grid grid-cols-2 sm:grid-cols-4 gap-2" },
            [["bloquear", "Lista negra", C.red, C.redS], ["alto", "Alto", C.red, C.redS], ["medio", "Medio", C.amber, C.amberS], ["bajo", "Bajo / OK", C.green, C.greenS]].map(x =>
              h("button", { key: x[0], onClick: () => setFiltroFraude(filtroFraude === x[0] ? null : x[0]),
                className: "rounded-xl border p-3 text-left cursor-pointer",
                style: { borderColor: filtroFraude === x[0] ? x[2] : C.line, borderWidth: filtroFraude === x[0] ? 2 : 1, background: filtroFraude === x[0] ? x[3] : "#fff" } },
                h("div", { className: "text-2xl font-black tabular-nums", style: { color: x[2] } }, fraudeColaActiva.cuenta[x[0]]),
                h("div", { className: "text-[10px] font-bold uppercase", style: { color: C.gray } }, x[1] + (filtroFraude === x[0] ? " ✓" : ""))))),
          h("div", { className: "text-[11px] leading-relaxed px-1", style: { color: C.gray } },
            h("b", { style: { color: C.red } }, "Lista negra"), " = reusa datos de un fraude que YA confirmaste → no despachar (tocá un pedido “Desbloquear” si fue un falso positivo). ",
            h("b", { style: { color: C.ink } }, "Alto / Medio"), " = sospecha por patrones, todavía SIN confirmar → validar antes de despachar. ",
            "“Marcar fraude” agrega los datos del pedido a la lista negra compartida (todas las tiendas); no cancela solo en Fenicio, es la señal para frenarlo. ",
            h("b", { style: { color: C.green } }, "Lista blanca"), " = cliente conocido: abrí un pedido y tocá “Lista blanca (conocido)” para que no se marque como sospechoso en próximas compras. Tocá un chip para filtrar."),
          h("div", { className: "bg-white rounded-2xl border overflow-hidden", style: { borderColor: C.line } },
            h("div", { className: "px-4 py-3 border-b flex items-center justify-between gap-2 flex-wrap", style: { borderColor: C.line } },
              h("span", { className: "text-sm font-bold", style: { color: C.ink } }, (filtroFraude ? "Filtrando: " + ({ bloquear: "Lista negra", alto: "Alto", medio: "Medio", bajo: "Bajo / OK" }[filtroFraude]) : "Cola priorizada — pedidos a revisar") + " (" + fraudeVisibles.length + ")"),
              h("div", { className: "flex items-center gap-2" },
                filtroFraude && h("button", { onClick: () => setFiltroFraude(null), className: "text-xs font-bold px-2.5 py-1 rounded-lg", style: { background: C.soft, color: C.gray } }, "Ver todos"),
                h("button", { onClick: exportFraude, className: "text-xs font-bold px-2.5 py-1 rounded-lg", style: { background: C.soft, color: C.blue } }, "↓ Exportar"))),
            fraudeVisibles.length === 0
              ? h("div", { className: "px-4 py-6 text-sm text-center", style: { color: C.gray } }, filtroFraude ? "No hay pedidos en este nivel." : "Ningún pedido con señales de riesgo en este reporte. 👍")
              : h("div", { className: "overflow-auto", style: { maxHeight: 520 } }, h("table", { className: "w-full", style: { fontSize: 12 } },
                h("thead", null, h("tr", null, ["Nivel", "Pedido", "Fecha", "Tienda", "Cliente", "Zona", "Estado", "Importe", "Señales", ""].map((hh, i) => h("th", { key: i, className: "px-3 py-2 font-bold uppercase", style: { color: C.gray, fontSize: 10, textAlign: hh === "Importe" ? "right" : "left", whiteSpace: "nowrap", position: "sticky", top: 0, background: "#F6F7F9" } }, hh)))),
                h("tbody", null, fraudeVisibles.slice(0, 300).map((f, i) =>
                  h("tr", { key: f.tienda + "|" + f.pedido + "_" + i, onClick: () => setDetalleFraude(f), className: "cursor-pointer", style: { borderTop: "1px solid " + C.line } },
                    h("td", { className: "px-3 py-1.5" }, h("span", { className: "text-[10px] font-black uppercase px-2 py-0.5 rounded-full", style: { background: f.nivel === "medio" ? C.amberS : f.nivel === "bajo" ? C.greenS : C.redS, color: f.nivel === "medio" ? C.amber : f.nivel === "bajo" ? C.green : C.red } }, f.nivel === "bloquear" ? "lista negra" : f.nivel)),
                    h("td", { className: "px-3 py-1.5 font-semibold" }, f.pedido, f.lineas > 1 && h("span", { className: "font-normal", style: { color: C.gray } }, " ·" + f.lineas)),
                    h("td", { className: "px-3 py-1.5 whitespace-nowrap", style: { color: C.gray } }, (f.fecha || "").slice(0, 10) || "—"),
                    h("td", { className: "px-3 py-1.5", style: { color: C.gray } }, f.tienda),
                    h("td", { className: "px-3 py-1.5", style: { maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, f.nombre || "—"),
                    h("td", { className: "px-3 py-1.5", style: { color: C.gray, maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, f.localidad || "—"),
                    h("td", { className: "px-3 py-1.5 whitespace-nowrap", style: { fontWeight: 600, color: colorEstado(f.estado) } }, f.estado || "—"),
                    h("td", { className: "px-3 py-1.5 tabular-nums", style: { textAlign: "right" } }, f.importe ? f.importe.toLocaleString("es-UY") : "—"),
                    h("td", { className: "px-3 py-1.5 text-[11px]", style: { color: C.gray, maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, f.motivos.join(" · ")),
                    h("td", { className: "px-3 py-1.5 whitespace-nowrap" }, (f.bloqueado
                      ? h("button", { onClick: e => { e.stopPropagation(); desbloquearPedido(f); }, disabled: marcando, className: "text-[11px] font-bold px-2 py-1 rounded-lg disabled:opacity-40", style: { background: C.soft, color: C.gray } }, "Desbloquear")
                      : h("button", { onClick: e => { e.stopPropagation(); marcarFraude(f); }, disabled: marcando, className: "text-[11px] font-bold px-2 py-1 rounded-lg disabled:opacity-40", style: { background: C.redS, color: C.red } }, "Marcar fraude")), !f.blanca && h("button", { onClick: e => { e.stopPropagation(); marcarBlanca(f); }, disabled: marcando, className: "text-[11px] font-bold px-2 py-1 rounded-lg disabled:opacity-40 ml-1", style: { background: C.greenS, color: C.green } }, "✓ Seguro"), h("span", { className: "text-[10px] ml-2", style: { color: C.blue } }, "ver ›"))))))))),
      blocklist.length > 0 && h("details", { className: "bg-white rounded-2xl border p-4", style: { borderColor: C.line } },
        h("summary", { className: "text-sm font-bold cursor-pointer", style: { color: C.ink } }, "Ver lista negra compartida (" + blocklistPorPedido.length + " fraude" + (blocklistPorPedido.length === 1 ? "" : "s") + " · " + blocklist.length + " datos)"),
        h("div", { className: "overflow-auto mt-3", style: { maxHeight: 360 } }, h("table", { className: "w-full", style: { fontSize: 12 } },
          h("thead", null, h("tr", { style: { background: "#F6F7F9" } }, ["Pedido", "Motivo", "Tienda", "Datos", ""].map((hh, i) => h("th", { key: i, className: "px-3 py-2 font-bold uppercase text-left", style: { color: C.gray, fontSize: 10, whiteSpace: "nowrap" } }, hh)))),
          h("tbody", null, blocklistPorPedido.slice(0, 500).map((gpo, i) => h("tr", { key: i, onClick: () => setDetalleBloque(gpo), className: "cursor-pointer", style: { borderTop: "1px solid " + C.line } },
            h("td", { className: "px-3 py-1.5 font-semibold" }, gpo.pedido || "—"),
            h("td", { className: "px-3 py-1.5", style: { maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: C.red } }, gpo.motivo || "Fraude confirmado"),
            h("td", { className: "px-3 py-1.5", style: { color: C.gray } }, gpo.tienda || "—"),
            h("td", { className: "px-3 py-1.5 tabular-nums", style: { color: C.gray } }, gpo.items.length),
            h("td", { className: "px-3 py-1.5", style: { color: C.blue } }, "ver ›"))))))),
      listaBlanca.length > 0 && h("details", { className: "bg-white rounded-2xl border p-4", style: { borderColor: C.line } },
        h("summary", { className: "text-sm font-bold cursor-pointer", style: { color: C.green } }, "Ver lista blanca — clientes conocidos (" + listaBlancaPorCliente.length + ")"),
        h("div", { className: "overflow-auto mt-3", style: { maxHeight: 300 } }, h("table", { className: "w-full", style: { fontSize: 12 } },
          h("thead", null, h("tr", { style: { background: "#F6F7F9" } }, ["Cliente", "Datos", ""].map((hh, i) => h("th", { key: i, className: "px-3 py-2 font-bold uppercase text-left", style: { color: C.gray, fontSize: 10, whiteSpace: "nowrap" } }, hh)))),
          h("tbody", null, listaBlancaPorCliente.slice(0, 500).map((gpo, i) => h("tr", { key: i, style: { borderTop: "1px solid " + C.line } },
            h("td", { className: "px-3 py-1.5 font-semibold" }, gpo.cliente || "—"),
            h("td", { className: "px-3 py-1.5", style: { color: C.gray } }, gpo.items.length + " (" + Array.from(new Set(gpo.items.map(x => x.tipo))).join("/") + ")"),
            h("td", { className: "px-3 py-1.5" }, h("button", { onClick: () => quitarGrupoBlanca(gpo), className: "text-[10px] font-bold px-1.5 py-0.5 rounded", style: { color: C.red } }, "quitar")))))))),
      h("details", { className: "bg-white rounded-2xl border p-4", style: { borderColor: C.line } },
        h("summary", { className: "text-sm font-bold cursor-pointer", style: { color: C.ink } }, "Zonas de entrega riesgosas (" + zonasRiesgo.length + ")"),
        h("div", { className: "mt-3 space-y-2" },
          h("div", { className: "text-[11px]", style: { color: C.gray } }, "Un pedido entregado en estas localidades suma riesgo al score (ej. Cerrillos). Editable y compartido."),
          zonasRiesgo.length > 0 && h("div", { className: "flex flex-wrap gap-2" },
            zonasRiesgo.map(z => h("span", { key: z.localidad, className: "text-xs font-semibold px-2 py-1 rounded-full inline-flex items-center gap-1", style: { background: C.amberS, color: C.amber } },
              (z.etiqueta || z.localidad), h("button", { onClick: () => quitarZona(z.localidad), className: "font-black", style: { color: C.red } }, "×")))),
          h("div", { className: "flex items-center gap-2" },
            h("input", { value: zonaNueva, onChange: e => setZonaNueva(e.target.value), onKeyDown: e => { if (e.key === "Enter") agregarZona(); }, placeholder: "Agregar localidad…", className: "text-sm rounded-xl border px-3 py-1.5 outline-none", style: { borderColor: C.line } }),
            h("button", { onClick: agregarZona, className: "text-xs font-bold px-3 py-1.5 rounded-xl text-white", style: { background: C.ink } }, "Agregar"))))))),
    // ── Pop-up de ALERTA: fraudes confirmados (lista negra) detectados al analizar ──
    alertaFraude && h("div", { className: "fixed inset-0 z-50 flex items-center justify-center p-4", style: { background: "rgba(14,27,51,0.55)" }, onClick: () => setAlertaFraude(null) },
      h("div", { className: "bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden", style: { maxHeight: "85vh", display: "flex", flexDirection: "column" }, onClick: e => e.stopPropagation() },
        h("div", { className: "px-5 py-4", style: { background: C.red, color: "#fff" } },
          h("div", { className: "text-lg font-black fraunces flex items-center gap-2" }, "⛔ ", alertaFraude.filas.length === 1 ? "1 fraude confirmado detectado" : alertaFraude.filas.length + " fraudes confirmados detectados"),
          h("div", { className: "text-xs mt-0.5", style: { color: "rgba(255,255,255,0.9)" } }, "Reusan datos de un fraude YA confirmado (lista negra). Cancelá estos pedidos en Fenicio ANTES de despachar para evitar la pérdida.")),
        h("div", { className: "overflow-auto p-3", style: { flex: 1 } },
          alertaFraude.filas.map((f, i) => h("div", { key: f.tienda + "|" + f.pedido + "_" + i, onClick: () => { setDetalleFraude(f); setAlertaFraude(null); }, className: "flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer", style: { borderBottom: i < alertaFraude.filas.length - 1 ? "1px solid " + C.line : "none" } },
            h("div", null,
              h("div", { className: "text-sm font-black", style: { color: C.ink } }, "Pedido ", f.pedido, h("span", { className: "font-normal text-xs", style: { color: C.gray } }, " · ", f.tienda)),
              h("div", { className: "text-xs", style: { color: C.gray } }, (f.nombre || "—"), f.importe ? " · $" + f.importe.toLocaleString("es-UY") : "", f.fecha ? " · " + f.fecha.slice(0, 10) : "")),
            h("span", { className: "text-[11px] font-bold whitespace-nowrap", style: { color: C.blue } }, "ver ›")))),
        h("div", { className: "px-5 py-3 flex justify-end gap-2 border-t", style: { borderColor: C.line } },
          h("button", { onClick: () => setAlertaFraude(null), className: "text-sm font-bold text-white px-5 py-2 rounded-xl", style: { background: C.ink } }, "Entendido"))),
      ),
    // ── Modal detalle de un pedido de la cola de fraude ──
    detalleFraude && (() => {
      const f = detalleFraude, d = detalleDe(f);
      const peers = [["mismo mail", d.porMail], ["misma tarjeta", d.porTarjeta], ["misma IP", d.porIp]];
      const nPeers = d.porMail.length + d.porTarjeta.length + d.porIp.length;
      const colNiv = f.nivel === "medio" ? C.amber : f.nivel === "bajo" ? C.green : C.red;
      const bgNiv = f.nivel === "medio" ? C.amberS : f.nivel === "bajo" ? C.greenS : C.redS;
      const tLabel = { card: "tarjeta", doc: "documento", mail: "mail", ip: "IP" };
      return h("div", { className: "fixed inset-0 z-50 flex items-center justify-center p-4", style: { background: "rgba(14,27,51,0.45)" }, onClick: () => setDetalleFraude(null) },
        h("div", { className: "bg-white rounded-2xl p-5 w-full max-w-lg space-y-3 shadow-2xl", style: { maxHeight: "85vh", overflow: "auto" }, onClick: e => e.stopPropagation() },
          h("div", { className: "flex items-start justify-between gap-3" },
            h("div", null,
              h("div", { className: "font-black text-lg fraunces", style: { color: C.ink } }, "Pedido ", f.pedido),
              h("div", { className: "text-xs", style: { color: C.gray } }, f.tienda, " · ", f.nombre || "—", f.importe ? " · $" + f.importe.toLocaleString("es-UY") : "", f.fecha ? " · " + f.fecha.slice(0, 10) : "", f.lineas > 1 ? " · " + f.lineas + " líneas" : "")),
            h("span", { className: "text-[10px] font-black uppercase px-2 py-0.5 rounded-full", style: { background: bgNiv, color: colNiv } }, f.nivel === "bloquear" ? "lista negra" : f.nivel)),
          h("div", { className: "rounded-xl border p-3 text-xs space-y-1", style: { borderColor: C.line } },
            h("div", { className: "font-bold uppercase text-[10px] mb-1", style: { color: C.gray } }, "Datos del comprador"),
            h("div", null, "Documento: ", h("b", null, f.doc || "—")),
            h("div", null, "Mail: ", h("b", null, f.mail || "—")),
            h("div", null, "Teléfono: ", h("b", null, f.tel || "—")),
            h("div", null, "IP: ", h("b", null, f.ip || "—")),
            h("div", null, "Tarjeta: ", h("b", null, f.bin ? f.bin + "…" + f.last4 : "—")),
            h("div", null, "Zona: ", h("b", null, [f.localidad, f.departamento].filter(Boolean).join(", ") || "—")),
            h("div", null, "Estado del pedido: ", h("b", { style: { color: colorEstado(f.estado) } }, f.estado || "—")),
            h("div", null, "Fecha: ", h("b", null, f.fecha || "—"))),
          f.motivos.length > 0 && h("div", null,
            h("div", { className: "font-bold uppercase text-[10px] mb-1", style: { color: C.gray } }, "Por qué es sospechoso"),
            h("ul", { className: "text-xs space-y-0.5" }, f.motivos.map((m, i) => h("li", { key: i }, "• ", m)))),
          d.cruces.length > 0 && h("div", null,
            h("div", { className: "font-bold uppercase text-[10px] mb-1", style: { color: C.red } }, "Cruza con fraudes YA confirmados"),
            h("ul", { className: "text-xs space-y-0.5" }, d.cruces.map((b, i) => h("li", { key: i }, "• ", (tLabel[b.tipo] || b.tipo), " compartido con el pedido ", h("b", null, b.pedido || "?"), " (", b.tienda || "—", ")")))),
          nPeers > 0 && h("div", null,
            h("div", { className: "font-bold uppercase text-[10px] mb-1", style: { color: C.gray } }, "Otros pedidos de este reporte con los mismos datos"),
            peers.map((pr, i) => pr[1].length > 0 && h("div", { key: i, className: "text-xs mb-1" },
              h("span", { style: { color: C.gray } }, pr[0], ": "),
              pr[1].slice(0, 20).map((p, j) => h("span", { key: j }, (j ? ", " : ""), h("b", null, p.pedido), p.doc ? " (" + p.doc + ")" : ""))))),
          h("div", { className: "flex gap-2 justify-end pt-1 flex-wrap" },
            h("button", { onClick: () => setDetalleFraude(null), className: "text-xs font-bold px-3 py-2 rounded-xl", style: { color: C.gray } }, "Cerrar"),
            !f.blanca && h("button", { onClick: () => { marcarBlanca(f); setDetalleFraude(null); }, disabled: marcando, className: "text-sm font-bold px-4 py-2 rounded-xl disabled:opacity-40", style: { background: C.greenS, color: C.green } }, "Lista blanca (conocido)"),
            f.bloqueado
              ? h("button", { onClick: () => { desbloquearPedido(f); setDetalleFraude(null); }, disabled: marcando, className: "text-sm font-bold px-4 py-2 rounded-xl disabled:opacity-40", style: { background: C.soft, color: C.gray } }, "Desbloquear")
              : h("button", { onClick: () => { marcarFraude(f); setDetalleFraude(null); }, disabled: marcando, className: "text-sm font-bold text-white px-4 py-2 rounded-xl disabled:opacity-40", style: { background: C.red } }, "Marcar fraude"))));
    })(),
    // ── Modal detalle de un fraude confirmado (lista negra agrupada) ──
    detalleBloque && h("div", { className: "fixed inset-0 z-50 flex items-center justify-center p-4", style: { background: "rgba(14,27,51,0.45)" }, onClick: () => setDetalleBloque(null) },
      h("div", { className: "bg-white rounded-2xl p-5 w-full max-w-md space-y-3 shadow-2xl", style: { maxHeight: "85vh", overflow: "auto" }, onClick: e => e.stopPropagation() },
        h("div", null,
          h("div", { className: "font-black text-lg fraunces", style: { color: C.ink } }, "Fraude confirmado — pedido ", detalleBloque.pedido || "—"),
          h("div", { className: "text-xs", style: { color: C.gray } }, (detalleBloque.tienda || "—"), " · ", detalleBloque.motivo || "Fraude confirmado")),
        h("div", { className: "rounded-xl border p-3 text-xs", style: { borderColor: C.line } },
          h("div", { className: "font-bold uppercase text-[10px] mb-2", style: { color: C.gray } }, "Datos en la lista negra (" + detalleBloque.items.length + ")"),
          h("div", { className: "space-y-1" }, detalleBloque.items.map((b, i) => h("div", { key: i, className: "flex items-center justify-between gap-2" },
            h("span", null, h("b", null, ({ card: "Tarjeta", doc: "Documento", mail: "Mail", ip: "IP" }[b.tipo] || b.tipo)), ": ", h("span", { style: { fontFamily: "monospace", color: C.gray } }, b.tipo === "card" ? ((b.bin || "") + "…" + (b.last4 || "")) : b.valor)),
            h("button", { onClick: () => quitarBlocklist(b.id), className: "text-[10px] font-bold px-1.5 py-0.5 rounded", style: { color: C.red } }, "quitar"))))),
        h("div", { className: "flex gap-2 justify-end" },
          h("button", { onClick: () => setDetalleBloque(null), className: "text-xs font-bold px-3 py-2 rounded-xl", style: { color: C.gray } }, "Cerrar"),
          h("button", { onClick: () => quitarGrupoBloque(detalleBloque), className: "text-sm font-bold px-4 py-2 rounded-xl", style: { background: C.soft, color: C.red } }, "Quitar todo")))),
    // ── Modal edición de meta ──
    formMeta && h("div", {
      className: "fixed inset-0 z-50 flex items-center justify-center p-4",
      style: { background: "rgba(14,27,51,0.45)" },
      onClick: () => setFormMeta(null)
    }, h("div", {
      className: "bg-white rounded-2xl p-5 w-full max-w-sm space-y-3 shadow-2xl",
      onClick: e => e.stopPropagation()
    }, h("h3", { className: "font-black text-lg fraunces", style: { color: C.ink } }, "Meta — ", formMeta.tienda),
      h("div", null, h("label", { className: "text-xs font-bold uppercase tracking-wide block mb-1", style: { color: C.gray } }, "Mes"),
        h("input", { type: "month", value: formMeta.mes, onChange: e => setFormMeta({ ...formMeta, mes: e.target.value }), className: "w-full text-sm rounded-xl border px-3 py-2 outline-none", style: { borderColor: C.line } })),
      h("div", null, h("label", { className: "text-xs font-bold uppercase tracking-wide block mb-1", style: { color: C.gray } }, "Meta ($)"),
        h(Inp, { type: "number", placeholder: "ej: 8300000", value: formMeta.meta, onChange: e => setFormMeta({ ...formMeta, meta: e.target.value }) })),
      h("div", null, h("label", { className: "text-xs font-bold uppercase tracking-wide block mb-1", style: { color: C.gray } }, "Real hasta ahora ($) ",
        formMeta.tienda !== "MercadoLibre" && h("span", { style: { color: C.blue } }, "(se actualiza desde el BAS)")),
        h(Inp, { type: "number", placeholder: "opcional", value: formMeta.real, onChange: e => setFormMeta({ ...formMeta, real: e.target.value }) })),
      h("div", null, h("label", { className: "text-xs font-bold uppercase tracking-wide block mb-1", style: { color: C.gray } }, "Notas"),
        h(Inp, { value: formMeta.notas, onChange: e => setFormMeta({ ...formMeta, notas: e.target.value }) })),
      h("div", { className: "flex gap-2 justify-end pt-1" },
        h("button", { onClick: () => setFormMeta(null), className: "text-xs font-bold px-3 py-2 rounded-xl", style: { color: C.gray } }, "Cancelar"),
        h("button", { onClick: () => guardarMeta(formMeta), className: "text-sm font-bold text-white px-5 py-2 rounded-xl", style: { background: C.blue } }, "Guardar")))));
}
