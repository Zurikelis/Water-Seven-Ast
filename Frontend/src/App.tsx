import { BrowserRouter, Navigate, Route, Routes } from "react-router"

import { CatalogosProvider } from "@/components/catalogos-provider"
import { AuthProvider, BloquearSuperadmin, RequireAuth, RequireSuperadmin, useAuth } from "@/components/auth-provider"
import { RolesProvider } from "@/components/roles-provider"
import { AvisoSolicitudes } from "@/components/aviso-solicitudes"
import { Notificaciones } from "@/components/notificaciones"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import AdminLayout from "@/layouts/admin-layout"
import AppLayout from "@/layouts/app-layout"
import CobrosCajaPage from "@/pages/cobros-caja"
import CobrosCargosPage from "@/pages/cobros-cargos"
import CobrosEmisionPage from "@/pages/cobros-emision"
import CobrosVerificarPage from "@/pages/cobros-verificar"
import ConciliacionDetallePage from "@/pages/conciliacion-detalle"
import ConciliacionNuevaPage from "@/pages/conciliacion-nueva"
import ConciliacionPage from "@/pages/conciliacion"
import FinanzasCategoriasPage from "@/pages/finanzas-categorias"
import FinanzasCuentasPage from "@/pages/finanzas-cuentas"
import FinanzasInformesPage from "@/pages/finanzas-informes"
import FinanzasCuentaDetallePage from "@/pages/finanzas-cuenta-detalle"
import FinanzasSaldosPage from "@/pages/finanzas-saldos"
import TarifasConexionesPage from "@/pages/tarifas-conexiones"
import ConexionPage from "@/pages/conexion"
import AbonadosPage from "@/pages/abonados"
import AsistenteIAPage from "@/pages/asistente-ia"
import ConexionesPage from "@/pages/conexiones"
import ConfiguracionPage from "@/pages/configuracion"
import ReclamosPage from "@/pages/reclamos"
import SuspensionesPage from "@/pages/suspensiones"
import CatalogosPage from "@/pages/catalogos"
import ChangePasswordPage from "@/pages/change-password"
import ForgotPasswordPage from "@/pages/forgot-password"
import JuntasPage from "@/pages/juntas"
import LandingPage from "@/pages/landing"
import AcercaPage from "@/pages/acerca"
import LoginPage from "@/pages/login"
import DashboardPage from "@/pages/dashboard"
import InvitacionPage from "@/pages/invitacion"
import MiPerfilPage from "@/pages/mi-perfil"
import PreferencesPage from "@/pages/preferences"
import RolesPermisosPage from "@/pages/roles-permisos"
import BitacoraPage from "@/pages/bitacora"
import UsuariosPage from "@/pages/usuarios"
import SignupPage from "@/pages/signup"
import RegistroEnviadoPage from "@/pages/registro-enviado"
import SolicitudesRegistroPage from "@/pages/solicitudes-registro"

function ScopedAppLayout() {
  const auth = useAuth()
  return <RolesProvider><CatalogosProvider key={`${auth.identityKey}:${auth.juntaId}`}><AppLayout /></CatalogosProvider></RolesProvider>
}

function ScopedAdminLayout() {
  return <RolesProvider><AdminLayout /></RolesProvider>
}

