const en = {
  dump: 'Dump', tasks: 'Tasks', ideas: 'Ideas', others: 'Others', history: 'History', settings: 'Settings',
  placeholder: "What's on your mind? Just dump it…",
  send: 'Send', recording: 'Recording… tap to stop', record: 'Record voice', cancel: 'Cancel',
  needsYou: 'Where should this go?', discard: 'Discard', recent: 'Recent dumps',
  processing: 'Organizing…', pending: 'Waiting…', failed: 'Failed', retry: 'Retry',
  nothing: 'Nothing here yet. Dump a thought!', emptyHistory: 'Nothing finished yet.',
  markDone: 'Done', drop: 'Give up', reopen: 'Reopen', delete: 'Delete', edit: 'Edit', save: 'Save',
  moveTo: 'Move to', addDetail: 'Add a detail…', details: 'Details', done: 'Done', dropped: 'Dropped',
  task: 'Task', idea: 'Idea', other: 'Other',
  signIn: 'Sign in', signUp: 'Create account', email: 'Email', password: 'Password',
  haveAccount: 'Already have an account? Sign in', noAccount: "No account? Create one",
  checkEmail: 'Check your email to confirm your account, then sign in.',
  signOut: 'Sign out', language: 'AI language', languageAuto: 'Same as I speak/write',
  model: 'Gemini model', apiKey: 'Gemini API key', apiKeyHint: 'Free at aistudio.google.com/apikey. Leave empty to use the shared server key.',
  loadModels: 'Load available models', saved: 'Saved', notConfigured: 'Supabase is not configured. Copy .env.example to .env and fill it in.',
  offline: 'Offline: will send when back online', deleteConfirm: 'Tap again to delete',
}

const pt: typeof en = {
  dump: 'Despejar', tasks: 'Tarefas', ideas: 'Ideias', others: 'Outros', history: 'Histórico', settings: 'Configurações',
  placeholder: 'O que está na sua cabeça? Só despeja…',
  send: 'Enviar', recording: 'Gravando… toque para parar', record: 'Gravar voz', cancel: 'Cancelar',
  needsYou: 'Onde isso deve ir?', discard: 'Descartar', recent: 'Despejos recentes',
  processing: 'Organizando…', pending: 'Aguardando…', failed: 'Falhou', retry: 'Tentar de novo',
  nothing: 'Nada aqui ainda. Despeje um pensamento!', emptyHistory: 'Nada concluído ainda.',
  markDone: 'Feito', drop: 'Desistir', reopen: 'Reabrir', delete: 'Excluir', edit: 'Editar', save: 'Salvar',
  moveTo: 'Mover para', addDetail: 'Adicionar detalhe…', details: 'Detalhes', done: 'Feito', dropped: 'Desistido',
  task: 'Tarefa', idea: 'Ideia', other: 'Outro',
  signIn: 'Entrar', signUp: 'Criar conta', email: 'E-mail', password: 'Senha',
  haveAccount: 'Já tem conta? Entrar', noAccount: 'Não tem conta? Crie uma',
  checkEmail: 'Confira seu e-mail para confirmar a conta e depois entre.',
  signOut: 'Sair', language: 'Idioma da IA', languageAuto: 'O mesmo que eu falar/escrever',
  model: 'Modelo Gemini', apiKey: 'Chave da API Gemini', apiKeyHint: 'Grátis em aistudio.google.com/apikey. Deixe vazio para usar a chave compartilhada do servidor.',
  loadModels: 'Carregar modelos disponíveis', saved: 'Salvo', notConfigured: 'Supabase não configurado. Copie .env.example para .env e preencha.',
  offline: 'Offline: será enviado quando voltar a conexão', deleteConfirm: 'Toque de novo para excluir',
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
