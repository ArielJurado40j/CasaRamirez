// Todo lo de clientes y cuentas corrientes: lista, alta/edición, cuenta corriente y cobro de deudas (RF-09, RF-10).

// ---------------------------------------------------------------------------
// LISTADO DE CLIENTES con su saldo (lo que deben).
// Todos pueden ver la lista y registrar cobros; solo dueño y administración crean o editan clientes.
// ---------------------------------------------------------------------------
function pantallaListadoClientes(parametros, contenedor) {
    var puedeModificar = tieneRol([ROL_DUENO, ROL_ADMINISTRACION]);
    var texto = (parametros.texto || '').trim().toLowerCase();
    var soloDeudores = parametros.solo_deudores !== undefined;

    var clientes = clientesConSaldo().filter(function (cliente) {
        return cliente.activo && (texto === '' || cliente.nombre_cliente.toLowerCase().indexOf(texto) !== -1) && (!soloDeudores || cliente.saldo > 0);
    }).sort(function (a, b) { return a.nombre_cliente.localeCompare(b.nombre_cliente); });

    var filas = '';
    clientes.forEach(function (cliente) {
        filas += '<tr><td>' + escapar(cliente.nombre_cliente) + '</td><td>' + escapar(cliente.telefono) + '</td>' +
            '<td class="derecha">' + formatearDinero(cliente.limite_credito) + '</td>' +
            '<td class="derecha ' + (cliente.saldo > 0 ? 'alerta' : '') + '">' + formatearDinero(cliente.saldo) + '</td><td>' +
            '<a class="boton boton-chico" href="#/clientes/cuenta?id=' + cliente.id_cliente + '">Cuenta corriente</a> ' +
            (puedeModificar ? '<a class="boton boton-chico boton-secundario" href="#/clientes/formulario?id=' + cliente.id_cliente + '">Editar</a> ' +
                '<button type="button" class="boton-chico boton-peligro boton-baja" data-id="' + cliente.id_cliente + '">Baja</button>' : '') + '</td></tr>';
    });
    if (clientes.length === 0) { filas = '<tr><td colspan="5">No se encontraron clientes.</td></tr>'; }

    contenedor.innerHTML =
        '<h1>Clientes y cuentas corrientes</h1><form class="filtros">' +
        '<div><label for="texto">Buscar por nombre</label><input type="text" id="texto" name="texto" value="' + escapar(parametros.texto || '') + '"></div>' +
        '<div class="casilla"><label><input type="checkbox" name="solo_deudores" ' + (soloDeudores ? 'checked' : '') + '> Solo con deuda</label></div>' +
        '<div><button type="submit">Buscar</button></div></form>' +
        (puedeModificar ? '<div class="acciones no-imprimir"><a class="boton boton-exito" href="#/clientes/formulario">+ Nuevo cliente</a></div>' : '') +
        '<div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Cliente</th><th>Teléfono</th><th class="derecha">Límite de crédito</th><th class="derecha">Saldo (deuda)</th><th></th></tr></thead>' +
        '<tbody>' + filas + '</tbody></table></div>';

    activarFiltros(contenedor, '/clientes');

    // Dar de baja a un cliente (no se borra, para conservar su historial). No se permite si todavía debe plata.
    alHacerClic(contenedor, '.boton-baja', function (boton) {
        if (!confirm('¿Dar de baja al cliente?')) { return; }
        if (saldoCliente(boton.dataset.id) > 0) {
            guardarMensaje('El cliente tiene deuda. Primero hay que cobrarla.', 'error');
        } else {
            actualizar('cliente', boton.dataset.id, { activo: false });
            guardarMensaje('Cliente dado de baja.');
        }
        redibujar();
    });
}

// ---------------------------------------------------------------------------
// FORMULARIO para crear o editar un cliente (CU-10)
// ---------------------------------------------------------------------------
function pantallaFormularioCliente(parametros, contenedor) {
    var idCliente = Number(parametros.id) || 0;
    var cliente = { nombre_cliente: '', telefono: '', cuit: '', limite_credito: 0 };
    if (idCliente > 0) {
        cliente = obtener('cliente', idCliente);
        if (!cliente) {
            guardarMensaje('El cliente no existe.', 'error');
            navegar('/clientes');
            return;
        }
    }

    contenedor.innerHTML =
        '<h1>' + (idCliente > 0 ? 'Editar cliente' : 'Nuevo cliente') + '</h1><form class="formulario" id="formularioCliente">' +
        '<label for="nombre_cliente">Nombre</label><input type="text" id="nombre_cliente" name="nombre_cliente" required value="' + escapar(cliente.nombre_cliente) + '">' +
        '<label for="telefono">Teléfono</label><input type="text" id="telefono" name="telefono" value="' + escapar(cliente.telefono) + '">' +
        '<label for="cuit">CUIT (opcional)</label><input type="text" id="cuit" name="cuit" value="' + escapar(cliente.cuit) + '">' +
        '<label for="limite_credito">Límite de crédito (máximo que puede deber)</label><input type="number" id="limite_credito" name="limite_credito" min="0" step="0.01" value="' + cliente.limite_credito + '">' +
        '<div class="acciones"><button type="submit">Guardar</button><a class="boton boton-secundario" href="#/clientes">Cancelar</a></div></form>';

    document.getElementById('formularioCliente').addEventListener('submit', function (evento) {
        evento.preventDefault();
        intentar(function () {
            var datos = datosDelFormulario(evento.target);
            if (datos.nombre_cliente.trim() === '') { throw new ErrorDeValidacion('Escribí el nombre del cliente.'); }
            var campos = { nombre_cliente: datos.nombre_cliente.trim(), telefono: datos.telefono.trim(), cuit: datos.cuit.trim(), limite_credito: Number(datos.limite_credito) || 0 };
            if (idCliente > 0) {
                actualizar('cliente', idCliente, campos);
            } else {
                campos.activo = true;
                insertar('cliente', campos);
            }
            guardarMensaje('Cliente guardado correctamente.');
            navegar('/clientes');
        });
    });
}

