const en = {
  dump: 'Dump', projects: 'Projects', history: 'History', settings: 'Settings',
  placeholder: "What's on your mind? Just dump it…",
  send: 'Send', recording: 'Recording… tap to stop', holding: 'Recording… release to send, swipe up to cancel', releaseToCancel: 'Release to cancel', swipeToCancel: 'Swipe up to cancel', canceled: 'Recording canceled', record: 'Tap or hold to record', cancel: 'Cancel',
  needsYou: 'Where should this go?', discard: 'Discard', recent: 'Recent dumps',
  processing: 'Organizing…', pending: 'Waiting…', failed: 'Failed', retry: 'Retry',
  nothing: 'Nothing here yet. Dump a thought!', emptyHistory: 'Nothing finished yet.',
  markDone: 'Done', drop: 'Give up', reopen: 'Reopen', delete: 'Delete', edit: 'Edit', save: 'Save',
  moveTo: 'Move to', noProject: 'No project (top level)', addStep: 'Add a step…', stepAdded: 'Step added', options: 'Options', done: 'Done', dropped: 'Dropped',
  signIn: 'Sign in', signUp: 'Create account', email: 'Email', password: 'Password',
  haveAccount: 'Already have an account? Sign in', noAccount: "No account? Create one",
  checkEmail: 'Check your email to confirm your account, then sign in.',
  signOut: 'Sign out', appearance: 'Appearance', themeSystem: 'System', themeLight: 'Light', themeDark: 'Dark', language: 'AI language', languageAuto: 'Same as I speak/write',
  model: 'Gemini model', apiKey: 'Gemini API key', apiKeyHint: 'Required. Create a free key at Google AI Studio and paste it here.', getKey: 'Get a free key', keyNeededTitle: 'One step left: your Gemini key', keyNeededBody: 'braindump uses your own Google AI Studio key to organize your thoughts. It is free and takes a minute.', openSettings: 'Add my key',
  loadModels: 'Load available models', chooseModel: 'Choose from the list', hideModels: 'Hide list', saved: 'Saved', notConfigured: 'Supabase is not configured. Copy .env.example to .env and fill it in.',
  offline: 'Offline: will send when back online', deleteConfirm: 'Tap again to delete',
  desktopSignIn: 'Sign in to the app first', openApp: 'Open', typeHint: 'Enter sends · Shift+Enter new line · Esc closes', releaseToSend: 'release to send', stop: 'Send', sentShort: 'Sent ✓',
  clearHistory: 'Clear history', clearDumps: 'Clear', clearConfirm: 'Tap again to erase everything', cleared: 'Erased',
  confirmPassword: 'Confirm password', passwordsDontMatch: "Passwords don't match", passwordHint: 'At least 6 characters',
  showPassword: 'Show password', hidePassword: 'Hide password', welcome: 'Dump your thoughts. AI organizes them.',
  checkEmailTitle: 'Confirm your email', checkEmailBody: 'We sent a link to {email}. Open it, then come back and sign in.',
  backToSignIn: 'Back to sign in', loading: 'Loading…',
  markedDone: 'Marked as done', markedDropped: 'Given up', reopened: 'Reopened', undo: 'Undo', deleted: 'Deleted',
  sendingAudio: 'Sending recording…', sent: 'Sent, organizing…', modelsLoaded: '{n} models available',
  errInvalidLogin: 'Wrong email or password.', errNotConfirmed: 'Confirm your email before signing in.',
  errAlreadyRegistered: 'An account with this email already exists. Sign in instead.', errRateLimit: 'Too many attempts. Wait a minute and try again.',
  errWeakPassword: 'Password is too weak: use at least 6 characters.', errNetwork: 'No connection. Check your internet and try again.',
}

