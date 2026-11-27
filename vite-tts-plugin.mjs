import { spawn } from 'node:child_process';

const TTS_SCRIPT = '/Users/shu/.gemini/antigravity/brain/9e7e844c-8dde-4711-b433-091f59716c06/scratch/tts_single.py';
const TTS_PYDEPS = '/Users/shu/.gemini/antigravity/brain/9e7e844c-8dde-4711-b433-091f59716c06/scratch/pydeps';

/**
 * 本地开发期实时神经语音中间件（/api/tts）：
 * 让大模型实时生成的每一句动态回复都用与开场完全一致的神经网络声线合成，彻底杜绝前后变声。
 */
export function localNeuralTtsPlugin() {
  return {
    name: 'wakebell-local-neural-tts',
    configureServer(server) {
      server.middlewares.use('/api/tts', (req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const role = url.searchParams.get('role') || 'grandson';
        const text = (url.searchParams.get('text') || '').trim().slice(0, 260);
        if (!text) {
          res.statusCode = 400;
          res.end('missing text');
          return;
        }

        const child = spawn('python3', [TTS_SCRIPT, role, text], {
          env: {
            ...process.env,
            PYTHONPATH: TTS_PYDEPS,
          },
        });

        const chunks = [];
        child.stdout.on('data', (chunk) => chunks.push(chunk));
        child.on('error', () => {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.end('tts spawn error');
          }
        });
        child.on('close', (code) => {
          if (code === 0 && chunks.length > 0) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'audio/mpeg');
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.end(Buffer.concat(chunks));
          } else {
            res.statusCode = 502;
            res.end('tts failed');
          }
        });
      });
    },
  };
}
