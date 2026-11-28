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
        '<h1>Bienvenido, ' + escapar(usuarioActual().nombre) + '</h1>' +
        '<div class="fila">' +
        '<div class="tarjeta">Ventas de hoy<div class="numero-grande">' + formatearDinero(sumar(ventasDeHoy, 'total')) + '</div>' + ventasDeHoy.length + ' venta(s)</div>' +
        '<div class="tarjeta">Productos con stock bajo<div class="numero-grande">' + cantidadStockBajo + '</div>' +
            (puedeAdministrar ? '<a href="#/productos/faltantes">Ver lista de faltantes</a>' : '') + '</div>' +
        '<div class="tarjeta">Clientes con deuda<div class="numero-grande">' + cantidadDeudores + '</div><a href="#/clientes">Ver clientes</a></div>' +
        '<div class="tarjeta">Facturas sin aprobar<div class="numero-grande">' + cantidadFacturasPendientes + '</div>' +
            (puedeAdministrar ? '<a href="#/facturas">Ver facturas</a>' : '') + '</div>' +
        '</div>' +
        '<div class="acciones"><a class="boton" href="#/ventas/nueva">Registrar una venta</a>' +
        (tieneRol([ROL_DUENO]) ? '<button type="button" id="botonReiniciar" class="boton-peligro">Borrar todos los datos del sistema</button>' : '') +
        '</div>';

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
