/**
 * Cloudflare Pages _worker.js (Advanced Mode)
 * 后端代理 Gemini API 以保护 GEMINI_API_KEY 不被前端暴露
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const GEMINI_API_KEY = env.GEMINI_API_KEY;

    // Helper: 统一 CORS 响应头
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
    };

    // 处理 OPTIONS 预检请求
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // [调试接口] 验证 Worker 是否生效
    if (url.pathname === "/api/debug") {
      return new Response(JSON.stringify({
        status: "Worker Active",
        hasKey: !!GEMINI_API_KEY,
        keyType: GEMINI_API_KEY?.startsWith("AIza") ? "Standard Gemini Key" : "Unknown Format",
        keyPrefix: GEMINI_API_KEY ? GEMINI_API_KEY.slice(0, 6) + "****" : "missing",
        region: request.cf?.colo || "unknown",
        country: request.cf?.country || "unknown",
        timestamp: new Date().toISOString()
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // 处理 API 请求
    if (url.pathname.startsWith("/api/")) {
      if (!GEMINI_API_KEY) {
        return new Response(JSON.stringify({
          error: "CRITICAL: GEMINI_API_KEY is missing in Cloudflare Environment Variables."
        }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      try {
        // 1. 发起视频生成任务 (/api/generate)
        if (url.pathname === "/api/generate" && request.method === "POST") {
          let body;
          try {
            body = await request.json();
          } catch (e) {
            return new Response(JSON.stringify({ error: "Invalid JSON body from client." }), {
              status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          }

          const { model, ...payload } = body;
          const googleUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateVideos?key=${GEMINI_API_KEY}`;

          if (payload.config && !payload.videoConfig) {
            payload.videoConfig = payload.config;
            delete payload.config;
          }

          const response = await fetch(googleUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });

          const responseText = await response.text();
          try {
            const data = JSON.parse(responseText);
            return new Response(JSON.stringify(data), {
              status: response.status,
              headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          } catch (e) {
            // 将 Google 的原始报错页内容置于最显眼位置
            return new Response(JSON.stringify({
              error: `GOOGLE_API_ERROR (HTTP ${response.status}): ${responseText.slice(0, 500)}`,
              diagnosis: "If you see HTML above, your API Key or Region is blocked by Google.",
              status: response.status
            }), {
              status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          }
        }

        // 2. 轮询任务进度 (/api/poll)
        if (url.pathname === "/api/poll" && request.method === "GET") {
          const operationName = url.searchParams.get("name");
          if (!operationName) return new Response(JSON.stringify({ error: "Missing 'name' parameter" }), { status: 400, headers: corsHeaders });

          const googleUrl = `https://generativelanguage.googleapis.com/v1beta/${operationName}?key=${GEMINI_API_KEY}`;
          const response = await fetch(googleUrl);
          const responseText = await response.text();

          try {
            const data = JSON.parse(responseText);
            return new Response(JSON.stringify(data), {
              status: response.status,
              headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          } catch (e) {
            return new Response(JSON.stringify({
              error: `轮询解析失败 (HTTP ${response.status})`,
              details: responseText.slice(0, 500)
            }), {
              status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          }
        }

        // 3. 下载并流式传输视频 (/api/download)
        if (url.pathname === "/api/download" && request.method === "GET") {
          const videoUri = url.searchParams.get("uri");
          if (!videoUri) return new Response("Missing 'uri'", { status: 400, headers: corsHeaders });

          const authUrl = `${videoUri}${videoUri.includes('?') ? '&' : '?'}key=${GEMINI_API_KEY}`;
          const response = await fetch(authUrl);

          if (!response.ok) {
            return new Response(`Failed to fetch video: ${response.status}`, { status: response.status, headers: corsHeaders });
          }

          const newHeaders = new Headers(response.headers);
          newHeaders.set("Access-Control-Allow-Origin", "*");
          newHeaders.set("Cache-Control", "public, max-age=3600");

          return new Response(response.body, {
            status: response.status,
            headers: newHeaders
          });
        }

        return new Response(JSON.stringify({ error: "Interface Not Found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" }
        });

      } catch (err) {
        return new Response(JSON.stringify({
          error: `Proxy Internal Error: ${err.message}`,
          stack: err.stack
        }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
    }

    // 静态资源分发
    return env.ASSETS.fetch(request);
  }
};
