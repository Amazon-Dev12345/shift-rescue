// Produce a single offline file from local classic scripts and CSS.
// Using callbacks keeps literal dollar signs in the source intact.
import { readFileSync, writeFileSync } from 'node:fs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n?/g, '\n');
const scripts = [];
let html = read('index.html')
  .replace(/<link\b[^>]*\bhref=["']([\w.-]+\.css)["'][^>]*>/gi,
    (_, file) => '<style>\n' + read(file) + '\n</style>')
  .replace(/<script\b[^>]*\bsrc=["']([\w.-]+\.js)["'][^>]*>\s*<\/script>/gi, (_, file) => {
    scripts.push('<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '\n</script>');
    return '';
  });
if (!scripts.length || !html.includes('</body>') || /<(?:script\b[^>]+src=|link\b[^>]+stylesheet)/i.test(html)) {
  throw new Error('Review the script and stylesheet references before bundling.');
}
html = html.replace('</body>', () => scripts.join('\n') + '\n</body>');
const target = process.argv[2] || 'shift-rescue.html';
writeFileSync(target, html, {flag: 'wx'});
console.log('Saved', target);
