// Datos de ejemplo para poder probar el sistema sin cargar nada a mano (se usan desde la pantalla de instalación).
// Crea usuarios, proveedores, productos con precios, clientes y unas ventas de los últimos días.

function cargarDatosDeDemostracion() {
    borrarBaseDeDatos();
    var sucursal = listar('sucursal')[0];

    // Usuarios de prueba, uno por cada rol
    var usuarios = [
        { nombre: 'dueno', contrasena: 'dueno123', rol: ROL_DUENO },
        { nombre: 'administracion', contrasena: 'admin123', rol: ROL_ADMINISTRACION },
        { nombre: 'mostrador', contrasena: 'mostrador123', rol: ROL_MOSTRADOR }
    ];
    var dueno = null;
    usuarios.forEach(function (datos) {
        var fila = insertar('usuario', { nombre: datos.nombre, contrasena_hash: calcularHash(datos.contrasena), rol: datos.rol, id_sucursal: sucursal.id_sucursal, activo: true });
        if (datos.rol === ROL_DUENO) { dueno = fila; }
    });

    // Proveedores
    var idProveedor = {};
    [['Ferretería Industrial SA', '30-70123456-1', '11 4000-1111'], ['Distribuidora Limpiex', '30-71234567-8', '11 4000-2222'], ['Papelera del Sur', '30-72345678-5', '11 4000-3333']]
        .forEach(function (datos) {
            idProveedor[datos[0]] = insertar('proveedor', { razon_social: datos[0], cuit: datos[1], telefono: datos[2] }).id_proveedor;
        });

    // Productos: [código, descripción, rubro, proveedor, unidad, decimal, stock, mínimo, costo, venta]
    var productos = [
        ['7790001000011', 'Martillo 500 g', 'Ferretería', 'Ferretería Industrial SA', 'unidad', false, 12, 4, 4500, 7200],
        ['7790001000012', 'Destornillador Phillips', 'Ferretería', 'Ferretería Industrial SA', 'unidad', false, 20, 5, 2100, 3500],
        ['7790001000013', 'Cinta métrica 5 m', 'Ferretería', 'Ferretería Industrial SA', 'unidad', false, 8, 3, 1800, 3000],
        ['7790001000014', 'Pegamento epoxi', 'Ferretería', 'Ferretería Industrial SA', 'unidad', false, 3, 5, 1500, 2600],
        ['7790001000015', 'Clavos 2 pulgadas (por kg)', 'Ferretería', 'Ferretería Industrial SA', 'kg', true, 25, 5, 1900, 3200],
        ['7790001000016', 'Cable unipolar 1,5 mm (por metro)', 'Ferretería', 'Ferretería Industrial SA', 'metro', true, 150, 30, 350, 580],
        ['7790002000021', 'Lavandina 1 L', 'Limpieza', 'Distribuidora Limpiex', 'unidad', false, 30, 10, 700, 1200],
        ['7790002000022', 'Detergente 750 ml', 'Limpieza', 'Distribuidora Limpiex', 'unidad', false, 24, 8, 900, 1500],
        ['7790002000023', 'Trapo de piso', 'Limpieza', 'Distribuidora Limpiex', 'unidad', false, 15, 5, 600, 1000],
        ['7790002000024', 'Jabón en polvo 800 g', 'Limpieza', 'Distribuidora Limpiex', 'unidad', false, 4, 6, 2200, 3600],
        ['7790003000031', 'Cuaderno A4 tapa dura', 'Librería', 'Papelera del Sur', 'unidad', false, 40, 10, 1400, 2400],
        ['7790003000032', 'Lapicera azul', 'Librería', 'Papelera del Sur', 'unidad', false, 100, 30, 250, 450],
        ['7790003000033', 'Resma A4 500 hojas', 'Librería', 'Papelera del Sur', 'unidad', false, 10, 4, 6500, 9800],
        ['7790003000034', 'Cartulina de color', 'Librería', 'Papelera del Sur', 'unidad', false, 60, 20, 150, 300]
    ];
    var idRubro = {};
    listar('rubro').forEach(function (rubro) { idRubro[rubro.nombre_rubro] = rubro.id_rubro; });
    var idsProductos = [];
    productos.forEach(function (datos) {
        var producto = insertar('productos', {
            codigo_barras: datos[0], descripcion: datos[1], id_rubro: idRubro[datos[2]], id_proveedor: idProveedor[datos[3]],
            unidad_medida: datos[4], permite_decimal: datos[5], stock: datos[6], stock_minimo: datos[7], activo: true
        });
        insertar('precio', { id_producto: producto.id_productos, precio_costo: datos[8], precio_venta: datos[9], fecha_desde: hoyTexto(30) + ' 08:00:00' });
        idsProductos.push(producto.id_productos);
    });

    // Clientes
    var idsClientes = [];
    [['María González', '11 5555-0001', '', 50000], ['Pedro Sánchez', '11 5555-0002', '', 30000],
     ['Constructora Ruiz SRL', '11 5555-0003', '30-65432198-7', 50000], ['Laura Díaz', '11 5555-0004', '', 10000]]
        .forEach(function (datos) {
            idsClientes.push(insertar('cliente', { nombre_cliente: datos[0], telefono: datos[1], cuit: datos[2], limite_credito: datos[3], activo: true }).id_cliente);
        });

    // Ventas de los últimos días (así los reportes ya muestran información)
    var usuarioVendedor = { id_usuario: dueno.id_usuario, rol: ROL_DUENO, id_sucursal: sucursal.id_sucursal };
    for (var numero = 0; numero < 18; numero++) {
        var primero = idsProductos[(numero * 3) % idsProductos.length];
        var segundo = idsProductos[(numero * 5 + 2) % idsProductos.length];
        var carrito = [{ id: primero, cantidad: 1 + (numero % 3) }];
        if (primero !== segundo) {
            var decimal = obtener('productos', segundo).permite_decimal;
            carrito.push({ id: segundo, cantidad: decimal ? 2.5 : 1 });
        }
        // Calculamos el total para armar el pago
        var total = 0;
        carrito.forEach(function (item) { total += redondear(precioVigente(item.id).precio_venta * item.cantidad); });

        var datosVenta = { carrito: carrito, pagos: [], montoFiado: 0, idCliente: null, usuario: usuarioVendedor,
                           fecha: hoyTexto(numero % 10) + ' ' + conCeros(9 + (numero % 8)) + ':' + conCeros((numero * 7) % 60) + ':00' };
        if (numero === 4 || numero === 11) {                 // dos ventas a fiado
            datosVenta.idCliente = idsClientes[numero === 4 ? 0 : 1];
            datosVenta.montoFiado = total;
        } else {
            datosVenta.pagos = [{ id_medio_pago: (numero % 4) + 1, monto: total }];
        }
        registrarVenta(datosVenta);
    }

    // Las ventas de ejemplo no deben dejar productos con stock negativo: los dejamos en 1 (bajo el mínimo, para ver las alertas)
    listar('productos', function (producto) { return producto.stock < 0; }).forEach(function (producto) {
        actualizar('productos', producto.id_productos, { stock: 1 });
    });

    // Una compra pendiente de recibir
    var compra = insertar('compra', { id_proveedor: idProveedor['Distribuidora Limpiex'], fecha: hoyTexto(1) + ' 11:00:00', total: 13200, estado: 'PENDIENTE' });
    insertar('detalle_compra', { id_compra: compra.id_compra, id_producto: idsProductos[9], cantidad: 6, costo_unitario: 2200 });

    baseDeDatos.demostracion = true;
    guardarBaseDeDatos();
}
