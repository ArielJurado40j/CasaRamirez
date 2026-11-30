// Facturación electrónica (CU-05): emitir una factura y lista de facturas.

// Arma el número de comprobante como se ve en una factura: 0001-00000015
function numeroDeComprobante(factura) {
    if (!factura.numero_comprobante) { return '-'; }
    return String(factura.punto_venta).padStart(4, '0') + '-' + String(factura.numero_comprobante).padStart(8, '0');
}

// Emite la factura electrónica de una venta. Primero la guarda como PENDIENTE y después le pide el CAE a ARCA.
// Si ARCA rechaza, la factura queda guardada y se puede reintentar más tarde (RNF-04).
function emitirFactura(idVenta) {
    var venta = obtener('venta', idVenta);
    if (!venta || venta.estado !== 'COMPLETADA') {
        throw new ErrorDeValidacion('Solo se pueden facturar ventas completadas.');
    }
    var factura = listar('factura', function (f) { return f.id_venta == idVenta; })[0];
    if (factura && factura.estado === 'APROBADA') {
        throw new ErrorDeValidacion('Esta venta ya tiene una factura aprobada.');
    }

    // Si no tiene factura todavía, la creamos como PENDIENTE.
    // Tipo A si el cliente tiene CUIT, tipo B si es consumidor final (a confirmar con el dueño).
    if (!factura) {
        var cliente = venta.id_cliente ? obtener('cliente', venta.id_cliente) : null;
        factura = insertar('factura', {
            id_venta: idVenta, punto_venta: PUNTO_DE_VENTA, tipo_factura: (cliente && cliente.cuit) ? 'A' : 'B',
            numero_comprobante: null, cae: null, vencimiento_cae: null, importe_total: venta.total, estado: 'PENDIENTE'
        });
    }

    // Le pedimos el CAE a ARCA (ver js/base/arca.js)
    var respuesta = pedirCaeAArca({ id_venta: idVenta, tipo_factura: factura.tipo_factura, importe_total: venta.total });

    if (!respuesta.aprobada) {
        actualizar('factura', factura.id_factura, { estado: 'RECHAZADA' });
        throw new ErrorDeValidacion('ARCA no aprobó la factura. Se puede reintentar más tarde.');
    }
    // El número de comprobante es el siguiente al último emitido con el mismo punto de venta y tipo
    var ultimoNumero = 0;
    listar('factura', function (f) { return f.punto_venta === factura.punto_venta && f.tipo_factura === factura.tipo_factura; }).forEach(function (f) {
        if (f.numero_comprobante > ultimoNumero) { ultimoNumero = f.numero_comprobante; }
    });
    actualizar('factura', factura.id_factura, {
        estado: 'APROBADA', cae: respuesta.cae, vencimiento_cae: respuesta.vencimiento, numero_comprobante: ultimoNumero + 1
    });
    return 'Factura emitida correctamente.';
}

// Lista de facturas. Las que quedaron pendientes o rechazadas se pueden reintentar desde acá.
function pantallaFacturas(parametros, contenedor) {
    var facturas = listar('factura').sort(function (a, b) {
        var aprobadaA = a.estado === 'APROBADA' ? 1 : 0, aprobadaB = b.estado === 'APROBADA' ? 1 : 0;
        return aprobadaA - aprobadaB || b.id_factura - a.id_factura;   // primero las no aprobadas
    });

    var filas = '';
    facturas.forEach(function (factura) {
        var venta = obtener('venta', factura.id_venta);
        filas += '<tr><td><a href="#/ventas/ver?id=' + factura.id_venta + '">' + factura.id_venta + '</a></td>' +
            '<td>' + formatearFecha(venta.fecha_venta) + '</td><td>' + factura.tipo_factura + '</td><td>' + numeroDeComprobante(factura) + '</td>' +
            '<td>' + (factura.cae ? escapar(factura.cae) : '-') + '</td><td class="derecha">' + formatearDinero(factura.importe_total) + '</td>' +
            '<td>' + etiquetaEstado(factura.estado) + '</td><td>' +
            (factura.estado !== 'APROBADA' ? '<button type="button" class="boton-chico boton-reintentar" data-id="' + factura.id_venta + '">Reintentar</button>' : '') + '</td></tr>';
    });
    if (facturas.length === 0) { filas = '<tr><td colspan="8">Todavía no hay facturas.</td></tr>'; }

    contenedor.innerHTML =
        '<h1>Facturas electrónicas</h1><p>Primero se muestran las que todavía no fueron aprobadas.</p>' +
        '<div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Venta</th><th>Fecha</th><th>Tipo</th><th>Comprobante</th><th>CAE</th><th class="derecha">Importe</th><th>Estado</th><th></th></tr></thead>' +
        '<tbody>' + filas + '</tbody></table></div>';

    alHacerClic(contenedor, '.boton-reintentar', function (boton) {
        ejecutarYRedibujar(function () { return emitirFactura(Number(boton.dataset.id)); });
    });
}
