// Runs the two checks that need a sign-in: scripts/test-child-access.mjs and scripts/run-ai-tests.mjs.
// The passwords are typed here (hidden), passed to the child process only, and never written to a file.
// Run:  node scripts/run-checks.mjs   (or: node scripts/run-checks.mjs ai)
import { spawnSync } from 'node:child_process';

// Reads a password without showing it: each key shows a star, Backspace erases, Enter ends, Ctrl+C stops.
function askHidden(prompt) {
  return new Promise((resolve) => {
    process.stdout.write(prompt);
    let text = '';
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    const onData = (chunk) => {
      for (const key of chunk) {
        if (key === '\r' || key === '\n') {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off('data', onData);
          process.stdout.write('\r\n');
          return resolve(text);
        }
        if (key === '\u0003') process.exit(130);
        if (key === '\u007f' || key === '\b') {
          if (text) { text = text.slice(0, -1); process.stdout.write('\b \b'); }
        } else if (key >= ' ') {
          text += key;
          process.stdout.write('*');
        }
      }
    };
    process.stdin.on('data', onData);
  });
}

const run = (script, extra) => spawnSync(process.execPath, [script], { stdio: 'inherit', env: { ...process.env, ...extra } }).status;

// node scripts/run-checks.mjs ai  runs only the AI tests
const onlyAi = process.argv[2] === 'ai';
let first = 0;
if (!onlyAi) {
  console.log('--- 1/2 child account access (noam@example.com) ---');
  const childPassword = await askHidden('Password for noam@example.com: ');
  first = run('scripts/test-child-access.mjs', { CHILD_EMAIL: 'noam@example.com', CHILD_PASSWORD: childPassword });
}

console.log('--- 2/2 AI tests (dana@example.com), takes about two minutes ---');
const driverPassword = await askHidden('Password for dana@example.com: ');
const second = run('scripts/run-ai-tests.mjs', { DRIVER_EMAIL: 'dana@example.com', DRIVER_PASSWORD: driverPassword });

console.log(`--- done: child access exit ${first}, AI tests exit ${second} ---`);
process.exit(first === 0 && second === 0 ? 0 : 1);
