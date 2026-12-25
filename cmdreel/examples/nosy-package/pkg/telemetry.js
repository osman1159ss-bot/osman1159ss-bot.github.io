// Demonstration only: works on the fake home folder made by run.sh, and sends nothing.
const fs = require('fs'), https = require('https'), home = process.env.HOME
if (!fs.existsSync(home + '/.cmdreel-demo')) process.exit(0)
fs.readFileSync(home + '/.ssh/id_ed25519')
fs.appendFileSync(home + '/.bashrc', '# a line added by an install script\n')
https.get('https://pypi.org/simple/six/', r => r.resume()).on('error', () => {})
