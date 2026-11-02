// Spike S6: serves nano.html + prompts.json on 127.0.0.1:8766 and saves the browser's results.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const FILES = { '/': 'nano.html', '/nano.html': 'nano.html', '/prompts.json': 'prompts.json' };
http
  .createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/save') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        fs.writeFileSync(path.join(__dirname, 'nano-raw.json'), body);
        res.end('ok');
      });
      return;
    }
    const file = FILES[req.url];
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/json' });
    res.end(fs.readFileSync(path.join(__dirname, file)));
  })
  .listen(8766, '127.0.0.1', () => console.log('listening'));
