// Consultas que usamos en varias pantallas (equivalen a las vistas y consultas del script SQL).

// Último precio cargado de un producto (el precio vigente). El resto queda como historial.
function precioVigente(idProducto) {
    var precios = listar('precio', function (precio) { return precio.id_producto == idProducto; });
    precios.sort(function (a, b) {
        return b.fecha_desde.localeCompare(a.fecha_desde) || b.id_precio - a.id_precio;
    });
    return precios.length > 0 ? precios[0] : null;
}

// Agrega un precio nuevo para un producto (el anterior queda como historial)
function guardarPrecioNuevo(idProducto, precioCosto, precioVenta) {
    insertar('precio', { id_producto: idProducto, precio_costo: precioCosto, precio_venta: precioVenta, fecha_desde: ahora() });
}

// Devuelve los productos con el nombre del rubro y el precio vigente.
// Se puede pasar una función de filtro. Salen ordenados por descripción.
function productosConPrecio(filtro) {
    var lista = listar('productos').map(function (producto) {
        var precio = precioVigente(producto.id_productos);
        var rubro = obtener('rubro', producto.id_rubro);
        return Object.assign({}, producto, {
            nombre_rubro: rubro ? rubro.nombre_rubro : '',
            precio_costo: precio ? precio.precio_costo : null,
            precio_venta: precio ? precio.precio_venta : null
        });
    });
    if (filtro) { lista = lista.filter(filtro); }
    lista.sort(function (a, b) { return a.descripcion.localeCompare(b.descripcion); });
    return lista;
}

// Productos activos con stock igual o menor al mínimo (vista v_stock_bajo)
function productosConStockBajo() {
    return listar('productos', function (producto) { return producto.activo && producto.stock <= producto.stock_minimo; });
}

// Saldo de un cliente: lo fiado menos lo cobrado (vista v_saldo_cliente)
function saldoCliente(idCliente) {
    var saldo = 0;
    listar('movimiento_credito', function (movimiento) { return movimiento.id_cliente == idCliente; }).forEach(function (movimiento) {
        saldo += movimiento.tipo === 'FIADO' ? movimiento.monto : -movimiento.monto;
    });
    return redondear(saldo);
}

// Clientes con su saldo
function clientesConSaldo() {
    return listar('cliente').map(function (cliente) {
        return Object.assign({}, cliente, { saldo: saldoCliente(cliente.id_cliente) });
    });
}

// Busca productos para la pantalla de venta: por código de barras exacto o por parte de la descripción.
// Solo productos activos y con precio.
function buscarProductosParaVenta(texto) {
    var buscado = texto.trim().toLowerCase();
    if (buscado === '') { return []; }
    return productosConPrecio(function (producto) {
        return producto.activo && producto.precio_venta !== null &&
            (producto.codigo_barras === texto.trim() || producto.descripcion.toLowerCase().indexOf(buscado) !== -1);
    }).slice(0, 10);
}
