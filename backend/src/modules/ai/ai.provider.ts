import { spawn } from 'node:child_process';
import { aiStructuredOutputSchema, type AIStructuredOutput } from '../../shared/index.js';
import { AppError } from '../../lib/errors.js';

export interface AIProviderConfig {
  executablePath?: string;
  timeoutMs?: number;
  maxOutputBytes?: number;
}

export interface AIProviderHealth {
  providerId: string;
  available: boolean;
  executable: string;
  version?: string;
  error?: string;
}

export interface AIProvider {
  id: string;
  name: string;
  checkHealth(config?: AIProviderConfig): Promise<AIProviderHealth>;
  runPrompt(
    prompt: string,
    options?: AIProviderConfig & { signal?: AbortSignal }
  ): Promise<{ rawOutput: string; parsed: AIStructuredOutput }>;
}

export function extractAndValidateAIJson(rawOutput: string): AIStructuredOutput {
  const trimmed = rawOutput.trim();
  if (!trimmed) {
    throw new AppError(502, 'AI_EMPTY_OUTPUT', 'AI provider returned empty output');
  }

  // Try extracting JSON from ```json ... ``` fenced block first
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  // Fallback: locate outermost { ... }
  if (!candidate.startsWith('{')) {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidate = candidate.slice(firstBrace, lastBrace + 1);
    }
  }

  let json: unknown;
  try {
    json = JSON.parse(candidate);
  } catch (err) {
    throw new AppError(
      502,
      'AI_INVALID_JSON',
      `AI response was not valid JSON: ${(err as Error).message}`
    );
  }

  const result = aiStructuredOutputSchema.safeParse(json);
  if (!result.success) {
    throw new AppError(
      502,
      'AI_SCHEMA_MISMATCH',
      'AI JSON output failed schema validation',
      result.error.flatten()
    );
  }

  return result.data;
}

function spawnSafeCli(
  executable: string,
  args: string[],
  stdinText: string | null,
  timeoutMs: number,
  maxOutputBytes: number,
  signal?: AbortSignal
): Promise<{ stdout: string; stderr: string; exitCode: number | null }> {
  return new Promise((resolve, reject) => {
    // Validate executable does not contain shell metacharacters
    if (/[;&|`$<>!\n\r]/.test(executable)) {
      reject(new AppError(400, 'INVALID_EXECUTABLE', 'Configured AI executable path contains disallowed characters'));
      return;
    }

    const isWindows = process.platform === 'win32';
    const child = isWindows
      ? spawn('cmd.exe', ['/d', '/s', '/c', executable, ...args], {
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
        })
      : spawn(executable, args, {
          stdio: ['pipe', 'pipe', 'pipe'],
          shell: false,
        });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGTERM');
        reject(new AppError(504, 'AI_TIMEOUT', `AI CLI timed out after ${Math.round(timeoutMs / 1000)}s`));
      }
    }, timeoutMs);

    const onAbort = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        child.kill('SIGTERM');
        reject(new AppError(499, 'AI_CANCELLED', 'AI analysis was cancelled'));
      }
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf-8');
      if (Buffer.byteLength(stdout, 'utf-8') > maxOutputBytes) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          child.kill('SIGTERM');
          reject(new AppError(502, 'AI_OUTPUT_TOO_LARGE', 'AI CLI output exceeded size limit'));
        }
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf-8');
    });

    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new AppError(500, 'AI_SPAWN_ERROR', `Failed to launch "${executable}": ${err.message}`));
      }
    });

    child.on('close', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve({ stdout, stderr, exitCode: code });
      }
    });

    if (stdinText !== null) {
      child.stdin.write(stdinText);
    }
    child.stdin.end();
  });
}

export class GeminiCliProvider implements AIProvider {
  id = 'gemini-cli';
  name = 'Gemini CLI';

  async checkHealth(config?: AIProviderConfig): Promise<AIProviderHealth> {
    const executable = config?.executablePath?.trim() || 'gemini';
    try {
      const res = await spawnSafeCli(executable, ['--version'], null, 10000, 64 * 1024);
      if (res.exitCode === 0) {
        return {
          providerId: this.id,
          available: true,
          executable,
          version: res.stdout.trim() || res.stderr.trim() || 'installed',
        };
      }
      return {
        providerId: this.id,
        available: false,
        executable,
        error: res.stderr.trim() || `Exited with code ${res.exitCode}`,
      };
    } catch (err) {
      return {
        providerId: this.id,
        available: false,
        executable,
        error: (err as Error).message,
      };
    }
  }

  async runPrompt(
    prompt: string,
    options?: AIProviderConfig & { signal?: AbortSignal }
  ): Promise<{ rawOutput: string; parsed: AIStructuredOutput }> {
    const executable = options?.executablePath?.trim() || 'gemini';
    const timeoutMs = options?.timeoutMs ?? 120_000;
    const maxOutputBytes = options?.maxOutputBytes ?? 2 * 1024 * 1024;

    // Pass prompt via stdin with headless prompt flag (-p "") so no user text ever enters shell args
    const res = await spawnSafeCli(
      executable,
      ['-p', 'Respond strictly with the requested JSON object only.'],
      prompt,
      timeoutMs,
      maxOutputBytes,
      options?.signal
    );

    if (res.exitCode !== 0 && !res.stdout.trim()) {
      throw new AppError(
        502,
        'AI_CLI_FAILED',
        res.stderr.trim() || `Gemini CLI exited with code ${res.exitCode}`
      );
    }

    const parsed = extractAndValidateAIJson(res.stdout);
    return { rawOutput: res.stdout, parsed };
  }
}

const providers = new Map<string, AIProvider>([['gemini-cli', new GeminiCliProvider()]]);

export function getAIProvider(id: string): AIProvider {
  const provider = providers.get(id);
  if (!provider) {
    throw new AppError(400, 'UNKNOWN_AI_PROVIDER', `Unsupported AI provider "${id}"`);
  }
  return provider;
}

export function listAIProviders(): Array<{ id: string; name: string }> {
  return Array.from(providers.values()).map((p) => ({ id: p.id, name: p.name }));
}
