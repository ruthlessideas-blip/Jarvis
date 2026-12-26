// Marks the built page as the private server's copy and adds its home screen files.
import { readFileSync, writeFileSync } from 'node:fs';
const s = readFileSync('dist/index.html', 'utf8').replace('<html ', () => '<html data-server="1" ').replace('</head>', () => '<link rel="manifest" href="/app.webmanifest"><link rel="apple-touch-icon" href="/icon.png">\n</head>');
writeFileSync('dist/server.html', s);