const pt: typeof en = {
  dump: 'Despejar', projects: 'Projetos', history: 'Histórico', settings: 'Configurações',
  placeholder: 'O que está na sua cabeça? Só despeja…',
  send: 'Enviar', recording: 'Gravando… toque para parar', holding: 'Gravando… solte para enviar, deslize para cima para cancelar', releaseToCancel: 'Solte para cancelar', swipeToCancel: 'Deslize para cima para cancelar', canceled: 'Gravação cancelada', record: 'Toque ou segure para gravar', cancel: 'Cancelar',
  needsYou: 'Onde isso deve ir?', discard: 'Descartar', recent: 'Despejos recentes',
  processing: 'Organizando…', pending: 'Aguardando…', failed: 'Falhou', retry: 'Tentar de novo',
  nothing: 'Nada aqui ainda. Despeje um pensamento!', emptyHistory: 'Nada concluído ainda.',
  markDone: 'Feito', drop: 'Desistir', reopen: 'Reabrir', delete: 'Excluir', edit: 'Editar', save: 'Salvar',
  moveTo: 'Mover para', noProject: 'Sem projeto (no topo)', addStep: 'Adicionar etapa…', stepAdded: 'Etapa adicionada', options: 'Opções', done: 'Feito', dropped: 'Desistido',
  signIn: 'Entrar', signUp: 'Criar conta', email: 'E-mail', password: 'Senha',
  haveAccount: 'Já tem conta? Entrar', noAccount: 'Não tem conta? Crie uma',
  checkEmail: 'Confira seu e-mail para confirmar a conta e depois entre.',
  signOut: 'Sair', appearance: 'Aparência', themeSystem: 'Sistema', themeLight: 'Claro', themeDark: 'Escuro', language: 'Idioma da IA', languageAuto: 'O mesmo que eu falar/escrever',
  model: 'Modelo Gemini', apiKey: 'Chave da API Gemini', apiKeyHint: 'Obrigatória. Crie uma chave grátis no Google AI Studio e cole aqui.', getKey: 'Pegar uma chave grátis', keyNeededTitle: 'Falta um passo: sua chave Gemini', keyNeededBody: 'O braindump usa a sua própria chave do Google AI Studio para organizar seus pensamentos. É grátis e leva um minuto.', openSettings: 'Adicionar minha chave',
  loadModels: 'Carregar modelos disponíveis', chooseModel: 'Escolher da lista', hideModels: 'Esconder lista', saved: 'Salvo', notConfigured: 'Supabase não configurado. Copie .env.example para .env e preencha.',
  offline: 'Offline: será enviado quando voltar a conexão', deleteConfirm: 'Toque de novo para excluir',
  desktopSignIn: 'Entre no app primeiro', openApp: 'Abrir', typeHint: 'Enter envia · Shift+Enter nova linha · Esc fecha', releaseToSend: 'solte para enviar', stop: 'Enviar', sentShort: 'Enviado ✓',
  clearHistory: 'Limpar histórico', clearDumps: 'Limpar', clearConfirm: 'Toque de novo para apagar tudo', cleared: 'Apagado',
  confirmPassword: 'Confirmar senha', passwordsDontMatch: 'As senhas não coincidem', passwordHint: 'Pelo menos 6 caracteres',
  showPassword: 'Mostrar senha', hidePassword: 'Ocultar senha', welcome: 'Despeje seus pensamentos. A IA organiza.',
  checkEmailTitle: 'Confirme seu e-mail', checkEmailBody: 'Enviamos um link para {email}. Abra-o e depois volte aqui para entrar.',
  backToSignIn: 'Voltar para entrar', loading: 'Carregando…',
  markedDone: 'Marcado como feito', markedDropped: 'Desistido', reopened: 'Reaberto', undo: 'Desfazer', deleted: 'Excluído',
  sendingAudio: 'Enviando gravação…', sent: 'Enviado, organizando…', modelsLoaded: '{n} modelos disponíveis',
  errInvalidLogin: 'E-mail ou senha incorretos.', errNotConfirmed: 'Confirme seu e-mail antes de entrar.',
  errAlreadyRegistered: 'Já existe uma conta com este e-mail. Entre em vez disso.', errRateLimit: 'Muitas tentativas. Espere um minuto e tente de novo.',
  errWeakPassword: 'Senha fraca: use pelo menos 6 caracteres.', errNetwork: 'Sem conexão. Verifique a internet e tente de novo.',
}

export type Strings = typeof en

export function strings(language: string): Strings {
  const lang = language === 'auto' ? navigator.language : language
  return lang.toLowerCase().startsWith('pt') ? pt : en
}

export const LANGUAGE_OPTIONS = [
  { value: 'auto', label: null },
  { value: 'pt-BR', label: 'Português (Brasil)' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
]

/** Turns Supabase auth errors into friendly, translated messages. */
export function authError(t: Strings, message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login')) return t.errInvalidLogin
  if (m.includes('not confirmed')) return t.errNotConfirmed
  if (m.includes('already registered') || m.includes('already exists')) return t.errAlreadyRegistered
  if (m.includes('rate limit') || m.includes('too many')) return t.errRateLimit
  if (m.includes('password')) return t.errWeakPassword
  if (m.includes('fetch') || m.includes('network')) return t.errNetwork
  return message
}

export const fill = (text: string, vars: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''))
