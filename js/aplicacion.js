// Este archivo es el "director" del sistema: mira la dirección de la página (por ejemplo #/ventas/nueva),
// controla si el usuario puede entrar y llama a la función que dibuja cada pantalla.
// Se carga al final de index.html, cuando ya están disponibles todas las demás funciones.

// Lista de pantallas. Cada una tiene la función que la dibuja y, si hace falta, los roles que pueden entrar.
var RUTAS = {
    '/ingresar':              { pantalla: pantallaIngreso, publica: true },
    '/instalar':              { pantalla: pantallaInstalar, publica: true },
    '/inicio':                { pantalla: pantallaInicio },
    '/ventas/nueva':          { pantalla: pantallaNuevaVenta },
    '/ventas':                { pantalla: pantallaListadoVentas },
    '/ventas/ver':            { pantalla: pantallaVerVenta },
    '/productos':             { pantalla: pantallaListadoProductos },
    '/productos/formulario':  { pantalla: pantallaFormularioProducto, roles: [ROL_DUENO, ROL_ADMINISTRACION] },
    '/productos/precios':     { pantalla: pantallaPreciosMasivo, roles: [ROL_DUENO, ROL_ADMINISTRACION] },
    '/productos/faltantes':   { pantalla: pantallaFaltantes, roles: [ROL_DUENO, ROL_ADMINISTRACION] },
    '/productos/rubros':      { pantalla: pantallaRubros, roles: [ROL_DUENO, ROL_ADMINISTRACION] },
    '/clientes':              { pantalla: pantallaListadoClientes },
    '/clientes/formulario':   { pantalla: pantallaFormularioCliente, roles: [ROL_DUENO, ROL_ADMINISTRACION] },
    '/clientes/cuenta':       { pantalla: pantallaCuentaCliente },
    '/compras':               { pantalla: pantallaListadoCompras, roles: [ROL_DUENO, ROL_ADMINISTRACION] },
    '/compras/nueva':         { pantalla: pantallaNuevaCompra, roles: [ROL_DUENO, ROL_ADMINISTRACION] },
    '/compras/ver':           { pantalla: pantallaVerCompra, roles: [ROL_DUENO, ROL_ADMINISTRACION] },
    '/compras/proveedores':   { pantalla: pantallaProveedores, roles: [ROL_DUENO, ROL_ADMINISTRACION] },
    '/facturas':              { pantalla: pantallaFacturas, roles: [ROL_DUENO, ROL_ADMINISTRACION] },
    '/reportes':              { pantalla: pantallaReportes, roles: [ROL_DUENO] },
    '/usuarios':              { pantalla: pantallaListadoUsuarios, roles: [ROL_DUENO] },
    '/usuarios/formulario':   { pantalla: pantallaFormularioUsuario, roles: [ROL_DUENO] }
};

// Cambia de pantalla. Ejemplo: navegar('/ventas/ver?id=3')
function navegar(ruta) {
    if (location.hash === '#' + ruta) {
        mostrarPantalla();       // si ya estamos en esa dirección, la dibujamos de nuevo
    } else {
        location.hash = ruta;    // al cambiar la dirección se llama a mostrarPantalla solo
    }
}

// Vuelve a dibujar la pantalla actual (sirve después de guardar un cambio)
function redibujar() {
    mostrarPantalla();
}

// Arma el encabezado con el menú, según el rol del usuario
function dibujarEncabezado() {
    var usuario = usuarioActual();
    var html = '<header class="cabecera"><div class="cabecera-contenido">' +
               '<a class="nombre-sistema" href="#/inicio">Casa Ramírez</a>';
    if (usuario) {
        html += '<nav class="menu">' +
                '<a href="#/inicio">Inicio</a>' +
                '<a href="#/ventas/nueva">Nueva venta</a>' +
                '<a href="#/ventas">Ventas</a>' +
                '<a href="#/productos">Productos</a>' +
                '<a href="#/clientes">Clientes</a>';
        if (tieneRol([ROL_DUENO, ROL_ADMINISTRACION])) {
            html += '<a href="#/compras">Compras</a><a href="#/compras/proveedores">Proveedores</a><a href="#/facturas">Facturas</a>';
        }
        if (tieneRol([ROL_DUENO])) {
            html += '<a href="#/reportes">Reportes</a><a href="#/usuarios">Usuarios</a>';
        }
        html += '</nav><div class="usuario-actual">' + escapar(usuario.nombre) + ' (' + escapar(usuario.rol.toLowerCase()) + ') ' +
                '<a href="#/salir" id="botonSalir">Salir</a></div>';
    }
    return html + '</div></header>';
}

// Dibuja la pantalla que corresponde a la dirección actual
function mostrarPantalla() {
    // 1) Separamos la ruta de los parámetros. Ejemplo: "#/ventas/ver?id=3" -> ruta "/ventas/ver", parámetros {id: "3"}
    var direccion = location.hash.slice(1);
    var partes = direccion.split('?');
    var ruta = partes[0];
    var parametros = Object.fromEntries(new URLSearchParams(partes[1] || ''));

    // 2) Salir de la sesión
    if (ruta === '/salir') {
        cerrarSesion();
        navegar('/ingresar');
        return;
    }

    // 3) Si la ruta no existe, vamos al inicio (o al ingreso si no hay sesión)
    if (!RUTAS[ruta]) {
        navegar(usuarioActual() ? '/inicio' : '/ingresar');
        return;
    }
    var definicion = RUTAS[ruta];

    // 4) Controlamos permisos
    if (!definicion.publica) {
        aplicarPoliticasDeSeguridad();
        if (!usuarioActual()) {
            navegar('/ingresar');
            return;
        }
        if (definicion.roles && !tieneRol(definicion.roles)) {
            guardarMensaje('No tenés permiso para entrar a esa sección.', 'error');
            navegar('/inicio');
            return;
        }
    }

    // 5) Dibujamos el esqueleto de la página y después el contenido de la pantalla
    document.getElementById('aplicacion').innerHTML =
        dibujarEncabezado() +
        '<main class="contenedor"><div id="zonaMensajes">' + textoDelMensajePendiente() + '</div><div id="contenido"></div></main>' +
        '<footer class="pie">Casa Ramírez - Sistema de control de stock y ventas - Trabajo práctico de Análisis y diseño</footer>';
    window.scrollTo(0, 0);

    try {
        definicion.pantalla(parametros, document.getElementById('contenido'));
    } catch (error) {
        console.error(error);
        mostrarMensajeAhora('Ocurrió un error al mostrar la pantalla.', 'error');
    }
}

// ---------- Arranque del sistema ----------
cargarBaseDeDatos();
window.addEventListener('hashchange', mostrarPantalla);
mostrarPantalla();
