// Test del lector de reportes de Fenicio: un Enter en "Observaciones" no puede partir el pedido en dos.
import assert from "node:assert";
import * as XLSX from "xlsx/xlsx.mjs";
import lector from "../js/fenicio-lector.js";

const fila = c => "<tr>" + c.map(v => "<td>" + v + "</td>").join("\t") + "</tr>";
const armar = filas => "\n<meta http-equiv='content-type' content='application/xhtml+xml; charset=UTF-8' /><table>" + filas.map(fila).join("\n") + "</table>";
const leer = bin => {
  const wb = XLSX.read(lector.unirCeldas(bin), { type: "binary" });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" }).map(r => r.map(v => String(v).replace(/<[^>]*>/g, "").trim()));
};
const H = ["Nro. pedido", "Observaciones", "Estado", "Importe total pedido", "Tarjeta"];

for (const salto of ["\n", "\r\n", "\n\n", "\t"]) {
  const d = leer(armar([H, ["1001", "Llamar antes" + salto + "099123456", "Pago aprobado", "5076", "54299154****8885"], ["1002", "", "Pago aprobado", "990", ""]]));
  assert.equal(d.length, 3, "no se agregan filas");
  assert.deepEqual(d[1], ["1001", "Llamar antes 099123456", "Pago aprobado", "5076", "54299154****8885"]);
  assert.equal(d[2][0], "1002");
}
const normal = armar([H, ["1001", "sin saltos", "Pago aprobado", "5076", ""]]);
assert.equal(lector.unirCeldas(normal), normal, "un reporte sin saltos queda idéntico");
assert.equal(lector.unirCeldas("PK\x03\x04\n\t"), "PK\x03\x04\n\t", "un .xlsx no se toca");
console.log("Lector de Fenicio OK.");
