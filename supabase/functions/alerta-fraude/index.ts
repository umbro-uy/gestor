// Edge Function "alerta-fraude": le manda a Monica un mail con los pedidos sospechosos (lista negra + alto) que
// TODAVÍA se pueden frenar. La llama js/analisis.js al terminar cada análisis de fraude.
//
// - El destinatario se define ACÁ, no lo manda el navegador: así nadie puede usarla para mandar mails a terceros.
// - Sólo responde a un usuario logueado, con mail confirmado de la empresa (valida la sesión contra Auth; por eso
//   se publica con verify_jwt = false).
// - Cada pedido se avisa UNA sola vez (tabla fraude_alertas_mail, clave tienda+pedido).
// - No viajan datos del comprador: sólo nº de pedido, tienda, importe, fecha, estado y motivo.
//
// Secreto (Supabase → Edge Functions → Secrets): BREVO_API_KEY. Remitente y destinatario: tabla alertas_config
// (no van en el código porque el repositorio es público).
const DOMINIO = "@dacrimar.com.uy";
const MAX_PEDIDOS = 200;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const txt = (v, max) => String(v ?? "").trim().slice(0, max);

function armarHtml(pedidos) {
  const td = (v, extra = "") => `<td style="padding:6px 10px;border:1px solid #E5E9F0;${extra}">${esc(v)}</td>`;
  const filas = pedidos.map((p) => "<tr>" + td(p.pedido, "font-weight:bold") + td(p.tienda) + td(p.nivel === "bloquear" ? "Lista negra" : "Alto") +
    td(p.estado) + td(p.fecha) + td("$" + p.importe.toLocaleString("es-UY"), "text-align:right") + td(p.motivo) + "</tr>").join("");
  const th = ["Pedido", "Tienda", "Nivel", "Estado", "Fecha", "Importe", "Motivo"].map((h) => `<th style="padding:6px 10px;border:1px solid #E5E9F0;text-align:left;background:#F6F7F9">${h}</th>`).join("");
  return `<div style="font-family:Arial,sans-serif;font-size:13px;color:#0E1B33"><p>Hola Monica:</p>
<p>Estos pedidos tienen señales de fraude y <b>todavía se pueden frenar</b>. Revisalos en Fenicio antes de que salgan.</p>
<table style="border-collapse:collapse;font-size:13px"><tr>${th}</tr>${filas}</table>
<p>Son sospechas, no fraudes confirmados: si el motivo es sólo tarjeta o sólo IP, puede ser otra persona.</p>
<p style="color:#64748B">Aviso automático del Gestor. Cada pedido se avisa una sola vez.</p></div>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "método no permitido" });
  const URL_ = Deno.env.get("SUPABASE_URL"), KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const db = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };

  const auth = req.headers.get("Authorization") || "";
  if (!auth) return json(401, { error: "sin sesión" });
  const ru = await fetch(URL_ + "/auth/v1/user", { headers: { apikey: KEY, Authorization: auth } });
  const user = ru.ok ? await ru.json() : null;
  if (!user || !user.id || !user.email_confirmed_at || !String(user.email || "").toLowerCase().endsWith(DOMINIO)) return json(403, { error: "sin permiso" });

  let body;
  try { body = await req.json(); } catch { return json(400, { error: "pedido inválido" }); }
  const vistos = new Set();
  const pedidos = (Array.isArray(body && body.pedidos) ? body.pedidos : []).slice(0, MAX_PEDIDOS).map((p) => ({
    tienda: txt(p && p.tienda, 40), pedido: txt(p && p.pedido, 20), nivel: p && p.nivel === "bloquear" ? "bloquear" : "alto",
    estado: txt(p && p.estado, 60), fecha: txt(p && p.fecha, 16), importe: Number(p && p.importe) || 0, motivo: txt(p && p.motivo, 400),
  })).filter((p) => { const k = p.tienda + "|" + p.pedido; if (!p.tienda || !/^\d+$/.test(p.pedido) || vistos.has(k)) return false; vistos.add(k); return true; });
  if (!pedidos.length) return json(200, { enviados: 0 });

  const brevo = Deno.env.get("BREVO_API_KEY");
  const rc = await fetch(URL_ + "/rest/v1/alertas_config?select=clave,valor", { headers: db });
  const cfg = Object.fromEntries((rc.ok ? await rc.json() : []).map((c) => [c.clave, c.valor]));
  if (!brevo || !cfg.destino || !cfg.remitente) return json(200, { enviados: 0, sinConfigurar: true });

  // Reservar primero (insert que ignora los ya avisados): si dos personas analizan a la vez, sale un solo mail.
  const ri = await fetch(URL_ + "/rest/v1/fraude_alertas_mail?on_conflict=tienda,pedido&select=tienda,pedido", {
    method: "POST", headers: { ...db, Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify(pedidos.map((p) => ({ tienda: p.tienda, pedido: p.pedido, nivel: p.nivel }))),
  });
  if (!ri.ok) return json(500, { error: "no se pudo registrar el aviso" });
  const nuevosK = new Set((await ri.json()).map((r) => r.tienda + "|" + r.pedido));
  const nuevos = pedidos.filter((p) => nuevosK.has(p.tienda + "|" + p.pedido));
  if (!nuevos.length) return json(200, { enviados: 0 });

  let error = "";
  try {
    const rm = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers: { "api-key": brevo, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "Gestor E-commerce", email: cfg.remitente },
        to: [{ email: cfg.destino, name: "Monica" }],
        subject: "Fraude: " + nuevos.length + (nuevos.length === 1 ? " pedido para frenar" : " pedidos para frenar"),
        htmlContent: armarHtml(nuevos),
      }),
    });
    if (!rm.ok) error = "Brevo respondió " + rm.status + ": " + (await rm.text()).slice(0, 200);
  } catch (e) { error = String((e && e.message) || e); }
  if (error) {
    // No salió: liberar la reserva para que el próximo análisis lo vuelva a intentar.
    for (const p of nuevos) await fetch(URL_ + "/rest/v1/fraude_alertas_mail?tienda=eq." + encodeURIComponent(p.tienda) + "&pedido=eq." + encodeURIComponent(p.pedido), { method: "DELETE", headers: db });
    console.error("alerta-fraude:", error);
    return json(502, { error });
  }
  return json(200, { enviados: nuevos.length });
});
