-- =====================================================================
-- Casa Ramírez - Base de datos (versión simple para el TP y la web)
-- MySQL 8 o MariaDB (XAMPP) / InnoDB. Ejecutar completo sobre un servidor vacío.
-- 15 tablas + 2 vistas + datos iniciales.
-- =====================================================================
DROP DATABASE IF EXISTS CasaRamirez;
CREATE DATABASE CasaRamirez CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE CasaRamirez;

-- ---------- CATÁLOGO ----------
CREATE TABLE rubro (
  id_rubro      INT AUTO_INCREMENT PRIMARY KEY,
  nombre_rubro  VARCHAR(60) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE proveedor (
  id_proveedor  INT AUTO_INCREMENT PRIMARY KEY,
  razon_social  VARCHAR(100) NOT NULL,
  cuit          VARCHAR(13) UNIQUE,
  telefono      VARCHAR(30)
) ENGINE=InnoDB;

CREATE TABLE productos (
  id_productos    INT AUTO_INCREMENT PRIMARY KEY,
  codigo_barras   VARCHAR(30) UNIQUE,
  descripcion     VARCHAR(150) NOT NULL,
  id_rubro        INT NOT NULL,
  id_proveedor    INT NULL,
  unidad_medida   VARCHAR(15) NOT NULL DEFAULT 'unidad',   -- unidad, kg, metro, litro
  permite_decimal BOOLEAN NOT NULL DEFAULT FALSE,          -- venta por peso/medida
  stock           DECIMAL(10,3) NOT NULL DEFAULT 0,
  stock_minimo    DECIMAL(10,3) NOT NULL DEFAULT 0,
  activo          BOOLEAN NOT NULL DEFAULT TRUE,           -- baja lógica
  CONSTRAINT fk_prod_rubro FOREIGN KEY (id_rubro) REFERENCES rubro(id_rubro),
  CONSTRAINT fk_prod_prov  FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor),
  INDEX idx_prod_desc (descripcion)
) ENGINE=InnoDB;

-- Historial de precios: el precio vigente es el de fecha_desde más reciente
CREATE TABLE precio (
  id_precio     INT AUTO_INCREMENT PRIMARY KEY,
  id_producto   INT NOT NULL,
  precio_costo  DECIMAL(12,2) NOT NULL,
  precio_venta  DECIMAL(12,2) NOT NULL,
  fecha_desde   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_precio_prod FOREIGN KEY (id_producto) REFERENCES productos(id_productos),
  INDEX idx_precio_vigente (id_producto, fecha_desde)
) ENGINE=InnoDB;

-- ---------- PERSONAS ----------
CREATE TABLE sucursal (
  id_sucursal  INT AUTO_INCREMENT PRIMARY KEY,
  nombre       VARCHAR(80) NOT NULL,
  direccion    VARCHAR(120)
) ENGINE=InnoDB;

CREATE TABLE usuario (
  id_usuario      INT AUTO_INCREMENT PRIMARY KEY,
  nombre          VARCHAR(60) NOT NULL UNIQUE,
  contrasena_hash VARCHAR(255) NOT NULL,                   -- nunca texto plano (bcrypt/argon2)
  rol             ENUM('DUENO','ADMINISTRACION','MOSTRADOR') NOT NULL DEFAULT 'MOSTRADOR',
  id_sucursal     INT NOT NULL,
  activo          BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_usr_suc FOREIGN KEY (id_sucursal) REFERENCES sucursal(id_sucursal)
) ENGINE=InnoDB;

