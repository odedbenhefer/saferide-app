// Runs the two checks that need a sign-in: scripts/test-child-access.mjs and scripts/run-ai-tests.mjs.
// The passwords are typed here (hidden), passed to the child process only, and never written to a file.
// Run:  node scripts/run-checks.mjs
import readline from 'node:readline';
import { spawnSync } from 'node:child_process';

function askHidden(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (text) => {
      if (text.startsWith(prompt)) process.stdout.write(text); // show the question, not the typed characters
      else if (text.includes('\n') || text.includes('\r')) process.stdout.write('\r\n');
    };
    rl.question(prompt, (answer) => { rl.close(); resolve(answer); });
  });
}

const run = (script, extra) => spawnSync(process.execPath, [script], { stdio: 'inherit', env: { ...process.env, ...extra } }).status;

console.log('--- 1/2 child account access (noam@example.com) ---');
const childPassword = await askHidden('Password for noam@example.com: ');
const first = run('scripts/test-child-access.mjs', { CHILD_EMAIL: 'noam@example.com', CHILD_PASSWORD: childPassword });

console.log('--- 2/2 AI tests (dana@example.com), takes about two minutes ---');
const driverPassword = await askHidden('Password for dana@example.com: ');
const second = run('scripts/run-ai-tests.mjs', { DRIVER_EMAIL: 'dana@example.com', DRIVER_PASSWORD: driverPassword });

console.log(`--- done: child access exit ${first}, AI tests exit ${second} ---`);
process.exit(first === 0 && second === 0 ? 0 : 1);
