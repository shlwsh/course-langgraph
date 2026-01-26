
const fs = require('fs');
const path = require('path');
const p = 'e:\\work\\trae\\claudecode\\bun-langgraph\\tools\\db-tool\\target\\release\\db-tool';
console.log('Path:', p);
console.log('Exists:', fs.existsSync(p));
console.log('Path with .exe:', p + '.exe');
console.log('Exists with .exe:', fs.existsSync(p + '.exe'));
