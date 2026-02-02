import { useState, useRef } from "react";
import * as XLSX from "xlsx";
import JSZip from "jszip";
import { saveAs } from "file-saver";

interface ImportedRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  qrCodeDataUrl: string | null;
  error?: string;
}

const translations = {
  title: "二维码生成器",
  subtitle: "快速生成包含员工信息的二维码",
  importExcel: "导入员工Excel文件生成二维码",
  importQRCodes: "批量生成二维码",
  downloadQRCodes: "下载二维码(ZIP)",
  importInstructions: "上传Excel文件 (支持.xlsx, .xls, .csv)",
  importFormatHelp: "Excel格式: 必须包含以下列: 工号(必填), 姓名(必填), 部门(必填)",
  noFileSelected: "未选择文件",
  selectFile: "选择文件",
  uploadAndParse: "上传并解析",
  importRecords: "导入的员工记录",
  clearImported: "清除已导入",
  generatingQRCodes: "生成二维码中...",
  qrCodesGenerated: "二维码已生成",
  downloadAllQRCodes: "批量下载二维码(ZIP)",
  importSuccess: "成功导入{count}条记录",
  importError: "导入错误: {error}",
  noQRData: "无二维码数据",
  zipFileName: "employee_qrcodes_",
  processingExcel: "处理Excel文件中...",
  fileUploaded: "文件已上传: {name}",
  parsingData: "解析数据中...",
  dataParsed: "已解析{count}条记录",
  generatingAllQRCodes: "正在生成所有二维码...",
  allQRCodesGenerated: "所有二维码已生成完毕",
  selectAll: "全选",
  deselectAll: "取消全选",
  selectedCount: "已选择{count}条",
  downloadSelected: "下载选中的二维码"
};

