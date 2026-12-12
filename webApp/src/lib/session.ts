import { createWebGateway, createWebSession } from 'sharedLogic';

const env = import.meta.env;

// Login directo contra Management (portal de clientes); el JWT resultante es el que acepta stuvgraph-api.
// Los tokens viven solo en memoria dentro de sharedLogic (nunca en localStorage/sessionStorage): recargar = iniciar sesión.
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
