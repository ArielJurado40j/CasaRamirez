// Todo lo de ventas: registrar una venta (CU-02), lista de ventas, detalle y anulación.

// ---------------------------------------------------------------------------
// LÓGICA (equivale a guardar_venta.php y anular_venta.php de la versión PHP)
// ---------------------------------------------------------------------------

// Guarda una venta. Todo se hace dentro de una transacción: o se guarda todo junto
// (venta, detalle, stock, pagos y fiado) o no se guarda nada.
// datos: { carrito, pagos, montoFiado, idCliente, fecha (opcional), usuario (opcional) }
function registrarVenta(datos) {
    var usuario = datos.usuario || usuarioActual();
    // Dueño y administración pueden autorizar ventas sin stock o por encima del límite de crédito
    var puedeAutorizar = usuario.rol === ROL_DUENO || usuario.rol === ROL_ADMINISTRACION;
    var montoFiado = Number(datos.montoFiado) || 0;
    var idCliente = datos.idCliente ? Number(datos.idCliente) : null;

    return ejecutarTransaccion(function () {
        if (!datos.carrito || datos.carrito.length === 0) {
            throw new ErrorDeValidacion('La venta no tiene productos.');
        }

        // 1) Revisamos cada producto y calculamos el total con los precios de la base (no con los de la pantalla)
        var renglones = [];
        var total = 0;
        datos.carrito.forEach(function (item) {
            var cantidad = Number(item.cantidad);
            var producto = obtener('productos', item.id);
            var precio = producto ? precioVigente(producto.id_productos) : null;

            if (!(cantidad > 0)) { throw new ErrorDeValidacion('Hay una cantidad inválida.'); }
            if (!producto || !producto.activo || !precio) {
                throw new ErrorDeValidacion('Un producto no existe, está dado de baja o no tiene precio.');
            }
            if (!producto.permite_decimal && cantidad !== Math.floor(cantidad)) {
                throw new ErrorDeValidacion('"' + producto.descripcion + '" solo se vende por unidad entera.');
            }
            if (producto.stock < cantidad && !puedeAutorizar) {
                throw new ErrorDeValidacion('No hay stock suficiente de "' + producto.descripcion + '". Pedí autorización a administración.');
            }
            total += redondear(precio.precio_venta * cantidad);
            renglones.push({ id: producto.id_productos, cantidad: cantidad, precio: precio.precio_venta, costo: precio.precio_costo });
        });
        total = redondear(total);

        // 2) Revisamos que lo pagado más lo fiado sea igual al total
        var pagosValidos = (datos.pagos || []).filter(function (pago) { return Number(pago.monto) > 0; });
        var sumaPagos = sumar(pagosValidos, 'monto');
        if (Math.abs((sumaPagos + montoFiado) - total) > 0.01) {
            throw new ErrorDeValidacion('Los pagos más lo fiado no coinciden con el total de la venta.');
        }

        // 3) Si hay fiado, revisamos el cliente y su límite de crédito
        if (montoFiado > 0) {
            var cliente = idCliente ? obtener('cliente', idCliente) : null;
            if (idCliente === null) { throw new ErrorDeValidacion('Para fiar hay que elegir un cliente.'); }
            if (!cliente || !cliente.activo) { throw new ErrorDeValidacion('El cliente no existe.'); }
            if (saldoCliente(idCliente) + montoFiado > cliente.limite_credito && !puedeAutorizar) {
                throw new ErrorDeValidacion('El fiado supera el límite de crédito del cliente. Pedí autorización a administración.');
            }
        }

        // 4) Guardamos la venta
        var venta = insertar('venta', {
            fecha_venta: datos.fecha || ahora(), id_cliente: idCliente, id_usuario: usuario.id_usuario,
            id_sucursal: usuario.id_sucursal, total: total, estado: 'COMPLETADA'
        });

        // 5) Guardamos cada renglón (con el precio y el costo de este momento) y descontamos el stock
        renglones.forEach(function (renglon) {
            insertar('detalle_venta', {
                id_venta: venta.id_venta, id_producto: renglon.id, cantidad: renglon.cantidad,
                precio: renglon.precio, costo_unitario: renglon.costo
            });
            var producto = obtener('productos', renglon.id);
            actualizar('productos', renglon.id, { stock: redondearCantidad(producto.stock - renglon.cantidad) });
        });

        // 6) Guardamos cada pago
        pagosValidos.forEach(function (pago) {
            insertar('pago', { id_venta: venta.id_venta, id_medio_pago: Number(pago.id_medio_pago), monto: Number(pago.monto), fecha: venta.fecha_venta });
        });

        // 7) Si hubo fiado, lo anotamos en la cuenta corriente del cliente
        if (montoFiado > 0) {
            insertar('movimiento_credito', { id_cliente: idCliente, id_venta: venta.id_venta, fecha: venta.fecha_venta, tipo: 'FIADO', monto: montoFiado });
        }
        return venta.id_venta;
    });
}

