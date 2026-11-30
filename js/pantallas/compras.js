// Proveedores y compras (RF-11, CU-09). Una compra se guarda como PENDIENTE y, cuando llega la mercadería,
// se marca como RECIBIDA: ahí recién se suma el stock y se actualiza el costo.

// ---------------------------------------------------------------------------
// PROVEEDORES: lista y formulario para agregar o editar uno
// ---------------------------------------------------------------------------
function pantallaProveedores(parametros, contenedor) {
    var idEditar = Number(parametros.id) || 0;
    var proveedorEditado = (idEditar > 0 ? obtener('proveedor', idEditar) : null) || { razon_social: '', cuit: '', telefono: '' };
    var editando = proveedorEditado.id_proveedor !== undefined;

    var filas = '';
    listar('proveedor').sort(function (a, b) { return a.razon_social.localeCompare(b.razon_social); }).forEach(function (proveedor) {
        filas += '<tr><td>' + escapar(proveedor.razon_social) + '</td><td>' + escapar(proveedor.cuit) + '</td><td>' + escapar(proveedor.telefono) + '</td><td>' +
            '<a class="boton boton-chico boton-secundario" href="#/compras/proveedores?id=' + proveedor.id_proveedor + '">Editar</a> ' +
            '<a class="boton boton-chico" href="#/compras/nueva?id_proveedor=' + proveedor.id_proveedor + '">Hacer pedido</a></td></tr>';
    });
    if (filas === '') { filas = '<tr><td colspan="4">Todavía no hay proveedores.</td></tr>'; }

    contenedor.innerHTML =
        '<h1>Proveedores</h1><form class="formulario" id="formularioProveedor"><h2>' + (editando ? 'Editar proveedor' : 'Nuevo proveedor') + '</h2>' +
        '<label for="razon_social">Nombre o razón social</label><input type="text" id="razon_social" name="razon_social" required value="' + escapar(proveedorEditado.razon_social) + '">' +
        '<label for="cuit">CUIT</label><input type="text" id="cuit" name="cuit" value="' + escapar(proveedorEditado.cuit) + '">' +
        '<label for="telefono">Teléfono</label><input type="text" id="telefono" name="telefono" value="' + escapar(proveedorEditado.telefono) + '">' +
        '<div class="acciones"><button type="submit">Guardar</button>' + (editando ? '<a class="boton boton-secundario" href="#/compras/proveedores">Cancelar</a>' : '') + '</div></form>' +
        '<h2>Proveedores cargados</h2><div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Proveedor</th><th>CUIT</th><th>Teléfono</th><th></th></tr></thead><tbody>' + filas + '</tbody></table></div>';

    document.getElementById('formularioProveedor').addEventListener('submit', function (evento) {
        evento.preventDefault();
        intentar(function () {
            var datos = datosDelFormulario(evento.target);
            var cuit = datos.cuit.trim() === '' ? null : datos.cuit.trim();   // vacío = sin CUIT (el CUIT no se puede repetir)
            if (datos.razon_social.trim() === '') { throw new ErrorDeValidacion('Escribí el nombre del proveedor.'); }
            if (cuit !== null && listar('proveedor', function (p) { return p.cuit === cuit && p.id_proveedor !== idEditar; }).length > 0) {
                throw new ErrorDeValidacion('No se pudo guardar. Revisá que el CUIT no esté repetido.');
            }
            var campos = { razon_social: datos.razon_social.trim(), cuit: cuit, telefono: datos.telefono.trim() };
            if (editando) { actualizar('proveedor', idEditar, campos); } else { insertar('proveedor', campos); }
            guardarMensaje('Proveedor guardado.');
            navegar('/compras/proveedores');
        });
    });
}

