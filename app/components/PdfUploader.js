'use client';
import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf';

// Polyfill for Promise.withResolvers (required by pdfjs-dist v4+)
if (typeof Promise.withResolvers === 'undefined') {
  if (typeof window !== 'undefined') {
    window.Promise.withResolvers = function () {
      let resolve, reject;
      const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };
  }
}

// 设置 PDF.js worker (使用本地文件，避免 CDN 跨域和版本问题)
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

export default function PdfUploader({ onAnalysisComplete }) {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const onDrop = useCallback(async (acceptedFiles) => {
    setError('');
    // 1. 验证文件
    const validFiles = acceptedFiles.filter(file => {
      if (file.type !== 'application/pdf') {
        setError('仅支持 PDF 文件');
        return false;
      }
      if (file.size > 50 * 1024 * 1024) { // 50MB
        setError('文件大小不能超过 50MB');
        return false;
      }
      return true;
    });

    if (validFiles.length === 0) return;

    setFiles(validFiles);
    
    // 自动开始处理
    handleUpload(validFiles[0]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    multiple: false // MVP 版本先支持单文件，降低复杂度
  });

  const handleUpload = async (file) => {
    setUploading(true);
    setProgress(10);

    try {
      // 2. 将 PDF 转换为图片 (处理所有页面)
      // 这是一个纯前端操作，不消耗服务器资源
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
      const numPages = pdf.numPages;
      const images = [];

      // 限制最大页数，防止请求包过大
      // 用户要求支持最多 30 页体检报告
      const maxPages = 30;
      const pagesToProcess = Math.min(numPages, maxPages);
      
      // 动态调整压缩参数以适应 Vercel 4.5MB 限制
      let scale = 2.0;
      let quality = 0.8;
      
      if (numPages > 2) {
        scale = 1.5;
        quality = 0.8;
      }
      if (numPages > 10) {
        scale = 1.2;
        quality = 0.7;
      }
      if (numPages > 20) {
        scale = 1.0;
        quality = 0.6;
      }

      let totalSize = 0;
      const MAX_PAYLOAD_SIZE = 4 * 1024 * 1024; // 留 0.5MB 给其他数据

      for (let i = 1; i <= pagesToProcess; i++) {
        // 更新进度条
        setProgress(10 + Math.floor((i / pagesToProcess) * 50));

        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale }); 
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({ canvasContext: context, viewport: viewport }).promise;
        
        const imgData = canvas.toDataURL('image/jpeg', quality);
        
        // 检查累积大小
        if (totalSize + imgData.length > MAX_PAYLOAD_SIZE) {
            console.warn(`Payload size limit reached at page ${i}. Stopping.`);
            setError(`报告页数较多，为保证速度，仅分析前 ${i-1} 页`);
            break;
        }
        
        totalSize += imgData.length;
        images.push(imgData);
      }

      if (numPages > maxPages) {
        console.warn(`PDF页数(${numPages})超过限制，仅处理前${maxPages}页`);
      } else if (images.length < pagesToProcess) {
          // 已经通过 setError 提示了
      }
      
      setProgress(60);
      
      setProgress(60);
      
      // 取第一张图作为预览图 (如果没有，则为空)
      const previewImage = images.length > 0 ? images[0] : null;

      // 3. 上传并分析
      // 为了满足用户“存储文件”的需求，我们也可以把原始 PDF 发给后端（如果需要）
      // 这里我们复用现有的图片分析接口，因为它已经很完美了
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          images, // 发送图片数组
          filename: file.name // 传递文件名用于日志记录
        })
      });

      setProgress(80);
      const data = await res.json();
      
      if (data.error) throw new Error(data.error);
      
      setProgress(100);
      onAnalysisComplete(data, previewImage); // 回调结果，使用第一张图作为预览

    } catch (err) {
      setError(err.message || '处理 PDF 时出错');
      setProgress(0);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto mb-8">
      <div 
        {...getRootProps()} 
        className={`border-4 border-dashed rounded-3xl p-8 text-center transition-all cursor-pointer
          ${isDragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-white hover:bg-gray-50'}`}
      >
        <input {...getInputProps()} />
        <div className="text-5xl mb-4">📄</div>
        {uploading ? (
          <div>
            <p className="text-xl font-bold text-blue-600 mb-2">正在分析 PDF...</p>
            <div className="w-full bg-gray-200 rounded-full h-4">
              <div 
                className="bg-blue-600 h-4 rounded-full transition-all duration-300" 
                style={{ width: `${progress}%` }}
              ></div>
            </div>
            <p className="mt-2 text-gray-500">{progress}%</p>
          </div>
        ) : (
          <div>
            <p className="text-2xl font-bold text-gray-700">点击或拖拽上传 PDF</p>
            <p className="text-gray-500 mt-2">支持 50MB 以内的 PDF 文件</p>
          </div>
        )}
      </div>
      
      {error && (
        <div className="mt-4 p-4 bg-red-100 text-red-700 rounded-xl border border-red-200">
          ⚠️ {error}
        </div>
      )}

      {files.length > 0 && !uploading && !error && (
        <div className="mt-4 p-4 bg-green-50 text-green-700 rounded-xl border border-green-200 flex items-center">
          <span className="text-2xl mr-2">✅</span>
          <div>
            <p className="font-bold">已选择文件：</p>
            <p className="text-sm">{files[0].name} ({(files[0].size / 1024 / 1024).toFixed(2)} MB)</p>
          </div>
        </div>
      )}
    </div>
  );
}
