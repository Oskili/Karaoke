import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StemPaths } from '../../src/types/karaoke';
import { libraryStore } from './library';
import { getFfmpegPath, getSeparateScriptPath, getUserDataDirs } from './paths';

function findUvBinary(): string | null {
  const candidates = [
    'uv',
    path.join(os.homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Links', 'uv.exe'),
    path.join(os.homedir(), '.local', 'bin', 'uv.exe'),
    path.join(os.homedir(), '.cargo', 'bin', 'uv.exe'),
  ];
  for (const candidate of candidates) {
    if (candidate === 'uv') continue;
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'uv';
}

function getAiPythonPath(aiEnvDir: string): string {
  return process.platform === 'win32'
    ? path.join(aiEnvDir, 'Scripts', 'python.exe')
    : path.join(aiEnvDir, 'bin', 'python');
}

function runCommand(
  cmd: string,
  args: string[],
  onStdoutLine?: (line: string) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let stderr = '';
    let buffer = '';

    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.trim() && onStdoutLine) onStdoutLine(line.trim());
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (err) => {
      reject(err);
    });
    child.on('close', (code) => {
      if (buffer.trim() && onStdoutLine) onStdoutLine(buffer.trim());
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `Comando falló con código ${code}`));
    });
  });
}

async function ensureAiEnvironment(
  onProgress: (pct: number, stage: string, message?: string) => void
): Promise<string> {
  const { aiEnvDir } = getUserDataDirs();
  const pythonExe = getAiPythonPath(aiEnvDir);
  const marker = path.join(aiEnvDir, '.aurasing-ready');

  if (fs.existsSync(pythonExe) && fs.existsSync(marker)) {
    return pythonExe;
  }

  const uvBin = findUvBinary();
  if (!uvBin) {
    throw new Error(
      'No se encontró "uv" en el sistema. Instala uv (winget install astral-sh.uv) para usar la separación IA.'
    );
  }

  onProgress(5, 'setup', 'Preparando motor de IA (solo la primera vez, puede tardar 1-2 min)...');

  if (!fs.existsSync(pythonExe)) {
    try {
      await runCommand(uvBin, ['venv', '--python', '3.11', aiEnvDir]);
    } catch {
      // Fallback to default Python if 3.11 download/lookup is unavailable
      await runCommand(uvBin, ['venv', aiEnvDir]);
    }
  }

  onProgress(15, 'setup', 'Instalando audio-separator[cpu]...');
  await runCommand(uvBin, [
    'pip',
    'install',
    '--python',
    pythonExe,
    'audio-separator[cpu]',
  ]);

  fs.writeFileSync(marker, new Date().toISOString(), 'utf-8');
  return pythonExe;
}

export async function separateVocalsAI(
  trackId: string,
  audioPath: string,
  onProgress: (pct: number, stage: string, message?: string) => void
): Promise<StemPaths> {
  const { stemsDir } = getUserDataDirs();
  const trackStemDir = path.join(stemsDir, trackId);
  const instPath = path.join(trackStemDir, 'instrumental.mp3');
  const vocalsPath = path.join(trackStemDir, 'vocals.mp3');

  if (
    fs.existsSync(instPath) &&
    fs.existsSync(vocalsPath) &&
    fs.statSync(instPath).size > 10_000 &&
    fs.statSync(vocalsPath).size > 10_000
  ) {
    onProgress(100, 'done', 'Pistas separadas listas desde caché');
    const stems = { instrumentalPath: instPath, vocalsPath };
    libraryStore.updateTrackPatch(trackId, { stems });
    return stems;
  }

  if (!fs.existsSync(audioPath)) {
    throw new Error('No se encontró el archivo de audio para separar.');
  }

  const pythonExe = await ensureAiEnvironment(onProgress);
  const scriptPath = getSeparateScriptPath();
  const ffmpegDir = path.dirname(getFfmpegPath());

  onProgress(22, 'loading_model', 'Iniciando separación de voz e instrumental...');

  await runCommand(
    pythonExe,
    [scriptPath, audioPath, trackStemDir, ffmpegDir],
    (line) => {
      try {
        const msg = JSON.parse(line) as {
          stage: string;
          progress: number;
          message?: string;
        };
        const mapped = Math.min(99, Math.max(22, Math.round(msg.progress)));
        onProgress(mapped, msg.stage, msg.message);
      } catch {
        // Ignore non-JSON log lines
      }
    }
  );

  if (!fs.existsSync(instPath) || !fs.existsSync(vocalsPath)) {
    throw new Error('La separación finalizó pero no se encontraron las pistas resultantes.');
  }

  const stems = { instrumentalPath: instPath, vocalsPath };
  libraryStore.updateTrackPatch(trackId, { stems });
  onProgress(100, 'done', 'Separación IA completada');
  return stems;
}
