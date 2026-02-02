import { supabase } from '../lib/supabase'
import type { Database } from '../lib/supabase'

type DispatchRecord = Database['public']['Tables']['dispatch_records']['Insert']
type DispatchRecordRow = Database['public']['Tables']['dispatch_records']['Row']

/**
 * 派工记录服务
 * 提供与Supabase数据库交互的功能
 */
export class DispatchService {
  
  /**
   * 保存派工记录到数据库
   * @param record 派工记录数据
   * @returns 保存后的记录
   */
  static async saveRecord(record: DispatchRecord): Promise<DispatchRecordRow> {
    try {
      const { data, error } = await supabase
        .from('dispatch_records')
        .insert(record)
        .select()
        .single()
      
      if (error) {
        console.error('保存记录失败:', error)
        throw new Error(`保存失败: ${error.message}`)
      }
      
      if (!data) {
        throw new Error('保存记录后未返回数据')
      }
      
      return data
    } catch (error) {
      console.error('保存记录异常:', error)
      throw error
    }
  }
  
  /**
   * 批量保存派工记录
   * @param records 派工记录数组
   * @returns 保存后的记录数组
   */
  static async saveRecords(records: DispatchRecord[]): Promise<DispatchRecordRow[]> {
    try {
      const { data, error } = await supabase
        .from('dispatch_records')
        .insert(records)
        .select()
      
      if (error) {
        console.error('批量保存记录失败:', error)
        throw new Error(`批量保存失败: ${error.message}`)
      }
      
      if (!data) {
        throw new Error('批量保存记录后未返回数据')
      }
      
      return data
    } catch (error) {
      console.error('批量保存记录异常:', error)
      throw error
    }
  }
  
  /**
   * 获取所有派工记录
   * @param limit 限制返回数量
   * @param offset 偏移量
   * @returns 派工记录数组
   */
  static async getAllRecords(limit: number = 100, offset: number = 0): Promise<DispatchRecordRow[]> {
    try {
      const { data, error } = await supabase
        .from('dispatch_records')
        .select('*')
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1)
      
      if (error) {
        console.error('获取记录失败:', error)
        throw new Error(`获取失败: ${error.message}`)
      }
      
      return data || []
    } catch (error) {
      console.error('获取记录异常:', error)
      throw error
    }
  }
  
  /**
   * 根据ID获取派工记录
   * @param id 记录ID
   * @returns 派工记录或null
   */
  static async getRecordById(id: string): Promise<DispatchRecordRow | null> {
    try {
      const { data, error } = await supabase
        .from('dispatch_records')
        .select('*')
        .eq('id', id)
        .single()
      
      if (error) {
        if (error.code === 'PGRST116') {
          // 记录不存在
          return null
        }
        console.error('根据ID获取记录失败:', error)
        throw new Error(`获取失败: ${error.message}`)
      }
      
      return data
    } catch (error) {
      console.error('根据ID获取记录异常:', error)
      throw error
    }
  }
  
  /**
   * 根据工人ID查询记录
   * @param workerId 工人ID
   * @param limit 限制返回数量
   * @returns 派工记录数组
   */
  static async getRecordsByWorkerId(workerId: string, limit: number = 50): Promise<DispatchRecordRow[]> {
    try {
      const { data, error } = await supabase
        .from('dispatch_records')
        .select('*')
        .eq('worker_id', workerId)
        .order('work_date', { ascending: false })
        .limit(limit)
      
      if (error) {
        console.error('根据工人ID查询记录失败:', error)
        throw new Error(`查询失败: ${error.message}`)
      }
      
      return data || []
    } catch (error) {
      console.error('根据工人ID查询记录异常:', error)
      throw error
    }
  }
  
  /**
   * 根据日期范围查询记录
   * @param startDate 开始日期 (YYYY-MM-DD)
   * @param endDate 结束日期 (YYYY-MM-DD)
   * @returns 派工记录数组
   */
  static async getRecordsByDateRange(startDate: string, endDate: string): Promise<DispatchRecordRow[]> {
    try {
      const { data, error } = await supabase
        .from('dispatch_records')
        .select('*')
        .gte('work_date', startDate)
        .lte('work_date', endDate)
        .order('work_date', { ascending: false })
      
      if (error) {
        console.error('根据日期范围查询记录失败:', error)
        throw new Error(`查询失败: ${error.message}`)
      }
      
      return data || []
    } catch (error) {
      console.error('根据日期范围查询记录异常:', error)
      throw error
    }
  }
  
  /**
   * 更新派工记录
   * @param id 记录ID
   * @param updates 更新的字段
   * @returns 更新后的记录
   */
  static async updateRecord(id: string, updates: Partial<DispatchRecord>): Promise<DispatchRecordRow> {
    try {
      const { data, error } = await supabase
        .from('dispatch_records')
        .update(updates)
        .eq('id', id)
        .select()
        .single()
      
      if (error) {
        console.error('更新记录失败:', error)
        throw new Error(`更新失败: ${error.message}`)
      }
      
      if (!data) {
        throw new Error('更新记录后未返回数据')
      }
      
      return data
    } catch (error) {
      console.error('更新记录异常:', error)
      throw error
    }
  }
  
  /**
   * 删除派工记录
   * @param id 记录ID
   * @returns 是否删除成功
   */
  static async deleteRecord(id: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('dispatch_records')
        .delete()
        .eq('id', id)
      
      if (error) {
        console.error('删除记录失败:', error)
        throw new Error(`删除失败: ${error.message}`)
      }
      
      return true
    } catch (error) {
      console.error('删除记录异常:', error)
      throw error
    }
  }
  
  /**
   * 获取记录总数
   * @returns 记录总数
   */
  static async getTotalCount(): Promise<number> {
    try {
      const { count, error } = await supabase
        .from('dispatch_records')
        .select('*', { count: 'exact', head: true })
      
      if (error) {
        console.error('获取记录总数失败:', error)
        throw new Error(`获取总数失败: ${error.message}`)
      }
      
      return count || 0
    } catch (error) {
      console.error('获取记录总数异常:', error)
      throw error
    }
  }
  
  /**
   * 导出记录为CSV格式
   * @param records 要导出的记录数组
   * @returns CSV字符串
   */
  static exportToCSV(records: DispatchRecordRow[]): string {
    if (records.length === 0) {
      return ''
    }
    
    // 定义CSV列
    const headers = [
      '项目名称',
      '工种',
      '地点',
      '班组长',
      '班组长电话',
      '工人姓名',
      '工人ID',
      '工人电话',
      '工作日期',
      '工时(小时)',
      '备注',
      '二维码数据',
      '创建时间'
    ]
    
    const rows = records.map(record => [
      `"${record.project_name.replace(/"/g, '""')}"`,
      `"${record.work_type.replace(/"/g, '""')}"`,
      `"${record.location.replace(/"/g, '""')}"`,
      `"${record.supervisor.replace(/"/g, '""')}"`,
      `"${record.supervisor_phone}"`,
      `"${record.worker_name.replace(/"/g, '""')}"`,
      `"${record.worker_id}"`,
      `"${record.worker_phone}"`,
      `"${record.work_date}"`,
      `"${record.work_hours}"`,
      `"${record.notes ? record.notes.replace(/"/g, '""') : ''}"`,
      `"${record.qr_code_data}"`,
      `"${record.created_at}"`
    ])
    
    return [headers.join(','), ...rows.map(row => row.join(','))].join('\n')
  }
}