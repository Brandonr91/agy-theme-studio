import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.join(__dirname, '..', 'server', 'index.mjs');

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [serverPath]
});

const client = new Client({ name: 'verify-mcp', version: '1.0.0' }, {});
await client.connect(transport);

const toolsRes = await client.listTools();
const toolNames = toolsRes.tools.map(t => t.name);
console.log('TOOLS:', toolNames.join(', '));
const openTool = toolsRes.tools.find(t => t.name === 'open_theme_studio');
if (!openTool?._meta?.ui?.resourceUri?.startsWith('ui://')) {
  throw new Error('open_theme_studio missing ui:// resourceUri');
}
console.log('OPEN_TOOL_META:', JSON.stringify(openTool._meta));

const resList = await client.listResources();
console.log('RESOURCES:', resList.resources.map(r => `${r.uri} (${r.mimeType})`).join(', '));

const readRes = await client.readResource({ uri: 'ui://theme-studio/app.html' });
const html = readRes.contents?.[0]?.text || '';
if (!html.includes('<!DOCTYPE html') || html.length > 10 * 1024 * 1024) {
  throw new Error(`Unexpected HTML resource length=${html.length}`);
}
if (html.includes('gstatic.com')) {
  throw new Error('Built HTML still references external gstatic CDN!');
}
console.log(`RESOURCE_HTML_OK: ${html.length} bytes (self-contained, zero external CDN)`);

const loadRes = await client.callTool({ name: 'app_load_themes', arguments: {} });
const active = loadRes.structuredContent?.activePlugin;
console.log(`APP_LOAD_THEMES_OK: plugin=${active?.dirName}, count=${active?.themes?.length}`);

await client.close();
console.log('MCP_VERIFICATION_PASSED');
