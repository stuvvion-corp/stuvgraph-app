// Textos de las pantallas de acceso. Español es el idioma base del panel; inglés se elige por el idioma del navegador.
// Para añadir un idioma basta otro diccionario con las mismas claves (el compilador exige que estén todas).
const es = {
  authTagline: 'TU CONTENIDO. EN TODAS PARTES.',
  authHeadline: 'Modela, escribe con IA y publica en web, apps y tiendas desde un solo lugar.',
  authPoint1: 'Tipos de contenido, componentes y zonas dinámicas',
  authPoint2: 'Editor por idioma con traducción y SEO asistidos por IA',
  authPoint3: 'API REST y GraphQL, webhooks y medios en S3',
  authPreviewTitle: 'Actividad del proyecto',
  authPreviewKpi1: 'Entradas',
  authPreviewKpi2: 'Idiomas',
  authPreviewKpi3: 'Borradores',
  signInTitle: 'StuvGraph Studio',
  signInHint: 'Entra con tu cuenta de STUVVION para gestionar el contenido de tu organización.',
  email: 'Correo',
  password: 'Contraseña',
  showPassword: 'Mostrar contraseña',
  hidePassword: 'Ocultar contraseña',
  tabLogin: 'Iniciar sesión',
  tabSignUp: 'Crear cuenta',
  signIn: 'Entrar',
  forgotPassword: '¿Olvidaste tu contraseña?',
  or: 'o',
  signInWithManager: 'Entrar con mi cuenta de Stuvvion (Manager)',
  backToSignIn: 'Volver a entrar',
  forgotTitle: 'Recupera tu contraseña',
  forgotHint: 'Escribe tu correo. Si la cuenta existe, te enviaremos un enlace.',
  forgotSent: 'Si la cuenta existe, el enlace va en camino.',
  sendLink: 'Enviar enlace',
  resetTitle: 'Elige una contraseña nueva',
  resetHint: 'Usa el enlace del correo; el código se rellena solo.',
  resetToken: 'Código del correo',
  newPassword: 'Contraseña nueva',
  passwordRules: 'Al menos 12 caracteres; evita contraseñas comunes.',
  resetAction: 'Cambiar contraseña',
  resetDone: 'Contraseña cambiada. Entra con la nueva.',
  loading: 'Cargando…',
  signOut: 'Cerrar sesión',
  genericError: 'Algo salió mal. Inténtalo de nuevo.',
};

type Key = keyof typeof es;

const en: Record<Key, string> = {
  authTagline: 'YOUR CONTENT. EVERYWHERE.',
  authHeadline: 'Model, write with AI and publish to web, apps and stores from one place.',
  authPoint1: 'Content types, components and dynamic zones',
  authPoint2: 'Per-language editor with AI translation and SEO',
  authPoint3: 'REST and GraphQL APIs, webhooks and S3 media',
  authPreviewTitle: 'Project activity',
  authPreviewKpi1: 'Entries',
  authPreviewKpi2: 'Languages',
  authPreviewKpi3: 'Drafts',
  signInTitle: 'StuvGraph Studio',
  signInHint: 'Sign in with your STUVVION account to manage your organization content.',
  email: 'Email',
  password: 'Password',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  tabLogin: 'Log in',
  tabSignUp: 'Sign up',
  signIn: 'Sign in',
  forgotPassword: 'Forgot your password?',
  or: 'or',
  signInWithManager: 'Continue with my Stuvvion account (Manager)',
  backToSignIn: 'Back to sign in',
  forgotTitle: 'Reset your password',
  forgotHint: 'Enter your email. If the account exists, we will send you a link.',
  forgotSent: 'If the account exists, a reset link is on its way.',
  sendLink: 'Send reset link',
  resetTitle: 'Choose a new password',
  resetHint: 'Use the link from the email; the code is filled in for you.',
  resetToken: 'Code from the email',
  newPassword: 'New password',
  passwordRules: 'At least 12 characters; avoid common passwords.',
  resetAction: 'Change password',
  resetDone: 'Your password was changed. Sign in with the new one.',
  loading: 'Loading…',
  signOut: 'Sign out',
  genericError: 'Something went wrong. Try again.',
};

const dict: Record<Key, string> = (typeof navigator !== 'undefined' && !navigator.language?.toLowerCase().startsWith('es')) ? en : es;

/** Traduce `key` sustituyendo `{var}`. */
export function t(key: Key, vars?: Record<string, string | number>): string {
  let s = dict[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}
