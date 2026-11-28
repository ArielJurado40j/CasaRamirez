// Acá va la conexión con ARCA (ex AFIP) para pedir el CAE de las facturas electrónicas.
//
// IMPORTANTE: por ahora es una SIMULACIÓN para que el sistema funcione completo.
// Cuando se tenga el certificado digital del comercio y un servidor, solo hay que reemplazar
// el contenido de esta función por la llamada real al servicio web de ARCA.

// Recibe los datos de la factura y devuelve la respuesta:
//   aprobada: true o false, cae: código de autorización, vencimiento: fecha de vencimiento del CAE
function pedirCaeAArca(datosFactura) {
    // --- SIMULACIÓN: siempre aprueba y genera un CAE de 14 números ---
    var cae = '';
    for (var posicion = 0; posicion < 14; posicion++) {
        cae += Math.floor(Math.random() * 10);
    }
    var vencimiento = hoyTexto(-10);   // dentro de 10 días
    return { aprobada: true, cae: cae, vencimiento: vencimiento };
}
