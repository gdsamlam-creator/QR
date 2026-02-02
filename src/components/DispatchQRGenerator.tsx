import { useState, useEffect, useRef } from "react";
import * as XLSX from "xlsx";
import { DispatchService } from '../services/dispatchService';
import type { Database } from '../lib/supabase';

type RecognitionLanguage = 'zh-CN' | 'zh-HK';

interface QrRecord {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  qrData: string;
  inputBy: string;
  productionOrder: string;
  factoryStyle: string;
  estimatedTime: number;
  remark: string;
  wordCount: number;
  charCount: number;
  combinedImageUrl: string;
  formattedQrData: string; // 新增字段，用于存储格式化后的二维码内容
  workContent: string;     // 新增：工作内容
  quantity: string;        // 新增：数量
}

// 转换函数：将QrRecord转换为数据库记录
function qrRecordToDispatchRecord(qrRecord: QrRecord): Database['public']['Tables']['dispatch_records']['Insert'] {
  // 将日期字符串转换为YYYY-MM-DD格式
  const workDate = new Date(qrRecord.timestamp).toISOString().split('T')[0];
  
  return {
    project_name: qrRecord.productionOrder || '未命名项目',
    work_type: qrRecord.workContent || '普通工作',
    location: '工作现场',
    supervisor: qrRecord.inputBy || '未知班组长',
    supervisor_phone: '',
    worker_name: qrRecord.inputBy || '未知工人',
    worker_id: qrRecord.inputBy || '未知ID',
    worker_phone: '',
    work_date: workDate,
    work_hours: qrRecord.estimatedTime,
    notes: qrRecord.remark,
    qr_code_data: qrRecord.formattedQrData || qrRecord.qrData,
    qr_code_image_url: qrRecord.combinedImageUrl
  };
}

// 转换函数：将数据库记录转换为QrRecord
function dispatchRecordToQrRecord(dbRecord: Database['public']['Tables']['dispatch_records']['Row']): QrRecord {
  const date = new Date(dbRecord.created_at);
  
  return {
    id: dbRecord.id,
    timestamp: dbRecord.created_at,
    date: date.toLocaleDateString('zh-CN'),
    time: date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    qrData: dbRecord.qr_code_data,
    inputBy: dbRecord.supervisor,
    productionOrder: dbRecord.project_name,
    factoryStyle: dbRecord.work_type,
    estimatedTime: dbRecord.work_hours,
    remark: dbRecord.notes || '',
    wordCount: 0, // 需要计算
    charCount: dbRecord.qr_code_data.length,
    combinedImageUrl: dbRecord.qr_code_image_url || '',
    formattedQrData: dbRecord.qr_code_data,
    workContent: dbRecord.work_type,
    quantity: '1' // 默认数量
  };
}

const translations = {
  title: "派工二维码生成器", 
  subtitle: "说话生成二维码，然后编辑和分享！", 
  startRecording: "开始录音", 
  stopRecording: "停止录音...", 
  notSupported: "不支持",
  inputTextLabel: "工作内容@数量",
  inputTextPlaceholder: "在此处输入或说出工作内容和数量...", 
  wordLimit: "字数限制:", 
  words: "字数",
  wordLimitExceeded: "⚠️ 超过字数限制！请将文本减少到 {limit} 字以内。", 
  yourQRCode: "您的二维码", 
  scanQRCode: "扫描此二维码获取以下文本",
  noQRCodeYet: "暂无二维码", 
  generateAndSaveQRCode: "生成并保存二维码", 
  qrCodeUpdates: "二维码将在保存记录时生成",
  qrCodeContains: "此二维码包含 {charCount} 个字符", 
  note: "注意：", 
  speechRecognitionNotSupported: "此浏览器不支持语音识别。",
  selectRecognitionLanguage: "识别语言", 
  inputByLabel: "输入者 (姓名/ID) *", 
  inputByPlaceholder: "输入您的姓名或ID (必填)", 
  inputByRequired: "请输入输入者信息",
  productionOrderLabel: "生产单号 *",
  productionOrderPlaceholder: "请输入生产单号 (必填)",
  productionOrderRequired: "请输入生产单号",
  factoryStyleLabel: "款号 *",
  factoryStylePlaceholder: "请输入款号 (必填)",
  factoryStyleRequired: "请输入款号",
  estimatedTimeLabel: "预计用时 (小时) *",
  estimatedTimePlaceholder: "请输入工作预计用时，单位:小时 (必填，如: 2)",
  estimatedTimeRequired: "请输入工作预计用时", 
  estimatedTimeInvalid: "预计用时必须是数字",
  remarkLabel: "备注 (可选)", 
  remarkPlaceholder: "输入任何备注或说明 (最多200字符)",
  saveRecord: "保存记录", 
  saved: "已保存！", 
  history: "历史记录", 
  noHistory: "暂无记录", 
  viewHistory: "查看历史", 
  hideHistory: "隐藏历史",
  recordId: "ID", 
  recordTime: "时间", 
  recordDate: "日期", 
  recordText: "工作内容@数量", 
  recordInputBy: "输入者", 
  recordProductionOrder: "生产单号",
  recordFactoryStyle: "款号",
  recordEstimatedTime: "预计用时 (小时)",
  recordRemark: "备注",
  recordWordCount: "字数", 
  recordCharCount: "字符数", 
  downloadExcel: "导出到Excel", 
  clearHistory: "清除历史", 
  recordsCount: "记录数: {count}",
  confirmClear: "确定要清除所有历史记录吗？", 
  maxRecords: "最多保存50条记录，旧记录将被自动删除。", 
  exportAll: "导出全部", 
  exportCurrent: "仅导出当前",
  generating: "生成中...", 
  clearText: "清除文本", 
  copyTextOnly: "仅复制文本", 
  copyQR: "复制二维码", 
  copied: "已复制！", 
  downloadQRTextImage: "下载二维码+文本图片"
};

