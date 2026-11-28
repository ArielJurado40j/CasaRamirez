// Reportes para el dueño (CU-11): ventas, ganancia real, cobrado por medio de pago,
// productos más vendidos, clientes deudores y productos con stock bajo.

function pantallaReportes(parametros, contenedor) {
    // Fechas del reporte (por defecto, el mes actual)
    var fechaDesde = parametros.desde || hoyTexto().slice(0, 8) + '01';
    var fechaHasta = parametros.hasta || hoyTexto();

    // Ventas completadas dentro de las fechas elegidas (las anuladas no cuentan)
    var ventas = listar('venta', function (venta) {
        var dia = venta.fecha_venta.slice(0, 10);
        return venta.estado === 'COMPLETADA' && dia >= fechaDesde && dia <= fechaHasta;
    });
    var numerosDeVenta = ventas.map(function (venta) { return venta.id_venta; });
    var renglones = listar('detalle_venta', function (d) { return numerosDeVenta.indexOf(d.id_venta) !== -1; });

    // Ganancia real = (precio de venta - costo del momento) x cantidad, de cada renglón vendido
    var gananciaReal = 0;
    renglones.forEach(function (renglon) { gananciaReal += (renglon.precio - renglon.costo_unitario) * renglon.cantidad; });

    // Ventas por día
    var porDia = {};
    ventas.forEach(function (venta) {
        var dia = venta.fecha_venta.slice(0, 10);
        porDia[dia] = porDia[dia] || { cantidad: 0, monto: 0 };
        porDia[dia].cantidad += 1;
        porDia[dia].monto += venta.total;
    });

    // Cobrado por medio de pago
    var porMedio = {};
    listar('pago', function (pago) { return numerosDeVenta.indexOf(pago.id_venta) !== -1; }).forEach(function (pago) {
        var nombre = obtener('medio_pago', pago.id_medio_pago).nombre;
        porMedio[nombre] = (porMedio[nombre] || 0) + pago.monto;
    });

    // 10 productos más vendidos
    var porProducto = {};
    renglones.forEach(function (renglon) {
        var producto = obtener('productos', renglon.id_producto);
        porProducto[producto.descripcion] = porProducto[producto.descripcion] || { cantidad: 0, monto: 0, ganancia: 0 };
        porProducto[producto.descripcion].cantidad += renglon.cantidad;
        porProducto[producto.descripcion].monto += renglon.precio * renglon.cantidad;
        porProducto[producto.descripcion].ganancia += (renglon.precio - renglon.costo_unitario) * renglon.cantidad;
    });
    var masVendidos = Object.keys(porProducto).map(function (nombre) { return Object.assign({ descripcion: nombre }, porProducto[nombre]); })
        .sort(function (a, b) { return b.monto - a.monto; }).slice(0, 10);

    // Clientes que deben plata y productos con stock bajo (no dependen de las fechas)
    var deudores = clientesConSaldo().filter(function (cliente) { return cliente.saldo > 0; }).sort(function (a, b) { return b.saldo - a.saldo; });
    var stockBajo = productosConStockBajo().sort(function (a, b) { return a.descripcion.localeCompare(b.descripcion); });

    // Arma una tabla simple a partir de una lista de filas ya escritas en HTML
    function tabla(titulos, filasHtml, mensajeVacio) {
        var cabecera = '';
        titulos.forEach(function (titulo, posicion) { cabecera += '<th' + (posicion > 0 ? ' class="derecha"' : '') + '>' + titulo + '</th>'; });
        var cuerpo = filasHtml.length > 0 ? filasHtml.join('') : '<tr><td colspan="' + titulos.length + '">' + mensajeVacio + '</td></tr>';
        return '<div class="tabla-contenedor"><table class="tabla"><thead><tr>' + cabecera + '</tr></thead><tbody>' + cuerpo + '</tbody></table></div>';
    }

    var filasDias = Object.keys(porDia).sort().map(function (dia) {
        return '<tr><td>' + formatearDia(dia) + '</td><td class="derecha">' + porDia[dia].cantidad + '</td><td class="derecha">' + formatearDinero(porDia[dia].monto) + '</td></tr>';
    });
    var filasMedios = Object.keys(porMedio).map(function (nombre) {
        return '<tr><td>' + escapar(nombre) + '</td><td class="derecha">' + formatearDinero(porMedio[nombre]) + '</td></tr>';
    });
    var filasProductos = masVendidos.map(function (fila) {
        return '<tr><td>' + escapar(fila.descripcion) + '</td><td class="derecha">' + formatearCantidad(fila.cantidad) + '</td><td class="derecha">' + formatearDinero(fila.monto) + '</td><td class="derecha">' + formatearDinero(fila.ganancia) + '</td></tr>';
    });
    var filasDeudores = deudores.map(function (cliente) {
        return '<tr><td>' + escapar(cliente.nombre_cliente) + '</td><td class="derecha alerta">' + formatearDinero(cliente.saldo) + '</td></tr>';
    });
    var filasStock = stockBajo.map(function (producto) {
        return '<tr><td>' + escapar(producto.descripcion) + '</td><td class="derecha alerta">' + formatearCantidad(producto.stock) + '</td><td class="derecha">' + formatearCantidad(producto.stock_minimo) + '</td></tr>';
    });

    contenedor.innerHTML =
        '<h1>Reportes</h1><form class="filtros">' +
        '<div><label for="desde">Desde</label><input type="date" id="desde" name="desde" value="' + fechaDesde + '"></div>' +
        '<div><label for="hasta">Hasta</label><input type="date" id="hasta" name="hasta" value="' + fechaHasta + '"></div>' +
        '<div><button type="submit">Ver reporte</button></div></form>' +
        '<div class="fila"><div class="tarjeta">Total vendido<div class="numero-grande">' + formatearDinero(sumar(ventas, 'total')) + '</div>' + ventas.length + ' venta(s)</div>' +
        '<div class="tarjeta">Ganancia real<div class="numero-grande">' + formatearDinero(gananciaReal) + '</div>Precio de venta menos costo del momento</div></div>' +
        '<h2>Ventas por día</h2>' + tabla(['Día', 'Ventas', 'Monto'], filasDias, 'Sin ventas en el período.') +
        '<h2>Cobrado por medio de pago</h2>' + tabla(['Medio de pago', 'Monto'], filasMedios, 'Sin pagos en el período.') +
        '<h2>Productos más vendidos</h2>' + tabla(['Producto', 'Cantidad', 'Vendido', 'Ganancia'], filasProductos, 'Sin ventas en el período.') +
        '<h2>Clientes con deuda</h2>' + tabla(['Cliente', 'Debe'], filasDeudores, 'Nadie debe plata.') +
        '<h2>Productos con stock bajo</h2>' + tabla(['Producto', 'Stock', 'Mínimo'], filasStock, 'Todo el stock está por encima del mínimo.');
    activarFiltros(contenedor, '/reportes');
}