// ---------------------------------------------------------------------------
// CUENTA CORRIENTE de un cliente: saldo, movimientos (fiados y cobros) y registro de cobros (CU-07)
// ---------------------------------------------------------------------------
function pantallaCuentaCliente(parametros, contenedor) {
    var cliente = obtener('cliente', parametros.id);
    if (!cliente) {
        guardarMensaje('El cliente no existe.', 'error');
        navegar('/clientes');
        return;
    }
    var saldo = saldoCliente(cliente.id_cliente);
    var movimientos = listar('movimiento_credito', function (m) { return m.id_cliente == cliente.id_cliente; })
        .sort(function (a, b) { return b.fecha.localeCompare(a.fecha) || b.id_movimiento - a.id_movimiento; });

    var filas = '';
    movimientos.forEach(function (movimiento) {
        filas += '<tr><td>' + formatearFecha(movimiento.fecha) + '</td><td>' + (movimiento.tipo === 'FIADO' ? 'Fiado (suma deuda)' : 'Cobro (resta deuda)') + '</td>' +
            '<td>' + (movimiento.id_venta ? '<a href="#/ventas/ver?id=' + movimiento.id_venta + '">' + movimiento.id_venta + '</a>' : '-') + '</td>' +
            '<td class="derecha">' + formatearDinero(movimiento.monto) + '</td></tr>';
    });
    if (movimientos.length === 0) { filas = '<tr><td colspan="4">Todavía no hay movimientos.</td></tr>'; }

    var formularioCobro = '';
    if (saldo > 0) {
        formularioCobro = '<form class="formulario" id="formularioCobro"><h2>Registrar cobro</h2>' +
            '<label for="monto">Monto cobrado (máximo ' + formatearDinero(saldo) + ')</label>' +
            '<input type="number" id="monto" name="monto" min="0.01" max="' + saldo + '" step="0.01" required>' +
            '<div class="acciones"><button type="submit">Registrar cobro</button></div></form>';
    }

    contenedor.innerHTML =
        '<h1>Cuenta corriente: ' + escapar(cliente.nombre_cliente) + '</h1><div class="fila">' +
        '<div class="tarjeta">Saldo (deuda actual)<div class="numero-grande ' + (saldo > 0 ? 'alerta' : '') + '">' + formatearDinero(saldo) + '</div></div>' +
        '<div class="tarjeta">Límite de crédito<div class="numero-grande">' + formatearDinero(cliente.limite_credito) + '</div></div></div>' +
        formularioCobro + '<h2>Movimientos</h2><div class="tabla-contenedor"><table class="tabla"><thead><tr><th>Fecha</th><th>Tipo</th><th>Venta</th><th class="derecha">Monto</th></tr></thead>' +
        '<tbody>' + filas + '</tbody></table></div><div class="acciones"><a class="boton boton-secundario" href="#/clientes">Volver</a></div>';

    // Registra el cobro: agrega un movimiento tipo COBRO en la cuenta corriente
    if (saldo > 0) {
        document.getElementById('formularioCobro').addEventListener('submit', function (evento) {
            evento.preventDefault();
            intentar(function () {
                var monto = Number(datosDelFormulario(evento.target).monto);
                // El cobro tiene que ser mayor a cero y no puede superar lo que el cliente debe
                if (!(monto > 0) || monto > saldo + 0.001) {
                    throw new ErrorDeValidacion('El monto debe ser mayor a cero y no puede superar la deuda.');
                }
                insertar('movimiento_credito', { id_cliente: cliente.id_cliente, id_venta: null, fecha: ahora(), tipo: 'COBRO', monto: monto });
                guardarMensaje('Cobro registrado.');
                redibujar();
            });
        });
    }
}
