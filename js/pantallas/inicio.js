// Pantalla de inicio: resumen rápido y accesos directos.

function pantallaInicio(parametros, contenedor) {
    // Datos para las tarjetas del resumen
    var ventasDeHoy = listar('venta', function (venta) {
        return venta.estado === 'COMPLETADA' && venta.fecha_venta.slice(0, 10) === hoyTexto();
    });
    var cantidadStockBajo = productosConStockBajo().length;
    var cantidadDeudores = clientesConSaldo().filter(function (cliente) { return cliente.saldo > 0; }).length;
    var cantidadFacturasPendientes = listar('factura', function (factura) { return factura.estado !== 'APROBADA'; }).length;
    var puedeAdministrar = tieneRol([ROL_DUENO, ROL_ADMINISTRACION]);

    contenedor.innerHTML =
        '<h1>Hola, ' + escapar(usuarioActual().nombre) + ' 👋</h1>' +
        // Botones grandes con lo que más se usa todos los días
        '<div class="accesos">' +
            '<a class="acceso acceso-venta" href="#/ventas/nueva"><span class="icono">🛒</span>Vender</a>' +
            '<a class="acceso" href="#/productos"><span class="icono">📦</span>Productos y stock</a>' +
            '<a class="acceso" href="#/clientes"><span class="icono">👥</span>Clientes y deudas</a>' +
            '<a class="acceso" href="#/ventas"><span class="icono">🧾</span>Ventas realizadas</a>' +
        '</div>' +
        // Resumen del día: solo se pinta de naranja cuando hay algo que atender
        '<div class="fila">' +
        '<div class="tarjeta resumen resumen-exito">Ventas de hoy<div class="numero-grande">' + formatearDinero(sumar(ventasDeHoy, 'total')) + '</div>' +
            '<span class="texto-suave">' + ventasDeHoy.length + ' venta(s)</span></div>' +
        '<div class="tarjeta resumen ' + (cantidadStockBajo > 0 ? 'resumen-alerta' : '') + '">Stock bajo<div class="numero-grande">' + cantidadStockBajo + '</div>' +
            ((puedeAdministrar && cantidadStockBajo > 0) ? '<a href="#/productos/faltantes">Ver qué hay que comprar</a>' :
                '<span class="texto-suave">' + (cantidadStockBajo > 0 ? 'productos por reponer' : 'Todo en orden') + '</span>') + '</div>' +
        '<div class="tarjeta resumen ' + (cantidadDeudores > 0 ? 'resumen-alerta' : '') + '">Clientes con deuda<div class="numero-grande">' + cantidadDeudores + '</div>' +
            '<span class="texto-suave">' + (cantidadDeudores > 0 ? 'tienen saldo pendiente' : 'Nadie debe nada') + '</span></div>' +
        ((puedeAdministrar && cantidadFacturasPendientes > 0) ?
            '<div class="tarjeta resumen resumen-alerta">Facturas sin aprobar<div class="numero-grande">' + cantidadFacturasPendientes + '</div><a href="#/facturas">Revisar facturas</a></div>' : '') +
        '</div>' +
        (tieneRol([ROL_DUENO]) ? '<div class="acciones"><button type="button" id="botonReiniciar" class="boton-peligro boton-chico">Borrar todos los datos del sistema</button></div>' : '');

    // Solo el dueño puede borrar todo (sirve para empezar de cero)
    var botonReiniciar = document.getElementById('botonReiniciar');
    if (botonReiniciar) {
        botonReiniciar.addEventListener('click', function () {
            if (confirm('Se van a borrar TODOS los datos (productos, ventas, clientes y usuarios). ¿Seguro?')) {
                borrarBaseDeDatos();
                cerrarSesion();
                navegar('/ingresar');
            }
        });
    }
}
