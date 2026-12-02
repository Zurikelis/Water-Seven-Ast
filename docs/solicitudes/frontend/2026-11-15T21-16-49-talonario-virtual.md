# Talonario virtual anual e imprimible de la conexión
- Fecha y hora (ISO completo): 2026-11-15T21:16:49-06:00
- De (área / persona): Backend / Codex por solicitud del responsable
- Para (área): Frontend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Talonario anual integrado en conexión, 12 cupones/estimados, recibos, totales API e impresión del navegador. Asistencias retirada. 3/3 E2E (375px claro/oscuro, impresión, año y permisos) y 3/3 Backend. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

## Qué se necesita

Conectar la vista del personal a `GET /juntas/:juntaId/conexiones/:registroId/talonario?anio=AAAA` y reemplazar las pestañas «Talonarios» y «Asistencias» de la conexión por este talonario virtual. Solo lectura con `cobros.ver`, sin creación de talonarios físicos ni registro de asistencias. Año opcional entre 2000 y 2100, por defecto el año civil de `fn_hoy()` (Honduras).

Contrato de respuesta 200:

```ts
type Dinero = string; // decimal de dos posiciones; nunca float
type Talonario = {
  conexion: { conexionId: number; codigo: string; abonadoNombre: string;
    direccion: string | null; sector: string; calle: string | null;
    estado: 'solicitada' | 'activa' | 'suspendida' | 'cancelada' };
  anio: number;
  tarifa: { nombre: string | null; montoMensual: Dinero | null };
  meses: {
    periodo: string; // AAAA-MM; doce filas ordenadas enero a diciembre
    cargoId: number | null; monto: Dinero | null; fechaVencimiento: string | null;
    estado: 'pagado' | 'parcial' | 'pendiente' | 'anulado' | 'sin_emitir' | 'estimado';
    montoPagado: Dinero; saldo: Dinero | null; montoEstimado: Dinero | null;
    pagos: { pagoId: number; serie: string; numeroRecibo: string;
      fechaPago: string; montoAplicado: Dinero }[];
  }[];
  otrosCargos: { cargoId: number; tipo: 'pegue' | 'reconexion' | 'multa';
    descripcion: string | null; monto: Dinero; estado: 'pagado' | 'parcial' | 'pendiente' | 'anulado';
    fechaVencimiento: string | null; montoPagado: Dinero }[];
  totales: { cargado: Dinero; pagado: Dinero; saldo: Dinero };
};
```

Fechas civiles `AAAA-MM-DD` sin conversión a UTC. Nulos explícitos. Los recibos solo cuentan pagos registrados, no anulados ni rechazados; los pendientes de verificación sí cuentan hasta ser rechazados. Un pago puede aparecer en varios cargos por el monto aplicado a cada uno, no por el total del recibo.

Mes sin cargo: `cargoId,monto,fechaVencimiento,saldo=null`, `montoPagado='0.00'`, `pagos=[]`. Mes actual/pasado: `sin_emitir`, `montoEstimado=null`. Mes futuro: `estimado` con la cuota vigente hoy; sin cuota vigente, estimado `null`. No presentarlo como deuda emitida ni promesa de tarifa futura. Mes anulado conserva monto histórico y saldo cero; si se reemitió, se muestra el cargo vigente del periodo. Otros cargos corresponden al año de emisión. Totales incluyen mensualidades y otros cargos emitidos no anulados; excluyen estimados.

Diseño imprimible: cabecera con junta, conexión, abonado, dirección y año; tabla de los doce meses con monto, pagado, saldo, estado y recibos; sección de otros cargos y totales. Distinguir visualmente estimados/anulados/sin emitir, con leyenda. Botón «Imprimir / Guardar PDF» mediante impresión del navegador; CSS de impresión para ocultar navegación/acciones, repetir encabezados y evitar filas cortadas. No se requiere generación de PDF en el servidor.

Errores `{error:{code,message,details?}}`: 400 query inválida, 401 sesión/cuenta inválida, 403 sin permiso o junta ajena, 404 conexión inexistente/ajena. Mantener `Cache-Control: no-store`. La API no registra auditoría de negocio al consultar ni crea cargos al mostrar estimados.

## Para qué (qué desbloquea)

Permitir al personal consultar y entregar al abonado el estado anual de la conexión con cargos, aplicaciones y recibos reales.

## Impacto si se hace / riesgos

Se reemplazan pestañas sin contrato de talonario físico/asistencia; no interpretar estimados como cargos cobrables. Implementado localmente; falta integración Frontend y aceptación QA.

## Impacto si no se hace

La pantalla mantiene datos o acciones sin respaldo del Backend y no ofrece impresión del estado anual real.

## Criterios de aceptación

- Selector de año, doce meses, tarifa vigente, recibos, otros cargos y totales conforme al contrato, sin cálculos financieros en float.
- Comprobar pagado/parcial/pendiente/anulado/sin emitir/estimado, pagos rechazados/anulados y tarifa ausente.
- Impresión legible y guardado PDF del navegador; navegación por teclado, foco y contraste AA.
- Estados carga/vacío/error/reintento; sin datos de junta anterior al cambiar contexto; permiso y errores 400/401/403/404.
- QA con API integrada; ninguna escritura ni cargo creado al consultar/imprimir.

## Referencias (archivos, V#, T#)

- `Backend/src/modules/operacion/talonario.{schema,repository,routes}.ts`, `Backend/test/talonario.test.ts`.
- SPEC I.operacion.talonario, V35, V38, V64 (confirmada por responsable 2026-11-15).
- [Plan D](../../analisis/backend/2026-11-15T16-34-22-plan-tanda-backend.md).
