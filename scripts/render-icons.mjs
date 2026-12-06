// Renders launcher foreground and notification icon PNGs with Edge headless (Montserrat 900 from Google Fonts).
// Usage: node scripts/render-icons.mjs   (needs network + Microsoft Edge). Font files are not stored in the repo.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const RES = resolve('android/app/src/main/res');
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const FONT = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@900&display=swap';

// kind: launcher = "Only"/"DM" in the 66/108 safe circle; stat = "DM" in 24dp with 2dp padding
const KINDS = {
  launcher: { dp: 108, name: 'ic_launcher_foreground', lines: ['Only', 'DM'], spacing: -0.03, lh: 0.98, widthFrac: 0.56 },
  stat: { dp: 24, name: 'ic_stat_dm', lines: ['DM'], spacing: 0.04, lh: 1, widthFrac: 20 / 24 },
};

function html(kind, px) {
  const k = KINDS[kind];
  const body = k.lines.map((l) => `<div>${l}</div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><link href="${FONT}" rel="stylesheet">
<style>html,body{margin:0;background:transparent;width:${px}px;height:${px}px;overflow:hidden}
#b{position:absolute;left:0;top:0;width:${px}px;height:${px}px;display:flex;flex-direction:column;align-items:center;justify-content:center}
#t{font-family:Montserrat;font-weight:900;color:#FFFFFF;text-align:center;letter-spacing:${k.spacing}em;line-height:${k.lh};font-size:100px;white-space:nowrap}
#t div{display:block}</style></head><body><div id="b"><div id="t">${body}</div></div>
<script>document.fonts.load('900 100px Montserrat').then(()=>{const t=document.getElementById('t');
let w=0;for(const d of t.children){const r=document.createRange();r.selectNodeContents(d);w=Math.max(w,r.getBoundingClientRect().width)}
const target=${k.widthFrac}*${px};t.style.fontSize=(100*target/w)+'px';});</script></body></html>`;
}

const dir = join(tmpdir(), 'onlydm-icons');
mkdirSync(dir, { recursive: true });
for (const [kind, k] of Object.entries(KINDS)) {
  for (const [d, scale] of Object.entries(DENSITIES)) {
    const px = Math.round(k.dp * scale);
    const f = join(dir, `${kind}-${d}.html`);
    writeFileSync(f, html(kind, px));
    const out = join(RES, `drawable-${d}`);
    mkdirSync(out, { recursive: true });
    execFileSync(EDGE, ['--headless', '--disable-gpu', '--virtual-time-budget=8000', '--default-background-color=00000000',
      `--window-size=${px},${px}`, `--screenshot=${join(out, k.name + '.png')}`, pathToFileURL(f).href], { stdio: 'ignore' });
    console.log(`${d} ${k.name}.png ${px}px`);
  }
}
rmSync(dir, { recursive: true, force: true });
