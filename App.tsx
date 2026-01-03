
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { Video } from '@google/genai';
import React, { useCallback, useEffect, useState } from 'react';
import ApiKeyDialog from './components/ApiKeyDialog';
import { CurvedArrowDownIcon } from './components/icons';
import LoadingIndicator from './components/LoadingIndicator';
import PromptForm from './components/PromptForm';
import VideoResult from './components/VideoResult';
import { generateVideo } from './services/geminiService';
import {
  AppState,
  GenerateVideoParams,
  GenerationMode,
  GenerationResult,
  Resolution,
} from './types';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [loadingStage, setLoadingStage] = useState<string>("");
  const [results, setResults] = useState<GenerationResult[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastConfig, setLastConfig] = useState<GenerateVideoParams | null>(null);
  const [showApiKeyDialog, setShowApiKeyDialog] = useState(false);

  useEffect(() => {
    // 在生产环境下（Prod mode），强制隐藏 API Key 对话框，由后端代理自动处理
    if (import.meta.env.PROD) {
      setShowApiKeyDialog(false);
      return;
    }

    // 开发环境下（Dev mode），检查本地 .env 是否有 Key
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (apiKey) {
      setShowApiKeyDialog(false);
      return;
    }

    // 只有在开发环境且没有本地 Key 时，才回退到 AI Studio 检查或显示对话框
    const checkAiStudioKey = async () => {
      if (window.aistudio) {
        try {
          if (!(await window.aistudio.hasSelectedApiKey())) {
            setShowApiKeyDialog(true);
          }
        } catch (error) {
          setShowApiKeyDialog(true);
        }
      } else {
        setShowApiKeyDialog(true);
      }
    };
    checkAiStudioKey();
  }, []);

  const handleGenerate = useCallback(async (params: GenerateVideoParams) => {
    setAppState(AppState.LOADING);
    setErrorMessage(null);
    setResults([]);
    setLastConfig(params);

    try {
      const finishedResults: GenerationResult[] = [];
      const batchCount = params.batchCount || 1;

      for (let i = 0; i < batchCount; i++) {
        setLoadingStage(`正在生成第 ${i + 1}/${batchCount} 个视频序列...`);

        // 1. 生成基础视频
        let currentResult = await generateVideo(params, (stage) =>
          setLoadingStage(`[序列 ${i + 1}] ${stage}`)
        );

        // 2. 自动延伸逻辑
        let currentDuration = 7;
        const targetDuration = params.duration || 5;

        while (currentDuration < targetDuration) {
          setLoadingStage(`[序列 ${i + 1}] 正在延伸时长 (${currentDuration}s / ${targetDuration}s)...`);
          const extensionParams: GenerateVideoParams = {
            ...params,
            mode: GenerationMode.EXTEND_VIDEO,
            inputVideoObject: currentResult.video,
            resolution: Resolution.P720,
          };
          currentResult = await generateVideo(extensionParams);
          currentDuration += 7;
        }
        finishedResults.push(currentResult);
      }

      setResults(finishedResults);
      setAppState(AppState.SUCCESS);
    } catch (error: any) {
      console.error('App Error:', error);
      let msg = error.message || String(error);

      // Reset key selection state and prompt user again if key is invalid/not found
      if (msg.includes('Requested entity was not found.')) {
        setShowApiKeyDialog(true);
        setAppState(AppState.IDLE);
        return;
      }

      if (msg.includes('敏感题材') || msg.includes('SAFETY')) {
        msg = "内容触发安全限制：您的提示词或播报内容包含敏感词（如博彩、诱导性金融或违规词汇）。请修改为更健康、中性的内容后重试。";
      } else if (msg.includes('400')) {
        msg = "参数请求错误：请检查分辨率是否为 720p/1080p。如果生成长视频失败，请尝试先从 5s 开始调试。";
      } else if (msg.includes('429') || msg.includes('quota')) {
        msg = "配额用尽：您的付费项目余额不足或触发了频率限制。请检查 Google Cloud 结算中心。";
      } else if (msg.includes('403') || msg.includes('404')) {
        msg = "权限不足：请确保 API 密钥属于一个已启用结算功能的付费项目，且已开通 Veo 权限。";
      }

      setErrorMessage(msg);
      setAppState(AppState.ERROR);
    }
  }, []);

  const handleNewVideo = useCallback(() => {
    setAppState(AppState.IDLE);
    setErrorMessage(null);
  }, []);

  return (
    <div className="h-screen bg-black text-gray-200 flex flex-col font-sans overflow-hidden">
      {showApiKeyDialog && <ApiKeyDialog onContinue={() => setShowApiKeyDialog(false)} />}
      <header className="py-6 flex justify-center items-center px-8 relative z-10">
        <h1 className="text-5xl font-semibold tracking-wide text-center bg-gradient-to-r from-indigo-400 via-purple-500 to-pink-500 bg-clip-text text-transparent">
          Veo Studio Pro
        </h1>
      </header>
      <main className="w-full max-w-5xl mx-auto flex-grow flex flex-col p-4 overflow-y-auto custom-scrollbar">
        {appState === AppState.IDLE ? (
          <div className="flex-grow flex flex-col">
            <div className="flex-grow flex items-center justify-center">
              <div className="relative text-center">
                <h2 className="text-3xl font-light text-gray-500">调整参数，开启您的视觉创作</h2>
                <CurvedArrowDownIcon className="absolute top-full left-1/2 -translate-x-1/2 mt-4 w-16 h-16 text-gray-800 opacity-40" />
              </div>
            </div>
            <div className="pb-8">
              <PromptForm onGenerate={handleGenerate} initialValues={lastConfig} />
            </div>
          </div>
        ) : (
          <div className="flex-grow py-8">
            {appState === AppState.LOADING && (
              <div className="flex flex-col items-center">
                <LoadingIndicator />
                <p className="mt-4 text-indigo-400 font-medium animate-pulse">{loadingStage}</p>
              </div>
            )}
            {appState === AppState.SUCCESS && (
              <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {results.map((res, idx) => (
                    <VideoResult
                      key={idx}
                      videoUrl={res.objectUrl}
                      onRetry={() => handleGenerate(lastConfig!)}
                      onNewVideo={handleNewVideo}
                      onExtend={() => { }}
                      canExtend={false}
                      title={`生成作品 ${idx + 1}`}
                    />
                  ))}
                </div>
                <div className="flex justify-center mt-4">
                  <button
                    onClick={handleNewVideo}
                    className="px-10 py-4 bg-gray-800 hover:bg-gray-700 rounded-2xl border border-gray-700 text-gray-300 font-bold transition-all flex items-center gap-2">
                    修改参数重新创作
                  </button>
                </div>
              </div>
            )}
            {appState === AppState.ERROR && (
              <div className="text-center bg-[#1a1111] border border-red-900/50 p-10 rounded-2xl max-w-2xl mx-auto shadow-2xl">
                <h2 className="text-2xl font-bold text-red-500 mb-4">生成失败</h2>
                <div className="bg-black/50 p-6 rounded-xl mb-8 text-left border border-red-950">
                  <p className="text-red-200/90 leading-relaxed font-medium text-sm mb-4">{errorMessage}</p>
                  <div className="text-[11px] text-gray-500 space-y-1">
                    <p>调试建议：</p>
                    <ul className="list-disc ml-4 space-y-1">
                      <li>移除涉及博彩、推广注册、收益诱导的词汇</li>
                      <li>避免使用明显的故意错别字或谐音词</li>
                      <li>如果是在延伸视频时出错，可能是内容前后不一致触发了审核</li>
                    </ul>
                  </div>
                </div>
                <button onClick={() => setAppState(AppState.IDLE)} className="px-8 py-3 bg-red-950 text-red-200 rounded-xl hover:bg-red-900 transition-all font-bold border border-red-800">
                  返回修改配置
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
