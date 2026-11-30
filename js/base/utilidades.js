// Funciones chicas que usamos en todo el sistema (formatos, mensajes, ayudas para los formularios).

// Punto de venta que usamos para las facturas electrónicas (lo informa ARCA)
var PUNTO_DE_VENTA = 1;

// Error que usamos cuando algo no cumple una regla del negocio (por ejemplo "no hay stock").
// El mensaje que lleva se le muestra al usuario.
class ErrorDeValidacion extends Error {}

// Función para escribir un texto en pantalla de forma segura (evita que se cuele código HTML).
function escapar(texto) {
    var reemplazos = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(texto === null || texto === undefined ? '' : texto).replace(/[&<>"']/g, function (letra) {
        return reemplazos[letra];
    });
}

// Muestra un número como plata. Ejemplo: 1500.5 -> $ 1.500,50
function formatearDinero(monto) {
    return '$ ' + Number(monto || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Muestra una cantidad sin ceros de más. Ejemplo: 3 -> 3 y 2.5 -> 2,5
function formatearCantidad(cantidad) {
    return Number(cantidad || 0).toLocaleString('es-AR', { maximumFractionDigits: 3 });
}

// Redondea a 2 decimales (para plata)
function redondear(numero) {
    return Math.round(numero * 100) / 100;
}

// Redondea a 3 decimales (para cantidades y stock)
function redondearCantidad(numero) {
    return Math.round(numero * 1000) / 1000;
}

// Suma un campo de una lista. Ejemplo: sumar(ventas, 'total')
function sumar(lista, campo) {
    var total = 0;
    lista.forEach(function (elemento) { total += Number(elemento[campo]) || 0; });
    return total;
}

// Agrega un cero adelante si hace falta (5 -> "05")
function conCeros(numero) {
    return String(numero).padStart(2, '0');
}

// Devuelve la fecha y hora actual como texto "2026-11-28 17:30:00" (como lo guardaba la base de datos)
function ahora() {
    var fecha = new Date();
    return hoyTexto() + ' ' + conCeros(fecha.getHours()) + ':' + conCeros(fecha.getMinutes()) + ':' + conCeros(fecha.getSeconds());
}

// Devuelve el día de hoy como texto "2026-11-28". Si se le pasa una cantidad de días, resta esos días.
function hoyTexto(diasAtras) {
    var fecha = new Date();
    fecha.setDate(fecha.getDate() - (diasAtras || 0));
    return fecha.getFullYear() + '-' + conCeros(fecha.getMonth() + 1) + '-' + conCeros(fecha.getDate());
}

// Muestra una fecha como día/mes/año hora:minutos
function formatearFecha(texto) {
    if (!texto) { return ''; }
    return texto.slice(8, 10) + '/' + texto.slice(5, 7) + '/' + texto.slice(0, 4) + ' ' + texto.slice(11, 16);
}

// Muestra un día como día/mes/año
function formatearDia(texto) {
    return texto.slice(8, 10) + '/' + texto.slice(5, 7) + '/' + texto.slice(0, 4);
}

// ---------- Mensajes ----------
// Guarda un mensaje para mostrarlo en la próxima pantalla. El tipo puede ser 'exito' o 'error'.
var mensajePendiente = null;
function guardarMensaje(texto, tipo) {
    mensajePendiente = { texto: texto, tipo: tipo || 'exito' };
}

// Devuelve el HTML del mensaje guardado (una sola vez) y lo borra.
function textoDelMensajePendiente() {
    if (!mensajePendiente) { return ''; }
    var html = '<div class="mensaje mensaje-' + mensajePendiente.tipo + '">' + escapar(mensajePendiente.texto) + '</div>';
    mensajePendiente = null;
    return html;
}

// Muestra un mensaje ahora mismo, sin cambiar de pantalla (sirve para los errores de los formularios).
function mostrarMensajeAhora(texto, tipo) {
    document.getElementById('zonaMensajes').innerHTML = '<div class="mensaje mensaje-' + tipo + '">' + escapar(texto) + '</div>';
    window.scrollTo(0, 0);
}

// Ejecuta una acción. Si hay un error de validación, lo muestra en pantalla sin perder lo que el usuario había cargado.
function intentar(accion) {
    try {
        accion();
    } catch (error) {
        if (error instanceof ErrorDeValidacion) {
            mostrarMensajeAhora(error.message, 'error');
        } else {
            console.error(error);
            mostrarMensajeAhora('Ocurrió un error inesperado.', 'error');
        }
    }
}

// Ejecuta una acción y después vuelve a dibujar la pantalla actual mostrando el resultado (mensaje de éxito o de error).
function ejecutarYRedibujar(accion) {
    try {
        var mensaje = accion();
        if (mensaje) { guardarMensaje(mensaje); }
    } catch (error) {
        if (error instanceof ErrorDeValidacion) {
            guardarMensaje(error.message, 'error');
        } else {
            console.error(error);
            guardarMensaje('Ocurrió un error inesperado.', 'error');
        }
    }
    redibujar();
}

// ---------- Ayudas para el HTML ----------
// Arma las <option> de un desplegable. Ejemplo: opciones(rubros, 'id_rubro', 'nombre_rubro', 2)
function opciones(lista, campoValor, campoTexto, seleccionado) {
    var html = '';
    lista.forEach(function (elemento) {
        var marcado = String(elemento[campoValor]) === String(seleccionado) ? ' selected' : '';
        html += '<option value="' + elemento[campoValor] + '"' + marcado + '>' + escapar(elemento[campoTexto]) + '</option>';
    });
    return html;
}

// Cuando se hace clic en cualquier elemento que coincida con el selector, ejecuta la función.
function alHacerClic(contenedor, selector, funcion) {
    contenedor.querySelectorAll(selector).forEach(function (elemento) {
        elemento.addEventListener('click', function (evento) { funcion(elemento, evento); });
    });
}

// Convierte un formulario en un objeto con sus campos. Los casilleros marcados valen true.
function datosDelFormulario(formulario) {
    var datos = {};
    new FormData(formulario).forEach(function (valor, campo) { datos[campo] = valor; });
    return datos;
}

// Los formularios de filtros (buscar, fechas) cambian la dirección con lo que se escribió y se vuelve a dibujar la lista.
function activarFiltros(contenedor, ruta) {
    var formulario = contenedor.querySelector('form.filtros');
    formulario.addEventListener('submit', function (evento) {
        evento.preventDefault();
        var parametros = new URLSearchParams(new FormData(formulario));
        navegar(ruta + '?' + parametros.toString());
    });
}

// Muestra un estado (COMPLETADA, ANULADA, APROBADA...) como una etiqueta de color: verde = bien, naranja = pendiente, rojo = problema.
function etiquetaEstado(estado) {
    var colores = { COMPLETADA: 'exito', APROBADA: 'exito', RECIBIDA: 'exito', PENDIENTE: 'alerta', ANULADA: 'error', RECHAZADA: 'error' };
    var clase = colores[estado] ? 'etiqueta-' + colores[estado] : '';
    var texto = estado.charAt(0) + estado.slice(1).toLowerCase();
    return '<span class="etiqueta ' + clase + '">' + escapar(texto) + '</span>';
}