const EmployeeQrGenerator: React.FC = () => {
  const [state, setState] = useState({
    showImportSection: false,
    isImporting: false,
    importProgress: 0,
  });
  const [importedRecords, setImportedRecords] = useState<ImportedRecord[]>([]);
  const [importedFile, setImportedFile] = useState<File | null>(null);
  const [selectedImportIds, setSelectedImportIds] = useState<Set<string>>(new Set());
  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const t = (key: keyof typeof translations, params?: Record<string, string | number>) => {
    let text = translations[key];
    if (params) Object.entries(params).forEach(([param, value]) => {
      text = text.replace(`{${param}}`, String(value));
    });
    return text;
  };

  const generateEmployeeQR = async (
  employeeId: string,
  employeeName: string,
  department: string
): Promise<string> => {
  if (!employeeId.trim()) return "";
  
  return new Promise<string>((resolve, reject) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) { reject(new Error("Canvas context not available")); return; }
    
    const qrSize = 400;
    const padding = 20;
    const qrImage = new Image();
    qrImage.crossOrigin = "anonymous";
    
    // 修改：二维码内容为工号
    const qrContent = employeeId;
    qrImage.src = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(qrContent)}&format=png&bgcolor=ffffff&color=000000`;
    
    qrImage.onload = () => {
      try {
        // 修改：只显示员工信息，不显示"二维码内容"
        const lines: string[] = [
          `工号：${employeeId}`,
          `姓名：${employeeName}`,
          `部门：${department}`
        ];
        
        // 计算文本区域高度（占空白空间的80%）
        const textAreaHeight = qrSize * 0.8; // 使用二维码区域的80%作为文本区域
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
        
        // 计算文字位置，使其在文本区域中垂直居中
        const totalTextHeight = lines.length * 56; // 每行28px
        const startY = qrSize + (textAreaHeight - totalTextHeight) / 2;
        
        // 绘制文本
        ctx.fillStyle = "#1e293b";
        ctx.textAlign = "center";
        let y = startY;
        
        lines.forEach((line) => {
          // 使用更大的字体
          ctx.font = "bold 48px Arial, sans-serif";
          ctx.fillStyle = "#0f172a";
          ctx.fillText(line, qrSize / 2, y);
          y += 60; // 行高
        });
        
        // 绘制时间戳
        ctx.font = "11px Arial, sans-serif";
        ctx.fillStyle = "#94a3b8";
        ctx.textAlign = "right";
        ctx.fillText(new Date().toLocaleDateString('zh-CN'), qrSize - padding, canvasHeight - 10);
        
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
        
        // 查找必要的列 - 修改为员工信息
        const employeeIdIndex = findColumnIndex(headerMap, ['工号', '员工工号', '员工编号', 'employeeid', 'id']);
        const employeeNameIndex = findColumnIndex(headerMap, ['姓名', '名字', '姓名', 'name']);
        const departmentIndex = findColumnIndex(headerMap, ['部门', '所属部门', 'department']);
        
        if (employeeIdIndex === -1 || employeeNameIndex === -1 || departmentIndex === -1) {
          alert("Excel文件必须包含以下列：工号、姓名、部门");
          setState(s => ({ ...s, isImporting: false }));
          return;
        }
        
        const importedRecords: ImportedRecord[] = [];
        
        // 从第二行开始解析数据
        for (let i = 1; i < jsonData.length; i++) {
          const row = jsonData[i];
          if (!row || row.length === 0) continue;
          
          const employeeId = String(row[employeeIdIndex] || "").trim();
          const employeeName = String(row[employeeNameIndex] || "").trim();
          const department = String(row[departmentIndex] || "").trim();
          
          if (employeeId && employeeName && department) {
            importedRecords.push({
              id: `emp_${Date.now()}_${i}`,
              employeeId,
              employeeName,
              department,
              qrCodeDataUrl: null
            });
          }
        }
        
        setImportedRecords(importedRecords);
        setSelectedImportIds(new Set(importedRecords.map(r => r.id)));
        alert(`成功导入 ${importedRecords.length} 条员工记录`);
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
    
    reader.readAsArrayBuffer(file);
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
        const qrCodeUrl = await generateEmployeeQR(
          record.employeeId,
          record.employeeName,
          record.department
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
    
    alert(`已成功生成 ${successCount}/${updatedRecords.length} 个员工二维码`);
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
        
        // 修改文件名格式
        const fileName = `工号_${record.employeeId}_${record.employeeName}_${record.department}.png`;
        
        zip.file(fileName, blob);
        
        // 更新进度
        setState(s => ({ 
          ...s, 
          importProgress: Math.round(((i + 1) / selectedRecords.length) * 100) 
        }));
      }
      
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const dateStr = new Date().toISOString().slice(0, 10);
      saveAs(zipBlob, `员工二维码_${dateStr}.zip`);
      
      alert(`已成功下载 ${selectedRecords.length} 个员工二维码文件`);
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
    if (importedRecords.length > 0 && window.confirm("确定要清除所有导入的员工记录吗？")) {
      setImportedRecords([]);
      setSelectedImportIds(new Set());
      setImportedFile(null);
    }
  };

  // 主内容区域渲染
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
                <p>Excel文件必须包含以下列：</p>
                <ul className="list-disc pl-5 mt-1 space-y-1">
                  <li><span className="font-semibold">工号</span> (必须)</li>
                  <li><span className="font-semibold">姓名</span> (必须)</li>
                  <li><span className="font-semibold">部门</span> (必须)</li>
                </ul>
                <p className="mt-2">生成的二维码内容为工号，二维码下方显示员工信息。</p>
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
                      已成功解析 {importedRecords.length} 条员工记录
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
                            工号
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            姓名
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            部门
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
                            <td className="px-4 py-3 text-sm font-medium text-gray-900">
                              {record.employeeId}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-700">{record.employeeName}</td>
                            <td className="px-4 py-3 text-sm text-gray-700">{record.department}</td>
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
                onClick={() => setState(s => ({ ...s, showImportSection: !s.showImportSection }))} 
                className="px-4 py-2 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg text-sm font-medium"
              >
                {t('importExcel')}
              </button>
            </div>
          </div>
          
          {/* 这里是导入Excel区域的说明 */}
          <div className="mt-8 p-4 bg-blue-50 rounded-lg border border-blue-200">
            <h3 className="text-lg font-semibold text-blue-800 mb-2">使用说明</h3>
            <p className="text-blue-700 mb-2">点击上方"导入员工Excel文件生成二维码"按钮，可以批量导入Excel文件生成员工二维码。</p>
            <p className="text-blue-700">Excel文件需要包含以下列：<strong>工号、姓名、部门</strong>。生成的二维码内容为工号，二维码下方显示完整的员工信息。</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmployeeQrGenerator;