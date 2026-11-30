// Todo lo de productos: lista, alta y edición, precios masivos, faltantes y rubros (RF-05 a RF-08, RF-12).

// ---------------------------------------------------------------------------
// LISTADO DE PRODUCTOS con su stock y precio vigente (CU-06 Consultar stock y precios).
// Todos pueden consultar; solo dueño y administración pueden modificar.
// ---------------------------------------------------------------------------
function pantallaListadoProductos(parametros, contenedor) {
    var puedeModificar = tieneRol([ROL_DUENO, ROL_ADMINISTRACION]);
    var texto = (parametros.texto || '').trim();
    var idRubro = Number(parametros.id_rubro) || 0;
    var verBajas = parametros.ver_bajas !== undefined;

    // Aplicamos los filtros: texto, rubro y si se muestran los dados de baja
    var productos = productosConPrecio(function (producto) {
        if (texto !== '' && producto.descripcion.toLowerCase().indexOf(texto.toLowerCase()) === -1 && producto.codigo_barras !== texto) { return false; }
        if (idRubro > 0 && producto.id_rubro !== idRubro) { return false; }
        if (!verBajas && !producto.activo) { return false; }
        return true;
    }).slice(0, 300);

    var filas = '';
    productos.forEach(function (producto) {
        filas += '<tr class="' + (producto.activo ? '' : 'fila-baja') + '"><td>' + escapar(producto.codigo_barras) + '</td>' +
            '<td>' + escapar(producto.descripcion) + '</td><td>' + escapar(producto.nombre_rubro) + '</td>' +
            '<td class="derecha ' + (producto.stock <= producto.stock_minimo ? 'alerta' : '') + '">' + formatearCantidad(producto.stock) + ' ' + escapar(producto.unidad_medida) + '</td>' +
            '<td class="derecha">' + formatearCantidad(producto.stock_minimo) + '</td>' +
            '<td class="derecha">' + (producto.precio_venta !== null ? formatearDinero(producto.precio_venta) : 'Sin precio') + '</td>';
        if (puedeModificar) {
            filas += '<td class="derecha">' + (producto.precio_costo !== null ? formatearDinero(producto.precio_costo) : '-') + '</td><td>' +
                '<a class="boton boton-chico" href="#/productos/formulario?id=' + producto.id_productos + '">Editar</a> ' +
                '<button type="button" class="boton-chico boton-baja ' + (producto.activo ? 'boton-peligro' : '') + '" data-id="' + producto.id_productos + '">' +
                (producto.activo ? 'Dar de baja' : 'Reactivar') + '</button></td>';
        }
        filas += '</tr>';
    });
    if (productos.length === 0) { filas = '<tr><td colspan="8">No se encontraron productos.</td></tr>'; }

    contenedor.innerHTML =
        '<h1>Productos</h1><form class="filtros">' +
        '<div><label for="texto">Buscar</label><input type="text" id="texto" name="texto" value="' + escapar(texto) + '" placeholder="Nombre o código de barras"></div>' +
        '<div><label for="id_rubro">Rubro</label><select id="id_rubro" name="id_rubro"><option value="0">Todos</option>' + opciones(listar('rubro'), 'id_rubro', 'nombre_rubro', idRubro) + '</select></div>' +
        '<div class="casilla"><label><input type="checkbox" name="ver_bajas" ' + (verBajas ? 'checked' : '') + '> Ver dados de baja</label></div>' +
        '<div><button type="submit">Buscar</button></div></form>' +
        (puedeModificar ? '<div class="acciones no-imprimir"><a class="boton boton-exito" href="#/productos/formulario">+ Nuevo producto</a>' +
            '<a class="boton boton-secundario" href="#/productos/precios">Actualizar precios</a>' +
            '<a class="boton boton-secundario" href="#/productos/faltantes">Lista de faltantes</a>' +
            '<a class="boton boton-secundario" href="#/productos/rubros">Rubros</a></div>' : '') +
        '<div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Código</th><th>Descripción</th><th>Rubro</th><th class="derecha">Stock</th><th class="derecha">Mínimo</th><th class="derecha">Precio venta</th>' +
        (puedeModificar ? '<th class="derecha">Costo</th><th></th>' : '') + '</tr></thead><tbody>' + filas + '</tbody></table></div>';

    activarFiltros(contenedor, '/productos');

    // Dar de baja (o reactivar) un producto. No se borra nunca, así se conserva el historial de ventas.
    alHacerClic(contenedor, '.boton-baja', function (boton) {
        var producto = obtener('productos', boton.dataset.id);
        actualizar('productos', producto.id_productos, { activo: !producto.activo });
        guardarMensaje('Se cambió el estado del producto.');
        redibujar();
    });
}