// Anula una venta: devuelve el stock, borra el fiado que había generado y marca la venta como ANULADA.
// No se puede anular si ya tiene factura aprobada (haría falta una nota de crédito).
function anularVenta(idVenta) {
    ejecutarTransaccion(function () {
        var venta = obtener('venta', idVenta);
        if (!venta || venta.estado !== 'COMPLETADA') {
            throw new ErrorDeValidacion('Solo se pueden anular ventas completadas.');
        }
        var facturaAprobada = listar('factura', function (f) { return f.id_venta == idVenta && f.estado === 'APROBADA'; });
        if (facturaAprobada.length > 0) {
            throw new ErrorDeValidacion('La venta tiene una factura aprobada. Hace falta una nota de crédito (no está en esta versión).');
        }
        // Devolvemos el stock de cada producto vendido
        listar('detalle_venta', function (d) { return d.id_venta == idVenta; }).forEach(function (renglon) {
            var producto = obtener('productos', renglon.id_producto);
            actualizar('productos', producto.id_productos, { stock: redondearCantidad(producto.stock + renglon.cantidad) });
        });
        // Borramos el fiado de esta venta (así el cliente no queda debiendo) y la factura pendiente si había
        eliminarFilas('movimiento_credito', function (m) { return m.id_venta == idVenta && m.tipo === 'FIADO'; });
        eliminarFilas('factura', function (f) { return f.id_venta == idVenta; });
        actualizar('venta', idVenta, { estado: 'ANULADA' });
    });
    return 'Venta anulada. El stock fue devuelto.';
}

