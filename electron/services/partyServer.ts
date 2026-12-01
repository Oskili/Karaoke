import express from 'express';
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import QRCode from 'qrcode';
import { WebSocket, WebSocketServer } from 'ws';
import { PartyState, QueueItem, RemoteCommand } from '../../src/types/karaoke';
import { getRemoteHtmlPath, getUserDataDirs } from './paths';
import {
  findCachedAudioPath,
  getCachedStreamUrls,
  resolveStreamUrls,
  searchYouTube,
} from './youtube';

function getBestLanIp(): string {
  const nets = os.networkInterfaces();
  const candidates: Array<{ ip: string; score: number }> = [];

  for (const [name, list] of Object.entries(nets)) {
    if (!list) continue;
    for (const net of list) {
      if (net.family !== 'IPv4' || net.internal) continue;
      let score = 10;
      const lower = name.toLowerCase();
      if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan')) {
        score += 30;
      } else if (lower.includes('ethernet') || lower.includes('eth')) {
        score += 20;
      }
      if (
        lower.includes('vethernet') ||
        lower.includes('virtual') ||
        lower.includes('vmware') ||
        lower.includes('vbox') ||
        lower.includes('wsl') ||
        lower.includes('hyper-v') ||
        lower.includes('tailscale')
      ) {
        score -= 40;
      }
      if (net.address.startsWith('192.168.')) score += 15;
      else if (net.address.startsWith('10.')) score += 10;
      candidates.push({ ip: net.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.ip || '127.0.0.1';
}

export class PartyServer {
  private app = express();
  private server: http.Server | null = null;
  private wss: WebSocketServer | null = null;
  private port = 4578;
  private ip = '127.0.0.1';
  private qrDataUrl = '';
  private localFiles = new Map<string, string>();

  private state: Omit<PartyState, 'port' | 'ip' | 'remoteUrl' | 'qrDataUrl' | 'connectedClients'> = {
    currentTrack: null,
    currentTime: 0,
    playing: false,
    vocalGuide: 0.25,
    pitchSemitones: 0,
    tempo: 1.0,
    activeLineIndex: -1,
    lyricsLines: [],
    queue: [],
  };

  private onQueueChanged?: (queue: QueueItem[]) => void;
  private onRemoteCommand?: (cmd: RemoteCommand) => void;
  private onStateBroadcast?: (partyState: PartyState) => void;
  private oauthHandlers = new Map<
    'spotify' | 'youtube',
    (query: Record<string, string>) => Promise<{ ok: boolean; title: string; message: string }>
  >();

  registerOAuthHandler(
    provider: 'spotify' | 'youtube',
    handler: (query: Record<string, string>) => Promise<{ ok: boolean; title: string; message: string }>
  ) {
    this.oauthHandlers.set(provider, handler);
  }

  getOAuthRedirectUri(provider: 'spotify' | 'youtube'): string {
    return `http://127.0.0.1:${this.port}/auth/${provider}/callback`;
  }

  configureCallbacks(cbs: {
    onQueueChanged: (queue: QueueItem[]) => void;
    onRemoteCommand: (cmd: RemoteCommand) => void;
    onStateBroadcast: (partyState: PartyState) => void;
  }) {
    this.onQueueChanged = cbs.onQueueChanged;
    this.onRemoteCommand = cbs.onRemoteCommand;
    this.onStateBroadcast = cbs.onStateBroadcast;
  }

  registerLocalFile(localId: string, filePath: string): string {
    this.localFiles.set(localId, filePath);
    return `http://127.0.0.1:${this.port}/media/local/${encodeURIComponent(localId)}`;
  }

  getTrackMediaUrl(trackId: string): string {
    return `http://127.0.0.1:${this.port}/media/track/${encodeURIComponent(trackId)}`;
  }

  getStemMediaUrl(trackId: string, stem: 'instrumental' | 'vocals'): string {
    return `http://127.0.0.1:${this.port}/media/stem/${encodeURIComponent(trackId)}/${stem}`;
  }

  getVideoMediaUrl(trackId: string): string {
    return `http://127.0.0.1:${this.port}/media/video/${encodeURIComponent(trackId)}`;
  }

  getPartyState(): PartyState {
    const remoteUrl = `http://${this.ip}:${this.port}`;
    return {
      ...this.state,
      port: this.port,
      ip: this.ip,
      remoteUrl,
      qrDataUrl: this.qrDataUrl,
      connectedClients: this.wss ? this.wss.clients.size : 0,
    };
  }

  updatePlaybackState(
    patch: Partial<
      Omit<PartyState, 'port' | 'ip' | 'remoteUrl' | 'qrDataUrl' | 'connectedClients'>
    >
  ) {
    this.state = { ...this.state, ...patch };
    this.broadcast();
  }

  setQueue(queue: QueueItem[]) {
    this.state.queue = queue;
    this.broadcast();
  }

  addToQueue(item: QueueItem) {
    this.state.queue = [...this.state.queue, item];
    this.onQueueChanged?.(this.state.queue);
    this.broadcast();
  }

  removeFromQueue(queueId: string) {
    this.state.queue = this.state.queue.filter((q) => q.queueId !== queueId);
    this.onQueueChanged?.(this.state.queue);
    this.broadcast();
  }

  private broadcast() {
    const snapshot = this.getPartyState();
    this.onStateBroadcast?.(snapshot);
    if (!this.wss) return;
    const payload = JSON.stringify({ type: 'state', data: snapshot });
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  async start(preferredPort = 4578): Promise<PartyState> {
    if (this.server) return this.getPartyState();

    this.app.use(express.json());
    this.app.use((_req, res, next) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      next();
    });

    this.setupRoutes();

    this.server = http.createServer(this.app);
    this.wss = new WebSocketServer({ server: this.server, path: '/ws' });
    this.wss.on('connection', (ws) => {
      ws.send(JSON.stringify({ type: 'state', data: this.getPartyState() }));
      this.broadcast();
      ws.on('close', () => {
        this.broadcast();
      });
    });

    this.port = await new Promise<number>((resolve, reject) => {
      const srv = this.server!;
      const tryListen = (p: number) => {
        srv.once('error', (err: NodeJS.ErrnoException) => {
          if (err.code === 'EADDRINUSE' && p !== 0) {
            tryListen(0);
          } else {
            reject(err);
          }
        });
        srv.listen(p, '0.0.0.0', () => {
          const addr = srv.address();
          const boundPort = typeof addr === 'object' && addr ? addr.port : preferredPort;
          resolve(boundPort);
        });
      };
      tryListen(preferredPort);
    });

    this.ip = getBestLanIp();
    const remoteUrl = `http://${this.ip}:${this.port}`;
    this.qrDataUrl = await QRCode.toDataURL(remoteUrl, {
      margin: 2,
      width: 320,
      color: { dark: '#09090d', light: '#ffffff' },
    });

    return this.getPartyState();
  }

  async stop() {
    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }
    if (this.server) {
      await new Promise<void>((resolve) => this.server!.close(() => resolve()));
      this.server = null;
    }
  }

  private setupRoutes() {
    this.app.get('/', (_req, res) => {
      const htmlPath = getRemoteHtmlPath();
      if (fs.existsSync(htmlPath)) {
        res.sendFile(htmlPath);
      } else {
        res.status(404).send('Interfaz remota no encontrada');
      }
    });

    this.app.get('/media/track/:trackId', async (req, res) => {
      const safeId = path.basename(req.params.trackId);
      const cachedPath = findCachedAudioPath(safeId);
      if (cachedPath) {
        return res.sendFile(cachedPath);
      }
      try {
        const urls = getCachedStreamUrls(safeId) ?? (await resolveStreamUrls(safeId));
        this.proxyUpstreamStream(urls.audioUrl, req, res);
      } catch {
        res.status(404).end();
      }
    });

    this.app.get('/media/video/:trackId', async (req, res) => {
      const { tracksDir } = getUserDataDirs();
      const safeId = path.basename(req.params.trackId);
      const filePath = path.join(tracksDir, `${safeId}.mp4`);
      if (fs.existsSync(filePath) && fs.statSync(filePath).size > 50_000) {
        return res.sendFile(filePath);
      }
      try {
        const urls = getCachedStreamUrls(safeId) ?? (await resolveStreamUrls(safeId));
        if (!urls.videoUrl) return res.status(404).end();
        this.proxyUpstreamStream(urls.videoUrl, req, res);
      } catch {
        res.status(404).end();
      }
    });

    this.app.get('/media/stem/:trackId/:stem', (req, res) => {
      const { stemsDir } = getUserDataDirs();
      const safeId = path.basename(req.params.trackId);
      const stem = req.params.stem === 'vocals' ? 'vocals.mp3' : 'instrumental.mp3';
      const filePath = path.join(stemsDir, safeId, stem);
      if (!fs.existsSync(filePath)) return res.status(404).end();
      res.sendFile(filePath);
    });

    this.app.get('/media/local/:localId', (req, res) => {
      const filePath = this.localFiles.get(req.params.localId);
      if (!filePath || !fs.existsSync(filePath)) return res.status(404).end();
      res.sendFile(filePath);
    });

    this.app.get('/api/state', (_req, res) => {
      res.json(this.getPartyState());
    });

    this.app.get('/auth/:provider/callback', async (req, res) => {
      const provider = req.params.provider;
      if (provider !== 'spotify' && provider !== 'youtube') {
        return res.status(404).send('Proveedor no soportado');
      }
      const handler = this.oauthHandlers.get(provider);
      if (!handler) {
        return res.status(500).send('Manejador OAuth no registrado');
      }
      const query: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.query)) {
        if (typeof v === 'string') query[k] = v;
      }
      const result = await handler(query);
      const accent = result.ok ? '#10b981' : '#ef4444';
      res.status(result.ok ? 200 : 400).send(`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>AuraSing — Autenticación</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#09090f; color:#fff; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; }
  .card { max-width:420px; padding:32px; border-radius:24px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); text-align:center; }
  .badge { display:inline-block; padding:6px 14px; border-radius:999px; font-size:12px; font-weight:700; background:${accent}22; color:${accent}; border:1px solid ${accent}55; margin-bottom:14px; }
  h1 { margin:0 0 10px; font-size:22px; }
  p { margin:0; font-size:14px; color:rgba(255,255,255,0.72); line-height:1.5; }
</style>
</head>
<body>
  <div class="card">
    <div class="badge">${result.ok ? 'Vinculación exitosa' : 'Error de autenticación'}</div>
    <h1>${result.title.replace(/</g, '&lt;')}</h1>
    <p>${result.message.replace(/</g, '&lt;')}</p>
  </div>
</body>
</html>`);
    });

    this.app.get('/api/search', async (req, res) => {
      try {
        const q = String(req.query.q || '');
        const mode = req.query.mode === 'karaoke' ? 'karaoke' : 'original';
        const results = await searchYouTube(q, mode);
        res.json({ results });
      } catch (err) {
        res.status(500).json({ error: (err as Error).message });
      }
    });

    this.app.post('/api/queue', (req, res) => {
      const body = req.body as Partial<QueueItem>;
      if (!body.trackId || !body.title) {
        return res.status(400).json({ error: 'Datos de canción incompletos' });
      }
      const item: QueueItem = {
        queueId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        trackId: body.trackId,
        source: body.source === 'local' ? 'local' : 'youtube',
        title: body.title,
        artist: body.artist || 'Artista',
        duration: Number(body.duration) || 0,
        thumbnail: body.thumbnail || '',
        url: body.url,
        singerName: (body.singerName || 'Invitado').trim().slice(0, 28) || 'Invitado',
        addedAt: Date.now(),
      };
      this.addToQueue(item);
      res.json({ ok: true, item, queue: this.state.queue });
    });

    this.app.delete('/api/queue/:queueId', (req, res) => {
      this.removeFromQueue(req.params.queueId);
      res.json({ ok: true, queue: this.state.queue });
    });

    this.app.post('/api/control', (req, res) => {
      const cmd = req.body as RemoteCommand;
      if (!cmd || !cmd.action) {
        return res.status(400).json({ error: 'Acción inválida' });
      }
      this.onRemoteCommand?.(cmd);
      res.json({ ok: true });
    });
  }

  private proxyUpstreamStream(
    targetUrl: string,
    req: express.Request,
    res: express.Response,
    redirectsLeft = 5
  ) {
    if (redirectsLeft <= 0) {
      if (!res.headersSent) res.status(502).end();
      return;
    }

    const client = targetUrl.startsWith('https:') ? https : http;
    const headers: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    };
    if (req.headers.range) {
      headers.Range = String(req.headers.range);
    }

    const upstreamReq = client.get(targetUrl, { headers }, (upstreamRes) => {
      if (
        upstreamRes.statusCode &&
        upstreamRes.statusCode >= 300 &&
        upstreamRes.statusCode < 400 &&
        upstreamRes.headers.location
      ) {
        upstreamRes.resume();
        const nextUrl = new URL(upstreamRes.headers.location, targetUrl).toString();
        return this.proxyUpstreamStream(nextUrl, req, res, redirectsLeft - 1);
      }

      const status = upstreamRes.statusCode || 200;
      const copyHeaders: Record<string, string> = {
        'Access-Control-Allow-Origin': '*',
        'Accept-Ranges': 'bytes',
      };
      for (const h of ['content-type', 'content-length', 'content-range', 'cache-control']) {
        const val = upstreamRes.headers[h];
        if (typeof val === 'string') {
          copyHeaders[h] = val;
        }
      }

      res.writeHead(status, copyHeaders);
      upstreamRes.pipe(res);
    });

    upstreamReq.on('error', () => {
      if (!res.headersSent) res.status(502).end();
    });

    req.on('close', () => {
      upstreamReq.destroy();
    });
  }
}

export const partyServer = new PartyServer();