// ---------------------------------------------------------------------------
// NUEVA COMPRA: armar un pedido a un proveedor (agregando renglones de producto, cantidad y costo)
// ---------------------------------------------------------------------------
function pantallaNuevaCompra(parametros, contenedor) {
    var productos = productosConPrecio(function (producto) { return producto.activo; });

    contenedor.innerHTML =
        '<h1>Nueva compra a proveedor</h1><form id="formularioCompra" class="formulario" style="max-width: 900px;">' +
        '<label for="id_proveedor">Proveedor</label><select id="id_proveedor" name="id_proveedor" required><option value="">Elegí un proveedor</option>' +
            opciones(listar('proveedor'), 'id_proveedor', 'razon_social', parametros.id_proveedor || '') + '</select>' +
        '<h2>Productos</h2><div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Producto</th><th>Cantidad</th><th>Costo unitario</th><th></th></tr></thead>' +
        '<tbody id="renglonesCompra"></tbody></table></div>' +
        '<button type="button" id="botonAgregarRenglon" class="boton-secundario boton-chico">+ Agregar producto</button>' +
        '<div class="acciones"><button type="submit">Guardar pedido</button><a class="boton boton-secundario" href="#/compras">Cancelar</a></div></form>';

    var renglonesCompra = document.getElementById('renglonesCompra');

    // Agrega un renglón vacío a la tabla
    function agregarRenglon() {
        var fila = document.createElement('tr');
        fila.innerHTML = '<td><select>' + opciones(productos, 'id_productos', 'descripcion', '') + '</select></td>' +
            '<td><input type="number" min="0.001" step="0.001" value="1"></td><td><input type="number" min="0" step="0.01"></td>' +
            '<td><button type="button" class="boton-peligro boton-chico">Quitar</button></td>';
        var selectorProducto = fila.querySelector('select');
        var campoCosto = fila.querySelectorAll('input')[1];

        // Al elegir un producto, se completa solo el costo actual
        function completarCosto() {
            var producto = productos.find(function (fila) { return fila.id_productos == selectorProducto.value; });
            campoCosto.value = producto && producto.precio_costo !== null ? producto.precio_costo : 0;
        }
        selectorProducto.addEventListener('change', completarCosto);
        fila.querySelector('button').addEventListener('click', function () { fila.remove(); });
        completarCosto();
        renglonesCompra.appendChild(fila);
    }

    document.getElementById('botonAgregarRenglon').addEventListener('click', agregarRenglon);
    agregarRenglon();   // dejamos un renglón vacío para empezar a cargar

    // Guarda el pedido como PENDIENTE. El stock todavía no cambia: se suma cuando llega la mercadería.
    document.getElementById('formularioCompra').addEventListener('submit', function (evento) {
        evento.preventDefault();
        intentar(function () {
            var idProveedor = Number(document.getElementById('id_proveedor').value);
            var renglones = [];
            renglonesCompra.querySelectorAll('tr').forEach(function (fila) {
                renglones.push({
                    id_producto: Number(fila.querySelector('select').value),
                    cantidad: Number(fila.querySelectorAll('input')[0].value) || 0,
                    costo_unitario: Number(fila.querySelectorAll('input')[1].value) || 0
                });
            });
            if (!idProveedor || renglones.length === 0) { throw new ErrorDeValidacion('Elegí un proveedor y agregá al menos un producto.'); }
            renglones.forEach(function (renglon) {
                if (renglon.cantidad <= 0 || renglon.costo_unitario < 0 || !renglon.id_producto) { throw new ErrorDeValidacion('Hay una cantidad o un costo inválido.'); }
            });

            var idCompra = ejecutarTransaccion(function () {
                var total = 0;
                renglones.forEach(function (renglon) { total += redondear(renglon.cantidad * renglon.costo_unitario); });
                var compra = insertar('compra', { id_proveedor: idProveedor, fecha: ahora(), total: redondear(total), estado: 'PENDIENTE' });
                renglones.forEach(function (renglon) {
                    insertar('detalle_compra', { id_compra: compra.id_compra, id_producto: renglon.id_producto, cantidad: renglon.cantidad, costo_unitario: renglon.costo_unitario });
                });
                return compra.id_compra;
            });
            guardarMensaje('Pedido guardado. Cuando llegue la mercadería, marcalo como recibido.');
            navegar('/compras/ver?id=' + idCompra);
        });
    });
}

// ---------------------------------------------------------------------------
// LISTADO DE COMPRAS (primero las pendientes)
// ---------------------------------------------------------------------------
function pantallaListadoCompras(parametros, contenedor) {
    var compras = listar('compra').sort(function (a, b) {
        var recibidaA = a.estado === 'RECIBIDA' ? 1 : 0, recibidaB = b.estado === 'RECIBIDA' ? 1 : 0;
        return recibidaA - recibidaB || b.fecha.localeCompare(a.fecha);
    });
    var filas = '';
    compras.forEach(function (compra) {
        filas += '<tr><td>' + compra.id_compra + '</td><td>' + formatearFecha(compra.fecha) + '</td><td>' + escapar(obtener('proveedor', compra.id_proveedor).razon_social) + '</td>' +
            '<td class="derecha">' + formatearDinero(compra.total) + '</td><td>' + etiquetaEstado(compra.estado) + '</td>' +
            '<td><a class="boton boton-chico" href="#/compras/ver?id=' + compra.id_compra + '">Ver</a></td></tr>';
    });
    if (compras.length === 0) { filas = '<tr><td colspan="6">Todavía no hay compras.</td></tr>'; }

    contenedor.innerHTML =
        '<h1>Compras a proveedores</h1><div class="acciones"><a class="boton boton-exito" href="#/compras/nueva">+ Nueva compra</a><a class="boton boton-secundario" href="#/compras/proveedores">Proveedores</a></div>' +
        '<div class="tabla-contenedor"><table class="tabla"><thead><tr><th>N°</th><th>Fecha</th><th>Proveedor</th><th class="derecha">Total</th><th>Estado</th><th></th></tr></thead>' +
        '<tbody>' + filas + '</tbody></table></div>';
}

