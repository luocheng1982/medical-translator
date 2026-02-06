'use client';
import { useState, useRef } from 'react';
import PdfUploader from './components/PdfUploader';

export default function Home() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [preview, setPreview] = useState('');
  const [uploadMode, setUploadMode] = useState('image'); // 'image' | 'pdf'
  const fileInputRef = useRef(null);

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
      setPreview(e.target.result);
      processImage(e.target.result); // 自动开始处理
    };
    reader.readAsDataURL(file);
  };

  const processImage = async (base64) => {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64 })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setResult(data);
    } catch (err) {
      alert('出错了: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePdfAnalysisComplete = (data, imagePreview) => {
    setResult(data);
    setPreview(imagePreview);
  };

  return (
    <div className="min-h-screen bg-orange-50 font-sans text-gray-900 p-4">
      <div className="max-w-xl mx-auto">
        <h1 className="text-4xl font-bold text-center text-orange-800 mb-6 py-4">
          🩺 报告翻译官
        </h1>

        {/* 模式切换 */}
        {!preview && (
          <div className="flex justify-center mb-6 space-x-4">
            <button
              onClick={() => setUploadMode('image')}
              className={`px-6 py-2 rounded-full font-bold text-lg transition-all ${
                uploadMode === 'image' 
                  ? 'bg-orange-500 text-white shadow-lg' 
                  : 'bg-white text-gray-500 hover:bg-gray-100'
              }`}
            >
              📸 拍照片
            </button>
            <button
              onClick={() => setUploadMode('pdf')}
              className={`px-6 py-2 rounded-full font-bold text-lg transition-all ${
                uploadMode === 'pdf' 
                  ? 'bg-blue-500 text-white shadow-lg' 
                  : 'bg-white text-gray-500 hover:bg-gray-100'
              }`}
            >
              📄 传 PDF
            </button>
          </div>
        )}

        {/* 上传区 - 拍照模式 */}
        {uploadMode === 'image' && !preview && (
          <div 
            onClick={() => fileInputRef.current.click()}
            className="bg-white border-4 border-dashed border-orange-300 rounded-3xl p-10 text-center shadow-lg active:scale-95 transition-transform cursor-pointer hover:bg-orange-50"
          >
            <div className="text-7xl mb-4">📸</div>
            <div className="text-3xl font-bold text-orange-600">拍报告单</div>
            <p className="text-xl text-gray-500 mt-2">点击这里拍照或上传图片</p>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
          </div>
        )}

        {/* 上传区 - PDF模式 */}
        {uploadMode === 'pdf' && !preview && (
          <PdfUploader onAnalysisComplete={handlePdfAnalysisComplete} />
        )}

        {/* 预览区 */}
        {preview && (
            <div className="bg-white rounded-3xl p-4 shadow-md mb-6 relative">
            <img src={preview} alt="报告预览" className="w-full rounded-xl" />
            {!loading && !result && (
               // 只有在非加载且非结果状态下才显示重拍（避免 PDF 分析完后被误关）
               // 实际上 PDF 组件内部处理了 loading，这里主要针对图片模式
               // 为了统一，我们允许用户在任何时候重置
                <button 
                onClick={() => {setPreview(''); setResult(null);}}
                className="absolute top-2 right-2 bg-red-500 text-white p-2 rounded-full text-lg font-bold shadow-lg"
                >
                ❌ 重拍/重传
                </button>
            )}
             {/* 结果页面的重置按钮 */}
             {result && (
                <button 
                onClick={() => {setPreview(''); setResult(null);}}
                className="absolute top-2 right-2 bg-red-500 text-white p-2 rounded-full text-lg font-bold shadow-lg"
                >
                ❌ 关闭预览
                </button>
            )}
            </div>
        )}

        {/* 加载动画 (仅图片模式需要在这里显示，PDF模式在组件内部显示) */}
        {loading && uploadMode === 'image' && (
          <div className="text-center py-12">
            <div className="text-6xl animate-bounce mb-4">🤖</div>
            <p className="text-2xl font-bold text-orange-700">正在努力看懂报告...</p>
            <p className="text-lg text-gray-500">可能需要十几秒钟</p>
          </div>
        )}

        {/* 结果展示 */}
        {result && (
          <div className="space-y-6 pb-20">
            {/* 总结 */}
            <div className="bg-gradient-to-r from-orange-100 to-amber-100 p-6 rounded-3xl border border-orange-200 shadow-sm">
              <h2 className="text-2xl font-bold text-orange-900 mb-2">👨‍⚕️ 医生说：</h2>
              <p className="text-3xl leading-snug font-medium text-orange-950">{result.summary}</p>
            </div>

            {/* 详细列表 */}
            {result.results && result.results.map((item, idx) => (
              <div key={idx} className="bg-white p-6 rounded-3xl shadow-md border-l-8 border-orange-400">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-3xl font-bold">{item.name}</span>
                  <span className={`px-3 py-1 rounded-lg text-xl font-bold ${item.isAbnormal ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                    {item.status}
                  </span>
                </div>
                <div className="mb-4">
                  <p className="text-lg text-gray-500">意思是：</p>
                  <p className="text-2xl font-medium text-blue-900">{item.explanation}</p>
                </div>
                <div className="bg-gray-50 p-4 rounded-xl">
                  <p className="text-lg text-orange-600 font-bold">💡 建议：</p>
                  <p className="text-2xl text-gray-800">{item.advice}</p>
                </div>
              </div>
            ))}
            
            <button 
              onClick={() => {setPreview(''); setResult(null);}}
              className="w-full py-6 bg-orange-500 text-white text-3xl font-bold rounded-full shadow-lg hover:bg-orange-600"
            >
              再测一张
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
