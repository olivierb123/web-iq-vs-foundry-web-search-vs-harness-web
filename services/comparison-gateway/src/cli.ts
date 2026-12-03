import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { GatewayError, sanitizeError } from './errors.ts';
import { DEFAULT_GATEWAY_PORT, startGateway } from './server.ts';
import type { RunningGateway } from './server.ts';
import { loadOperatorConfig } from './operatorConfig.ts';
import { createRealGatewayController, handleOperatorCommand } from './realExecutionGate.ts';
import { createDemoApi } from './demoApi.ts';
import type { LocalOperatorAuthority } from './realExecutionGate.ts';

export function parseCliPort(args: readonly string[]): number {
  if (args.length === 0) return DEFAULT_GATEWAY_PORT;
  const value = args.length === 2 && args[0] === '--port' ? args[1]
    : args.length === 1 && args[0].startsWith('--port=') ? args[0].slice('--port='.length) : '';
  if (!/^(0|[1-9]\d{0,4})$/.test(value) || Number(value) > 65535) throw new GatewayError('VALIDATION_ERROR');
  return Number(value);
}

export function parseCliOptions(args: readonly string[]): { port: number; configPath?: string; operatorStdin: boolean } {
  let port: number | undefined;
  let configPath: string | undefined;
  let operatorStdin = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--operator-stdin' && !operatorStdin) { operatorStdin = true; continue; }
    if (argument === '--port' || argument.startsWith('--port=')) {
      if (port !== undefined) throw new GatewayError('VALIDATION_ERROR');
      const value = argument === '--port' ? args[++index] : argument.slice('--port='.length);
      port = parseCliPort(['--port', value ?? '']);
    } else if (argument === '--config' || argument.startsWith('--config=')) {
      if (configPath !== undefined) throw new GatewayError('VALIDATION_ERROR');
      configPath = argument === '--config' ? args[++index] : argument.slice('--config='.length);
      if (!configPath || configPath.startsWith('--') || configPath.length > 4096 || configPath.includes('\0')) throw new GatewayError('VALIDATION_ERROR');
    } else throw new GatewayError('VALIDATION_ERROR');
  }
  if (operatorStdin && !configPath) throw new GatewayError('VALIDATION_ERROR');
  return { port: port ?? DEFAULT_GATEWAY_PORT, ...(configPath ? { configPath } : {}), operatorStdin };
}

function attachOperatorStdin(operator: LocalOperatorAuthority): () => void {
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  lines.on('line', line => {
    try {
      if (Buffer.byteLength(line) > 4096) throw new GatewayError('VALIDATION_ERROR');
      const command: unknown = JSON.parse(line);
      process.stdout.write(`${JSON.stringify(handleOperatorCommand(command, operator))}\n`);
    } catch (error) {
      const safe = sanitizeError(error instanceof GatewayError ? error : new GatewayError('VALIDATION_ERROR'));
      process.stderr.write(`${JSON.stringify(safe.body)}\n`);
    }
  });
  lines.on('close', () => { operator.stop(); });
  return () => { operator.stop(); lines.close(); };
}

export async function runCli(args: readonly string[] = process.argv.slice(2)): Promise<RunningGateway> {
  const options = parseCliOptions(args);
  const config = options.configPath ? await loadOperatorConfig(options.configPath) : undefined;
  const composition = config ? config.manualTestingEnabled ? createDemoApi(config) : createRealGatewayController(config) : undefined;
  const running = await startGateway({ port: options.port, controller: composition?.controller });
  process.stdout.write(`Local comparison gateway: ${running.url} (${config?.manualTestingEnabled
    ? 'thin demo API; exact request consent required; provider charges apply'
    : composition ? 'metadata configured; live execution disabled until explicit review and private finite approval' : 'live execution disabled; providers unconfigured'})\n`);
  const detach = composition && options.operatorStdin ? attachOperatorStdin(composition.operator) : undefined;
  return { ...running, close: async () => { detach?.(); composition?.operator.stop(); await running.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void runCli().then(running => {
    const stop = () => { void running.close().catch(() => { process.exitCode = 1; }); };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  }).catch(() => {
    process.stderr.write('The local comparison gateway could not start. Live execution remains disabled.\n');
    process.exitCode = 1;
  });
}