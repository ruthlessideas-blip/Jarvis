import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained HTML file: it can be hosted anywhere, or opened as a shared page.
export default defineConfig({ plugins: [react(), viteSingleFile()], build: { target: 'es2022' } });
