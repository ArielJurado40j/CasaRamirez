// Pantallas de ingreso al sistema (CU-01 Iniciar sesión) y de instalación (crear el primer usuario dueño).

// Pantalla para ingresar al sistema
function pantallaIngreso(parametros, contenedor) {
    // Si ya hay una sesión abierta, no hace falta volver a ingresar
    if (usuarioActual()) { navegar('/inicio'); return; }
    // Si no existe ningún usuario todavía, mandamos a crear el primero
    if (listar('usuario').length === 0) { navegar('/instalar'); return; }

    // Si se cargaron datos de demostración, mostramos los usuarios de prueba
    var ayudaDemostracion = '';
    if (baseDeDatos.demostracion) {
        ayudaDemostracion = '<div class="tarjeta"><strong>Usuarios de demostración</strong><br>' +
            'Dueño: <code>dueno</code> / <code>dueno123</code><br>' +
            'Administración: <code>administracion</code> / <code>admin123</code><br>' +
            'Mostrador: <code>mostrador</code> / <code>mostrador123</code></div>';
    }

    contenedor.innerHTML =
        '<div class="caja-ingreso"><h1>🔧 Casa Ramírez</h1>' +
        '<form class="formulario" id="formularioIngreso">' +
        '<label for="nombre">Usuario</label><input type="text" id="nombre" name="nombre" required autofocus>' +
        '<label for="contrasena">Contraseña</label><input type="password" id="contrasena" name="contrasena" required>' +
        '<div class="acciones"><button type="submit" class="boton-grande">Ingresar</button></div></form>' + ayudaDemostracion + '</div>';

    document.getElementById('formularioIngreso').addEventListener('submit', function (evento) {
        evento.preventDefault();
        var datos = datosDelFormulario(evento.target);

        if (!puedeIntentarIngresar(datos.nombre)) {
            mostrarMensajeAhora('Demasiados intentos. Probá más tarde.', 'error');
            return;
        }
        // Buscamos al usuario activo y comparamos la contraseña cifrada
        var usuario = listar('usuario', function (fila) { return fila.nombre === datos.nombre.trim() && fila.activo; })[0];
        if (usuario && usuario.contrasena_hash === calcularHash(datos.contrasena)) {
            iniciarSesion(usuario);
            navegar('/inicio');
        } else {
            registrarIntentoFallido(datos.nombre);
            mostrarMensajeAhora('Usuario o contraseña incorrectos.', 'error');
        }
    });
}

// Pantalla que se usa UNA vez: crea el usuario dueño, o carga datos de demostración
function pantallaInstalar(parametros, contenedor) {
    // Si ya hay usuarios, no se permite volver a usar esta pantalla
    if (listar('usuario').length > 0) { navegar('/ingresar'); return; }

    contenedor.innerHTML =
        '<div class="caja-ingreso"><h1>Crear el usuario dueño</h1>' +
        '<form class="formulario" id="formularioInstalar">' +
        '<label for="nombre">Nombre de usuario</label><input type="text" id="nombre" name="nombre" required>' +
        '<label for="contrasena">Contraseña (mínimo 6 caracteres)</label><input type="password" id="contrasena" name="contrasena" required>' +
        '<div class="acciones"><button type="submit">Crear dueño</button></div></form>' +
        '<div class="tarjeta"><p>¿Solo querés probar el sistema? Cargá productos, clientes, usuarios y ventas de ejemplo.</p>' +
        '<button type="button" id="botonDemostracion" class="boton-secundario">Cargar datos de demostración</button></div></div>';

    document.getElementById('formularioInstalar').addEventListener('submit', function (evento) {
        evento.preventDefault();
        var datos = datosDelFormulario(evento.target);
        if (datos.nombre.trim() === '' || !contrasenaEsSegura(datos.contrasena)) {
            mostrarMensajeAhora('Escribí un nombre y una contraseña de al menos 6 caracteres.', 'error');
            return;
        }
        insertar('usuario', {
            nombre: datos.nombre.trim(), contrasena_hash: calcularHash(datos.contrasena), rol: ROL_DUENO,
            id_sucursal: listar('sucursal')[0].id_sucursal, activo: true
        });
        guardarMensaje('Dueño creado. Ya podés ingresar.');
        navegar('/ingresar');
    });

    document.getElementById('botonDemostracion').addEventListener('click', function () {
        cargarDatosDeDemostracion();
        guardarMensaje('Datos de demostración cargados. Los usuarios de prueba aparecen abajo.');
        navegar('/ingresar');
    });
}
