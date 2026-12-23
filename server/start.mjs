import { makeServer } from './service.mjs';
import { spawn } from 'node:child_process';
const host = '127.0.0.1',
  port = 47338;
const app = makeServer();
const url = 'http://127.0.0.1:47338/';
function ready() {
  console.log('Live Real Estate Exhibition is available at ' + url);
  if (process.argv.includes('--open') && process.platform === 'win32') {
    spawn('explorer.exe', [url], { stdio: 'ignore', windowsHide: true }).unref();
  }
}
app.on('error', async (error) => {
  if (error.code === 'EADDRINUSE') {
    try {
      const response = await fetch(url + 'ready', { redirect: 'error', signal: AbortSignal.timeout(2000) });
      if ((await response.json()).app === 'Live Real Estate Exhibition') return ready();
    } catch {}
  }
  console.error('Unable to start Live Real Estate Exhibition on 127.0.0.1 port 47338.');
  process.exitCode = 1;
});
app.listen(port, host, ready);
let lastAccess = Date.now();
app.on('request', () => {
  lastAccess = Date.now();
});
setInterval(() => {
  if (Date.now() - lastAccess > 60 * 60 * 1000) app.close();
}, 60000).unref();
