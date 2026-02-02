import { useState, useEffect, useRef } from "react";
import * as XLSX from "xlsx";
import JSZip from "jszip";
import { saveAs } from "file-saver";

// 新增类型定义
type RecognitionLanguage = 'zh-CN' | 'zh-HK';
interface QrRecord {
  id: string; date: string; time: string; qrData: string; 
  inputBy: string; productionOrder: string; factoryStyle: string; 
  estimatedTime: number; remark: string; wordCount: number; 
  charCount: number; combinedImageUrl: string; formattedQrData: string;
  timestamp: string;
}

// 新增：Excel导入记录接口
interface ImportedRecord {
  id: string;
  inputBy: string;
  productionOrder: string;
  factoryStyle: string;
  estimatedTime: number;
  qrData: string;
  remark?: string;
  qrCodeDataUrl: string | null;
  error?: string;
}

// 新增翻译
const translations = {
  // ... 现有的所有翻译保持不变 ...
  importExcel: "导入派工文件生成二维码",
  importQRCodes: "批量生成二维码",
  downloadQRCodes: "下载二维码(ZIP)",
  importInstructions: "上传Excel文件 (支持.xlsx, .xls, .csv)",
  importFormatHelp: "Excel格式: 必须包含以下列: 工作内容@数量(必填), 输入者(必填), 生产单号(必填), 款号(必填), 预计用时(小时)(必填), 备注(可选)",
  noFileSelected: "未选择文件",
  selectFile: "选择文件",
  uploadAndParse: "上传并解析",
  importRecords: "导入的记录",
  clearImported: "清除已导入",
  generatingQRCodes: "生成二维码中...",
  qrCodesGenerated: "二维码已生成",
  downloadAllQRCodes: "批量下载二维码(ZIP)",
  importSuccess: "成功导入{count}条记录",
  importError: "导入错误: {error}",
  noQRData: "无二维码数据",
  zipFileName: "qrcodes_batch_",
  processingExcel: "处理Excel文件中...",
  fileUploaded: "文件已上传: {name}",
  parsingData: "解析数据中...",
  dataParsed: "已解析{count}条记录",
  generatingAllQRCodes: "正在生成所有二维码...",
  allQRCodesGenerated: "所有二维码已生成完毕",
  selectAll: "全选",
  deselectAll: "取消全选",
  selectedCount: "已选择{count}条",
  downloadSelected: "下载选中的二维码",
  // 新增缺失的翻译键
  title: "批量二维码生成器",
  subtitle: "批量导入Excel数据生成二维码",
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
  hideHistory: "隐藏历史",
  viewHistory: "查看历史",
  // 记录相关翻译键
  recordId: "ID",
  recordDate: "日期",
  recordTime: "时间",
  recordInputBy: "输入者",
  recordProductionOrder: "生产单号",
  recordFactoryStyle: "款号",
  recordEstimatedTime: "预计用时 (小时)",
  recordText: "工作内容@数量",
  recordRemark: "备注",
  recordWordCount: "字数",
  recordCharCount: "字符数",
  confirmClear: "确定要清除所有历史记录吗？",
  downloadExcel: "导出到Excel",
  clearHistory: "清除历史",
  recordsCount: "记录数: {count}",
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

const recognitionLanguageNames = { 'zh-CN': '普通话', 'zh-HK': '粤语' };

const QrGeneratorWithSpeech: React.FC = () => {
  const [form, setForm] = useState({
    text: "", inputBy: "", productionOrder: "", factoryStyle: "", 
    estimatedTime: "", remark: ""
  });
  const [errors, setErrors] = useState({
    inputBy: false, productionOrder: false, factoryStyle: false, estimatedTime: false
  });
  const [settings, setSettings] = useState({ 
    wordCountLimit: 30, 
    recognitionLanguage: 'zh-CN' as RecognitionLanguage 
  });
  const [state, setState] = useState({
    isRecording: false, 
    qrCodeImageUrl: "", 
    isCopied: false, 
    recognitionAvailable: false,
    showHistory: false, 
    isSaved: false, 
    isGenerating: false,
    showImportSection: false, // 新增：控制导入区域显示
    isImporting: false, // 新增：导入中状态
    importProgress: 0, // 新增：导入进度
  });
  const [records, setRecords] = useState<QrRecord[]>([]);
  
  // 新增：导入相关状态
  const [importedRecords, setImportedRecords] = useState<ImportedRecord[]>([]);
  const [importedFile, setImportedFile] = useState<File | null>(null);
  const [selectedImportIds, setSelectedImportIds] = useState<Set<string>>(new Set());
  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);
  
  const recognitionRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const t = (key: keyof typeof translations, params?: Record<string, string | number>) => {
    let text = translations[key];
    if (params) Object.entries(params).forEach(([param, value]) => {
      text = text.replace(`{${param}}`, String(value));
    });
    return text;
  };
  
  const currentWordCount = form.text.split(/\s+/).filter(w => w.length > 0).length;
  const isWordCountOverLimit = currentWordCount > settings.wordCountLimit;
  
  const extractWorkAndQuantity = (text: string) => {
    const parts = text.split('@');
    if (parts.length === 2) return { work: parts[0].trim(), quantity: parts[1].trim() };
    else if (parts.length > 2) return { 
      work: parts.slice(0, parts.length - 1).join('@').trim(), 
      quantity: parts[parts.length - 1].trim() 
    };
    else return { work: text.trim(), quantity: "" };
  };
  
  const generateFormattedQrContent = () => {
    const { work, quantity } = extractWorkAndQuantity(form.text);
    const estimatedTimeNum = parseFloat(form.estimatedTime);
    if (isNaN(estimatedTimeNum) || !form.productionOrder.trim() || !form.factoryStyle.trim()) return "";
    let content = `${form.productionOrder.trim()}产单,${form.factoryStyle.trim()}款号,${work}工作`;
    if (quantity) content += `, 数量${quantity}个`;
    content += `, 预期${estimatedTimeNum}小时内完成。`;
    return content;
  };

  // 生成单个二维码的图像
  const generateQRWithText = async (
    qrData: string, 
    inputBy: string, 
    productionOrder: string, 
    factoryStyle: string, 
    estimatedTime: number, 
    remark: string
  ): Promise<string> => {
    const formattedContent = generateFormattedQrContentForImport(qrData, inputBy, productionOrder, factoryStyle, estimatedTime);
    
    if (!formattedContent.trim()) return "";
    
    return new Promise<string>((resolve, reject) => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) { reject(new Error("Canvas context not available")); return; }
      
      const qrSize = 400;
      const padding = 20;
      const qrImage = new Image();
      qrImage.crossOrigin = "anonymous";
      qrImage.src = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(formattedContent)}&format=png&bgcolor=ffffff&color=000000`;
      
      qrImage.onload = () => {
        try {
          const maxTextWidth = qrSize - padding * 2;
          const lines: string[] = ["批量生成二维码", "二维码内容：", formattedContent, ""];
          
          if (inputBy.trim()) lines.push(`输入者: ${inputBy.trim()}`);
          if (productionOrder.trim()) lines.push(`生产单号: ${productionOrder.trim()}`);
          if (factoryStyle.trim()) lines.push(`款号: ${factoryStyle.trim()}`);
          lines.push(`预计用时: ${estimatedTime}小时`, "", "工作内容:", qrData);
          if (remark && remark.trim()) lines.push("", `备注: ${remark.trim()}`);
          
          const lineHeight = 20;
          const titleHeight = 30;
          const lineSpacing = 5;
          const textAreaHeight = (lines.length * lineHeight) + (lines.length - 1) * lineSpacing + titleHeight + 20;
          const canvasHeight = qrSize + textAreaHeight;
          
          canvas.width = qrSize;
          canvas.height = canvasHeight;
          
          // 填充白色背景
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, qrSize, canvasHeight);
          
          // 绘制二维码
          ctx.drawImage(qrImage, 0, 0, qrSize, qrSize);
          
          // 绘制文本区域背景
          ctx.fillStyle = "#f8fafc";
          ctx.fillRect(0, qrSize, qrSize, textAreaHeight);
          
          // 绘制分隔线
          ctx.strokeStyle = "#e2e8f0";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(padding, qrSize);
          ctx.lineTo(qrSize - padding, qrSize);
          ctx.stroke();
          
          // 绘制文本
          ctx.fillStyle = "#1e293b";
          ctx.textAlign = "left";
          let y = qrSize + 30;
          
          const colors = [
            "#0f172a", "#1e40af", "#1e3a8a", "#3b82f6", 
            "#059669", "#8b5cf6", "#f97316", "#374151", 
            "#4b5563", "#64748b"
          ];
          
          lines.forEach((line, i) => {
            if (i === 0) {
              ctx.font = "bold 16px Arial, sans-serif";
              ctx.fillStyle = colors[0];
            } else if (i === 1) {
              ctx.font = "bold 13px Arial, sans-serif";
              ctx.fillStyle = colors[1];
            } else if (i === 2) {
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = colors[2];
            } else if (i === 9 && remark && remark.trim()) {
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = colors[9];
            } else {
              ctx.font = "13px Arial, sans-serif";
              ctx.fillStyle = colors[Math.min(i, colors.length-1)];
            }
            
            ctx.fillText(line, padding, y);
            y += (i === 2 || i === 10) ? lineHeight + lineSpacing : lineHeight;
          });
          
          // 绘制时间戳
          ctx.font = "11px Arial, sans-serif";
          ctx.fillStyle = "#94a3b8";
          ctx.fillText(new Date().toLocaleString('zh-CN'), padding, canvasHeight - 10);
          
          // 绘制边框
          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 1;
          ctx.strokeRect(0, 0, qrSize, canvasHeight);
          
          resolve(canvas.toDataURL("image/png"));
        } catch (error) {
          reject(error);
        }
      };
      
      qrImage.onerror = () => reject(new Error("Failed to load QR code image"));
    });
  };

  // 为导入记录生成格式化二维码内容
  const generateFormattedQrContentForImport = (
    qrData: string, 
    inputBy: string, 
    productionOrder: string, 
    factoryStyle: string, 
    estimatedTime: number
  ): string => {
    const { work, quantity } = extractWorkAndQuantity(qrData);
    if (!productionOrder.trim() || !factoryStyle.trim()) return "";
    
    let content = `${productionOrder.trim()}产单,${factoryStyle.trim()}款号,${work}工作`;
    if (quantity) content += `, 数量${quantity}个`;
    content += `, 预期${estimatedTime}小时内完成。`;
    return content;
  };

  // 加载本地存储数据
  useEffect(() => {
    const savedRecords = localStorage.getItem('qrRecords');
    if (savedRecords) try { setRecords(JSON.parse(savedRecords)); } catch (e) {}
    const savedInputBy = localStorage.getItem('lastInputBy');
    if (savedInputBy) setForm(f => ({ ...f, inputBy: savedInputBy }));
    const savedProductionOrder = localStorage.getItem('lastProductionOrder');
    if (savedProductionOrder) setForm(f => ({ ...f, productionOrder: savedProductionOrder }));
    const savedFactoryStyle = localStorage.getItem('lastFactoryStyle');
    if (savedFactoryStyle) setForm(f => ({ ...f, factoryStyle: savedFactoryStyle }));
  }, []);
  
  useEffect(() => { localStorage.setItem('qrRecords', JSON.stringify(records)); }, [records]);
  
  useEffect(() => { 
    if (form.inputBy) localStorage.setItem('lastInputBy', form.inputBy); 
    if (form.productionOrder) localStorage.setItem('lastProductionOrder', form.productionOrder);
    if (form.factoryStyle) localStorage.setItem('lastFactoryStyle', form.factoryStyle);
  }, [form.inputBy, form.productionOrder, form.factoryStyle]);

  const generateQrCodeUrl = (text: string): string => 
    text.trim() ? `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(text)}&format=png&bgcolor=ffffff&color=000000` : "";

  const handleGenerateAndSaveQRCode = async () => {
    if (!form.text.trim()) { alert("请输入文本以生成二维码"); return; }
    if (!form.inputBy.trim()) { setErrors(e => ({ ...e, inputBy: true })); alert(t('inputByRequired')); return; }
    if (!form.productionOrder.trim()) { setErrors(e => ({ ...e, productionOrder: true })); alert(t('productionOrderRequired')); return; }
    if (!form.factoryStyle.trim()) { setErrors(e => ({ ...e, factoryStyle: true })); alert(t('factoryStyleRequired')); return; }
    if (!form.estimatedTime.trim()) { setErrors(e => ({ ...e, estimatedTime: true })); alert(t('estimatedTimeRequired')); return; }
    const estimatedTimeNum = parseFloat(form.estimatedTime);
    if (isNaN(estimatedTimeNum)) { setErrors(e => ({ ...e, estimatedTime: true })); alert(t('estimatedTimeInvalid')); return; }
    
    setState(s => ({ ...s, isGenerating: true }));
    try {
      const formattedQrContent = generateFormattedQrContent();
      if (!formattedQrContent) { alert("无法生成格式化的二维码内容，请检查输入格式"); return; }
      
      const combinedImageUrl = await generateQRWithText(form.text, form.inputBy, form.productionOrder, form.factoryStyle, estimatedTimeNum, form.remark);
      setState(s => ({ ...s, qrCodeImageUrl: combinedImageUrl }));
      
      const now = new Date();
      const { work, quantity } = extractWorkAndQuantity(form.text);
      const newRecord: QrRecord = {
        id: `qr_${Date.now()}`,
        timestamp: now.toISOString(),
        date: now.toLocaleDateString('zh-CN'),
        time: now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        qrData: form.text,
        inputBy: form.inputBy.trim(),
        productionOrder: form.productionOrder.trim(),
        factoryStyle: form.factoryStyle.trim(),
        estimatedTime: estimatedTimeNum,
        remark: form.remark.trim(),
        wordCount: currentWordCount,
        charCount: form.text.length,
        combinedImageUrl,
        formattedQrData: formattedQrContent
      };
      
      setRecords(prev => { 
        const newRecords = [newRecord, ...prev].slice(0, 50); 
        return newRecords; 
      });
      
      setState(s => ({ ...s, isSaved: true }));
      setTimeout(() => setState(s => ({ ...s, isSaved: false })), 2000);
      setForm(f => ({ ...f, text: "", estimatedTime: "" }));
      
      setTimeout(() => { 
        if (records.length >= 49) alert(t('maxRecords')); 
      }, 100);
    } catch (error) {
      console.error("Failed to generate QR code:", error);
      alert("生成二维码失败，请重试。");
    } finally { 
      setState(s => ({ ...s, isGenerating: false })); 
    }
  };

  const loadRecord = (record: QrRecord) => {
    setForm({
      text: record.qrData,
      inputBy: record.inputBy,
      productionOrder: record.productionOrder,
      factoryStyle: record.factoryStyle,
      estimatedTime: record.estimatedTime.toString() || "",
      remark: record.remark || ""
    });
    setErrors({ inputBy: false, productionOrder: false, factoryStyle: false, estimatedTime: false });
    setState(s => ({ ...s, qrCodeImageUrl: record.combinedImageUrl }));
  };

  const _exportToExcel = (recordToExport?: QrRecord) => {
    let dataToExport: any[], filename: string;
    if (recordToExport) { 
      dataToExport = [recordToExport]; 
      filename = `QR_Record_${recordToExport.id}_${recordToExport.date.replace(/\//g, '-')}.xlsx`; 
    } else { 
      dataToExport = records; 
      if (dataToExport.length === 0) { alert("没有可导出的记录"); return; } 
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
      "二维码格式化内容": record.formattedQrData,
      [t('recordRemark')]: record.remark || '-',
      [t('recordWordCount')]: record.wordCount,
      [t('recordCharCount')]: record.charCount
    }));
    
    const worksheet = XLSX.utils.json_to_sheet(formattedData);
    worksheet['!cols'] = [
      { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, 
      { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 50 }, 
      { wch: 50 }, { wch: 30 }, { wch: 8 }, { wch: 8 }
    ];
    
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "QR Records");
    XLSX.writeFile(workbook, filename);
  };

  const _clearHistory = () => { 
    if (window.confirm(t('confirmClear'))) { 
      setRecords([]); 
      localStorage.removeItem('qrRecords'); 
    } 
  };

  // Excel导入相关功能
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    setImportedFile(file);
    setState(s => ({ ...s, isImporting: true }));
    
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        if (!data) {
          alert("无法读取文件");
          setState(s => ({ ...s, isImporting: false }));
          return;
        }
        
        const workbook = XLSX.read(data, { type: 'binary' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1 }) as any[][];
        
        if (jsonData.length < 2) {
          alert("Excel文件没有数据");
          setState(s => ({ ...s, isImporting: false }));
          return;
        }
        
        // 获取表头
        const headers = jsonData[0];
        const headerMap: Record<string, number> = {};
        headers.forEach((header, index) => {
          if (header) {
            const headerStr = String(header).toLowerCase().trim();
            headerMap[headerStr] = index;
          }
        });
        
        // 查找必要的列
        const workIndex = findColumnIndex(headerMap, ['工作内容@数量', '工作内容', '工作', '内容', 'qrdata', 'text']);
        const inputByIndex = findColumnIndex(headerMap, ['输入者', '输入人', '操作员', 'inputby', 'inputby']);
        const productionOrderIndex = findColumnIndex(headerMap, ['生产单号', '单号', '订单号', 'productionorder', 'order']);
        const factoryStyleIndex = findColumnIndex(headerMap, ['款号', '款式', '型号', 'factorystyle', 'style']);
        const estimatedTimeIndex = findColumnIndex(headerMap, ['预计用时', '预计时间', '时间', 'estimatedtime', 'time']);
        const remarkIndex = findColumnIndex(headerMap, ['备注', '备注', '备忘', 'remark', 'note']);
        
        if (workIndex === -1 || inputByIndex === -1 || productionOrderIndex === -1 || factoryStyleIndex === -1 || estimatedTimeIndex === -1) {
          alert("Excel文件必须包含以下列：工作内容@数量丶输入者丶生产单号丶款号丶预计用时");
          setState(s => ({ ...s, isImporting: false }));
          return;
        }
        
        const importedRecords: ImportedRecord[] = [];
        
        // 从第二行开始解析数据
        for (let i = 1; i < jsonData.length; i++) {
          const row = jsonData[i];
          if (!row || row.length === 0) continue;
          
          const qrData = String(row[workIndex] || "").trim();
          const inputBy = String(row[inputByIndex] || "").trim();
          const productionOrder = String(row[productionOrderIndex] || "").trim();
          const factoryStyle = String(row[factoryStyleIndex] || "").trim();
          const estimatedTime = parseFloat(row[estimatedTimeIndex]) || 0;
          const remark = remarkIndex !== -1 ? String(row[remarkIndex] || "").trim() : "";
          
          if (qrData && inputBy && productionOrder && factoryStyle && estimatedTime > 0) {
            importedRecords.push({
              id: `import_${Date.now()}_${i}`,
              inputBy,
              productionOrder,
              factoryStyle,
              estimatedTime,
              qrData,
              remark,
              qrCodeDataUrl: null
            });
          }
        }
        
        setImportedRecords(importedRecords);
        setSelectedImportIds(new Set(importedRecords.map(r => r.id)));
        alert(`成功导入 ${importedRecords.length} 条记录`);
      } catch (error) {
        console.error("解析Excel文件时出错:", error);
        alert("解析Excel文件时出错: " + (error as Error).message);
      } finally {
        setState(s => ({ ...s, isImporting: false }));
      }
    };
    
    reader.onerror = () => {
      alert("读取文件时出错");
      setState(s => ({ ...s, isImporting: false }));
    };
    
    reader.readAsBinaryString(file);
  };
  
  const findColumnIndex = (headerMap: Record<string, number>, possibleNames: string[]): number => {
    for (const name of possibleNames) {
      for (const header in headerMap) {
        if (header.includes(name.toLowerCase()) || name.toLowerCase().includes(header)) {
          return headerMap[header];
        }
      }
    }
    return -1;
  };
  
  const generateQRCodesForImported = async () => {
    if (importedRecords.length === 0) {
      alert("没有可生成的记录");
      return;
    }
    
    setIsGeneratingBatch(true);
    
    const updatedRecords = [...importedRecords];
    let successCount = 0;
    
    for (let i = 0; i < updatedRecords.length; i++) {
      const record = updatedRecords[i];
      
      try {
        const qrCodeUrl = await generateQRWithText(
          record.qrData,
          record.inputBy,
          record.productionOrder,
          record.factoryStyle,
          record.estimatedTime,
          ""
        );
        
        updatedRecords[i] = { ...record, qrCodeDataUrl: qrCodeUrl };
        successCount++;
        
        // 更新进度
        setState(s => ({ 
          ...s, 
          importProgress: Math.round(((i + 1) / updatedRecords.length) * 100) 
        }));
        
        // 批量更新
        if (i % 5 === 0 || i === updatedRecords.length - 1) {
          setImportedRecords([...updatedRecords]);
        }
        
      } catch (error) {
        console.error(`生成二维码失败 (记录 ${i + 1}):`, error);
        updatedRecords[i] = { ...record, error: "生成二维码失败" };
      }
    }
    
    setImportedRecords(updatedRecords);
    setIsGeneratingBatch(false);
    setState(s => ({ ...s, importProgress: 0 }));
    
    alert(`已成功生成 ${successCount}/${updatedRecords.length} 个二维码`);
  };
  
  const downloadQRCodesAsZip = async () => {
    if (importedRecords.length === 0) {
      alert("没有可下载的记录");
      return;
    }
    
    const recordsWithQRCodes = importedRecords.filter(r => r.qrCodeDataUrl);
    if (recordsWithQRCodes.length === 0) {
      alert("请先生成二维码");
      return;
    }
    
    const selectedRecords = importedRecords.filter(r => selectedImportIds.has(r.id) && r.qrCodeDataUrl);
    if (selectedRecords.length === 0) {
      alert("请选择至少一条已生成二维码的记录");
      return;
    }
    
    setIsGeneratingBatch(true);
    
    try {
      const zip = new JSZip();
      
      for (let i = 0; i < selectedRecords.length; i++) {
        const record = selectedRecords[i];
        if (!record.qrCodeDataUrl) continue;
        
        // 转换DataURL为Blob
        const base64Data = record.qrCodeDataUrl.split(',')[1];
        const byteCharacters = atob(base64Data);
        const byteArrays = [];
        
        for (let offset = 0; offset < byteCharacters.length; offset += 512) {
          const slice = byteCharacters.slice(offset, offset + 512);
          const byteNumbers = new Array(slice.length);
          
          for (let j = 0; j < slice.length; j++) {
            byteNumbers[j] = slice.charCodeAt(j);
          }
          
          const byteArray = new Uint8Array(byteNumbers);
          byteArrays.push(byteArray);
        }
        
        const blob = new Blob(byteArrays, { type: 'image/png' });
        
        // 生成文件名
        const safeInputBy = record.inputBy.replace(/[^\w\u4e00-\u9fa5]/g, '_');
        const safeProductionOrder = record.productionOrder.replace(/[^\w\u4e00-\u9fa5]/g, '_');
        const fileName = `QR_${safeProductionOrder}_${safeInputBy}_${i + 1}.png`;
        
        zip.file(fileName, blob);
        
        // 更新进度
        setState(s => ({ 
          ...s, 
          importProgress: Math.round(((i + 1) / selectedRecords.length) * 100) 
        }));
      }
      
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      saveAs(zipBlob, `qrcodes_batch_${new Date().toISOString().slice(0, 10)}.zip`);
      
      alert(`已成功下载 ${selectedRecords.length} 个二维码文件`);
    } catch (error) {
      console.error("创建ZIP文件时出错:", error);
      alert("创建ZIP文件时出错");
    } finally {
      setIsGeneratingBatch(false);
      setState(s => ({ ...s, importProgress: 0 }));
    }
  };
  
  const toggleSelectRecord = (id: string) => {
    const newSelectedIds = new Set(selectedImportIds);
    if (newSelectedIds.has(id)) {
      newSelectedIds.delete(id);
    } else {
      newSelectedIds.add(id);
    }
    setSelectedImportIds(newSelectedIds);
  };
  
  const toggleSelectAll = () => {
    if (selectedImportIds.size === importedRecords.length && importedRecords.length > 0) {
      setSelectedImportIds(new Set());
    } else {
      setSelectedImportIds(new Set(importedRecords.map(r => r.id)));
    }
  };
  
  const clearImportedRecords = () => {
    if (importedRecords.length > 0 && window.confirm("确定要清除所有导入的记录吗？")) {
      setImportedRecords([]);
      setSelectedImportIds(new Set());
      setImportedFile(null);
    }
  };

  const _getQrContentPreview = () => {
    if (!form.text.trim() || !form.estimatedTime.trim() || !form.productionOrder.trim() || !form.factoryStyle.trim()) {
      return "请输入工作内容丶预计用时丶生产单号和款号以预览二维码内容";
    }
    const estimatedTimeNum = parseFloat(form.estimatedTime);
    if (isNaN(estimatedTimeNum)) return "请输入有效的预计用时";
    return generateFormattedQrContent();
  };

  const _inputFields = [
    { label: t('inputByLabel'), value: form.inputBy, placeholder: t('inputByPlaceholder'), error: errors.inputBy, errorText: t('inputByRequired'), 
      onChange: (v: string) => { setForm(f => ({ ...f, inputBy: v })); if (errors.inputBy) setErrors(e => ({ ...e, inputBy: false })); }, type: "text", required: true },
    { label: t('productionOrderLabel'), value: form.productionOrder, placeholder: t('productionOrderPlaceholder'), error: errors.productionOrder, errorText: t('productionOrderRequired'),
      onChange: (v: string) => { setForm(f => ({ ...f, productionOrder: v })); if (errors.productionOrder) setErrors(e => ({ ...e, productionOrder: false })); }, type: "text", required: true },
    { label: t('factoryStyleLabel'), value: form.factoryStyle, placeholder: t('factoryStylePlaceholder'), error: errors.factoryStyle, errorText: t('factoryStyleRequired'),
      onChange: (v: string) => { setForm(f => ({ ...f, factoryStyle: v })); if (errors.factoryStyle) setErrors(e => ({ ...e, factoryStyle: false })); }, type: "text", required: true },
    { label: t('estimatedTimeLabel'), value: form.estimatedTime, placeholder: t('estimatedTimePlaceholder'), error: errors.estimatedTime, errorText: form.estimatedTime.trim() ? t('estimatedTimeInvalid') : t('estimatedTimeRequired'),
      onChange: (v: string) => { setForm(f => ({ ...f, estimatedTime: v })); if (errors.estimatedTime) setErrors(e => ({ ...e, estimatedTime: false })); }, type: "number", required: true, step: "0.5" },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Excel导入区域 */}
        {state.showImportSection && (
          <div className="mb-6 bg-white rounded-xl shadow p-6">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-2xl font-bold text-gray-800">📥 {t('importExcel')}</h2>
                <p className="text-gray-600 mt-1">{t('importInstructions')}</p>
              </div>
              <button 
                onClick={() => setState(s => ({ ...s, showImportSection: false }))}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium"
              >
                关闭导入
              </button>
            </div>
            
            <div className="mb-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
              <p className="text-sm text-blue-700 mb-3">
                <span className="font-semibold">📋 格式说明:</span> {t('importFormatHelp')}
              </p>
              <div className="text-xs text-blue-600">
                <p>建议格式：Excel文件的列标题应包含以下至少一个名称：</p>
                <ul className="list-disc pl-5 mt-1 space-y-1">
                  <li>工作内容@数量 (或: 工作内容, 工作, 内容)</li>
                  <li>输入者 (或: 输入人, 操作员)</li>
                  <li>生产单号 (或: 单号, 订单号)</li>
                  <li>款号 (或: 款式, 型号)</li>
                  <li>预计用时 (或: 预计时间, 时间)</li>
                  <li>备注 (可选)</li>
                </ul>
              </div>
            </div>
            
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              {/* 左侧：文件上传 */}
              <div className="space-y-4">
                <div className="bg-white rounded p-4 border">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    选择Excel文件
                  </label>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileUpload}
                    ref={fileInputRef}
                    className="w-full p-2 border border-gray-300 rounded"
                  />
                  <p className="text-xs text-gray-500 mt-2">
                    支持 .xlsx, .xls, .csv 格式
                  </p>
                </div>
                
                {state.isImporting && (
                  <div className="bg-yellow-50 rounded p-4 border border-yellow-200">
                    <div className="flex items-center">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-yellow-600 mr-3"></div>
                      <span className="text-yellow-700 font-medium">{t('processingExcel')}</span>
                    </div>
                  </div>
                )}
                
                {importedFile && !state.isImporting && (
                  <div className="bg-green-50 rounded p-4 border border-green-200">
                    <p className="text-green-700 font-medium">
                      ✅ {t('fileUploaded', { name: importedFile.name })}
                    </p>
                    <p className="text-sm text-green-600 mt-1">
                      已成功解析 {importedRecords.length} 条记录
                    </p>
                  </div>
                )}
                
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={generateQRCodesForImported}
                    disabled={importedRecords.length === 0 || isGeneratingBatch}
                    className={`px-4 py-3 rounded-lg font-medium ${
                      importedRecords.length === 0 || isGeneratingBatch
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    {isGeneratingBatch ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white mr-2 inline-block"></div>
                        {t('generatingQRCodes')} ({state.importProgress}%)
                      </>
                    ) : (
                      '🔳 ' + t('importQRCodes')
                    )}
                  </button>
                  
                  <button
                    onClick={clearImportedRecords}
                    disabled={importedRecords.length === 0}
                    className="px-4 py-3 rounded-lg font-medium bg-red-100 hover:bg-red-200 text-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    🗑️ {t('clearImported')}
                  </button>
                </div>
              </div>
              
              {/* 右侧：批量操作 */}
              <div className="space-y-4">
                {isGeneratingBatch && (
                  <div className="mb-4">
                    <div className="flex justify-between mb-1">
                      <span className="text-sm font-medium text-blue-700">生成进度</span>
                      <span className="text-sm font-medium text-blue-700">{state.importProgress}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2.5">
                      <div 
                        className="bg-blue-600 h-2.5 rounded-full transition-all duration-300" 
                        style={{ width: `${state.importProgress}%` }}
                      ></div>
                    </div>
                  </div>
                )}
                
                <div className="bg-white rounded p-4 border">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold text-gray-800">📋 {t('importRecords')}</h3>
                    <div className="flex items-center space-x-4">
                      <span className="text-sm text-gray-600">
                        {t('selectedCount', { count: selectedImportIds.size })} / {importedRecords.length}
                      </span>
                      <button
                        onClick={toggleSelectAll}
                        className="px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded text-sm"
                      >
                        {selectedImportIds.size === importedRecords.length && importedRecords.length > 0
                          ? t('deselectAll')
                          : t('selectAll')}
                      </button>
                    </div>
                  </div>
                  
                  {importedRecords.length > 0 && (
                    <div className="mb-4">
                      <button
                        onClick={downloadQRCodesAsZip}
                        disabled={isGeneratingBatch || !importedRecords.some(r => selectedImportIds.has(r.id) && r.qrCodeDataUrl)}
                        className={`px-4 py-2 rounded-lg font-medium ${
                          !importedRecords.some(r => selectedImportIds.has(r.id) && r.qrCodeDataUrl)
                            ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                            : 'bg-green-600 hover:bg-green-700 text-white'
                        }`}
                      >
                        📥 {t('downloadQRCodes')} ({importedRecords.filter(r => selectedImportIds.has(r.id) && r.qrCodeDataUrl).length})
                      </button>
                    </div>
                  )}
                  
                  <div className="overflow-x-auto rounded-lg border border-gray-200">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <input
                              type="checkbox"
                              checked={selectedImportIds.size === importedRecords.length && importedRecords.length > 0}
                              onChange={toggleSelectAll}
                              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            工作内容
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            输入者
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            生产单号
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            款号
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            预计用时
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            二维码
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {importedRecords.map((record) => (
                          <tr key={record.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <input
                                type="checkbox"
                                checked={selectedImportIds.has(record.id)}
                                onChange={() => toggleSelectRecord(record.id)}
                                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                              />
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              <div className="max-w-xs truncate" title={record.qrData}>
                                {record.qrData}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-700">{record.inputBy}</td>
                            <td className="px-4 py-3 text-sm text-gray-700">{record.productionOrder}</td>
                            <td className="px-4 py-3 text-sm text-gray-700">{record.factoryStyle}</td>
                            <td className="px-4 py-3 text-sm text-gray-700">{record.estimatedTime}小时</td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                              {record.qrCodeDataUrl ? (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                  已生成
                                </span>
                              ) : record.error ? (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                  错误
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                                  未生成
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  
                  {importedRecords.filter(r => r.qrCodeDataUrl).length > 0 && (
                    <div className="mt-4 p-4 bg-green-50 rounded-lg border border-green-200">
                      <p className="text-green-700 font-medium">
                        ✅ 已成功生成 {importedRecords.filter(r => r.qrCodeDataUrl).length}/{importedRecords.length} 个二维码
                      </p>
                      <p className="text-sm text-green-600 mt-1">
                        已生成二维码的记录可以下载为ZIP文件
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 主内容区域 */}
        <div className="bg-white rounded-xl shadow p-6 mb-6">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h1 className="text-3xl font-bold text-gray-800">{t('title')}</h1>
              <p className="text-gray-600 mt-2">{t('subtitle')}</p>
            </div>
            <div className="flex space-x-2">
              <button 
                onClick={() => setState(s => ({ ...s, showHistory: !s.showHistory }))} 
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium"
              >
                {state.showHistory ? t('hideHistory') : t('viewHistory')}
              </button>
              <button 
                onClick={() => setState(s => ({ ...s, showImportSection: !s.showImportSection }))} 
                className="px-4 py-2 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg text-sm font-medium"
              >
                {t('importExcel')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QrGeneratorWithSpeech;