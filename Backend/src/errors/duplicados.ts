import { AppError } from './app-error.js';

/**
 * B2 (QA M-09): restricción única de PostgreSQL → campo del cuerpo de la petición y mensaje.
 * Nombres tomados de la referencia DBA development (src/db/generated-development/schema.ts); una prueba
 * comprueba que siguen existiendo. Las restricciones de varias columnas que no señalan un solo campo quedan sin `campo`.
 */
const restricciones: Record<string, { campo?: string; mensaje: string }> = {
  ux_usuarios_usuario_norm: { campo: 'username', mensaje: 'El nombre de usuario ya está en uso' },
  usuarios_usuario_key: { campo: 'username', mensaje: 'El nombre de usuario ya está en uso' },
  ux_usuarios_correo_norm: { campo: 'email', mensaje: 'El correo ya pertenece a una cuenta' },
  usuarios_correo_key: { campo: 'email', mensaje: 'El correo ya pertenece a una cuenta' },
  ux_usuarios_dni: { campo: 'dni', mensaje: 'El DNI ya está registrado' },
  uq_roles_junta_codigo: { campo: 'code', mensaje: 'Ya existe un rol con ese código en la junta' },
  ux_juntas_nombre: { campo: 'nombre', mensaje: 'Ya existe una junta con ese nombre' },
  uq_sectores_junta_nombre: { campo: 'nombre', mensaje: 'Ya existe un sector con ese nombre en la junta' },
  uq_calles_sector_nombre: { campo: 'nombre', mensaje: 'Ya existe una calle con ese nombre en el sector' },
  uq_tipos_tarifa_junta_codigo: { campo: 'codigo', mensaje: 'Ya existe un tipo de tarifa con ese código en la junta' },
  uq_tipos_tarifa_junta_nombre: { campo: 'nombre', mensaje: 'Ya existe un tipo de tarifa con ese nombre en la junta' },
  ux_tipos_tarifa_combinacion: { mensaje: 'Ya existe un tipo activo para esta combinación de tercera edad y cisterna en la junta' },
  uq_abonados_junta_dni: { campo: 'dni', mensaje: 'Ya existe un abonado con ese DNI en la junta' },
  uq_conexiones_junta_codigo: { campo: 'codigo', mensaje: 'Ya existe una conexión con ese código en la junta' },
  ux_cuenta_junta_banco_numero: { campo: 'numeroCuenta', mensaje: 'Ya existe una cuenta con ese banco y número en la junta' },
  saldos_bancarios_cuenta_id_fecha_corte_key: { campo: 'fechaCorte', mensaje: 'Ya existe un saldo registrado para esta cuenta en la fecha de corte indicada' },
  categorias_financieras_nombre_tipo_key: { campo: 'nombre', mensaje: 'Ya existe una categoría con ese nombre y tipo' },
  ux_pagos_recibo: { campo: 'numeroRecibo', mensaje: 'Ya existe un recibo con ese número y serie en la junta' },
};
export const restriccionesConCampo = Object.keys(restricciones);

/** Mensaje vigente para rutas públicas y restricciones no mapeadas: no revela qué dato existe. */
export const mensajeDuplicadoGenerico = 'El usuario, correo, nombre o código ya existe';

/**
 * Convierte un 23505 en 409. Con `detallar` (solo operaciones autenticadas vía withActor) indica el campo en
 * `details.campo`; sin él conserva exactamente las respuestas previas a B2 (registro público, invitaciones, auth).
 */
export function conflictoDuplicado(constraint: string | undefined, detallar: boolean): AppError {
  if (!detallar) {
    if (constraint === 'ux_usuarios_dni') return new AppError('CONFLICT', 'El DNI ya está registrado');
    if (constraint === 'ux_tipos_tarifa_combinacion') return new AppError('CONFLICT', restricciones.ux_tipos_tarifa_combinacion!.mensaje);
    return new AppError('CONFLICT', mensajeDuplicadoGenerico);
  }
  const conocida = constraint ? restricciones[constraint] : undefined;
  if (!conocida) return new AppError('CONFLICT', mensajeDuplicadoGenerico);
  return new AppError('CONFLICT', conocida.mensaje, conocida.campo ? { campo: conocida.campo } : undefined);
}
