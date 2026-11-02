export type Role = 'student' | 'teacher'

export interface Profile {
  id: string
  full_name: string
  role: Role
  grade_level: string | null
  section: string | null
  teacher_authorized?: boolean
  research_id: string | null
  learning_mode: 'A' | 'B' | 'C' | null
}
