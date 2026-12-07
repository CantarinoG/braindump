const en = {
  dump: 'Dump', tasks: 'Tasks', ideas: 'Ideas', others: 'Others', history: 'History', settings: 'Settings',
  placeholder: "What's on your mind? Just dump it…",
  send: 'Send', recording: 'Recording… tap to stop', record: 'Record voice', cancel: 'Cancel',
  needsYou: 'Where should this go?', discard: 'Discard', recent: 'Recent dumps',
  processing: 'Organizing…', pending: 'Waiting…', failed: 'Failed', retry: 'Retry',
  nothing: 'Nothing here yet. Dump a thought!', emptyHistory: 'Nothing finished yet.',
  markDone: 'Done', drop: 'Give up', reopen: 'Reopen', delete: 'Delete', edit: 'Edit', save: 'Save',
  moveTo: 'Move to', addDetail: 'Add a note…', addStep: 'Add a step…', stepAdded: 'Step added', options: 'Options', details: 'Details', done: 'Done', dropped: 'Dropped',
  task: 'Task', idea: 'Idea', other: 'Other',
  signIn: 'Sign in', signUp: 'Create account', email: 'Email', password: 'Password',
  haveAccount: 'Already have an account? Sign in', noAccount: "No account? Create one",
  checkEmail: 'Check your email to confirm your account, then sign in.',
  signOut: 'Sign out', language: 'AI language', languageAuto: 'Same as I speak/write',
  model: 'Gemini model', apiKey: 'Gemini API key', apiKeyHint: 'Free at aistudio.google.com/apikey. Leave empty to use the shared server key.',
  loadModels: 'Load available models', chooseModel: 'Choose from the list', hideModels: 'Hide list', saved: 'Saved', notConfigured: 'Supabase is not configured. Copy .env.example to .env and fill it in.',
  offline: 'Offline: will send when back online', deleteConfirm: 'Tap again to delete',
  confirmPassword: 'Confirm password', passwordsDontMatch: "Passwords don't match", passwordHint: 'At least 6 characters',
  showPassword: 'Show password', hidePassword: 'Hide password', welcome: 'Dump your thoughts. AI organizes them.',
  checkEmailTitle: 'Confirm your email', checkEmailBody: 'We sent a link to {email}. Open it, then come back and sign in.',
  backToSignIn: 'Back to sign in', loading: 'Loading…',
  markedDone: 'Marked as done', markedDropped: 'Given up', reopened: 'Reopened', undo: 'Undo', deleted: 'Deleted',
  detailAdded: 'Note added', sendingAudio: 'Sending recording…', sent: 'Sent, organizing…', modelsLoaded: '{n} models available',
  errInvalidLogin: 'Wrong email or password.', errNotConfirmed: 'Confirm your email before signing in.',
  errAlreadyRegistered: 'An account with this email already exists. Sign in instead.', errRateLimit: 'Too many attempts. Wait a minute and try again.',
  errWeakPassword: 'Password is too weak: use at least 6 characters.', errNetwork: 'No connection. Check your internet and try again.',
}

const pt: typeof en = {
  dump: 'Despejar', tasks: 'Tarefas', ideas: 'Ideias', others: 'Outros', history: 'Histórico', settings: 'Configurações',
  placeholder: 'O que está na sua cabeça? Só despeja…',
  send: 'Enviar', recording: 'Gravando… toque para parar', record: 'Gravar voz', cancel: 'Cancelar',
  needsYou: 'Onde isso deve ir?', discard: 'Descartar', recent: 'Despejos recentes',
  processing: 'Organizando…', pending: 'Aguardando…', failed: 'Falhou', retry: 'Tentar de novo',
  nothing: 'Nada aqui ainda. Despeje um pensamento!', emptyHistory: 'Nada concluído ainda.',
  markDone: 'Feito', drop: 'Desistir', reopen: 'Reabrir', delete: 'Excluir', edit: 'Editar', save: 'Salvar',
  moveTo: 'Mover para', addDetail: 'Adicionar nota…', addStep: 'Adicionar etapa…', stepAdded: 'Etapa adicionada', options: 'Opções', details: 'Detalhes', done: 'Feito', dropped: 'Desistido',
  task: 'Tarefa', idea: 'Ideia', other: 'Outro',
  signIn: 'Entrar', signUp: 'Criar conta', email: 'E-mail', password: 'Senha',
  haveAccount: 'Já tem conta? Entrar', noAccount: 'Não tem conta? Crie uma',
  checkEmail: 'Confira seu e-mail para confirmar a conta e depois entre.',
  signOut: 'Sair', language: 'Idioma da IA', languageAuto: 'O mesmo que eu falar/escrever',
  model: 'Modelo Gemini', apiKey: 'Chave da API Gemini', apiKeyHint: 'Grátis em aistudio.google.com/apikey. Deixe vazio para usar a chave compartilhada do servidor.',
  loadModels: 'Carregar modelos disponíveis', chooseModel: 'Escolher da lista', hideModels: 'Esconder lista', saved: 'Salvo', notConfigured: 'Supabase não configurado. Copie .env.example para .env e preencha.',
  offline: 'Offline: será enviado quando voltar a conexão', deleteConfirm: 'Toque de novo para excluir',
  confirmPassword: 'Confirmar senha', passwordsDontMatch: 'As senhas não coincidem', passwordHint: 'Pelo menos 6 caracteres',
  showPassword: 'Mostrar senha', hidePassword: 'Ocultar senha', welcome: 'Despeje seus pensamentos. A IA organiza.',
  checkEmailTitle: 'Confirme seu e-mail', checkEmailBody: 'Enviamos um link para {email}. Abra-o e depois volte aqui para entrar.',
  backToSignIn: 'Voltar para entrar', loading: 'Carregando…',
  markedDone: 'Marcado como feito', markedDropped: 'Desistido', reopened: 'Reaberto', undo: 'Desfazer', deleted: 'Excluído',
  detailAdded: 'Nota adicionada', sendingAudio: 'Enviando gravação…', sent: 'Enviado, organizando…', modelsLoaded: '{n} modelos disponíveis',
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
