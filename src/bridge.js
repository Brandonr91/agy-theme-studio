import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables
} from '@modelcontextprotocol/ext-apps';

export function createStudioBridge({ onToolResult, onHostChange }) {
  const bridge = {
    app: null,
    isMcpApp: false,
    canTools: false,
    canMessage: false,
    canContext: false,

    async init() {
      // Only attempt MCP App postMessage handshake when embedded inside a host iframe
      if (window.parent === window) return false;
      try {
        const app = new App({ name: 'AGY Theme Studio', version: '1.0.0' }, {});
        app.ontoolresult = (result) => {
          if (onToolResult) onToolResult(result?.structuredContent || null);
        };
        app.onhostcontextchanged = (ctx) => {
          if (ctx?.theme) applyDocumentTheme(ctx.theme);
          if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
          if (onHostChange) onHostChange(ctx);
        };

        await Promise.race([
          app.connect(),
          new Promise((_, rej) => setTimeout(() => rej(new Error('MCP_CONNECT_TIMEOUT')), 2000))
        ]);

        const ctx = app.getHostContext?.();
        if (ctx?.theme) applyDocumentTheme(ctx.theme);
        if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

        const caps = app.getHostCapabilities?.() || {};
        bridge.app = app;
        bridge.isMcpApp = true;
        bridge.canTools = Boolean(caps.serverTools);
        bridge.canMessage = Boolean(caps.message);
        bridge.canContext = Boolean(caps.updateModelContext);
        return true;
      } catch {
        return false;
      }
    },

    getHostContextSafe() {
      try { return bridge.app?.getHostContext?.() || null; } catch { return null; }
    },

    async loadLocalThemes(pluginDir = '') {
      if (!bridge.isMcpApp || !bridge.canTools) return null;
      const res = await bridge.app.callServerTool({
        name: 'app_load_themes',
        arguments: pluginDir ? { pluginDir } : {}
      });
      return res?.structuredContent || null;
    },

    async saveLiveTheme(payload) {
      if (!bridge.isMcpApp || !bridge.canTools) throw new Error('Not connected to Antigravity MCP server.');
      const res = await bridge.app.callServerTool({
        name: 'app_save_theme',
        arguments: payload
      });
      if (res?.isError) throw new Error(res?.content?.[0]?.text || 'Failed to save theme.');
      return res?.structuredContent || {};
    },

    async saveLiveLogo(payload) {
      if (!bridge.isMcpApp || !bridge.canTools) throw new Error('Not connected to Antigravity MCP server.');
      const res = await bridge.app.callServerTool({
        name: 'app_save_logo',
        arguments: payload
      });
      if (res?.isError) throw new Error(res?.content?.[0]?.text || 'Failed to save logo.');
      return res?.structuredContent || {};
    },

    async updateNotesContext(notesText, count) {
      if (!bridge.isMcpApp || !bridge.canContext) return false;
      if (!count || !notesText) {
        await bridge.app.updateModelContext({ content: [] });
        return true;
      }
      await bridge.app.updateModelContext({
        content: [
          {
            type: 'text',
            text: notesText,
            _meta: {
              'com.google.antigravity/ui': {
                label: `Theme Studio Notes (${count})`,
                description: 'Queued Agent & Stitch notes from Theme Studio'
              }
            }
          }
        ]
      });
      return true;
    },

    async sendMessageToChat(text) {
      if (!bridge.isMcpApp || !bridge.canMessage) return false;
      await bridge.app.sendMessage({
        role: 'user',
        content: [{ type: 'text', text }]
      });
      return true;
    }
  };

  return bridge;
}
