# La base de demostración y las pruebas E2E no arrancan tras la referencia 027
- Fecha y hora (ISO completo): 2026-11-23T23:40:00-06:00
- De (área / persona): Frontend (por petición del responsable)
- Para (área): Backend
- Urgencia: alta
- Estado: atendida
- Resolución: 2026-11-24 — resuelta en develop por el PR #53. (1) B64: `restoreDevelopmentViews` crea las vistas por rondas, reintenta 42P01 y lanza el error real si una ronda no avanza; `dev:security-demo` responde `/health` 200. (2) B62: forma aprobada = `SET LOCAL session_replication_role = replica` solo en la transacción del reinicio, con helpers `reiniciarDatosDePrueba` (Backend/test/helpers.ts) y `reiniciarDatos`/`vaciarTablas` (Frontend/e2e/fixtures.ts), ya aplicados en las 11 especificaciones; la inmutabilidad sigue activa durante las pruebas. Las suites que reconstruyen el fixture (p. ej. security V10/V25) fallan si una vista vuelve a crearse antes de su dependencia. E2E: 241 pasan; 9 de reportes de Frontend fallan por otra causa (aviso enviado).

## Qué se necesita
Dos defectos aparecieron tras fusionar la referencia 027 (`Backend/src/db/generated-development/` y `Backend/database/reference/`). Comprobados el 2026-11-23 con `npm run dev:security-demo` y con una base PGlite nueva.

1. **Orden de las vistas.** `initializeDevelopmentFixture` crea las vistas en el orden en que aparecen en el SQL `0000_skinny_black_tarantula.sql` (`restoreDevelopmentViews`, que asume «el SQL inicial ya está ordenado por dependencias»). En la referencia regenerada, `vw_conciliaciones` aparece antes de `vw_conciliaciones_vigencia` (y de `vw_conciliaciones_por_cuenta`), de las que depende, y el arranque falla con `error: relation "vw_conciliaciones_vigencia" does not exist` (código 42P01). Resultado: el servidor de demostración (`dev:security-demo`) no inicia y, con él, el `webServer` de Playwright: **ninguna E2E puede correr**. Es el mismo tipo de defecto de la causa B13 (vista creada antes de su dependencia). Se pide ordenar la referencia por dependencias o hacer que el fixture resuelva el orden (por ejemplo, reintentando hasta crear todas las vistas).
2. **`TRUNCATE … CASCADE` bloqueado.** Los triggers de inmutabilidad de conciliaciones (error `CO009`, «Las conciliaciones son historial inmutable») impiden `TRUNCATE`. Las E2E reinician la base en cada prueba con `TRUNCATE public.usuarios,public.juntas,public.roles RESTART IDENTITY CASCADE`, y esa cascada alcanza `conciliaciones` por sus claves foráneas, así que falla con ese error. Se pide indicar la forma aprobada de reiniciar una base desechable (por ejemplo, un modo de prueba o una función que el fixture pueda usar) o confirmar que debe cambiarse en los fixtures y en las E2E.

## Para qué (qué desbloquea)
Que `dev:security-demo` y la suite E2E (182 pruebas) vuelvan a ejecutarse, para validar con QA lo que Frontend entregó después de esta fusión.

## Impacto si se hace / riesgos
Solo toca fixtures y su referencia de pruebas (carril Backend/DBA). El punto 2 puede obligar a ajustar los `beforeEach` de unas 10 especificaciones E2E (carril QA, con anotación de excepción); Frontend lo hará cuando se defina la forma aprobada.

## Impacto si no se hace
Sin base de demostración ni E2E no hay verificación automática de ninguna pantalla; el CI en rojo oculta cualquier otro defecto.

## Criterios de aceptación
- `npm --prefix Backend run dev:security-demo` inicia y responde en `/health`.
- `npx playwright test` en `Frontend` arranca su `webServer` y las pruebas pueden reiniciar la base entre pruebas.
- Pruebas del fixture que impidan volver a crear una vista antes de su dependencia.

## Referencias (archivos, V#, T#)
`Backend/scripts/development-fixture.ts`, `Backend/scripts/restore-development-metadata.ts`, `Backend/src/db/generated-development/0000_skinny_black_tarantula.sql`, B13, B39, V11, V25, T42, `Frontend/e2e/*.spec.ts` (`beforeEach` con `TRUNCATE`).