// ---------------------------------------------------------------------------
// PANTALLA: NUEVA VENTA
// Busca productos, arma el carrito, calcula el total y los pagos.
// ---------------------------------------------------------------------------
function pantallaNuevaVenta(parametros, contenedor) {
    var mediosDePago = listar('medio_pago');
    var clientes = listar('cliente', function (cliente) { return cliente.activo; })
        .sort(function (a, b) { return a.nombre_cliente.localeCompare(b.nombre_cliente); });
    var carrito = [];   // productos agregados: {id, descripcion, precio, cantidad, permiteDecimal}

    contenedor.innerHTML =
        '<h1>Nueva venta</h1><form id="formularioVenta" novalidate><div class="venta-columnas">' +
        // Columna izquierda: buscar productos y ver el carrito
        '<div class="venta-columna">' +
            '<div class="tarjeta"><label for="buscador">1. Buscá el producto (nombre o código de barras)</label>' +
            '<input type="text" id="buscador" autocomplete="off" autofocus placeholder="Escribí o escaneá el código..."><div id="resultadosBusqueda" class="resultados-busqueda"></div></div>' +
            '<div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Producto</th><th>Cantidad</th><th class="derecha">Precio</th><th class="derecha">Subtotal</th><th></th></tr></thead>' +
            '<tbody id="renglonesCarrito"></tbody></table></div></div>' +
        // Columna derecha: cliente, total y formas de pago
        '<div class="venta-columna"><div class="tarjeta">' +
            '<div class="total-venta">Total: <span id="totalVenta">$ 0,00</span></div>' +
            '<label for="id_cliente">Cliente <span class="texto-suave">(solo si se fía)</span></label>' +
            '<select id="id_cliente"><option value="">Consumidor final</option>' + opciones(clientes, 'id_cliente', 'nombre_cliente', '') + '</select>' +
            '<h2>2. ¿Cómo paga?</h2><div id="listaPagos"></div>' +
            '<button type="button" id="botonAgregarPago" class="boton-secundario boton-chico">+ Otro medio de pago</button>' +
            '<label for="monto_fiado">Monto a fiado <span class="texto-suave">(queda como deuda del cliente)</span></label>' +
            '<input type="number" id="monto_fiado" min="0" step="any" value="0">' +
            '<p class="falta-cobrar">Falta cobrar: <strong id="faltaCobrar">$ 0,00</strong></p>' +
            '<div class="acciones"><button type="submit" class="boton-exito boton-grande">✔ Confirmar venta</button>' +
            '<a class="boton boton-secundario" href="#/ventas/nueva" id="botonCancelar">Cancelar</a></div>' +
        '</div></div></div></form>';

    var buscador = document.getElementById('buscador');
    var resultadosBusqueda = document.getElementById('resultadosBusqueda');
    var renglonesCarrito = document.getElementById('renglonesCarrito');
    var listaPagos = document.getElementById('listaPagos');
    var montoFiado = document.getElementById('monto_fiado');

    // Suma los subtotales del carrito
    function calcularTotal() {
        var total = 0;
        carrito.forEach(function (producto) { total += redondear(producto.precio * producto.cantidad); });
        return redondear(total);
    }

    // Suma los montos escritos en los pagos
    function calcularPagado() {
        var suma = 0;
        listaPagos.querySelectorAll('input[type="number"]').forEach(function (campo) { suma += parseFloat(campo.value) || 0; });
        return suma;
    }

    // Actualiza el texto de "Falta cobrar"
    function actualizarFalta() {
        var falta = calcularTotal() - calcularPagado() - (parseFloat(montoFiado.value) || 0);
        document.getElementById('faltaCobrar').textContent = formatearDinero(redondear(falta));
    }

    // Dibuja de nuevo la tabla del carrito y el total
    function mostrarCarrito() {
        renglonesCarrito.innerHTML = '';
        carrito.forEach(function (producto, posicion) {
            var fila = document.createElement('tr');
            fila.innerHTML = '<td></td><td><input type="number" min="0" step="any" value="' + producto.cantidad + '"></td>' +
                '<td class="derecha">' + formatearDinero(producto.precio) + '</td>' +
                '<td class="derecha">' + formatearDinero(producto.precio * producto.cantidad) + '</td>' +
                '<td><button type="button" class="boton-peligro boton-chico">Quitar</button></td>';
            fila.children[0].textContent = producto.descripcion;
            // Cuando se cambia la cantidad, se actualiza el carrito
            fila.querySelector('input').addEventListener('change', function (evento) {
                var cantidad = parseFloat(evento.target.value);
                if (cantidad > 0) { producto.cantidad = cantidad; }
                mostrarCarrito();
            });
            // Botón para quitar el producto
            fila.querySelector('button').addEventListener('click', function () {
                carrito.splice(posicion, 1);
                mostrarCarrito();
            });
            renglonesCarrito.appendChild(fila);
        });
        document.getElementById('totalVenta').textContent = formatearDinero(calcularTotal());
        actualizarFalta();
    }

    // Agrega un producto al carrito (si ya estaba, le suma 1 a la cantidad)
    function agregarProducto(datos) {
        var existente = carrito.find(function (producto) { return producto.id == datos.id_productos; });
        if (existente) {
            existente.cantidad = existente.cantidad + 1;
        } else {
            carrito.push({ id: datos.id_productos, descripcion: datos.descripcion, precio: datos.precio_venta, cantidad: 1, permiteDecimal: datos.permite_decimal });
        }
        mostrarCarrito();
        buscador.value = '';
        resultadosBusqueda.innerHTML = '';
        buscador.focus();
    }

    // Busca productos y muestra los resultados como botones
    function buscarProductos() {
        var texto = buscador.value.trim();
        resultadosBusqueda.innerHTML = '';
        if (texto === '') { return; }
        var productos = buscarProductosParaVenta(texto);
        // Si se escaneó un código de barras exacto, se agrega solo
        if (productos.length === 1 && productos[0].codigo_barras === texto) {
            agregarProducto(productos[0]);
            return;
        }
        productos.forEach(function (producto) {
            var boton = document.createElement('button');
            boton.type = 'button';
            boton.textContent = producto.descripcion + ' - ' + formatearDinero(producto.precio_venta) + ' (stock: ' + formatearCantidad(producto.stock) + ')';
            boton.addEventListener('click', function () { agregarProducto(producto); });
            resultadosBusqueda.appendChild(boton);
        });
        if (productos.length === 0) { resultadosBusqueda.textContent = 'No se encontraron productos.'; }
    }

    // Agrega una línea de pago (medio de pago + monto)
    function agregarPago() {
        var renglon = document.createElement('div');
        renglon.className = 'renglon-pago';
        renglon.innerHTML = '<select>' + opciones(mediosDePago, 'id_medio_pago', 'nombre', '') + '</select>' +
            '<input type="number" min="0" step="any" placeholder="Monto"><button type="button" class="boton-peligro boton-chico">X</button>';
        renglon.querySelector('input').addEventListener('input', actualizarFalta);
        renglon.querySelector('button').addEventListener('click', function () { renglon.remove(); actualizarFalta(); });
        listaPagos.appendChild(renglon);
    }

    // ----- Eventos -----
    buscador.addEventListener('input', buscarProductos);
    buscador.addEventListener('keydown', function (evento) {
        if (evento.key === 'Enter') { evento.preventDefault(); buscarProductos(); }   // los lectores de código terminan con Enter
    });
    document.getElementById('botonAgregarPago').addEventListener('click', agregarPago);
    document.getElementById('botonCancelar').addEventListener('click', function (evento) { evento.preventDefault(); navegar('/ventas/nueva'); });
    montoFiado.addEventListener('input', actualizarFalta);

    // Al confirmar, armamos los datos y registramos la venta
    document.getElementById('formularioVenta').addEventListener('submit', function (evento) {
        evento.preventDefault();
        intentar(function () {
            if (carrito.length === 0) { throw new ErrorDeValidacion('Agregá al menos un producto.'); }
            var total = calcularTotal();
            var fiado = parseFloat(montoFiado.value) || 0;
            var campos = listaPagos.querySelectorAll('input[type="number"]');

            // Comodidad: si hay un solo pago sin monto y no se fía nada, se cobra el total con ese medio
            if (campos.length === 1 && campos[0].value === '' && fiado === 0) { campos[0].value = total; }
            // Si no se cargó ningún pago ni fiado, se cobra todo con el primer medio de pago (efectivo)
            if (campos.length === 0 && fiado === 0) {
                agregarPago();
                listaPagos.querySelector('input[type="number"]').value = total;
            }

            var pagos = [];
            listaPagos.querySelectorAll('.renglon-pago').forEach(function (renglon) {
                pagos.push({ id_medio_pago: renglon.querySelector('select').value, monto: parseFloat(renglon.querySelector('input').value) || 0 });
            });

            var idVenta = registrarVenta({
                carrito: carrito.map(function (producto) { return { id: producto.id, cantidad: producto.cantidad }; }),
                pagos: pagos, montoFiado: fiado, idCliente: document.getElementById('id_cliente').value
            });
            guardarMensaje('Venta registrada correctamente.');
            navegar('/ventas/ver?id=' + idVenta);
        });
    });

    mostrarCarrito();
}

