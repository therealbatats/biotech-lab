import { spawn } from 'node:child_process';

const procs = [];

function start(name, cmd, args, env = {}) {
  const p = spawn(cmd, args, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  procs.push(p);
  p.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return p;
}

start('api', 'node', ['server/index.mjs']);
start('vite', 'npx', ['vite', '--port', '5173']);

process.on('SIGINT', () => {
  for (const p of procs) p.kill('SIGTERM');
  process.exit(0);
});
