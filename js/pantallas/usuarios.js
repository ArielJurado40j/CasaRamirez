// Usuarios del sistema (CU-12). Solo el dueño puede entrar a estas pantallas.

// Lista de usuarios
function pantallaListadoUsuarios(parametros, contenedor) {
    var filas = '';
    listar('usuario').sort(function (a, b) { return a.nombre.localeCompare(b.nombre); }).forEach(function (usuario) {
        filas += '<tr class="' + (usuario.activo ? '' : 'fila-baja') + '"><td>' + escapar(usuario.nombre) + '</td><td>' + usuario.rol + '</td>' +
            '<td>' + escapar(obtener('sucursal', usuario.id_sucursal).nombre) + '</td><td>' + (usuario.activo ? 'Activo' : 'Dado de baja') + '</td>' +
            '<td><a class="boton boton-chico" href="#/usuarios/formulario?id=' + usuario.id_usuario + '">Editar</a></td></tr>';
    });
    contenedor.innerHTML =
        '<h1>Usuarios</h1><div class="acciones"><a class="boton boton-exito" href="#/usuarios/formulario">+ Nuevo usuario</a></div>' +
        '<div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Usuario</th><th>Rol</th><th>Sucursal</th><th>Estado</th><th></th></tr></thead><tbody>' + filas + '</tbody></table></div>';
}

// Formulario para crear o editar un usuario. Al editar, si se deja la contraseña vacía se mantiene la que ya tenía.
function pantallaFormularioUsuario(parametros, contenedor) {
    var idUsuario = Number(parametros.id) || 0;
    var usuario = { nombre: '', rol: ROL_MOSTRADOR, id_sucursal: 0, activo: true };
    if (idUsuario > 0) {
        usuario = obtener('usuario', idUsuario);
        if (!usuario) {
            guardarMensaje('El usuario no existe.', 'error');
            navegar('/usuarios');
            return;
        }
    }
    var roles = [{ valor: ROL_DUENO, texto: 'Dueño' }, { valor: ROL_ADMINISTRACION, texto: 'Administración' }, { valor: ROL_MOSTRADOR, texto: 'Mostrador' }];

    contenedor.innerHTML =
        '<h1>' + (idUsuario > 0 ? 'Editar usuario' : 'Nuevo usuario') + '</h1><form class="formulario" id="formularioUsuario">' +
        '<label for="nombre">Nombre de usuario</label><input type="text" id="nombre" name="nombre" required value="' + escapar(usuario.nombre) + '">' +
        '<label for="contrasena">Contraseña ' + (idUsuario > 0 ? '(dejar vacía para no cambiarla)' : '(mínimo 6 caracteres)') + '</label>' +
        '<input type="password" id="contrasena" name="contrasena" ' + (idUsuario > 0 ? '' : 'required') + '>' +
        '<label for="rol">Rol</label><select id="rol" name="rol">' + opciones(roles, 'valor', 'texto', usuario.rol) + '</select>' +
        '<label for="id_sucursal">Sucursal</label><select id="id_sucursal" name="id_sucursal">' + opciones(listar('sucursal'), 'id_sucursal', 'nombre', usuario.id_sucursal) + '</select>' +
        '<div class="casilla"><label><input type="checkbox" name="activo" ' + (usuario.activo ? 'checked' : '') + '> Usuario activo (puede ingresar)</label></div>' +
        '<div class="acciones"><button type="submit">Guardar</button><a class="boton boton-secundario" href="#/usuarios">Cancelar</a></div></form>';

    document.getElementById('formularioUsuario').addEventListener('submit', function (evento) {
        evento.preventDefault();
        intentar(function () {
            var datos = datosDelFormulario(evento.target);
            var nombre = datos.nombre.trim();
            var activo = datos.activo !== undefined;
            var contrasenaInvalida = (idUsuario === 0 || datos.contrasena !== '') && !contrasenaEsSegura(datos.contrasena);

            if (nombre === '' || contrasenaInvalida) { throw new ErrorDeValidacion('Revisá los datos: nombre, rol y contraseña (mínimo 6 caracteres).'); }
            // Un dueño no puede quitarse a sí mismo el permiso ni darse de baja (se quedaría sin acceso)
            if (idUsuario === usuarioActual().id_usuario && (datos.rol !== ROL_DUENO || !activo)) {
                throw new ErrorDeValidacion('No podés cambiar tu propio rol ni darte de baja.');
            }
            if (listar('usuario', function (u) { return u.nombre === nombre && u.id_usuario !== idUsuario; }).length > 0) {
                throw new ErrorDeValidacion('No se pudo guardar. Revisá que el nombre de usuario no esté repetido.');
            }

            var campos = { nombre: nombre, rol: datos.rol, id_sucursal: Number(datos.id_sucursal), activo: activo };
            if (datos.contrasena !== '') { campos.contrasena_hash = calcularHash(datos.contrasena); }
            if (idUsuario > 0) { actualizar('usuario', idUsuario, campos); } else { insertar('usuario', campos); }
            guardarMensaje('Usuario guardado correctamente.');
            navegar('/usuarios');
        });
    });
}