// ---------------------------------------------------------------------------
// PANTALLA: LISTADO DE VENTAS (por defecto muestra las de hoy)
// ---------------------------------------------------------------------------
function pantallaListadoVentas(parametros, contenedor) {
    var fechaDesde = parametros.desde || hoyTexto();
    var fechaHasta = parametros.hasta || hoyTexto();

    var ventas = listar('venta', function (venta) {
        var dia = venta.fecha_venta.slice(0, 10);
        return dia >= fechaDesde && dia <= fechaHasta;
    }).sort(function (a, b) { return b.fecha_venta.localeCompare(a.fecha_venta) || b.id_venta - a.id_venta; });

    var filas = '';
    ventas.forEach(function (venta) {
        var cliente = venta.id_cliente ? obtener('cliente', venta.id_cliente) : null;
        var vendedor = obtener('usuario', venta.id_usuario);
        var factura = listar('factura', function (f) { return f.id_venta == venta.id_venta; })[0];
        filas += '<tr class="' + (venta.estado === 'ANULADA' ? 'fila-baja' : '') + '"><td>' + venta.id_venta + '</td>' +
            '<td>' + formatearFecha(venta.fecha_venta) + '</td><td>' + (cliente ? escapar(cliente.nombre_cliente) : 'Consumidor final') + '</td>' +
            '<td>' + escapar(vendedor ? vendedor.nombre : '') + '</td><td class="derecha">' + formatearDinero(venta.total) + '</td>' +
            '<td>' + etiquetaEstado(venta.estado) + '</td><td>' + (factura ? etiquetaEstado(factura.estado) : '-') + '</td>' +
            '<td><a class="boton boton-chico" href="#/ventas/ver?id=' + venta.id_venta + '">Ver</a></td></tr>';
    });
    if (ventas.length === 0) { filas = '<tr><td colspan="8">No hay ventas en esas fechas.</td></tr>'; }

    contenedor.innerHTML =
        '<h1>Ventas</h1><form class="filtros">' +
        '<div><label for="desde">Desde</label><input type="date" id="desde" name="desde" value="' + fechaDesde + '"></div>' +
        '<div><label for="hasta">Hasta</label><input type="date" id="hasta" name="hasta" value="' + fechaHasta + '"></div>' +
        '<div><button type="submit">Filtrar</button></div></form>' +
        '<div class="tabla-contenedor"><table class="tabla"><thead><tr><th>N°</th><th>Fecha</th><th>Cliente</th><th>Vendedor</th><th class="derecha">Total</th><th>Estado</th><th>Factura</th><th></th></tr></thead>' +
        '<tbody>' + filas + '</tbody></table></div>';
    activarFiltros(contenedor, '/ventas');
}

