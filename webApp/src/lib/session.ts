import { createWebGateway, createWebSession } from 'sharedLogic';

const env = import.meta.env;

// Dos entradas, misma cuenta de cliente de Management: el formulario propio (POST /api/v1/tenant/auth/login) o
// "Entrar con Stuvvion", que pasa por Manager y vuelve a /sso con un código de un solo uso que canjea stuvgraph-api.
// Los tokens viven en el sessionStorage de la pestaña (sharedLogic/WebSessionStorage): F5 conserva la sesión.
export const session = createWebSession(env.VITE_STUVVION_API_BASE_URL, env.VITE_STUVGRAPH_API_BASE_URL, env.VITE_STUVVION_ENVIRONMENT);
export const gateway = createWebGateway(session);

let started = false; // evita doble arranque con React StrictMode
export function startSession() {
  if (started) return;
  started = true;
  restoreProject();
  session.start();
}

/** Envuelve una llamada de la fachada que informa `null` si fue bien o un mensaje para la persona. */
export function publicCall(run: (done: (error: string | null | undefined) => void) => void): Promise<void> {
  return new Promise((resolve, reject) => run((error) => (error ? reject(new Error(error)) : resolve())));
}

// El proyecto activo no es un secreto: se recuerda entre recargas para volver al mismo sitio.
const PROJECT_KEY = 'stuvgraph.project';
function restoreProject() {
  try { const id = localStorage.getItem(PROJECT_KEY); if (id) session.selectProject(id); } catch { /* sin storage */ }
}
export function selectProject(id: string | null) {
  session.selectProject(id);
  try { if (id) localStorage.setItem(PROJECT_KEY, id); else localStorage.removeItem(PROJECT_KEY); } catch { /* ignorar */ }
}

// ---- Volver a donde iba la persona tras iniciar sesión (solo rutas internas).
const RETURN_KEY = 'stuvgraph.returnTo';
const SAFE_PATH = /^\/(?!\/)[A-Za-z0-9\-._~%/?=&]{0,300}$/;
export function rememberReturnTo(path: string) {
  if (SAFE_PATH.test(path) && !path.startsWith('/login') && !path.startsWith('/sso')) sessionStorage.setItem(RETURN_KEY, path);
}
export function takeReturnTo(): string {
  const p = sessionStorage.getItem(RETURN_KEY);
  sessionStorage.removeItem(RETURN_KEY);
  return p && SAFE_PATH.test(p) ? p : '/';
}

// ---- Entrada por Manager (SSO). El `state` aleatorio liga la vuelta a esta pestaña.
const STATE_KEY = 'stuvgraph.sso.state';
export const managerUrl: string = (env.VITE_STUVVION_MANAGER_URL ?? '').replace(/\/$/, '');
export function signInWithManager() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const state = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  sessionStorage.setItem(STATE_KEY, state);
  window.location.assign(`${managerUrl}/apps/stuvgraph/open?state=${encodeURIComponent(state)}`);
}
/**
 * Vuelta desde Manager. Si esta pestaña inició la entrada, el `state` debe coincidir; si llega sin `state`
 * ("Abrir" desde el portal de Manager) se acepta: el código es de un solo uso, de 60 s y ligado a StuvGraph.
 */
export function completeSignInWithManager(code: string | null, state: string | null): string | null {
  const expected = sessionStorage.getItem(STATE_KEY);
  sessionStorage.removeItem(STATE_KEY);
  if (!code) return 'Falta el código de acceso. Vuelve a entrar desde Manager.';
  if (expected && state !== expected) return 'El enlace de acceso no corresponde a esta pestaña. Vuelve a intentarlo.';
  if (!expected && state) return 'El enlace de acceso no corresponde a esta pestaña. Vuelve a intentarlo.';
  session.signInWithCode(code);
  return null;
}
