import { copyFile, readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { type Plugin, defineConfig } from 'vite';

const dir = fileURLToPath(new URL('./cockpit-template/', import.meta.url));
const LIMIT = 40_000_000;

/** Pictures that /painting.html may write. */
const ART = /^(cockpit-(panel|left|right|rear)(-glow)?|lever)$/;

/** Lets /editor.html save the layout and panel image, and /painting.html the painted cockpit. Development server only. */
function cockpitSaver(): Plugin {
  return {
    name: 'cockpit-saver',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__cockpit', async (req, res) => {
        const reply = (code: number, text: string) => { res.statusCode = code; res.end(text); };
        try {
          // Only this site's own pages may write files.
          if (req.method !== 'POST' || !req.headers.origin || new URL(req.headers.origin).host !== req.headers.host) return reply(403, 'Not allowed');
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const chunk of req) { size += chunk.length; if (size > LIMIT) return reply(413, 'The image is too large'); chunks.push(chunk as Buffer); }
          const { layout, panel, art } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (art) {
            const list = Object.entries(art).map(([name, url]) => [name, Buffer.from(String(url).replace(/^data:image\/png;base64,/, ''), 'base64')] as const);
            if (!list.length || list.some(([name, png]) => !ART.test(name) || png.subarray(1, 4).toString('latin1') !== 'PNG')) return reply(400, 'Only PNG pictures of the cockpit can be saved');
            for (const [name, png] of list) await writeFile(`${dir}${name}.png`, png);
            return reply(200, 'Saved');
          }
          if (!layout?.display?.path || !Array.isArray(layout.dials) || !layout.warningLamps || !layout.hud) return reply(400, 'The layout is incomplete');
          let image: Buffer | null = null;
          if (panel) {
            image = Buffer.from(String(panel).replace(/^data:image\/png;base64,/, ''), 'base64');
            if (image.subarray(1, 4).toString('latin1') !== 'PNG') return reply(400, 'The panel must be a PNG');
          }
          // Keep one earlier copy of anything about to be replaced.
          const replace = async (name: string, data: string | Buffer) => {
            const old = await readFile(dir + name).catch(() => null);
            if (old) await copyFile(dir + name, dir + name.replace('.', '.backup.'));
            await writeFile(dir + name, data);
          };
          await replace('cockpit-layout.json', JSON.stringify(layout, null, 2) + '\n');
          if (image) {
            await replace('cockpit-panel.png', image);
            // The lettering that glows at night belongs to the old panel: set it aside.
            await rename(dir + 'cockpit-panel-glow.png', dir + 'cockpit-panel-glow.backup.png').catch(() => {});
          }
          reply(200, 'Saved');
        } catch (e) { reply(500, e instanceof Error ? e.message : 'Could not save'); }
      });
    },
  };
}

/** Two players need the same version of the game. */
const build = (process.env.GITHUB_SHA ?? 'dev').slice(0, 10);

/** When this version was made, to tell an old one on a tablet from a new one. */
const made = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export default defineConfig({ define: { __BUILD__: JSON.stringify(build), __MADE__: JSON.stringify(made) }, plugins: [cockpitSaver()], worker: { format: 'es' }, build: { chunkSizeWarningLimit: 800 } });
