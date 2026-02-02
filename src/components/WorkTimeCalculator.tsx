import { useState, useRef } from 'react';
import * as XLSX from 'xlsx';

// 接口定义
interface 工作记录原始数据 {
  工号: string;
  开始日期时间: Date;
  任务描述: string;
  数量: number;
}

interface 处理後班次 {
  工号: string;
  姓名: string; // 新增字段
  部门: string; // 新增字段
  日期: string;
  班次名称: string;
  开始时间: Date;
  结束时间: Date;
}

interface 处理後工作时段 {
  工号: string;
  任务描述: string;
  数量: number;
  开始时间: Date;
  结束时间: Date;
}

interface 报告条目 {
  工号: string;
  姓名: string; // 新增字段
  部门: string; // 新增字段
  任务描述: string;
  数量: number;
  原始开始时间: Date;
  原始结束时间: Date;
  实际用时小时数: number; // 改为小时为单位
  单件用时秒数: number; // 新增：单件用时（秒）
}

// React组件
export default function 考勤工作记录合并器() {
  const [考勤表文件, 设置考勤表文件] = useState<File[]>([]);
  const [工作记录文件, 设置工作记录文件] = useState<File[]>([]);
  const [报告数据, 设置报告数据] = useState<报告条目[]>([]);
  const [错误, 设置错误] = useState<string>('');
  const [正在加载, 设置正在加载] = useState(false);
  const [工作记录原始数据, 设置工作记录原始数据] = useState<工作记录原始数据[]>([]);
  const [考勤表原始数据, 设置考勤表原始数据] = useState<处理後班次[]>([]);
  const 考勤表文件输入引用 = useRef<HTMLInputElement>(null);
  const 工作记录文件输入引用 = useRef<HTMLInputElement>(null);

  // 实用函数
  const 获取分钟间隔 = (开始: Date, 结束: Date) => Math.max(0, (结束.getTime() - 开始.getTime()) / 60000);
  
  // 格式化分钟到小时（小数点後两位）
  const 格式化分钟到小时 = (分钟: number) => {
    if (分钟 < 0) return '0.00';
    const 小时数 = 分钟 / 60;
    return 小时数.toFixed(2);
  };
  
  // 格式化秒数
  const 格式化秒数 = (秒: number) => {
    if (秒 < 0) return '0';
    return Math.round(秒).toString();
  };
  
  const 格式化日期时间 = (日期: Date) => `${日期.getFullYear()}-${(日期.getMonth() + 1).toString().padStart(2, '0')}-${日期.getDate().toString().padStart(2, '0')} ${日期.getHours().toString().padStart(2, '0')}:${日期.getMinutes().toString().padStart(2, '0')}`;
  const 获取日期时间值 = (字符串: string): Date | null => {
    if (!字符串) return null;
    const 解析日期 = new Date(字符串.trim());
    return !isNaN(解析日期.getTime()) ? 解析日期 : null;
  };
  const 获取字符串值 = (字符串: any) => {
    if (字符串 === null || 字符串 === undefined) return '';
    if (typeof 字符串 === 'string') return 字符串.trim();
    if (typeof 字符串 === 'number') return 字符串.toString();
    if (typeof 字符串 === 'boolean') return 字符串.toString();
    return String(字符串).trim();
  };
  const 获取数字值 = (字符串: any) => {
    if (字符串 === null || 字符串 === undefined) return 0;
    if (typeof 字符串 === 'number') return 字符串;
    if (typeof 字符串 === 'string') {
      const 数字 = parseFloat(字符串.trim());
      return isNaN(数字) ? 0 : 数字;
    }
    if (typeof 字符串 === 'boolean') return 字符串 ? 1 : 0;
    return 0;
  };
  const 获取日期范围 = (开始日期: Date, 结束日期: Date) => {
    const 日期数组: string[] = [];
    const 当前日期 = new Date(开始日期);
    当前日期.setHours(0, 0, 0, 0);
    const 结束日期副本 = new Date(结束日期);
    结束日期副本.setHours(0, 0, 0, 0);
    while (当前日期.getTime() <= 结束日期副本.getTime()) {
      日期数组.push(`${当前日期.getFullYear()}-${(当前日期.getMonth() + 1).toString().padStart(2, '0')}-${当前日期.getDate().toString().padStart(2, '0')}`);
      当前日期.setDate(当前日期.getDate() + 1);
    }
    return 日期数组;
  };
  const 合并区间 = (区间: { 开始: Date, 结束: Date }[]) => {
    if (区间.length === 0) return [];
    区间.sort((a, b) => a.开始.getTime() - b.开始.getTime());
    const 合并结果 = [{ ...区间[0] }];
    for (let i = 1; i < 区间.length; i++) {
      const 上一个 = 合并结果[合并结果.length - 1];
      const 当前 = 区间[i];
      if (上一个.结束.getTime() >= 当前.开始.getTime()) {
        上一个.结束 = new Date(Math.max(上一个.结束.getTime(), 当前.结束.getTime()));
      } else {
        合并结果.push({ ...当前 });
      }
    }
    return 合并结果;
  };

  // CSV解析函数
  const 解析CSV文件 = async (文件: File) => {
    return new Promise<string[][]>((resolve, reject) => {
      try {
        // Safari兼容性处理：优先使用window.FileReader
        const FileReaderClass = (typeof window !== 'undefined' && window.FileReader) ? window.FileReader : FileReader;
        const reader = new FileReaderClass();
        reader.onload = (event) => {
          try {
            const 文本内容 = event.target?.result as string;
            if (!文本内容) {
              reject(new Error('文件内容为空'));
              return;
            }

            const 行数组 = 文本内容.split('\n').filter(行 => 行.trim() !== '');
            const 数据数组: string[][] = [];

            for (const 行 of 行数组) {
              const 单元格数组 = 行.split(',').map(单元格 => 单元格.trim());
              数据数组.push(单元格数组);
            }

            resolve(数据数组);
          } catch (错误) {
            reject(new Error(`解析CSV文件失败: ${错误}`));
          }
        };
        reader.onerror = () => reject(new Error('读取文件时发生错误'));
        reader.readAsText(文件, 'UTF-8');
      } catch (错误) {
        reject(new Error(`创建FileReader失败: ${错误 instanceof Error ? 错误.message : String(错误)}`));
      }
    });
  };

  // 解析函数
  const 解析考勤表数据 = (CSV数据: string[][]) => {
    const 班次数组: 处理後班次[] = [];
    
    // 构建工号到姓名部门的映射
    const 工号到信息映射: Record<string, {姓名: string, 部门: string}> = {};
    
    for (let i = 1; i < CSV数据.length; i++) {
      const 行 = CSV数据[i];
      if (!行 || 行.length < 10) continue;
      
      const 姓名 = 获取字符串值(行[0]);
      const 部门 = 获取字符串值(行[1]);
      const 工号 = 获取字符串值(行[2]);
      const 原始日期字符串 = 获取字符串值(行[3]); // 格式为 "25-12-13 星期六"
      
      // 存储工号到姓名部门的映射
      if (工号 && 姓名 && 部门) {
        工号到信息映射[工号] = { 姓名, 部门 };
      }
      
      if (!工号 || !原始日期字符串) continue;
      
      // 解析 "25-12-13 星期六" 格式的日期
      const 日期部分 = 原始日期字符串.split(' ')[0]; // 获取 "25-12-13"
      const 日期部分数组 = 日期部分.split('-');
      
      if (日期部分数组.length !== 3) continue;
      
      // 解析年、月、日
      const 年份 = 2000 + parseInt(日期部分数组[0], 10); // 25 -> 2025
      const 月份 = parseInt(日期部分数组[1], 10) - 1; // 月份从0开始
      const 日 = parseInt(日期部分数组[2], 10);
      
      // 创建日期对象
      const 日期 = new Date(年份, 月份, 日);
      if (isNaN(日期.getTime())) continue;
      
      // 格式化为标准日期字符串，用于后续比较
      const 标准化日期字符串 = `${日期.getFullYear()}-${(日期.getMonth() + 1).toString().padStart(2, '0')}-${日期.getDate().toString().padStart(2, '0')}`;
      
      // 处理三个班次的打卡时间
      for (let 班次序号 = 0; 班次序号 < 3; 班次序号++) {
        const 上班时间索引 = 4 + 班次序号 * 2;
        const 下班时间索引 = 5 + 班次序号 * 2;
        
        const 上班时间字符串 = 获取字符串值(行[上班时间索引]);
        const 下班时间字符串 = 获取字符串值(行[下班时间索引]);
        
        // 如果上下班时间都为空，跳过这个班次
        if (!上班时间字符串 && !下班时间字符串) continue;
        
        // 如果只有一个时间，无法形成班次，跳过
        if (!上班时间字符串 || !下班时间字符串) continue;
        
        const 上班时间部分 = 上班时间字符串.split(':');
        const 下班时间部分 = 下班时间字符串.split(':');
        
        if (上班时间部分.length < 2 || 下班时间部分.length < 2) continue;
        
        const 上班小时 = parseInt(上班时间部分[0], 10);
        const 上班分钟 = parseInt(上班时间部分[1], 10);
        const 下班小时 = parseInt(下班时间部分[0], 10);
        const 下班分钟 = parseInt(下班时间部分[1], 10);
        
        if (isNaN(上班小时) || isNaN(上班分钟) || isNaN(下班小时) || isNaN(下班分钟)) continue;
        
        const 开始时间 = new Date(日期);
        开始时间.setHours(上班小时, 上班分钟, 0, 0);
        const 结束时间 = new Date(日期);
        结束时间.setHours(下班小时, 下班分钟, 0, 0);
        
        if (结束时间.getTime() <= 开始时间.getTime()) 结束时间.setDate(结束时间.getDate() + 1);
        
        班次数组.push({ 
          工号, 
          姓名: 姓名 || 工号到信息映射[工号]?.姓名 || '', 
          部门: 部门 || 工号到信息映射[工号]?.部门 || '', 
          日期: 标准化日期字符串, 
          班次名称: `班次${班次序号 + 1}`, 
          开始时间, 
          结束时间 
        });
      }
    }
    
    return 班次数组.sort((a, b) => a.工号.localeCompare(b.工号) || a.开始时间.getTime() - b.开始时间.getTime());
  };
  
  const 解析工作记录数据 = (CSV数据: string[][]) => {
    const 原始条目: 工作记录原始数据[] = [];
    
    // 新表头：记录编号,填表时间,表单名称,表单编号,二维码名称,二维码地址,工号,工作内容@预计用时,数量,录入时间,...
    for (let i = 1; i < CSV数据.length; i++) {
      const 行 = CSV数据[i];
      if (!行 || 行.length < 9) continue; // 至少需要9列数据
      
      // 根据新的字段对应关系：
      // 工号: 索引6 (第7列)
      // 填表时间: 索引1 (第2列) -> 对应原来的"开始日期与时间"
      // 工作内容@预计用时: 索引7 (第8列) -> 对应原来的"任务描述"
      // 数量: 索引8 (第9列)
      const 工号 = 获取字符串值(行[6]);
      const 填表时间 = 获取日期时间值(行[1]); // 原来索引1，现在保持不变
      const 任务描述 = 获取字符串值(行[7]); // 原来索引2，现在改为索引7
      const 数量 = 获取数字值(行[8]); // 原来索引3，现在改为索引8
      
      if (!工号 || !填表时间 || !任务描述) continue;
      
      原始条目.push({ 
        工号, 
        开始日期时间: 填表时间, 
        任务描述, 
        数量 
      });
    }
    
    return 原始条目.sort((a, b) => a.工号.localeCompare(b.工号) || a.开始日期时间.getTime() - b.开始日期时间.getTime());
  };

  // 核心逻辑函数
  const 计算工作时段在班次内的有效时间 = (工作时段: 处理後工作时段, 班次: 处理後班次[]) => {
    let 实际用时分钟数 = 0;
    const 相同工号班次 = 班次.filter(班 => 班.工号 === 工作时段.工号);
    if (相同工号班次.length === 0) return { 实际用时分钟数: 0 };
    const 日期范围 = 获取日期范围(工作时段.开始时间, 工作时段.结束时间);
    for (const 日期字符串 of 日期范围) {
      const 当天班次 = 相同工号班次.filter(班 => 班.日期 === 日期字符串);
      if (当天班次.length === 0) continue;
      const 当天开始时间 = new Date(日期字符串);
      const 当天结束时间 = new Date(当天开始时间);
      当天结束时间.setDate(当天结束时间.getDate() + 1);
      const 时段在当天开始 = new Date(Math.max(工作时段.开始时间.getTime(), 当天开始时间.getTime()));
      const 时段在当天结束 = new Date(Math.min(工作时段.结束时间.getTime(), 当天结束时间.getTime()));
      if (时段在当天开始.getTime() >= 时段在当天结束.getTime()) continue;
      const 所有交集: { 开始: Date, 结束: Date }[] = [];
      for (const 当前班次 of 当天班次) {
        const 交集开始 = new Date(Math.max(时段在当天开始.getTime(), 当前班次.开始时间.getTime()));
        const 交集结束 = new Date(Math.min(时段在当天结束.getTime(), 当前班次.结束时间.getTime()));
        if (交集开始.getTime() < 交集结束.getTime()) {
          所有交集.push({ 开始: 交集开始, 结束: 交集结束 });
        }
      }
      if (所有交集.length > 0) {
        const 合并後的交集 = 合并区间(所有交集);
        for (const 交集 of 合并後的交集) {
          实际用时分钟数 += 获取分钟间隔(交集.开始, 交集.结束);
        }
      }
    }
    return { 实际用时分钟数 };
  };
  
  const 计算有效工时 = (工作时段: 处理後工作时段[], 班次: 处理後班次[]) => {
    const 报告: 报告条目[] = [];
    
    // 构建工号到姓名部门的映射
    const 工号信息映射: Record<string, {姓名: string, 部门: string}> = {};
    班次.forEach(班 => {
      if (班.工号 && 班.姓名 && 班.部门 && !工号信息映射[班.工号]) {
        工号信息映射[班.工号] = { 姓名: 班.姓名, 部门: 班.部门 };
      }
    });
    
    for (const 时段 of 工作时段) {
      const { 实际用时分钟数 } = 计算工作时段在班次内的有效时间(时段, 班次);
      const 实际用时小时数 = 实际用时分钟数 / 60; // 转换为小时
      
      // 计算单件用时（秒）
      let 单件用时秒数 = 0;
      if (时段.数量 > 0) {
        单件用时秒数 = (实际用时分钟数 * 60) / 时段.数量; // 分钟转秒，再除以数量
      }
      
      // 从映射中获取姓名和部门
      const 工号信息 = 工号信息映射[时段.工号] || { 姓名: '', 部门: '' };
      
      报告.push({
        工号: 时段.工号,
        姓名: 工号信息.姓名,
        部门: 工号信息.部门,
        任务描述: 时段.任务描述,
        数量: 时段.数量,
        原始开始时间: 时段.开始时间,
        原始结束时间: 时段.结束时间,
        实际用时小时数,
        单件用时秒数
      });
    }
    return 报告.sort((a, b) => a.工号.localeCompare(b.工号) || a.原始开始时间.getTime() - b.原始开始时间.getTime());
  };

  // 文件处理函数
  const 处理考勤表文件上传 = async (事件: React.ChangeEvent<HTMLInputElement>) => {
    const 文件列表 = Array.from(事件.target.files || []);
    if (文件列表.length === 0) return;
    const 新文件列表 = [...考勤表文件, ...文件列表];
    设置考勤表文件(新文件列表);
    设置错误('');
    try {
      const 所有考勤表数据: 处理後班次[] = [];
      for (const 文件 of 新文件列表) {
        const CSV数据 = await 解析CSV文件(文件);
        if (CSV数据.length === 0) continue;
        所有考勤表数据.push(...解析考勤表数据(CSV数据));
      }
      if (所有考勤表数据.length === 0) throw new Error('考勤表文件格式不正确');
      设置考勤表原始数据(所有考勤表数据);
    } catch (错误) {
      设置错误(`考勤表文件处理失败: ${错误 instanceof Error ? 错误.message : String(错误)}`);
      设置考勤表原始数据([]);
    }
  };
  const 处理工作记录文件上传 = async (事件: React.ChangeEvent<HTMLInputElement>) => {
    const 文件列表 = Array.from(事件.target.files || []);
    if (文件列表.length === 0) return;
    const 新文件列表 = [...工作记录文件, ...文件列表];
    设置工作记录文件(新文件列表);
    设置错误('');
    try {
      const 所有工作记录: 工作记录原始数据[] = [];
      for (const 文件 of 新文件列表) {
        const CSV数据 = await 解析CSV文件(文件);
        if (CSV数据.length === 0) continue;
        所有工作记录.push(...解析工作记录数据(CSV数据));
      }
      if (所有工作记录.length === 0) throw new Error('工作记录文件格式不正确');
      设置工作记录原始数据(所有工作记录);
    } catch (错误) {
      设置错误(`工作记录文件处理失败: ${错误 instanceof Error ? 错误.message : String(错误)}`);
      设置工作记录原始数据([]);
    }
  };
  const 移除考勤表文件 = (索引: number) => {
    const 新文件列表 = [...考勤表文件];
    新文件列表.splice(索引, 1);
    设置考勤表文件(新文件列表);
    if (新文件列表.length > 0) 重新解析考勤表文件(新文件列表);
    else 设置考勤表原始数据([]);
  };
  const 移除工作记录文件 = (索引: number) => {
    const 新文件列表 = [...工作记录文件];
    新文件列表.splice(索引, 1);
    设置工作记录文件(新文件列表);
    if (新文件列表.length > 0) 重新解析工作记录文件(新文件列表);
    else 设置工作记录原始数据([]);
  };
  const 重新解析考勤表文件 = async (文件列表: File[]) => {
    try {
      const 所有考勤表数据: 处理後班次[] = [];
      for (const 文件 of 文件列表) {
        const CSV数据 = await 解析CSV文件(文件);
        if (CSV数据.length === 0) continue;
        所有考勤表数据.push(...解析考勤表数据(CSV数据));
      }
      设置考勤表原始数据(所有考勤表数据.length > 0 ? 所有考勤表数据 : []);
    } catch (错误) {
      console.error('重新解析考勤表文件失败:', 错误);
      设置考勤表原始数据([]);
    }
  };
  const 重新解析工作记录文件 = async (文件列表: File[]) => {
    try {
      const 所有工作记录: 工作记录原始数据[] = [];
      for (const 文件 of 文件列表) {
        const CSV数据 = await 解析CSV文件(文件);
        if (CSV数据.length === 0) continue;
        所有工作记录.push(...解析工作记录数据(CSV数据));
      }
      设置工作记录原始数据(所有工作记录.length > 0 ? 所有工作记录 : []);
    } catch (错误) {
      console.error('重新解析工作记录文件失败:', 错误);
      设置工作记录原始数据([]);
    }
  };
  const 生成工作时段 = (原始数据: 工作记录原始数据[]) => {
    const 工作时段数组: 处理後工作时段[] = [];
    for (let i = 0; i < 原始数据.length; i++) {
      const 当前 = 原始数据[i];
      const 开始时间 = 当前.开始日期时间;
      let 结束时间: Date;
      if (i + 1 < 原始数据.length) {
        const 下一个 = 原始数据[i + 1];
        if (当前.工号 === 下一个.工号) {
          结束时间 = 下一个.开始日期时间;
          if (结束时间.getTime() <= 开始时间.getTime()) 结束时间 = new Date(开始时间.getTime() + 86400000);
        } else {
          结束时间 = new Date(开始时间.getTime() + 86400000);
        }
      } else {
        结束时间 = new Date(开始时间.getTime() + 86400000);
      }
      工作时段数组.push({ 工号: 当前.工号, 任务描述: 当前.任务描述, 数量: 当前.数量, 开始时间, 结束时间 });
    }
    return 工作时段数组;
  };
  const 重置表单 = () => {
    设置考勤表文件([]);
    设置工作记录文件([]);
    设置报告数据([]);
    设置错误('');
    设置工作记录原始数据([]);
    设置考勤表原始数据([]);
    if (考勤表文件输入引用.current) 考勤表文件输入引用.current.value = '';
    if (工作记录文件输入引用.current) 工作记录文件输入引用.current.value = '';
  };
  const 处理数据 = () => {
    设置正在加载(true);
    设置错误('');
    try {
      if (考勤表原始数据.length === 0) throw new Error("请先上传考勤表CSV文件");
      if (工作记录原始数据.length === 0) throw new Error("请先上传工作记录CSV文件");
      const 处理後工作时段 = 生成工作时段(工作记录原始数据);
      if (处理後工作时段.length === 0) throw new Error("未找到有效的工作记录");
      const 计算後报告 = 计算有效工时(处理後工作时段, 考勤表原始数据);
      设置报告数据(计算後报告);
    } catch (错误) {
      设置错误(错误 instanceof Error ? 错误.message : "处理过程中发生未知错误");
      设置报告数据([]);
    } finally {
      设置正在加载(false);
    }
  };
  const 导出报告为Excel = (报告数据: 报告条目[]) => {
    if (报告数据.length === 0) {
      alert('没有可导出的数据！');
      return;
    }
    // 修改表头，在"工号"后添加"姓名"和"部门"
    const 工作表数据 = [
      ['工号', '姓名', '部门', '任务描述', '数量', '开始时间', '结束时间', '实际用时(小时)', '单件用时(秒)']
    ];
    报告数据.forEach(条目 => 工作表数据.push([
      条目.工号, 
      条目.姓名,
      条目.部门,
      条目.任务描述, 
      条目.数量.toString(), 
      格式化日期时间(条目.原始开始时间), 
      格式化日期时间(条目.原始结束时间), 
      格式化分钟到小时(条目.实际用时小时数 * 60), // 转换回分钟传入函数
      格式化秒数(条目.单件用时秒数)
    ]));
    const 工作簿 = XLSX.utils.book_new();
    const 工作表 = XLSX.utils.aoa_to_sheet(工作表数据);
    // 调整列宽
    工作表['!cols'] = [
      { wch: 10 }, // 工号
      { wch: 10 }, // 姓名
      { wch: 15 }, // 部门
      { wch: 30 }, // 任务描述
      { wch: 8 },  // 数量
      { wch: 20 }, // 开始时间
      { wch: 20 }, // 结束时间
      { wch: 12 }, // 实际用时(小时)
      { wch: 12 }  // 单件用时(秒)
    ];
    XLSX.utils.book_append_sheet(工作簿, 工作表, '有效工时报告');
    const 当前日期 = new Date();
    const 文件名 = `有效工时报告_${当前日期.getFullYear()}${(当前日期.getMonth() + 1).toString().padStart(2, '0')}${当前日期.getDate().toString().padStart(2, '0')}.xlsx`;
    XLSX.writeFile(工作簿, 文件名);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6 font-sans text-gray-800">
      <div className="max-w-7xl mx-auto bg-white shadow-xl rounded-xl p-8 space-y-8">
        <h1 className="text-3xl font-bold text-blue-800 text-center">实际任务工时计算器</h1>
        <p className="text-gray-600 text-center text-lg">导入考勤表和工作记录CSV文件，计算在上班时间内的总工作时长。</p>

        {/* 考勤表文件上传 */}
        <div className="bg-blue-50 p-6 rounded-lg shadow-md border border-blue-200">
          <h2 className="text-xl font-semibold text-blue-700 mb-4">考勤表CSV文件</h2>
          <p className="text-sm text-gray-600 mb-3">格式：姓名,部门,工号,日期,上班1打卡时间,下班1打卡时间,上班2打卡时间,下班2打卡时间,上班3打卡时间,下班3打卡时间 示例：张三,技术部,001,25-12-13 星期六,08:00,12:00,13:00,17:00,18:00,20:00</p>
          <div className="flex items-center space-x-4 mb-4">
            <label className="flex-1">
              <input ref={考勤表文件输入引用} type="file" accept=".csv" onChange={处理考勤表文件上传} multiple className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
            </label>
          </div>
          {考勤表文件.length > 0 && (
            <div className="mt-4">
              <h3 className="font-medium text-gray-700 mb-2">已选择的考勤表文件 ({考勤表文件.length} 个):</h3>
              <div className="space-y-2">
                {考勤表文件.map((文件, 索引) => (
                  <div key={索引} className="flex items-center justify-between bg-white p-2 rounded border">
                    <div className="flex items-center"><span className="text-blue-600 mr-2">✓</span><span className="text-sm">{文件.name}</span></div>
                    <button type="button" onClick={() => 移除考勤表文件(索引)} className="text-red-500 hover:text-red-700 text-sm font-medium">移除</button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {考勤表原始数据.length > 0 && <p className="mt-2 text-sm text-blue-600">已读取 {考勤表原始数据.length} 条考勤记录</p>}
        </div>

        {/* 工作记录文件上传 */}
        <div className="bg-green-50 p-6 rounded-lg shadow-md border border-green-200">
          <h2 className="text-xl font-semibold text-green-700 mb-4">工作记录CSV文件</h2>
          <p className="text-sm text-gray-600 mb-3">新格式：记录编号,填表时间,表单名称,表单编号,二维码名称,二维码地址,工号,工作内容@预计用时,数量</p>
          <p className="text-sm text-gray-600 mb-3">注意：程序会读取第7列的"工号"、第2列的"填表时间"、第8列的"工作内容@预计用时"和第9列的"数量"字段</p>
          <div className="flex items-center space-x-4 mb-4">
            <label className="flex-1">
              <input ref={工作记录文件输入引用} type="file" accept=".csv" onChange={处理工作记录文件上传} multiple className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-green-50 file:text-green-700 hover:file:bg-green-100" />
            </label>
          </div>
          {工作记录文件.length > 0 && (
            <div className="mt-4">
              <h3 className="font-medium text-gray-700 mb-2">已选择的工作记录文件 ({工作记录文件.length} 个):</h3>
              <div className="space-y-2">
                {工作记录文件.map((文件, 索引) => (
                  <div key={索引} className="flex items-center justify-between bg-white p-2 rounded border">
                    <div className="flex items-center"><span className="text-green-600 mr-2">✓</span><span className="text-sm">{文件.name}</span></div>
                    <button type="button" onClick={() => 移除工作记录文件(索引)} className="text-red-500 hover:text-red-700 text-sm font-medium">移除</button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {工作记录原始数据.length > 0 && <p className="mt-2 text-sm text-green-600">已读取 {工作记录原始数据.length} 条工作记录</p>}
        </div>

        {/* 操作按钮 */}
        <div className="flex justify-center space-x-4 mt-6">
          <button onClick={处理数据} disabled={正在加载 || 考勤表原始数据.length === 0 || 工作记录原始数据.length === 0} className="px-8 py-3 bg-blue-600 text-white font-semibold rounded-lg shadow-lg hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-300 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed text-lg">
            {正在加载 ? <span className="flex items-center"><svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>处理中...</span> : "计算工时"}
          </button>
          <button onClick={重置表单} className="px-8 py-3 bg-gray-300 text-gray-700 font-semibold rounded-lg shadow-lg hover:bg-gray-400 focus:outline-none focus:ring-4 focus:ring-gray-300 transition-all duration-200 text-lg">重置</button>
        </div>

        {/* 错误显示 */}
        {错误 && <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mt-6" role="alert"><strong className="font-bold">错误！</strong><span className="block sm:inline ml-2">{错误}</span></div>}

        {/* 报告部分 */}
        {报告数据.length > 0 && (
          <div className="mt-8 bg-gray-50 p-6 rounded-lg shadow-md border border-gray-200">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-2xl font-semibold text-blue-800">实际任务工时报告</h2>
              <div className="flex space-x-3">
                <div className="text-sm text-gray-600">总计 {报告数据.length} 条记录</div>
                <button onClick={() => 导出报告为Excel(报告数据)} className="px-4 py-2 bg-green-600 text-white font-semibold rounded-lg shadow hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-300 transition-all duration-200 text-sm">导出Excel文件</button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-300 border border-gray-300 rounded-lg">
                <thead className="bg-blue-700 text-white">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-medium uppercase tracking-wider rounded-tl-lg">工号</th>
                    <th className="px-4 py-3 text-left text-sm font-medium uppercase tracking-wider">姓名</th>
                    <th className="px-4 py-3 text-left text-sm font-medium uppercase tracking-wider">部门</th>
                    <th className="px-4 py-3 text-left text-sm font-medium uppercase tracking-wider">任务描述</th>
                    <th className="px-4 py-3 text-left text-sm font-medium uppercase tracking-wider">数量</th>
                    <th className="px-4 py-3 text-left text-sm font-medium uppercase tracking-wider">开始时间</th>
                    <th className="px-4 py-3 text-left text-sm font-medium uppercase tracking-wider">结束时间</th>
                    <th className="px-4 py-3 text-left text-sm font-medium uppercase tracking-wider">实际用时(小时)</th>
                    <th className="px-4 py-3 text-left text-sm font-medium uppercase tracking-wider rounded-tr-lg">单件用时(秒)</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {报告数据.map((条目, 索引) => (
                    <tr key={索引} className={索引 % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 font-medium">{条目.工号}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{条目.姓名}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{条目.部门}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{条目.任务描述}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700 font-semibold">{条目.数量}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{格式化日期时间(条目.原始开始时间)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{格式化日期时间(条目.原始结束时间)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-green-700 font-medium">{格式化分钟到小时(条目.实际用时小时数 * 60)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-blue-700 font-medium">{格式化秒数(条目.单件用时秒数)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 使用说明 */}
        <div className="mt-8 bg-blue-50 p-6 rounded-lg shadow-md border border-blue-200">
          <h2 className="text-xl font-semibold text-blue-700 mb-4">使用说明</h2>
          <ul className="list-disc list-inside space-y-2 text-gray-700">
            <li><strong>上传考勤表文件：</strong>CSV文件，第一行标题行：姓名,部门,工号,日期,上班1打卡时间,下班1打卡时间,上班2打卡时间,下班2打卡时间,上班3打卡时间,下班3打卡时间 示例：张三,技术部,001,25-12-13 星期六,08:00,12:00,13:00,17:00,18:00,20:00</li>
            <li><strong>上传工作记录文件：</strong>CSV文件，第一行标题行：记录编号,填表时间,表单名称,表单编号,二维码名称,二维码地址,工号,工作内容@预计用时,数量,录入时间,... 示例：001,2024-01-30 09:00,表单A,FORM001,二维码A,https://...,001,客户通话,2,2024-01-30 09:00:00,...</li>
            <li><strong>处理数据：</strong>上传文件後，点击"计算有效工时"按钮处理数据并生成报告。</li>
            <li><strong>报告输出：</strong>表格显示每个任务的详细资讯，包括工号、姓名、部门、实际用时和单件用时。</li>
            <li><strong>导出Excel：</strong>点击"导出Excel文件"按钮将报告导出为Excel文件。</li>
            <li><strong>错误处理：</strong>如果文件格式不正确，将显示错误资讯。</li>
            <li><strong>重置：</strong>点击"重置"按钮清除所有数据，重新开始。</li>
          </ul>
        </div>
      </div>
    </div>
  );
}