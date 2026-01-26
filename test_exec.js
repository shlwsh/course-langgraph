
const { exec } = require('child_process');
const cmd = 'e:\\work\\trae\\claudecode\\bun-langgraph\\tools\\db-tool\\target\\release\\db-tool';
console.log('Command:', cmd);
exec(cmd + ' departments list', (err, stdout, stderr) => {
    if (err) {
        console.error('Error:', err.message);
        return;
    }
    console.log('Stdout:', stdout);
    console.error('Stderr:', stderr);
});
