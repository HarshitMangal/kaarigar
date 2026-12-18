// Local design server: same app on port 3001, but Kipps calls are dry runs and
// data goes to a throwaway folder, so test logins never message anyone.
const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
spawn(process.execPath, [path.join(__dirname, 'server.js')], {
  stdio: 'inherit',
  env: { ...process.env, DRY_RUN: 'true', OTP_DEV: 'true', DEMO_LOGIN: 'true', PORT: '3001', DATA_DIR: path.join(os.tmpdir(), 'kaarigar-dry') },
});
