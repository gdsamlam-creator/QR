/// <reference types="vite/client" />

import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('缺少Supabase环境变量：请检查.env文件中的VITE_SUPABASE_URL和VITE_SUPABASE_ANON_KEY')
}

// 创建Supabase客户端
export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// 导出Supabase类型
export type Database = {
  public: {
    Tables: {
      dispatch_records: {
        Row: {
          id: string
          created_at: string
          project_name: string
          work_type: string
          location: string
          supervisor: string
          supervisor_phone: string
          worker_name: string
          worker_id: string
          worker_phone: string
          work_date: string
          work_hours: number
          notes: string | null
          qr_code_data: string
          qr_code_image_url: string | null
        }
        Insert: {
          id?: string
          created_at?: string
          project_name: string
          work_type: string
          location: string
          supervisor: string
          supervisor_phone: string
          worker_name: string
          worker_id: string
          worker_phone: string
          work_date: string
          work_hours: number
          notes?: string | null
          qr_code_data: string
          qr_code_image_url?: string | null
        }
        Update: {
          id?: string
          created_at?: string
          project_name?: string
          work_type?: string
          location?: string
          supervisor?: string
          supervisor_phone?: string
          worker_name?: string
          worker_id?: string
          worker_phone?: string
          work_date?: string
          work_hours?: number
          notes?: string | null
          qr_code_data?: string
          qr_code_image_url?: string | null
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
  }
}