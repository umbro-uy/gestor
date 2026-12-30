// Lectura de los reportes .xls de Fenicio (en realidad, HTML con una fila por renglón y las celdas separadas por tab).
//
// Si el cliente escribió con Enter en "Observaciones", ese salto queda ADENTRO de la celda y el lector lo toma como
// fila nueva: el pedido se parte en dos, pierde el resto de sus datos y, si lo que sigue empieza con un número (un
// teléfono), aparece un pedido inventado con las columnas corridas (ej.: la tarjeta leída como importe).
// Se arregla ANTES de leer: dentro de cada celda, los saltos de línea y tabs pasan a ser un espacio.
(function (root) {
  function unirCeldas(bin) {
    if (typeof bin !== "string" || !/<td[\s>]/i.test(bin.slice(0, 5000))) return bin; // xlsx, csv o xls real: no se toca
    return bin.replace(/<td(?:\s[^>]*)?>[\s\S]*?<\/td>/gi, function (celda) { return celda.replace(/[\r\n\t]+/g, " "); });
  }
  var api = { unirCeldas: unirCeldas };
  if (typeof module !== "undefined" && module.exports) module.exports = api; // node (test)
  root.FenicioLector = api; // navegador
})(typeof window !== "undefined" ? window : globalThis);
