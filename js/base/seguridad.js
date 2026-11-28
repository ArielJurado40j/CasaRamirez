// Controla quién puede entrar a cada pantalla. La sesión se guarda en el navegador (sessionStorage)
// y se cierra sola cuando se cierra la pestaña.

// Los roles que existen en el sistema (los mismos de la base de datos)
var ROL_DUENO = 'DUENO';
var ROL_ADMINISTRACION = 'ADMINISTRACION';
var ROL_MOSTRADOR = 'MOSTRADOR';

// Devuelve el usuario que ingresó (o null si no ingresó nadie)
function usuarioActual() {
    var texto = null;
    try { texto = sessionStorage.getItem('sesionCasaRamirez'); } catch (error) { texto = null; }
    return texto ? JSON.parse(texto) : null;
}

// Guarda los datos del usuario que ingresó
function iniciarSesion(usuario) {
    var datos = { id_usuario: usuario.id_usuario, nombre: usuario.nombre, rol: usuario.rol, id_sucursal: usuario.id_sucursal };
    try { sessionStorage.setItem('sesionCasaRamirez', JSON.stringify(datos)); } catch (error) { /* sin sesión guardada */ }
}

// Cierra la sesión
function cerrarSesion() {
    try { sessionStorage.removeItem('sesionCasaRamirez'); } catch (error) { /* nada */ }
}

// Dice si el usuario actual tiene alguno de los roles que le pasamos. Ejemplo: tieneRol([ROL_DUENO])
function tieneRol(rolesPermitidos) {
    var usuario = usuarioActual();
    return usuario !== null && rolesPermitidos.indexOf(usuario.rol) !== -1;
}

// Cifra la contraseña para no guardarla en texto plano (SHA-256).
// NOTA: en un sistema con servidor se usaría bcrypt/argon2 (como en la versión PHP).
function calcularHash(texto) {
    var constantes = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var valores = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

    function girar(numero, cantidad) { return (numero >>> cantidad) | (numero << (32 - cantidad)); }

    // Pasamos el texto a bytes y le agregamos el relleno que pide el algoritmo
    var bytes = Array.from(new TextEncoder().encode(texto));
    var largoEnBits = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) { bytes.push(0); }
    for (var desplazamiento = 7; desplazamiento >= 0; desplazamiento--) {
        bytes.push(desplazamiento >= 4 ? 0 : (largoEnBits >>> (desplazamiento * 8)) & 0xff);
    }

    // Procesamos de a bloques de 64 bytes
    for (var inicio = 0; inicio < bytes.length; inicio += 64) {
        var palabras = [];
        for (var i = 0; i < 16; i++) {
            palabras[i] = (bytes[inicio + i * 4] << 24) | (bytes[inicio + i * 4 + 1] << 16) | (bytes[inicio + i * 4 + 2] << 8) | bytes[inicio + i * 4 + 3];
        }
        for (var j = 16; j < 64; j++) {
            var s0 = girar(palabras[j - 15], 7) ^ girar(palabras[j - 15], 18) ^ (palabras[j - 15] >>> 3);
            var s1 = girar(palabras[j - 2], 17) ^ girar(palabras[j - 2], 19) ^ (palabras[j - 2] >>> 10);
            palabras[j] = (palabras[j - 16] + s0 + palabras[j - 7] + s1) | 0;
        }
        var a = valores[0], b = valores[1], c = valores[2], d = valores[3], e = valores[4], f = valores[5], g = valores[6], h = valores[7];
        for (var k = 0; k < 64; k++) {
            var temporal1 = (h + (girar(e, 6) ^ girar(e, 11) ^ girar(e, 25)) + ((e & f) ^ (~e & g)) + constantes[k] + palabras[k]) | 0;
            var temporal2 = ((girar(a, 2) ^ girar(a, 13) ^ girar(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
            h = g; g = f; f = e; e = (d + temporal1) | 0; d = c; c = b; b = a; a = (temporal1 + temporal2) | 0;
        }
        valores[0] = (valores[0] + a) | 0; valores[1] = (valores[1] + b) | 0; valores[2] = (valores[2] + c) | 0; valores[3] = (valores[3] + d) | 0;
        valores[4] = (valores[4] + e) | 0; valores[5] = (valores[5] + f) | 0; valores[6] = (valores[6] + g) | 0; valores[7] = (valores[7] + h) | 0;
    }
    return 'sha256:' + valores.map(function (valor) { return ('00000000' + (valor >>> 0).toString(16)).slice(-8); }).join('');
}

// ============================================================================
// ESPACIO RESERVADO PARA LAS POLÍTICAS DE SEGURIDAD
// Acá vamos a agregar más adelante las políticas de seguridad. Por ahora las funciones
// existen pero no hacen nada (devuelven "todo bien"), así el resto del sistema ya las llama.
// Ideas: limitar intentos fallidos, cerrar sesión por inactividad, reglas de contraseñas,
// registro de acciones importantes (anulaciones, cambios de precios), etc.
// ============================================================================

// Se llama cada vez que se muestra una pantalla que requiere sesión.
function aplicarPoliticasDeSeguridad() {
    // Pendiente: tiempo de inactividad, etc.
    return true;
}

// Se llama antes de validar la contraseña en el ingreso. Si devuelve false, no se deja ingresar.
function puedeIntentarIngresar(nombreUsuario) {
    // Pendiente: bloquear si hubo demasiados intentos fallidos.
    return true;
}

// Se llama cuando la contraseña es incorrecta.
function registrarIntentoFallido(nombreUsuario) {
    // Pendiente: guardar el intento para poder bloquear al usuario.
}

// Dice si una contraseña nueva es aceptable. Por ahora solo pedimos un largo mínimo.
function contrasenaEsSegura(contrasena) {
    return contrasena.length >= 6;
}