// const _recognitionLanguageNames = {
//   'zh-CN': '普通话', 
//   'zh-HK': '粤语'
// };

const QrGeneratorWithSpeech: React.FC = () => {
  const [inputText, setInputText] = useState<string>("");
  const [wordCountLimit, setWordCountLimit] = useState<number>(30);
  const [_isRecording, setIsRecording] = useState<boolean>(false);
  const [qrCodeImageUrl, setQrCodeImageUrl] = useState<string>("");
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [recognitionAvailable, setRecognitionAvailable] = useState<boolean>(false);
  const [recognitionLanguage, _setRecognitionLanguage] = useState<RecognitionLanguage>('zh-CN');
  const [records, setRecords] = useState<QrRecord[]>([]);
  const [inputBy, setInputBy] = useState<string>("");
  const [productionOrder, setProductionOrder] = useState<string>("");
  const [factoryStyle, setFactoryStyle] = useState<string>("");
  const [estimatedTime, setEstimatedTime] = useState<string>("");
  const [remark, setRemark] = useState<string>("");
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [inputByError, setInputByError] = useState<boolean>(false);
  const [productionOrderError, setProductionOrderError] = useState<boolean>(false);
  const [factoryStyleError, setFactoryStyleError] = useState<boolean>(false);
  const [estimatedTimeError, setEstimatedTimeError] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const recognitionRef = useRef<any>(null);

  const t = (key: keyof typeof translations, params?: Record<string, string | number>) => {
    let text = translations[key];
    if (params) {
      Object.entries(params).forEach(([param, value]) => {
        text = text.replace(`{${param}}`, String(value));
      });
    }
    return text;
  };

  const currentWordCount = inputText.split(/\s+/).filter((word) => word.length > 0).length;
  const isWordCountOverLimit = currentWordCount > wordCountLimit;

  // 新增：从输入文本中提取工作内容和数量
  const extractWorkAndQuantity = (text: string) => {
    const parts = text.split('@');
    if (parts.length === 2) {
      return {
        work: parts[0].trim(),
        quantity: parts[1].trim()
      };
    } else if (parts.length > 2) {
      // 处理多个@的情况，最后一个@后面的部分是数量
      const work = parts.slice(0, parts.length - 1).join('@');
      return {
        work: work.trim(),
        quantity: parts[parts.length - 1].trim()
      };
    } else {
      // 如果没有@，默认整个文本是工作内容，数量为空
      return {
        work: text.trim(),
        quantity: ""
      };
    }
  };

  // 新增：生成格式化的二维码内容
  const generateFormattedQrContent = () => {
    const { work, quantity } = extractWorkAndQuantity(inputText);
    const estimatedTimeNum = parseFloat(estimatedTime);
    
    if (isNaN(estimatedTimeNum) || !productionOrder.trim() || !factoryStyle.trim()) {
      return "";
    }
    
    // 格式：a产单,b款号,x工作, 数量y个, 预期z小时内完成。
    let formattedContent = `${productionOrder.trim()}产单, ${factoryStyle.trim()}款号, ${work}`;
    
    if (quantity) {
      formattedContent += `, 数量${quantity}个`;
    }
    
    formattedContent += `, 预期${estimatedTimeNum}小时内完成`;
    
    return formattedContent;
  };

  // 从数据库加载记录，从localStorage加载用户信息
  useEffect(() => {
    const loadRecordsFromDatabase = async () => {
      try {
        const dbRecords = await DispatchService.getAllRecords();
        const qrRecords = dbRecords.map(dispatchRecordToQrRecord);
        setRecords(qrRecords);
      } catch (error) {
        console.error('从数据库加载记录失败:', error);
        // 如果数据库加载失败，回退到localStorage
        const savedRecords = localStorage.getItem('qrRecords');
        if (savedRecords) {
          try {
            setRecords(JSON.parse(savedRecords));
          } catch (e) {
            console.error('Failed to load records from localStorage', e);
          }
        }
      }
    };
    
    loadRecordsFromDatabase();
    
    const savedInputBy = localStorage.getItem('lastInputBy');
    if (savedInputBy) setInputBy(savedInputBy);
    
    const savedProductionOrder = localStorage.getItem('lastProductionOrder');
    if (savedProductionOrder) setProductionOrder(savedProductionOrder);
    
    const savedFactoryStyle = localStorage.getItem('lastFactoryStyle');
    if (savedFactoryStyle) setFactoryStyle(savedFactoryStyle);
    
    // 新增：从localStorage加载"工作内容@数量"
    const savedWorkContent = localStorage.getItem('lastWorkContent');
    if (savedWorkContent) setInputText(savedWorkContent);
  }, []);


  
  // 保存输入者到 localStorage
  useEffect(() => { 
    if (inputBy) localStorage.setItem('lastInputBy', inputBy); 
  }, [inputBy]);
  
  // 保存生产单号到 localStorage
  useEffect(() => { 
    if (productionOrder) localStorage.setItem('lastProductionOrder', productionOrder); 
  }, [productionOrder]);
  
  // 保存款号到 localStorage
  useEffect(() => { 
    if (factoryStyle) localStorage.setItem('lastFactoryStyle', factoryStyle); 
  }, [factoryStyle]);

  // 新增：保存"工作内容@数量"到 localStorage
  useEffect(() => { 
    if (inputText) localStorage.setItem('lastWorkContent', inputText); 
  }, [inputText]);

  const generateQrCodeUrl = (text: string): string => {
    if (!text.trim()) return "";
    return `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(text)}&format=png&bgcolor=ffffff&color=000000`;
  };

  const generateQRWithText = async (qrContent: string, _displayText: string, inputByText: string, productionOrderText: string, factoryStyleText: string, _estimatedTimeNum: number, remarkText: string): Promise<string> => {
    if (!qrContent.trim()) return "";
    
    return new Promise<string>((resolve, reject) => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) { reject(new Error("Canvas context not available")); return; }
      
      const qrSize = 400;
      const padding = 20;
      const qrImage = new Image();
      qrImage.crossOrigin = "anonymous";
      qrImage.src = generateQrCodeUrl(qrContent);
      
      qrImage.onload = () => {
        try {
          const maxTextWidth = qrSize - padding * 2;
          const lines: string[] = [];
          lines.push(t('yourQRCode'));
          
          // 添加二维码格式化的内容
          lines.push("二维码内容：");
          lines.push(qrContent);
          lines.push("");
          
          // 原始输入信息
          if (inputByText.trim()) lines.push(`${t('inputByLabel').replace(' *', '')}: ${inputByText.trim()}`);
          
     
          
          if (remarkText.trim()) lines.push("", `${t('remarkLabel')}: ${remarkText.trim()}`);
          
          const lineHeight = 20;
          const titleHeight = 30;
          const lineSpacing = 5;
          const textAreaHeight = (lines.length * lineHeight) + (lines.length - 1) * lineSpacing + titleHeight + 20;
          const canvasHeight = qrSize + textAreaHeight;
          
          canvas.width = qrSize;
          canvas.height = canvasHeight;
          
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, qrSize, canvasHeight);
          ctx.drawImage(qrImage, 0, 0, qrSize, qrSize);
          ctx.fillStyle = "#f8fafc";
          ctx.fillRect(0, qrSize, qrSize, textAreaHeight);
          
          ctx.strokeStyle = "#e2e8f0";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(padding, qrSize);
          ctx.lineTo(qrSize - padding, qrSize);
          ctx.stroke();
          
          ctx.fillStyle = "#1e293b";
          ctx.textAlign = "left";
          
          let y = qrSize + 30;
          lines.forEach((line, index) => {
            if (index === 0) {
              // 标题
              ctx.font = "bold 16px Arial, sans-serif";
              ctx.fillStyle = "#0f172a";
              ctx.fillText(line, padding, y);
              y += titleHeight;
            } else if (index === 1) {
              // "二维码内容："标签
              ctx.font = "bold 13px Arial, sans-serif";
              ctx.fillStyle = "#1e40af";
              ctx.fillText(line, padding, y);
              y += lineHeight;
            } else if (index === 2) {
              // 二维码内容（格式化后的）
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = "#1e3a8a";
              ctx.fillText(line, padding, y);
              y += lineHeight + lineSpacing;
            } else if (index === 3) {
              // 空行
              y += lineSpacing;
            } else if (index === 4 && inputByText.trim()) {
              // 输入者
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = "#3b82f6";
              ctx.fillText(line, padding, y);
              y += lineHeight + lineSpacing;
            } else if (index === 5 && productionOrderText.trim()) {
              // 生产单号
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = "#059669";
              ctx.fillText(line, padding, y);
              y += lineHeight + lineSpacing;
            } else if (index === 6 && factoryStyleText.trim()) {
              // 款号
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = "#8b5cf6";
              ctx.fillText(line, padding, y);
              y += lineHeight + lineSpacing;
            } else if (index === 7) {
              // 预计用时
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = "#f97316";
              ctx.fillText(line, padding, y);
              y += lineHeight + lineSpacing;
            } else if (index === 8) {
              // 空行
              y += lineSpacing;
            } else if (index === 9) {
              // "原始输入:"标签
              ctx.font = "bold 13px Arial, sans-serif";
              ctx.fillStyle = "#374151";
              ctx.fillText(line, padding, y);
              y += lineHeight;
            } else if (index === 10) {
              // 原始工作内容@数量
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = "#4b5563";
              const wrappedLines = wrapText(ctx, line, maxTextWidth, 13);
              wrappedLines.forEach(wrappedLine => { ctx.fillText(wrappedLine, padding, y); y += 18; });
              y += lineSpacing;
            } else if (index === 11 && remarkText.trim()) {
              // 备注
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = "#64748b";
              const wrappedLines = wrapText(ctx, line.replace(`${t('remarkLabel')}: `, ''), maxTextWidth, 12);
              wrappedLines.forEach(wrappedLine => { ctx.fillText(wrappedLine, padding, y); y += 15; });
              y += lineSpacing;
            } else {
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = "#475569";
              ctx.fillText(line, padding, y);
              y += lineHeight + lineSpacing;
            }
          });
          
          ctx.font = "11px Arial, sans-serif";
          ctx.fillStyle = "#94a3b8";
          ctx.fillText(new Date().toLocaleString('zh-CN'), padding, canvasHeight - 10);
          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 1;
          ctx.strokeRect(0, 0, qrSize, canvasHeight);
          
          resolve(canvas.toDataURL("image/png"));
        } catch (error) {
          console.error("Error generating combined image:", error);
          reject(error);
        }
      };
      
      qrImage.onerror = () => reject(new Error("Failed to load QR code image"));
    });
  };

  const wrapText = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number, fontSize: number): string[] => {
    const words = text.split(" ");
    const lines: string[] = [];
    let currentLine = words[0];

    for (let i = 1; i < words.length; i++) {
      const testLine = currentLine + " " + words[i];
      ctx.font = `${fontSize}px Arial, sans-serif`;
      if (ctx.measureText(testLine).width > maxWidth) {
        lines.push(currentLine);
        currentLine = words[i];
      } else {
        currentLine = testLine;
      }
    }
    lines.push(currentLine);
    return lines;
  };

  const handleGenerateAndSaveQRCode = async () => {
    if (!inputText.trim()) {
      alert("请输入文本以生成二维码");
      return;
    }
    if (!inputBy.trim()) { setInputByError(true); alert(t('inputByRequired')); return; }
    if (!productionOrder.trim()) { setProductionOrderError(true); alert(t('productionOrderRequired')); return; }
    if (!factoryStyle.trim()) { setFactoryStyleError(true); alert(t('factoryStyleRequired')); return; }
    if (!estimatedTime.trim()) { setEstimatedTimeError(true); alert(t('estimatedTimeRequired')); return; }
    
    const estimatedTimeNum = parseFloat(estimatedTime);
    if (isNaN(estimatedTimeNum)) {
      setEstimatedTimeError(true);
      alert(t('estimatedTimeInvalid'));
      return;
    }

    setIsGenerating(true);
    try {
      // 生成格式化的二维码内容
      const formattedQrContent = generateFormattedQrContent();
      if (!formattedQrContent) {
        alert("无法生成格式化的二维码内容，请检查输入格式");
        return;
      }
      
      const combinedImageUrl = await generateQRWithText(
        formattedQrContent, // 二维码内容：格式化的内容
        inputText, // 显示文本：原始输入
        inputBy, 
        productionOrder, 
        factoryStyle, 
        estimatedTimeNum, 
        remark
      );
      
      setQrCodeImageUrl(combinedImageUrl);
      const now = new Date();
      
      const { work, quantity } = extractWorkAndQuantity(inputText);
      
      const newRecord: QrRecord = {
        id: `qr_${Date.now()}`, 
        timestamp: now.toISOString(),
        date: now.toLocaleDateString('zh-CN'),
        time: now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        qrData: inputText, // 保存原始输入
        inputBy: inputBy.trim(), 
        productionOrder: productionOrder.trim(), 
        factoryStyle: factoryStyle.trim(), 
        estimatedTime: estimatedTimeNum,
        remark: remark.trim(),
        wordCount: currentWordCount, 
        charCount: inputText.length, 
        combinedImageUrl,
        formattedQrData: formattedQrContent, // 保存格式化后的二维码内容
        workContent: work, // 保存工作内容
        quantity: quantity // 保存数量
      };
      
      // 保存到Supabase数据库
      try {
        const dbRecord = qrRecordToDispatchRecord(newRecord);
        const savedDbRecord = await DispatchService.saveRecord(dbRecord);
        
        // 使用数据库生成的ID更新记录
        const updatedRecord = {
          ...newRecord,
          id: savedDbRecord.id
        };
        
        setRecords(prev => { 
          const newRecords = [updatedRecord, ...prev].slice(0, 50); 
          return newRecords; 
        });
        
        // 同时保存到localStorage作为备份
        const savedRecords = localStorage.getItem('qrRecords');
        let recordsArray: QrRecord[] = [];
        if (savedRecords) {
          try {
            recordsArray = JSON.parse(savedRecords);
          } catch (e) {
            console.error('解析localStorage记录失败', e);
          }
        }
        recordsArray = [updatedRecord, ...recordsArray].slice(0, 50);
        localStorage.setItem('qrRecords', JSON.stringify(recordsArray));
        
      } catch (dbError) {
        console.error('保存到数据库失败:', dbError);
        // 数据库保存失败，回退到localStorage
        setRecords(prev => { 
          const newRecords = [newRecord, ...prev].slice(0, 50); 
          return newRecords; 
        });
        alert('保存到数据库失败，记录已保存到本地存储。');
      }
      
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2000);
      
      // 修改：不再清空输入文本，保留工作内容@数量
      // setInputText(""); // 不再清空工作内容
      
      // 修改：不再清除保存的工作内容
      // localStorage.removeItem('lastWorkContent'); // 不再清除保存的工作内容
      
      setEstimatedTime(""); // 清除预计用时
      setTimeout(() => { 
        if (records.length >= 49) alert(t('maxRecords')); 
      }, 100);
    } catch (error) {
      console.error("Failed to generate QR code:", error);
      alert("生成二维码失败，请重试。");
    } finally { 
      setIsGenerating(false); 
    }
  };

  const loadRecord = (record: QrRecord) => {
    setInputText(record.qrData);
    setInputBy(record.inputBy);
    setProductionOrder(record.productionOrder);
    setFactoryStyle(record.factoryStyle);
    setEstimatedTime(record.estimatedTime.toString() || "");
    setRemark(record.remark || "");
    setQrCodeImageUrl(record.combinedImageUrl);
    setInputByError(false);
    setProductionOrderError(false);
    setFactoryStyleError(false);
    setEstimatedTimeError(false);
  };

  const exportToExcel = (recordToExport?: QrRecord) => {
    let dataToExport: any[];
    let filename: string;
    if (recordToExport) {
      dataToExport = [recordToExport];
      filename = `QR_Record_${recordToExport.id}_${recordToExport.date.replace(/\//g, '-')}.xlsx`;
    } else {
      dataToExport = records;
      if (dataToExport.length === 0) { 
        alert("没有可导出的记录"); 
        return; 
      }
      filename = `QR_Records_${new Date().toISOString().split('T')[0]}.xlsx`;
    }
    const formattedData = dataToExport.map(record => ({
      [t('recordId')]: record.id, 
      [t('recordDate')]: record.date, 
      [t('recordTime')]: record.time,
      [t('recordInputBy')]: record.inputBy, 
      [t('recordProductionOrder')]: record.productionOrder,
      [t('recordFactoryStyle')]: record.factoryStyle,
      [t('recordEstimatedTime')]: `${record.estimatedTime}小时`,
      [t('recordText')]: record.qrData, 
      "工作内容": record.workContent, // 新增列
      "数量": record.quantity, // 新增列
      "二维码格式化内容": record.formattedQrData, // 新增列
      [t('recordRemark')]: record.remark || '-',
      [t('recordWordCount')]: record.wordCount, 
      [t('recordCharCount')]: record.charCount
    }));
    const worksheet = XLSX.utils.json_to_sheet(formattedData);
    worksheet['!cols'] = [
      { wch: 15 }, { wch: 12 }, { wch: 12 }, 
      { wch: 15 }, { wch: 20 }, { wch: 20 }, 
      { wch: 20 }, { wch: 30 }, { wch: 10 }, 
      { wch: 10 }, { wch: 50 }, 
      { wch: 30 }, { wch: 8 }, { wch: 8 }
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "QR Records");
    XLSX.writeFile(workbook, filename);
  };

  const clearHistory = async () => { 
    if (!window.confirm(t('confirmClear'))) { 
      return;
    }
    
    try {
      // 删除数据库中的记录（仅删除有数据库ID的记录）
      const deletePromises = records
        .filter(record => record.id && record.id.startsWith('qr_') === false) // 排除本地临时ID
        .map(record => DispatchService.deleteRecord(record.id));
      
      if (deletePromises.length > 0) {
        await Promise.all(deletePromises);
        console.log(`已从数据库中删除 ${deletePromises.length} 条记录`);
      }
      
      // 清除本地状态和localStorage
      setRecords([]); 
      localStorage.removeItem('qrRecords');
      
      alert('历史记录已清除（本地和数据库）');
    } catch (error) {
      console.error('清除历史记录失败:', error);
      alert('清除数据库记录失败，已清除本地记录');
      // 仍然清除本地状态
      setRecords([]); 
      localStorage.removeItem('qrRecords');
    }
  };

  useEffect(() => {
    const getSpeechRecognition = () => {
      if (typeof window !== 'undefined') {
        if ('SpeechRecognition' in window) return (window as any).SpeechRecognition;
        else if ('webkitSpeechRecognition' in window) return (window as any).webkitSpeechRecognition;
      }
      return undefined;
    };
    const isSupported = typeof getSpeechRecognition() !== 'undefined';
    setRecognitionAvailable(isSupported);
    if (!isSupported) { 
      console.warn("Speech Recognition not supported in this browser."); 
      return; 
    }
    try {
      const SpeechRecognitionConstructor = getSpeechRecognition();
      if (!SpeechRecognitionConstructor) throw new Error("Speech Recognition constructor not found");
      recognitionRef.current = new SpeechRecognitionConstructor();
      if (!recognitionRef.current) throw new Error("Failed to create SpeechRecognition instance");
      const recognition = recognitionRef.current;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = recognitionLanguage;
      recognition.onresult = (event: any) => { 
        setInputText((prev) => (prev ? prev + " " : "") + event.results[0][0].transcript); 
        setIsRecording(false); 
      };
      recognition.onerror = (event: any) => { 
        console.error("Speech recognition error:", event.error); 
        setIsRecording(false); 
      };
      recognition.onend = () => { setIsRecording(false); };
    } catch (error) { 
      console.error("Error initializing speech recognition:", error); 
      setRecognitionAvailable(false); 
    }
    return () => { 
      if (recognitionRef.current) { 
        try { 
          recognitionRef.current.stop(); 
        } catch (e) { } 
      } 
    };
  }, [recognitionLanguage]);

  // const _handleStartRecording = () => {
  //   if (!recognitionAvailable) { 
  //     alert(t('speechRecognitionNotSupported')); 
  //     return; 
  //   }
  //   if (recognitionRef.current) { 
  //     try { 
  //       setIsRecording(true); 
  //       recognitionRef.current.start(); 
  //     } catch (error) { 
  //       console.error("Error starting speech recognition:", error); 
  //       setIsRecording(false); 
  //       alert("录音启动失败，请重试。"); 
  //     } 
  //   }
  // };

  // const _handleStopRecording = () => { 
  //   if (recognitionRef.current) { 
  //     try { 
  //       recognitionRef.current.stop(); 
  //     } catch (error) { 
  //       console.error("Error stopping speech recognition:", error); 
  //     } finally { 
  //       setIsRecording(false); 
  //     } 
  //   } 
  // };

  const handleCopyQr = async () => {
    if (!qrCodeImageUrl) return;
    try {
      const response = await fetch(qrCodeImageUrl);
      if (!response.ok) throw new Error("Failed to fetch QR code image");
      const blob = await response.blob();
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy QR code image:", err);
      try { 
        await navigator.clipboard.writeText(generateFormattedQrContent() || inputText); 
        setIsCopied(true); 
        setTimeout(() => setIsCopied(false), 2000); 
      } catch (textCopyErr) { 
        alert("复制二维码失败，请重试。"); 
      }
    }
  };

  const handleCopyText = async () => {
    if (!inputText) return;
    try { 
      await navigator.clipboard.writeText(inputText); 
      setIsCopied(true); 
      setTimeout(() => setIsCopied(false), 2000); 
    } catch (err) { 
      console.error("Failed to copy text:", err); 
      alert("复制文本到剪贴板失败"); 
    }
  };

  // 获取二维码内容预览
  const getQrContentPreview = () => {
    if (!inputText.trim() || !estimatedTime.trim() || !productionOrder.trim() || !factoryStyle.trim()) {
      return "请输入工作内容、预计用时、生产单号和款号以预览二维码内容";
    }
    
    const estimatedTimeNum = parseFloat(estimatedTime);
    if (isNaN(estimatedTimeNum)) {
      return "请输入有效的预计用时";
    }
    
    return generateFormattedQrContent();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-2xl shadow-2xl p-6 md:p-8 border border-blue-200">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
            <div>
              <h1 className="text-3xl md:text-4xl font-extrabold text-gray-800">{t('title')}</h1>
              <p className="text-gray-600 text-base md:text-lg mt-2">{t('subtitle')}</p>
            </div>
            <div className="flex items-center space-x-3">
              <button 
                onClick={() => setShowHistory(!showHistory)} 
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors flex items-center"
              >
                <span className="mr-2">📊</span>
                {showHistory ? t('hideHistory') : t('viewHistory')}
              </button>
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-6 md:gap-8">
            <div className="space-y-6">
              {/* 输入者 (姓名/ID) */}
              <div className="bg-white rounded-xl p-5 border border-gray-300">
                <label className="block text-lg font-medium text-gray-700 mb-2">
                  {t('inputByLabel')} <span className="text-red-500">*</span>
                </label>
                <input 
                  type="text" 
                  value={inputBy} 
                  onChange={(e) => { 
                    setInputBy(e.target.value); 
                    if (inputByError && e.target.value.trim()) setInputByError(false); 
                  }} 
                  onBlur={() => { 
                    if (!inputBy.trim()) setInputByError(true); 
                  }} 
                  placeholder={t('inputByPlaceholder')} 
                  className={`w-full p-3 border rounded-lg text-gray-700 focus:ring-2 focus:ring-blue-400 outline-none transition duration-200 ${
                    inputByError ? 'border-red-500' : 'border-gray-300'
                  }`} 
                  required 
                />
                {inputByError && <p className="text-red-500 text-sm mt-2">{t('inputByRequired')}</p>}
              </div>
              
              {/* 生产单号和款号 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white rounded-xl p-5 border border-gray-300">
                  <label className="block text-lg font-medium text-gray-700 mb-2">
                    {t('productionOrderLabel')} <span className="text-red-500">*</span>
                  </label>
                  <input 
                    type="text" 
                    value={productionOrder} 
                    onChange={(e) => { 
                      setProductionOrder(e.target.value); 
                      if (productionOrderError && e.target.value.trim()) setProductionOrderError(false); 
                    }} 
                    onBlur={() => { 
                      if (!productionOrder.trim()) setProductionOrderError(true); 
                    }} 
                    placeholder={t('productionOrderPlaceholder')} 
                    className={`w-full p-3 border rounded-lg text-gray-700 focus:ring-2 focus:ring-blue-400 outline-none transition duration-200 ${
                      productionOrderError ? 'border-red-500' : 'border-gray-300'
                    }`} 
                    required 
                  />
                  {productionOrderError && <p className="text-red-500 text-sm mt-2">{t('productionOrderRequired')}</p>}
                </div>
                <div className="bg-white rounded-xl p-5 border border-gray-300">
                  <label className="block text-lg font-medium text-gray-700 mb-2">
                    {t('factoryStyleLabel')} <span className="text-red-500">*</span>
                  </label>
                  <input 
                    type="text" 
                    value={factoryStyle} 
                    onChange={(e) => { 
                      setFactoryStyle(e.target.value); 
                      if (factoryStyleError && e.target.value.trim()) setFactoryStyleError(false); 
                    }} 
                    onBlur={() => { 
                      if (!factoryStyle.trim()) setFactoryStyleError(true); 
                    }} 
                    placeholder={t('factoryStylePlaceholder')} 
                    className={`w-full p-3 border rounded-lg text-gray-700 focus:ring-2 focus:ring-blue-400 outline-none transition duration-200 ${
                      factoryStyleError ? 'border-red-500' : 'border-gray-300'
                    }`} 
                    required 
                  />
                  {factoryStyleError && <p className="text-red-500 text-sm mt-2">{t('factoryStyleRequired')}</p>}
                </div>
              </div>
              
              
              {/* 工作内容@数量 */}
              <div className="bg-white rounded-xl p-5 border border-gray-300">
                <div className="flex justify-between items-center mb-4">
                  <label className="block text-lg font-medium text-gray-700">{t('inputTextLabel')}</label>
                  <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-2">
                      <label className="whitespace-nowrap text-sm text-gray-600">{t('wordLimit')}</label>
                      <input 
                        type="number" 
                        min="1" 
                        value={wordCountLimit} 
                        onChange={(e) => { 
                          const val = parseInt(e.target.value, 10); 
                          if (!isNaN(val) && val > 0) setWordCountLimit(val); 
                        }} 
                        className="w-20 p-2 border border-gray-300 rounded-lg text-center focus:ring-blue-400 focus:border-blue-400 outline-none" 
                      />
                    </div>
                  </div>
                </div>
                <textarea 
                  className={`w-full p-4 rounded-lg border-2 focus:ring-2 focus:ring-blue-400 outline-none transition duration-200 resize-none h-28 ${
                    isWordCountOverLimit ? "border-red-400" : "border-gray-300"
                  }`} 
                  placeholder={t('inputTextPlaceholder')} 
                  value={inputText} 
                  onChange={(e) => { 
                    setInputText(e.target.value); 
                    setIsCopied(false); 
                  }} 
                />
                
                <div className="flex justify-between items-center mt-4">
                  <span className={`transition-colors duration-200 ${
                    isWordCountOverLimit ? "text-red-600 font-bold" : "text-gray-600"
                  }`}>
                    {t('words')}: {currentWordCount} / {wordCountLimit}
                  </span>
                  <button 
                    onClick={() => { 
                      setInputText(""); 
                      setIsCopied(false); 
                      setQrCodeImageUrl(""); 
                    }} 
                    className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors"
                  >
                    {t('clearText')}
                  </button>
                </div>
                {isWordCountOverLimit && (
                  <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-3">
                    <p className="text-red-600 text-sm font-medium">
                      {t('wordLimitExceeded', { limit: wordCountLimit })}
                    </p>
                  </div>
                )}
              </div>
              
              {/* 预计用时 */}
              <div className="bg-white rounded-xl p-5 border border-gray-300">
                <label className="block text-lg font-medium text-gray-700 mb-2">
                  {t('estimatedTimeLabel')} <span className="text-red-500">*</span>
                </label>
                <input 
                  type="number"
                  step="0.5"
                  min="0"
                  value={estimatedTime} 
                  onChange={(e) => { 
                    setEstimatedTime(e.target.value); 
                    if (estimatedTimeError && e.target.value.trim()) setEstimatedTimeError(false); 
                  }} 
                  onBlur={() => { 
                    if (!estimatedTime.trim()) {
                      setEstimatedTimeError(true); 
                      return;
                    }
                    const num = parseFloat(estimatedTime);
                    if (isNaN(num)) {
                      setEstimatedTimeError(true);
                    } else {
                      setEstimatedTimeError(false);
                    }
                  }} 
                  placeholder={t('estimatedTimePlaceholder')} 
                  className={`w-full p-3 border rounded-lg text-gray-700 focus:ring-2 focus:ring-blue-400 outline-none transition duration-200 ${
                    estimatedTimeError ? 'border-red-500' : 'border-gray-300'
                  }`} 
                  required 
                />
                {estimatedTimeError && (
                  <p className="text-red-500 text-sm mt-2">
                    {estimatedTime.trim() ? t('estimatedTimeInvalid') : t('estimatedTimeRequired')}
                  </p>
                )}
              </div>
              
              {/* 备注 */}
              <div className="bg-white rounded-xl p-5 border border-gray-300">
                <label className="block text-lg font-medium text-gray-700 mb-2">{t('remarkLabel')}</label>
                <textarea 
                  value={remark} 
                  onChange={(e) => { 
                    if (e.target.value.length <= 200) setRemark(e.target.value); 
                  }} 
                  placeholder={t('remarkPlaceholder')} 
                  className="w-full p-3 border border-gray-300 rounded-lg text-gray-700 focus:ring-2 focus:ring-blue-400 outline-none transition duration-200 resize-none h-20" 
                  maxLength={200} 
                />
                <div className="flex justify-between items-center mt-1">
                  <p className="text-xs text-gray-500">{remark.length}/200 字符</p>
                </div>
              </div>
              
              {/* 二维码内容预览 */}
              <div className="bg-blue-50 rounded-xl p-5 border border-blue-200">
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-lg font-medium text-gray-700">二维码内容预览:</label>
                </div>
                <div className="p-3 bg-white rounded border border-blue-300 text-gray-700 min-h-12 mb-2">
                  {getQrContentPreview()}
                </div>
               </div>
              
              {/* 保存和操作按钮 */}
              <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-xl p-5 border border-blue-200">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">📋 {t('saveRecord')}</h3>
                
                <div className="grid grid-cols-1 gap-3">
                  <button 
                    onClick={handleGenerateAndSaveQRCode} 
                    disabled={!inputText.trim() || !inputBy.trim() || !productionOrder.trim() || !factoryStyle.trim() || !estimatedTime.trim() || isGenerating} 
                    className={`py-4 px-4 rounded-lg text-lg font-semibold transition duration-300 flex items-center justify-center ${
                      !inputText.trim() || !inputBy.trim() || !productionOrder.trim() || !factoryStyle.trim() || !estimatedTime.trim() || isGenerating ? 
                      "bg-gray-300 text-gray-500 cursor-not-allowed" : 
                      isSaved ? "bg-green-600 text-white" : "bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white"
                    }`}
                  >
                    {isGenerating ? (
                      <>
                        <div className="animate-spin rounded-full h-5 w-5 border-t-2 border-b-2 border-white mr-3"></div>
                        {t('generating')}
                      </>
                    ) : isSaved ? (
                      <>
                        <span className="mr-2">✓</span>
                        {t('saved')}
                      </>
                    ) : (
                      <>
                        <span className="mr-2">🔲</span>
                        {t('generateAndSaveQRCode')}
                      </>
                    )}
                  </button>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <button 
                      onClick={() => exportToExcel()} 
                      disabled={records.length === 0} 
                      className={`py-3 px-4 rounded-lg text-base font-semibold transition duration-300 flex items-center justify-center ${
                        records.length === 0 ? "bg-gray-300 text-gray-500 cursor-not-allowed" : "bg-green-600 hover:bg-green-700 text-white"
                      }`}
                    >
                      <span className="mr-2">📊</span>
                      {t('downloadExcel')} ({records.length})
                    </button>
                    <button 
                      onClick={clearHistory} 
                      disabled={records.length === 0} 
                      className="py-3 px-4 rounded-lg text-base font-semibold transition duration-300 flex items-center justify-center bg-red-100 hover:bg-red-200 text-red-700"
                    >
                      <span className="mr-2">🗑️</span>
                      {t('clearHistory')}
                    </button>
                  </div>
                </div>
                
                {records.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <div className="flex justify-between items-center text-sm text-gray-600">
                      <span>{t('recordsCount', { count: records.length })}</span>
                      <button 
                        onClick={() => setShowHistory(true)} 
                        className="px-3 py-1 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg text-sm font-medium transition-colors"
                      >
                        {t('viewHistory')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
            
            {/* 右侧：二维码显示区域 */}
            <div className="space-y-6">
              <div className="bg-gradient-to-br from-gray-50 to-blue-50 rounded-xl p-6 border border-gray-300">
                <div className="text-center mb-6">
                  <h2 className="text-2xl font-bold text-gray-800 mb-2">{t('yourQRCode')}</h2>
                  <p className="text-gray-600">{qrCodeImageUrl ? t('scanQRCode') : t('qrCodeUpdates')}</p>
                </div>
                <div className="flex justify-center mb-6">
                  {qrCodeImageUrl ? (
                    <div className="relative">
                      <img 
                        src={qrCodeImageUrl} 
                        alt="生成的二维码" 
                        className="w-64 h-auto rounded-lg border-4 border-white shadow-lg" 
                        onError={(e) => { 
                          console.error("Failed to load QR code image"); 
                          e.currentTarget.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='256' height='256' viewBox='0 0 256 256'%3E%3Crect width='256' height='256' fill='%23f3f4f6'/%3E%3Ctext x='50%25' y='50%25' font-family='Arial' font-size='16' text-anchor='middle' fill='%236b7280'%3E二维码加载失败%3C/text%3E%3C/svg%3E"; 
                        }} 
                      />
                    </div>
                  ) : (
                    <div className="w-64 h-64 bg-gradient-to-br from-gray-100 to-gray-200 border-4 border-dashed border-gray-300 rounded-lg flex items-center justify-center text-gray-500 text-center p-6">
                      <div>
                        <div className="text-6xl mb-4 opacity-30">🔲</div>
                        <span className="text-lg font-medium">{t('noQRCodeYet')}</span>
                        <p className="text-sm mt-2">{t('qrCodeUpdates')}</p>
                      </div>
                    </div>
                  )}
                </div>
                {qrCodeImageUrl && (
                  <div className="text-center mb-6">
                    <p className="text-sm text-gray-600">{t('qrCodeContains', { charCount: getQrContentPreview().length })}</p>
                    {inputBy && (
                      <p className="text-sm text-gray-600 mt-1">
                        输入者: <span className="font-medium text-blue-600">{inputBy}</span>
                        {productionOrder && (
                          <>
                            <span className="mx-2">•</span>
                            生产单号: <span className="font-medium text-green-600">{productionOrder}</span>
                          </>
                        )}
                        {factoryStyle && (
                          <>
                            <span className="mx-2">•</span>
                            款号: <span className="font-medium text-purple-600">{factoryStyle}</span>
                          </>
                        )}
                        {estimatedTime && (
                          <>
                            <span className="mx-2">•</span>
                            预计用时: <span className="font-medium text-orange-600">{estimatedTime}小时</span>
                          </>
                        )}
                        {remark && (
                          <>
                            <span className="mx-2">•</span>
                            备注: <span className="font-medium text-gray-700">{remark}</span>
                          </>
                        )}
                      </p>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <button 
                    onClick={handleCopyQr} 
                    disabled={!qrCodeImageUrl} 
                    className={`py-3 px-4 rounded-lg font-semibold shadow-md transition duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center ${
                      isCopied ? "bg-gradient-to-r from-purple-500 to-pink-600 text-white" : "bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white"
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <span className="mr-2">✓</span>
                        {t('copied')}
                      </>
                    ) : (
                      <>
                        <span className="mr-2">📋</span>
                        {t('copyQR')}
                      </>
                    )}
                  </button>
                  <button 
                    onClick={handleCopyText} 
                    disabled={!inputText} 
                    className="py-3 px-4 rounded-lg bg-gradient-to-r from-blue-500 to-cyan-600 hover:from-blue-600 hover:to-cyan-700 text-white font-semibold shadow-md transition duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                  >
                    <span className="mr-2">📄</span>
                    {t('copyTextOnly')}
                  </button>
                  <button 
                    onClick={() => { 
                      if (!qrCodeImageUrl) return; 
                      const link = document.createElement("a"); 
                      link.href = qrCodeImageUrl; 
                      link.download = `qr-with-text-${Date.now()}.png`; 
                      document.body.appendChild(link); 
                      link.click(); 
                      document.body.removeChild(link); 
                    }} 
                    disabled={!qrCodeImageUrl} 
                    className="py-3 px-4 rounded-lg bg-gradient-to-r from-purple-500 to-pink-600 hover:from-purple-600 hover:to-pink-700 text-white font-semibold shadow-md transition duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                  >
                    <span className="mr-2">🖼️</span>
                    {t('downloadQRTextImage')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        {showHistory && (
          <div className="mt-6 bg-white rounded-2xl shadow-2xl p-6 border border-blue-200">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-gray-800">📊 {t('history')} ({records.length})</h2>
              <div className="flex items-center space-x-3">
                <button 
                  onClick={clearHistory} 
                  disabled={records.length === 0} 
                  className="px-4 py-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                >
                  <span className="mr-2">🗑️</span>
                  {t('clearHistory')}
                </button>
                <button 
                  onClick={() => { 
                    if (records.length === 0) { 
                      alert("没有可导出的记录"); 
                      return; 
                    } 
                    exportToExcel(); 
                  }} 
                  disabled={records.length === 0} 
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                >
                  <span className="mr-2">📥</span>
                  {t('exportAll')}
                </button>
              </div>
            </div>
            
            {records.length === 0 ? (
              <div className="text-center py-12 bg-gradient-to-br from-gray-50 to-blue-50 rounded-xl border-2 border-dashed border-gray-300">
                <div className="text-6xl mb-4 opacity-20">📄</div>
                <p className="text-gray-500 text-lg font-medium">{t('noHistory')}</p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gradient-to-r from-blue-50 to-purple-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">{t('recordId')}</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">{t('recordDate')}</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">{t('recordTime')}</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">{t('recordInputBy')}</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">{t('recordProductionOrder')}</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">{t('recordFactoryStyle')}</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">{t('recordEstimatedTime')}</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">{t('recordText')}</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">二维码内容</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">{t('recordRemark')}</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">{t('recordWordCount')} / {t('recordCharCount')}</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">操作</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {records.map((record, index) => (
                     <tr key={record.id} className={`hover:bg-gray-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{record.id.substring(4)}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{record.date}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{record.time}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700 font-medium">{record.inputBy}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700 font-medium">{record.productionOrder}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700 font-medium">{record.factoryStyle}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700 font-medium">{record.estimatedTime}小时</td>
                        <td className="px-4 py-3 text-sm text-gray-700 max-w-xs">
                          <div className="truncate" title={record.qrData}>
                            {record.qrData.length > 30 ? record.qrData.substring(0, 30) + '...' : record.qrData}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700 max-w-xs">
                          <div className="truncate" title={record.formattedQrData}>
                            {record.formattedQrData.length > 30 ? record.formattedQrData.substring(0, 30) + '...' : record.formattedQrData}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700 max-w-xs">
                          <div className="truncate" title={record.remark || '-'}>
                            {record.remark && record.remark.length > 20 ? record.remark.substring(0, 20) + '...' : record.remark || '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                          <div className="flex items-center space-x-2">
                            <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-medium">
                              {record.wordCount} {t('words')}
                            </span>
                            <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs font-medium">
                              {record.charCount} {t('recordCharCount')}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                          <div className="flex space-x-2">
                            <button 
                              onClick={() => loadRecord(record)} 
                              className="px-3 py-1 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded text-sm transition-colors"
                            >
                              加载
                            </button>
                            <button 
                              onClick={() => exportToExcel(record)} 
                              className="px-3 py-1 bg-green-100 hover:bg-green-200 text-green-700 rounded text-sm transition-colors"
                            >
                              {t('exportCurrent')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default QrGeneratorWithSpeech;