// ---------------------------------------------------------------------------
// FORMULARIO para crear o editar un producto (RF-07).
// Los precios se guardan en el historial cuando se cargan o cuando cambian.
// ---------------------------------------------------------------------------
function pantallaFormularioProducto(parametros, contenedor) {
    var idProducto = Number(parametros.id) || 0;
    var producto = { codigo_barras: '', descripcion: '', id_rubro: 0, id_proveedor: 0, unidad_medida: 'unidad',
                     permite_decimal: false, stock: 0, stock_minimo: 0, precio_costo: '', precio_venta: '' };

    // Si estamos editando, cargamos los datos del producto
    if (idProducto > 0) {
        var encontrado = productosConPrecio(function (fila) { return fila.id_productos === idProducto; })[0];
        if (!encontrado) {
            guardarMensaje('El producto no existe.', 'error');
            navegar('/productos');
            return;
        }
        producto = encontrado;
    }
    var titulo = idProducto > 0 ? 'Editar producto' : 'Nuevo producto';

    contenedor.innerHTML =
        '<h1>' + titulo + '</h1><form class="formulario" id="formularioProducto">' +
        '<label for="codigo_barras">Código de barras</label><input type="text" id="codigo_barras" name="codigo_barras" value="' + escapar(producto.codigo_barras) + '">' +
        '<label for="descripcion">Descripción</label><input type="text" id="descripcion" name="descripcion" required value="' + escapar(producto.descripcion) + '">' +
        '<label for="id_rubro">Rubro</label><select id="id_rubro" name="id_rubro" required>' + opciones(listar('rubro'), 'id_rubro', 'nombre_rubro', producto.id_rubro) + '</select>' +
        '<label for="id_proveedor">Proveedor</label><select id="id_proveedor" name="id_proveedor"><option value="">Sin proveedor</option>' +
            opciones(listar('proveedor'), 'id_proveedor', 'razon_social', producto.id_proveedor) + '</select>' +
        '<label for="unidad_medida">Unidad de medida (unidad, kg, metro, litro...)</label><input type="text" id="unidad_medida" name="unidad_medida" required value="' + escapar(producto.unidad_medida) + '">' +
        '<div class="casilla"><label><input type="checkbox" name="permite_decimal" ' + (producto.permite_decimal ? 'checked' : '') + '> Se vende por peso o medida (permite decimales)</label></div>' +
        '<label for="stock">Stock actual</label><input type="number" id="stock" name="stock" min="0" step="0.001" value="' + producto.stock + '">' +
        '<label for="stock_minimo">Stock mínimo (avisa cuando se llega a este valor)</label><input type="number" id="stock_minimo" name="stock_minimo" min="0" step="0.001" value="' + producto.stock_minimo + '">' +
        '<label for="precio_costo">Precio de costo</label><input type="number" id="precio_costo" name="precio_costo" min="0" step="0.01" required value="' + producto.precio_costo + '">' +
        '<label for="precio_venta">Precio de venta</label><input type="number" id="precio_venta" name="precio_venta" min="0" step="0.01" required value="' + producto.precio_venta + '">' +
        '<div class="acciones"><button type="submit">Guardar</button><a class="boton boton-secundario" href="#/productos">Cancelar</a></div></form>';

    document.getElementById('formularioProducto').addEventListener('submit', function (evento) {
        evento.preventDefault();
        intentar(function () {
            var datos = datosDelFormulario(evento.target);
            var codigoBarras = datos.codigo_barras.trim() === '' ? null : datos.codigo_barras.trim();   // vacío = sin código
            var precioCosto = Number(datos.precio_costo), precioVenta = Number(datos.precio_venta);

            if (datos.descripcion.trim() === '' || datos.unidad_medida.trim() === '') {
                throw new ErrorDeValidacion('Completá la descripción, el rubro y la unidad de medida.');
            }
            // El código de barras no se puede repetir
            var repetido = codigoBarras !== null && listar('productos', function (fila) {
                return fila.codigo_barras === codigoBarras && fila.id_productos !== idProducto;
            }).length > 0;
            if (repetido) { throw new ErrorDeValidacion('Ese código de barras ya está usado por otro producto.'); }

            var campos = {
                codigo_barras: codigoBarras, descripcion: datos.descripcion.trim(), id_rubro: Number(datos.id_rubro),
                id_proveedor: datos.id_proveedor === '' ? null : Number(datos.id_proveedor), unidad_medida: datos.unidad_medida.trim(),
                permite_decimal: datos.permite_decimal !== undefined, stock: Number(datos.stock) || 0, stock_minimo: Number(datos.stock_minimo) || 0
            };

            ejecutarTransaccion(function () {
                if (idProducto > 0) {
                    actualizar('productos', idProducto, campos);
                    // Solo guardamos un precio nuevo si cambió alguno de los dos
                    var precioActual = precioVigente(idProducto);
                    if (!precioActual || precioActual.precio_costo !== precioCosto || precioActual.precio_venta !== precioVenta) {
                        guardarPrecioNuevo(idProducto, precioCosto, precioVenta);
                    }
                } else {
                    campos.activo = true;
                    var nuevo = insertar('productos', campos);
                    guardarPrecioNuevo(nuevo.id_productos, precioCosto, precioVenta);
                }
            });
            guardarMensaje('Producto guardado correctamente.');
            navegar('/productos');
        });
    });
}