// ---------------------------------------------------------------------------
// RECIBIR UNA COMPRA: suma la cantidad al stock de cada producto y, si el costo cambió,
// guarda un precio nuevo en el historial (manteniendo el precio de venta que ya tenía).
// ---------------------------------------------------------------------------
function recibirCompra(idCompra) {
    ejecutarTransaccion(function () {
        var compra = obtener('compra', idCompra);
        if (!compra || compra.estado !== 'PENDIENTE') { throw new ErrorDeValidacion('Esta compra no está pendiente.'); }

        listar('detalle_compra', function (d) { return d.id_compra == idCompra; }).forEach(function (renglon) {
            // Sumamos el stock
            var producto = obtener('productos', renglon.id_producto);
            actualizar('productos', producto.id_productos, { stock: redondearCantidad(producto.stock + renglon.cantidad) });
            // Si el costo cambió, guardamos un precio nuevo con el mismo precio de venta
            var precioActual = precioVigente(renglon.id_producto);
            if (precioActual && precioActual.precio_costo !== renglon.costo_unitario) {
                guardarPrecioNuevo(renglon.id_producto, renglon.costo_unitario, precioActual.precio_venta);
            }
        });
        actualizar('compra', idCompra, { estado: 'RECIBIDA' });
    });
    return 'Compra recibida. El stock fue actualizado.';
}

// ---------------------------------------------------------------------------
// DETALLE DE UNA COMPRA. Si está pendiente, se puede marcar como recibida.
// ---------------------------------------------------------------------------
function pantallaVerCompra(parametros, contenedor) {
    var compra = obtener('compra', parametros.id);
    if (!compra) {
        guardarMensaje('La compra no existe.', 'error');
        navegar('/compras');
        return;
    }
    var filas = '';
    listar('detalle_compra', function (d) { return d.id_compra == compra.id_compra; }).forEach(function (renglon) {
        var producto = obtener('productos', renglon.id_producto);
        filas += '<tr><td>' + escapar(producto.descripcion) + '</td><td class="derecha">' + formatearCantidad(renglon.cantidad) + ' ' + escapar(producto.unidad_medida) + '</td>' +
            '<td class="derecha">' + formatearDinero(renglon.costo_unitario) + '</td><td class="derecha">' + formatearDinero(renglon.cantidad * renglon.costo_unitario) + '</td></tr>';
    });

    contenedor.innerHTML =
        '<h1>Compra N° ' + compra.id_compra + ' (' + compra.estado + ')</h1>' +
        '<div class="tarjeta">Proveedor: ' + escapar(obtener('proveedor', compra.id_proveedor).razon_social) + '<br>Fecha: ' + formatearFecha(compra.fecha) + '</div>' +
        '<div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Producto</th><th class="derecha">Cantidad</th><th class="derecha">Costo unitario</th><th class="derecha">Subtotal</th></tr></thead><tbody>' + filas +
        '<tr><th colspan="3" class="derecha">Total</th><th class="derecha">' + formatearDinero(compra.total) + '</th></tr></tbody></table></div>' +
        '<div class="acciones no-imprimir">' + (compra.estado === 'PENDIENTE' ? '<button type="button" id="botonRecibir">Marcar como recibida</button>' : '') +
        '<a class="boton boton-secundario" href="#/compras">Volver</a></div>';

    var botonRecibir = document.getElementById('botonRecibir');
    if (botonRecibir) {
        botonRecibir.addEventListener('click', function () {
            if (confirm('¿Llegó la mercadería? Se va a sumar al stock.')) {
                ejecutarYRedibujar(function () { return recibirCompra(compra.id_compra); });
            }
        });
    }
}