CREATE TABLE cliente (
  id_cliente      INT AUTO_INCREMENT PRIMARY KEY,
  nombre_cliente  VARCHAR(100) NOT NULL,
  telefono        VARCHAR(30),
  cuit            VARCHAR(13),
  limite_credito  DECIMAL(12,2) NOT NULL DEFAULT 0,
  activo          BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

-- ---------- VENTAS ----------
CREATE TABLE medio_pago (
  id_medio_pago  INT AUTO_INCREMENT PRIMARY KEY,
  nombre         VARCHAR(40) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE venta (
  id_venta     INT AUTO_INCREMENT PRIMARY KEY,
  fecha_venta  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  id_cliente   INT NULL,                                   -- NULL = consumidor final
  id_usuario   INT NOT NULL,
  id_sucursal  INT NOT NULL,
  total        DECIMAL(12,2) NOT NULL DEFAULT 0,
  estado       ENUM('COMPLETADA','ANULADA') NOT NULL DEFAULT 'COMPLETADA',
  CONSTRAINT fk_venta_cli FOREIGN KEY (id_cliente)  REFERENCES cliente(id_cliente),
  CONSTRAINT fk_venta_usr FOREIGN KEY (id_usuario)  REFERENCES usuario(id_usuario),
  CONSTRAINT fk_venta_suc FOREIGN KEY (id_sucursal) REFERENCES sucursal(id_sucursal),
  INDEX idx_venta_fecha (fecha_venta)
) ENGINE=InnoDB;

-- precio y costo_unitario se copian al vender (así el historial no cambia si luego sube el precio)
CREATE TABLE detalle_venta (
  id_detalle_venta INT AUTO_INCREMENT PRIMARY KEY,
  id_venta         INT NOT NULL,
  id_producto      INT NOT NULL,
  cantidad         DECIMAL(10,3) NOT NULL CHECK (cantidad > 0),
  precio           DECIMAL(12,2) NOT NULL,
  costo_unitario   DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_dv_venta FOREIGN KEY (id_venta)    REFERENCES venta(id_venta),
  CONSTRAINT fk_dv_prod  FOREIGN KEY (id_producto) REFERENCES productos(id_productos)
) ENGINE=InnoDB;

CREATE TABLE pago (
  id_pago        INT AUTO_INCREMENT PRIMARY KEY,
  id_venta       INT NOT NULL,
  id_medio_pago  INT NOT NULL,
  monto          DECIMAL(12,2) NOT NULL CHECK (monto > 0),
  fecha          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pago_venta FOREIGN KEY (id_venta)       REFERENCES venta(id_venta),
  CONSTRAINT fk_pago_medio FOREIGN KEY (id_medio_pago)  REFERENCES medio_pago(id_medio_pago)
) ENGINE=InnoDB;

-- Cuenta corriente: FIADO suma deuda, COBRO la reduce. Saldo = SUM(FIADO) - SUM(COBRO)
CREATE TABLE movimiento_credito (
  id_movimiento  INT AUTO_INCREMENT PRIMARY KEY,
  id_cliente     INT NOT NULL,
  id_venta       INT NULL,
  fecha          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  tipo           ENUM('FIADO','COBRO') NOT NULL,
  monto          DECIMAL(12,2) NOT NULL CHECK (monto > 0),
  CONSTRAINT fk_mc_cli   FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente),
  CONSTRAINT fk_mc_venta FOREIGN KEY (id_venta)   REFERENCES venta(id_venta),
  INDEX idx_mc_cliente (id_cliente)
) ENGINE=InnoDB;

CREATE TABLE factura (
  id_factura         INT AUTO_INCREMENT PRIMARY KEY,
  id_venta           INT NOT NULL UNIQUE,
  punto_venta        INT NOT NULL,
  tipo_factura       CHAR(1) NOT NULL,                     -- A, B o C
  numero_comprobante INT NULL,
  cae                VARCHAR(20) NULL,                     -- lo devuelve ARCA
  vencimiento_cae    DATE NULL,
  importe_total      DECIMAL(12,2) NOT NULL,
  estado             ENUM('PENDIENTE','APROBADA','RECHAZADA') NOT NULL DEFAULT 'PENDIENTE',
  CONSTRAINT fk_fact_venta FOREIGN KEY (id_venta) REFERENCES venta(id_venta)
) ENGINE=InnoDB;

-- ---------- COMPRAS ----------
CREATE TABLE compra (
  id_compra     INT AUTO_INCREMENT PRIMARY KEY,
  id_proveedor  INT NOT NULL,
  fecha         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total         DECIMAL(12,2) NOT NULL DEFAULT 0,
  estado        ENUM('PENDIENTE','RECIBIDA') NOT NULL DEFAULT 'PENDIENTE',
  CONSTRAINT fk_compra_prov FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor)
) ENGINE=InnoDB;

CREATE TABLE detalle_compra (
  id_detalle_compra INT AUTO_INCREMENT PRIMARY KEY,
  id_compra         INT NOT NULL,
  id_producto       INT NOT NULL,
  cantidad          DECIMAL(10,3) NOT NULL CHECK (cantidad > 0),
  costo_unitario    DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_dc_compra FOREIGN KEY (id_compra)   REFERENCES compra(id_compra),
  CONSTRAINT fk_dc_prod   FOREIGN KEY (id_producto) REFERENCES productos(id_productos)
) ENGINE=InnoDB;

-- ---------- VISTAS ----------
CREATE VIEW v_saldo_cliente AS
SELECT c.id_cliente, c.nombre_cliente, c.limite_credito,
       COALESCE(SUM(CASE m.tipo WHEN 'FIADO' THEN m.monto ELSE -m.monto END), 0) AS saldo
FROM cliente c
LEFT JOIN movimiento_credito m ON m.id_cliente = c.id_cliente
GROUP BY c.id_cliente, c.nombre_cliente, c.limite_credito;

CREATE VIEW v_stock_bajo AS
SELECT id_productos, descripcion, stock, stock_minimo
FROM productos
WHERE activo = TRUE AND stock <= stock_minimo;

-- ---------- DATOS INICIALES ----------
INSERT INTO medio_pago (nombre) VALUES ('Efectivo'), ('Transferencia'), ('Tarjeta'), ('QR');
INSERT INTO sucursal (nombre, direccion) VALUES ('Casa Ramírez - Central', NULL);
INSERT INTO rubro (nombre_rubro) VALUES ('Ferretería'), ('Limpieza'), ('Librería');
-- El primer usuario (dueño) se crea desde la aplicación para guardar la contraseña ya hasheada.
