export type Category = 'task' | 'idea' | 'other'
export type ItemStatus = 'open' | 'done' | 'dropped'
export type EntryStatus = 'pending' | 'processing' | 'done' | 'needs_review' | 'error'

export interface Item {
  id: string
  parent_id: string | null
  category: Category
  title: string
  description: string | null
  status: ItemStatus
  created_at: string
  updated_at: string
  completed_at: string | null
}

export interface Detail {
  id: string
  item_id: string
  content: string
  created_at: string
}

export interface ReviewOption {
  label: string
  actions: unknown[]
}

export interface Entry {
  id: string
  raw_text: string | null
  audio_path: string | null
  status: EntryStatus
  summary: string | null
  review: { question: string; options: ReviewOption[] } | null
  error: string | null
  attempts: number
  created_at: string
  processed_at: string | null
}

export interface Settings {
  language: string
  model: string
  gemini_api_key: string | null
}
