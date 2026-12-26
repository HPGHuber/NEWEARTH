// Baut die Ansicht #token in die gesicherten Seiten ein.
// node aya/modul/build.mjs [Quellordner] [Zielordner]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const here = fileURLToPath(new URL('.', import.meta.url));
const [src = join(here, '../backup/2026-12-25'), out = join(here, '../dist')] = process.argv.slice(2);
const part = f => readFileSync(join(here, f), 'utf8');
const css = part('token.css'), js = part('token.js');
const link = { de: 'AYA tokenisiert: der Entwurf', en: 'AYA tokenised: the draft' };
mkdirSync(out, { recursive: true });
for (const [file, lang] of [['index.html', 'de'], ['en.html', 'en']]) {
  let html = readFileSync(join(src, file), 'utf8');
  if (html.includes('data-view="token"')) throw new Error(`${file}: Modul ist schon eingebaut`);
  const put = (find, text) => {
    if (html.split(find).length !== 2) throw new Error(`${file}: Einbaustelle nicht eindeutig: ${find}`);
    html = html.replace(find, () => text);
  };
  put("'kontakt','invest',", "'kontakt','invest','token',");
  put("var navMap={", "var navMap={token:'invest',");
  put('<p class="inv-note rv">', `<p class="rv" style="margin-top:40px"><a class="more" href="#token">${link[lang]}</a></p>\n      <p class="inv-note rv">`);
  put('<!-- ============ TECHNOVATOR ============ -->', part(`view.${lang}.html`) + '\n<!-- ============ TECHNOVATOR ============ -->');
  const end = html.lastIndexOf('</script>') + 9;
  html = html.slice(0, end) + `\n<script>\n${js}</script>` + html.slice(end);
  const style = html.indexOf('<main');
  html = html.slice(0, style) + `<style>\n${css}</style>\n` + html.slice(style);
  writeFileSync(join(out, file), html);
  console.log(`OK ${join(out, file)}`);
}
