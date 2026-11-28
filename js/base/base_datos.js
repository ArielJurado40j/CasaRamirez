// Esta es nuestra "base de datos". Tiene las MISMAS 15 tablas y campos que el script CasaRamirez.sql,
// pero se guarda en el navegador (localStorage) porque esta versión funciona sin servidor.
// El resto del sistema usa estas funciones; si más adelante se conecta una base real, solo habría que cambiar este archivo.

var NOMBRE_ALMACEN = 'CasaRamirez_baseDeDatos';

// Cada tabla con el nombre de su clave primaria (el número que identifica cada fila)
var CLAVES_PRIMARIAS = {
    rubro: 'id_rubro', proveedor: 'id_proveedor', productos: 'id_productos', precio: 'id_precio',
    sucursal: 'id_sucursal', usuario: 'id_usuario', cliente: 'id_cliente', medio_pago: 'id_medio_pago',
    venta: 'id_venta', detalle_venta: 'id_detalle_venta', pago: 'id_pago', movimiento_credito: 'id_movimiento',
    factura: 'id_factura', compra: 'id_compra', detalle_compra: 'id_detalle_compra'
};

var baseDeDatos = null;       // acá están todos los datos mientras se usa el sistema
var enTransaccion = false;    // mientras es true, no se guarda en cada cambio sino al final

// Crea una base vacía, con todas las tablas sin filas
function crearBaseVacia() {
    var base = { tablas: {}, contadores: {}, demostracion: false };
    Object.keys(CLAVES_PRIMARIAS).forEach(function (tabla) {
        base.tablas[tabla] = [];
        base.contadores[tabla] = 0;
    });
    return base;
}

// Datos que siempre tiene el sistema (los mismos que carga el script SQL)
function cargarDatosIniciales() {
    ['Efectivo', 'Transferencia', 'Tarjeta', 'QR'].forEach(function (nombre) {
        insertar('medio_pago', { nombre: nombre });
    });
    insertar('sucursal', { nombre: 'Casa Ramírez - Central', direccion: null });
    ['Ferretería', 'Limpieza', 'Librería'].forEach(function (nombre) {
        insertar('rubro', { nombre_rubro: nombre });
    });
}

// Lee la base guardada en el navegador. Si no existe todavía, crea una nueva.
function cargarBaseDeDatos() {
    var texto = null;
    try { texto = localStorage.getItem(NOMBRE_ALMACEN); } catch (error) { texto = null; }

    if (texto) {
        baseDeDatos = JSON.parse(texto);
    } else {
        baseDeDatos = crearBaseVacia();
        cargarDatosIniciales();
    }
}

// Guarda la base en el navegador
function guardarBaseDeDatos() {
    try { localStorage.setItem(NOMBRE_ALMACEN, JSON.stringify(baseDeDatos)); } catch (error) { /* si no se puede guardar, sigue en memoria */ }
}

// Borra todos los datos y deja el sistema como recién instalado
function borrarBaseDeDatos() {
    baseDeDatos = crearBaseVacia();
    cargarDatosIniciales();
    guardarBaseDeDatos();
}

// ---------- Funciones para trabajar con las tablas ----------

// Agrega una fila nueva. El número (id) se asigna solo. Devuelve la fila creada.
function insertar(tabla, datos) {
    baseDeDatos.contadores[tabla] += 1;
    var fila = {};
    fila[CLAVES_PRIMARIAS[tabla]] = baseDeDatos.contadores[tabla];
    Object.assign(fila, datos);
    baseDeDatos.tablas[tabla].push(fila);
    if (!enTransaccion) { guardarBaseDeDatos(); }
    return fila;
}

// Devuelve la fila con ese número (id), o null si no existe
function obtener(tabla, id) {
    var clave = CLAVES_PRIMARIAS[tabla];
    var encontrada = baseDeDatos.tablas[tabla].find(function (fila) { return fila[clave] == id; });
    return encontrada || null;
}

// Devuelve las filas de una tabla. Si se le pasa una función de filtro, solo las que la cumplen.
function listar(tabla, filtro) {
    var filas = baseDeDatos.tablas[tabla];
    return filtro ? filas.filter(filtro) : filas.slice();
}

// Cambia campos de una fila existente. Ejemplo: actualizar('productos', 3, { stock: 10 })
function actualizar(tabla, id, cambios) {
    var fila = obtener(tabla, id);
    Object.assign(fila, cambios);
    if (!enTransaccion) { guardarBaseDeDatos(); }
    return fila;
}

// Borra las filas que cumplan el filtro
function eliminarFilas(tabla, filtro) {
    baseDeDatos.tablas[tabla] = baseDeDatos.tablas[tabla].filter(function (fila) { return !filtro(fila); });
    if (!enTransaccion) { guardarBaseDeDatos(); }
}

// Transacción: ejecuta el trabajo completo o no lo ejecuta. Si ocurre cualquier error,
// se vuelve al estado anterior, así nunca queda una venta a medias.
function ejecutarTransaccion(trabajo) {
    var copiaDeSeguridad = JSON.stringify(baseDeDatos);
    enTransaccion = true;
    try {
        var resultado = trabajo();
        enTransaccion = false;
        guardarBaseDeDatos();
        return resultado;
    } catch (error) {
        enTransaccion = false;
        baseDeDatos = JSON.parse(copiaDeSeguridad);
        throw error;
    }
}