// ---------------------------------------------------------------------------
// PANTALLA: DETALLE DE UNA VENTA (productos, pagos, factura y botones)
// ---------------------------------------------------------------------------
function pantallaVerVenta(parametros, contenedor) {
    var venta = obtener('venta', parametros.id);
    if (!venta) {
        guardarMensaje('La venta no existe.', 'error');
        navegar('/ventas');
        return;
    }
    var cliente = venta.id_cliente ? obtener('cliente', venta.id_cliente) : null;
    var vendedor = obtener('usuario', venta.id_usuario);
    var renglones = listar('detalle_venta', function (d) { return d.id_venta == venta.id_venta; });
    var pagos = listar('pago', function (p) { return p.id_venta == venta.id_venta; });
    var montoFiado = sumar(listar('movimiento_credito', function (m) { return m.id_venta == venta.id_venta && m.tipo === 'FIADO'; }), 'monto');
    var factura = listar('factura', function (f) { return f.id_venta == venta.id_venta; })[0];

    var filasRenglones = '';
    renglones.forEach(function (renglon) {
        var producto = obtener('productos', renglon.id_producto);
        filasRenglones += '<tr><td>' + escapar(producto.descripcion) + '</td>' +
            '<td class="derecha">' + formatearCantidad(renglon.cantidad) + ' ' + escapar(producto.unidad_medida) + '</td>' +
            '<td class="derecha">' + formatearDinero(renglon.precio) + '</td><td class="derecha">' + formatearDinero(renglon.precio * renglon.cantidad) + '</td></tr>';
    });

    var listaPagos = '';
    pagos.forEach(function (pago) {
        listaPagos += '<li>' + escapar(obtener('medio_pago', pago.id_medio_pago).nombre) + ': ' + formatearDinero(pago.monto) + '</li>';
    });
    if (montoFiado > 0) { listaPagos += '<li>Fiado: ' + formatearDinero(montoFiado) + '</li>'; }

    var textoFactura = '<p>Todavía no se emitió factura.</p>';
    if (factura) {
        textoFactura = '<p>Estado: <strong>' + factura.estado + '</strong> - Factura ' + factura.tipo_factura + ' N° ' + numeroDeComprobante(factura) +
            (factura.cae ? '<br>CAE: ' + escapar(factura.cae) + ' (vence ' + formatearDia(factura.vencimiento_cae) + ')' : '') + '</p>';
    }

    var botones = '';
    if (venta.estado === 'COMPLETADA' && (!factura || factura.estado !== 'APROBADA')) {
        botones += '<button type="button" id="botonFacturar">' + (factura ? 'Reintentar factura' : 'Emitir factura electrónica') + '</button>';
    }
    botones += '<button type="button" class="boton-secundario" id="botonImprimir">Imprimir</button>';
    if (venta.estado === 'COMPLETADA' && tieneRol([ROL_DUENO, ROL_ADMINISTRACION])) {
        botones += '<button type="button" class="boton-peligro" id="botonAnular">Anular venta</button>';
    }
    botones += '<a class="boton boton-secundario" href="#/ventas/nueva">Nueva venta</a>';

    contenedor.innerHTML =
        '<h1>Venta N° ' + venta.id_venta + ' (' + venta.estado + ')</h1>' +
        '<div class="tarjeta">Fecha: ' + formatearFecha(venta.fecha_venta) + '<br>Cliente: ' + (cliente ? escapar(cliente.nombre_cliente) : 'Consumidor final') +
        '<br>Vendedor: ' + escapar(vendedor ? vendedor.nombre : '') + '</div>' +
        '<div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Producto</th><th class="derecha">Cantidad</th><th class="derecha">Precio</th><th class="derecha">Subtotal</th></tr></thead><tbody>' +
        filasRenglones + '<tr><th colspan="3" class="derecha">Total</th><th class="derecha">' + formatearDinero(venta.total) + '</th></tr></tbody></table></div>' +
        '<h2>2. ¿Cómo paga?</h2><ul>' + listaPagos + '</ul><h2>Factura electrónica</h2>' + textoFactura +
        '<div class="acciones no-imprimir">' + botones + '</div>';

    var botonFacturar = document.getElementById('botonFacturar');
    if (botonFacturar) {
        botonFacturar.addEventListener('click', function () {
            ejecutarYRedibujar(function () { return emitirFactura(venta.id_venta); });
        });
    }
    document.getElementById('botonImprimir').addEventListener('click', function () { window.print(); });
    var botonAnular = document.getElementById('botonAnular');
    if (botonAnular) {
        botonAnular.addEventListener('click', function () {
            if (confirm('¿Seguro que querés anular esta venta?')) {
                ejecutarYRedibujar(function () { return anularVenta(venta.id_venta); });
            }
        });
    }
}