export default function App() {
  return <ThemeProvider><Notificaciones /><TooltipProvider><BrowserRouter><AuthProvider>
    <AvisoSolicitudes />
    <Routes>
      <Route element={<RequireAuth />}>
        <Route element={<ScopedAppLayout />}>
          {/* El superadministrador entra a la junta y ve su parte administrativa, pero no el dashboard ni los módulos operativos. */}
          <Route element={<BloquearSuperadmin />}><Route path="dashboard" element={<DashboardPage />} /></Route>
          {/* TODO(Backend/DBA): proteger con el permiso `ia.consultar` cuando exista; en el maquetado basta con no ser superadmin. */}
          <Route element={<BloquearSuperadmin />}><Route path="asistente-ia" element={<AsistenteIAPage />} /></Route>
          <Route element={<BloquearSuperadmin />}>
          <Route element={<RequireAuth permission="abonados.ver" />}>
            <Route path="abonados" element={<AbonadosPage />} />
            <Route path="abonados/conexiones/:codigo" element={<ConexionPage />} />
          </Route>
          </Route>
          <Route element={<BloquearSuperadmin />}>
          <Route element={<RequireAuth permission="conexiones.ver" />}>
            <Route path="conexiones" element={<ConexionesPage />} />
          </Route>
          </Route>
          <Route element={<RequireAuth permission="juntas.ver" />}>
            <Route path="configuracion" element={<ConfiguracionPage />} />
          </Route>
          <Route element={<BloquearSuperadmin />}>
          <Route element={<RequireAuth permission="reclamos.ver" />}>
            <Route path="reclamos" element={<ReclamosPage />} />
          </Route>
          </Route>
          <Route element={<BloquearSuperadmin />}>
          <Route element={<RequireAuth permission="cobros.ver" />}>
            <Route path="suspensiones" element={<SuspensionesPage />} />
          </Route>
          </Route>
          <Route element={<BloquearSuperadmin />}><Route element={<RequireAuth permission="catalogos.ver" />}><Route path="catalogos" element={<CatalogosPage />} /><Route path="catalogos/calles" element={<CatalogosPage />} /><Route path="catalogos/tipos" element={<CatalogosPage />} /><Route path="catalogos/tarifas" element={<CatalogosPage />} /></Route></Route>
          {/* El Calendario de distribución se retiró: su dirección vieja lleva al inicio. */}
          <Route path="calendario" element={<Navigate to="/dashboard" replace />} />
          <Route element={<BloquearSuperadmin />}>
          <Route element={<RequireAuth permission="cobros.ver" />}>
            <Route path="cobros/cargos" element={<CobrosCargosPage />} />
            <Route path="cobros/emision" element={<CobrosEmisionPage />} />
            <Route path="cobros/caja" element={<CobrosCajaPage />} />
            <Route path="cobros/verificar" element={<CobrosVerificarPage />} />
          </Route>
          </Route>
          <Route element={<BloquearSuperadmin />}><Route element={<RequireAuth permission="catalogos.ver" />}><Route path="tarifas/conexiones" element={<TarifasConexionesPage />} /></Route></Route>
          <Route element={<BloquearSuperadmin />}>
          <Route element={<RequireAuth permission="finanzas.ver" />}>
            <Route path="finanzas/cuentas" element={<FinanzasCuentasPage />} />
            <Route path="finanzas/cuentas/:cuentaId" element={<FinanzasCuentaDetallePage />} />
            {/* El libro de movimientos ahora es el detalle de cada cuenta: la ruta vieja lleva a la lista de cuentas. */}
            <Route path="finanzas/movimientos" element={<Navigate to="/finanzas/cuentas" replace />} />
            <Route path="finanzas/saldos" element={<FinanzasSaldosPage />} />
            <Route path="finanzas/categorias" element={<FinanzasCategoriasPage />} />
            <Route path="finanzas/conciliacion" element={<ConciliacionPage />} />
            <Route path="finanzas/conciliacion/:id" element={<ConciliacionDetallePage />} />
            <Route path="finanzas/informes" element={<FinanzasInformesPage />} />
          </Route>
          </Route>
          <Route element={<BloquearSuperadmin />}>
          <Route element={<RequireAuth permission="finanzas.editar" />}>
            <Route path="finanzas/conciliacion/nueva" element={<ConciliacionNuevaPage />} />
          </Route>
          </Route>
          <Route path="mi-perfil" element={<MiPerfilPage />} />
          <Route path="preferencias" element={<PreferencesPage />} />
          <Route element={<RequireAuth permission="bitacora.ver" />}><Route path="bitacora" element={<BitacoraPage />} /></Route>
          <Route element={<RequireAuth permission="usuarios.ver" />}><Route path="usuarios" element={<UsuariosPage />} /></Route>
          <Route path="usuarios/invitaciones" element={<UsuariosPage />} />
          {/* Direcciones anteriores: esas pantallas ahora viven en la administración general. */}
          <Route path="solicitudes-registro" element={<Navigate to="/admin/solicitudes-registro" replace />} />
          <Route element={<RequireAuth permission="roles.ver" />}><Route path="roles-y-permisos" element={<RolesPermisosPage />} /></Route>
          <Route path="usuarios/cuentas" element={<Navigate to="/admin/cuentas" replace />} />
        </Route>
        {/* Administración general: flujos de toda la plataforma, solo superadministradores, con su propio menú lateral. */}
        <Route element={<RequireSuperadmin />}>
          <Route element={<ScopedAdminLayout />}>
            <Route path="admin/solicitudes-registro" element={<SolicitudesRegistroPage />} />
            <Route path="admin/roles-y-permisos" element={<Navigate to="/roles-y-permisos" replace />} />
            <Route path="admin/cuentas" element={<UsuariosPage />} />
            {/* Categorías financieras y destino contable son globales (sin junta) y solo el superadministrador los edita. */}
            <Route path="admin/categorias-financieras" element={<FinanzasCategoriasPage />} />
          </Route>
        </Route>
        <Route path="juntas" element={<JuntasPage />} />
      </Route>
      <Route index element={<LandingPage />} />
      <Route path="acerca" element={<AcercaPage />} />
      <Route path="login" element={<LoginPage />} />
      <Route path="registro" element={<SignupPage />} />
      <Route path="registro/enviada" element={<RegistroEnviadoPage />} />
      <Route path="invitacion/:token" element={<InvitacionPage />} />
      <Route path="olvide-contrasena" element={<ForgotPasswordPage />} />
      <Route path="cambiar-contrasena" element={<ChangePasswordPage />} />
    </Routes>
  </AuthProvider></BrowserRouter></TooltipProvider></ThemeProvider>
}
