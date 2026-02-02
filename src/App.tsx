import { useState } from 'react'
import DispatchQRGenerator from './components/DispatchQRGenerator'
import EmployeeQRGenerator from './components/EmployeeQRGenerator'
import BatchQRGenerator from './components/BatchQRGenerator'
import WorkTimeCalculator from './components/WorkTimeCalculator'

type AppMode = 'dispatch' | 'employee' | 'batch' | 'worktime'

function App() {
  const [mode, setMode] = useState<AppMode>('dispatch')

  return (
    <div className="min-h-screen bg-gray-100">
      <nav className="bg-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <h1 className="text-2xl font-bold text-gray-800 text-center">二维码生成器工具集</h1>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            <button
              onClick={() => setMode('dispatch')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                mode === 'dispatch'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              派工二维码生成器
            </button>
            <button
              onClick={() => setMode('employee')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                mode === 'employee'
                  ? 'bg-green-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              员工二维码生成器
            </button>
            <button
              onClick={() => setMode('batch')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                mode === 'batch'
                  ? 'bg-purple-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              批量导入生成器
            </button>
            <button
              onClick={() => setMode('worktime')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                mode === 'worktime'
                  ? 'bg-orange-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              实际任务工时计算器
            </button>
          </div>
        </div>
      </nav>

      <main className="py-6">
        {mode === 'dispatch' && <DispatchQRGenerator />}
        {mode === 'employee' && <EmployeeQRGenerator />}
        {mode === 'batch' && <BatchQRGenerator />}
        {mode === 'worktime' && <WorkTimeCalculator />}
      </main>
    </div>
  )
}

export default App