// ---------------------------------------------------------------------------
// ACTUALIZACIÓN MASIVA DE PRECIOS (RF-08): sube o baja un porcentaje a los productos de un rubro y/o proveedor.
// Para cada producto se agrega un precio nuevo al historial (el anterior no se pierde).
// ---------------------------------------------------------------------------
function pantallaPreciosMasivo(parametros, contenedor) {
    contenedor.innerHTML =
        '<h1>Actualizar precios en forma masiva</h1>' +
        '<p>Elegí a qué productos se aplica (si dejás "Todos" en ambos, se actualizan todos los productos activos).</p>' +
        '<form class="formulario" id="formularioPrecios">' +
        '<label for="id_rubro">Rubro</label><select id="id_rubro" name="id_rubro"><option value="0">Todos</option>' + opciones(listar('rubro'), 'id_rubro', 'nombre_rubro', 0) + '</select>' +
        '<label for="id_proveedor">Proveedor</label><select id="id_proveedor" name="id_proveedor"><option value="0">Todos</option>' + opciones(listar('proveedor'), 'id_proveedor', 'razon_social', 0) + '</select>' +
        '<label for="porcentaje">Porcentaje (10 = sube 10%, -5 = baja 5%)</label><input type="number" id="porcentaje" name="porcentaje" step="0.01" required>' +
        '<div class="casilla"><label><input type="checkbox" name="cambiar_costo" checked> Cambiar también el precio de costo</label></div>' +
        '<div class="acciones"><button type="submit">Aplicar</button><a class="boton boton-secundario" href="#/productos">Volver</a></div></form>';

    document.getElementById('formularioPrecios').addEventListener('submit', function (evento) {
        evento.preventDefault();
        intentar(function () {
            var datos = datosDelFormulario(evento.target);
            var porcentaje = Number(datos.porcentaje);
            if (!porcentaje) { throw new ErrorDeValidacion('Escribí un porcentaje distinto de cero (usá negativo para bajar).'); }
            if (!confirm('¿Aplicar el cambio de precios?')) { return; }

            // Buscamos los productos activos que coinciden con el rubro/proveedor elegidos
            var productos = productosConPrecio(function (producto) {
                return producto.activo && producto.precio_venta !== null &&
                    (Number(datos.id_rubro) === 0 || producto.id_rubro === Number(datos.id_rubro)) &&
                    (Number(datos.id_proveedor) === 0 || producto.id_proveedor === Number(datos.id_proveedor));
            });
            var factor = 1 + porcentaje / 100;
            ejecutarTransaccion(function () {
                productos.forEach(function (producto) {
                    var nuevoCosto = datos.cambiar_costo !== undefined ? redondear(producto.precio_costo * factor) : producto.precio_costo;
                    guardarPrecioNuevo(producto.id_productos, nuevoCosto, redondear(producto.precio_venta * factor));
                });
            });
            guardarMensaje('Se actualizaron los precios de ' + productos.length + ' producto(s).');
            redibujar();
        });
    });
}

// ---------------------------------------------------------------------------
// LISTA DE FALTANTES (RF-12): productos con stock igual o menor al mínimo, ordenados por proveedor.
// ---------------------------------------------------------------------------
function pantallaFaltantes(parametros, contenedor) {
    var faltantes = productosConStockBajo().map(function (producto) {
        var proveedor = producto.id_proveedor ? obtener('proveedor', producto.id_proveedor) : null;
        return Object.assign({}, producto, { nombre_proveedor: proveedor ? proveedor.razon_social : 'Sin proveedor' });
    }).sort(function (a, b) { return a.nombre_proveedor.localeCompare(b.nombre_proveedor) || a.descripcion.localeCompare(b.descripcion); });

    var filas = '';
    faltantes.forEach(function (faltante) {
        filas += '<tr><td>' + escapar(faltante.nombre_proveedor) + '</td><td>' + escapar(faltante.descripcion) + '</td>' +
            '<td class="derecha alerta">' + formatearCantidad(faltante.stock) + ' ' + escapar(faltante.unidad_medida) + '</td>' +
            '<td class="derecha">' + formatearCantidad(faltante.stock_minimo) + '</td><td>' +
            (faltante.id_proveedor ? '<a class="boton boton-chico" href="#/compras/nueva?id_proveedor=' + faltante.id_proveedor + '">Hacer pedido</a>' : '') + '</td></tr>';
    });
    if (faltantes.length === 0) { filas = '<tr><td colspan="5">No hay productos con stock bajo.</td></tr>'; }

    contenedor.innerHTML =
        '<h1>Lista de faltantes</h1><div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Proveedor</th><th>Producto</th><th class="derecha">Stock</th><th class="derecha">Mínimo</th><th></th></tr></thead>' +
        '<tbody>' + filas + '</tbody></table></div><div class="acciones no-imprimir"><button type="button" id="botonImprimir">Imprimir lista</button></div>';
    document.getElementById('botonImprimir').addEventListener('click', function () { window.print(); });
}

// ---------------------------------------------------------------------------
// RUBROS (Ferretería, Limpieza, Librería...) y formulario para agregar uno nuevo
// ---------------------------------------------------------------------------
function pantallaRubros(parametros, contenedor) {
    var filas = '';
    listar('rubro').sort(function (a, b) { return a.nombre_rubro.localeCompare(b.nombre_rubro); }).forEach(function (rubro) {
        var cantidad = listar('productos', function (producto) { return producto.id_rubro === rubro.id_rubro; }).length;
        filas += '<tr><td>' + escapar(rubro.nombre_rubro) + '</td><td class="derecha">' + cantidad + '</td></tr>';
    });

    contenedor.innerHTML =
        '<h1>Rubros</h1><form class="formulario" id="formularioRubro"><label for="nombre_rubro">Nuevo rubro</label>' +
        '<input type="text" id="nombre_rubro" name="nombre_rubro" required><div class="acciones"><button type="submit">Agregar</button>' +
        '<a class="boton boton-secundario" href="#/productos">Volver</a></div></form>' +
        '<h2>Rubros cargados</h2><div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Rubro</th><th class="derecha">Productos</th></tr></thead><tbody>' + filas + '</tbody></table></div>';

    document.getElementById('formularioRubro').addEventListener('submit', function (evento) {
        evento.preventDefault();
        intentar(function () {
            var nombre = datosDelFormulario(evento.target).nombre_rubro.trim();
            if (nombre === '') { throw new ErrorDeValidacion('Escribí el nombre del rubro.'); }
            if (listar('rubro', function (rubro) { return rubro.nombre_rubro.toLowerCase() === nombre.toLowerCase(); }).length > 0) {
                throw new ErrorDeValidacion('Ese rubro ya existe.');
            }
            insertar('rubro', { nombre_rubro: nombre });
            guardarMensaje('Rubro agregado.');
            redibujar();
        });
    });
}
