import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@modelcontextprotocol/ext-apps';
import { DARK_THEME_VARIABLES, DraftCanvasPanel } from '@draft-canvas/ui';
import { AntigravityAdapter } from './adapter';
import { McpTransport } from './mcpTransport';
import { DEFAULT_SCOPE, OPEN_HINT, OPEN_HINT_EN, TOOLS, VERSION, type PanelPreferences } from './protocol';

function hostError(result: Record<string, unknown>, fallback: string): string {
  const detail = result.message ?? result.error;
  if (typeof detail === 'string' && detail.length) return detail;
  if (typeof detail === 'object' && detail !== null && 'message' in detail && typeof detail.message === 'string') {
    return detail.message;
  }
  if (Array.isArray(result.content)) {
    const message = result.content.find((item) => item?.type === 'text' && typeof item.text === 'string');
    if (message !== undefined) return message.text;
  }
  return fallback;
}

function SendFailure({ text, error }: { text: string; error: string }): ReactElement {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'select'>('idle');
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopyState('copied');
    } catch {
      setCopyState('select');
    }
  }
  return (
    <section className="send-error" role="alert">
      <div>{error}</div>
      <button type="button" onClick={() => void copy()}>复制围栏到剪贴板</button>
      {copyState === 'copied' ? <span role="status">已复制</span> : null}
      {copyState === 'select' ? (
        <textarea aria-label="待发送的围栏" value={text} readOnly rows={5} onFocus={(event) => event.currentTarget.select()} />
      ) : null}
    </section>
  );
}

function Panel(): ReactElement {
  const [visible, setVisible] = useState(document.visibilityState !== 'hidden');
  const [dark, setDark] = useState(false);
  const [locale, setLocale] = useState<string>();
  const [focus, setFocus] = useState<{ id: string }>();
  const [sendFailure, setSendFailure] = useState<{ text: string; error: string; key: number }>();
  const [recordError, setRecordError] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<PanelPreferences>({});
  const [preferencesError, setPreferencesError] = useState(false);

  const { adapter, savePreferences } = useMemo(() => {
    const app = new App({ name: 'draft-canvas', version: VERSION }, {}, { autoResize: false, strict: false });
    let scope = DEFAULT_SCOPE;
    let failedSends = 0;
    let connection: Promise<void> | undefined;
    // Conversation-key investigation (C10): send what the view sees to the server log. The tool exists only
    // when the server runs with DRAFT_CANVAS_LOG_CONTEXT=1; the first failure turns this off.
    let logContextOn = true;
    const logContext = (label: string, context: unknown): void => {
      if (!logContextOn) return;
      void app.callServerTool({ name: TOOLS.logContext, arguments: { label, context } })
        .then((response) => { if (response.isError) logContextOn = false; }, () => { logContextOn = false; });
    };
    const applyContext = (): void => {
      const context = app.getHostContext();
      setDark(context?.theme === 'dark');
      setLocale(context?.locale);
      // Only report field names. Context values can contain information about the conversation.
      console.debug('Draft Canvas MCP App host context keys:', Object.keys(context ?? {}));
    };
    app.onhostcontextchanged = (params) => {
      applyContext();
      logContext('host-context-changed', { params, full: app.getHostContext(), href: location.href });
    };
    app.ontoolinput = (params) => {
      logContext('tool-input', params);
      const args = params.arguments;
      if (typeof args?.id === 'string') setFocus({ id: args.id });
    };
    app.ontoolresult = (params) => {
      logContext('tool-result', { _meta: (params as { _meta?: unknown })._meta, structuredContent: params.structuredContent });
      const { structuredContent } = params;
      const data = structuredContent as Record<string, unknown> | undefined;
      if (typeof data?.id === 'string') setFocus({ id: data.id });
      if (typeof data?.scope === 'string') scope = data.scope;
    };
    const transport = new McpTransport({
      connect() {
        connection ??= app.connect().then(async () => {
          applyContext();
          logContext('connected', {
            context: app.getHostContext(),
            hostInfo: app.getHostVersion?.(),
            hostCapabilities: app.getHostCapabilities?.(),
            href: location.href,
            referrer: document.referrer,
          });
          try {
            const stored = await transport.serial(() => transport.tool<PanelPreferences>(TOOLS.preferences, {}));
            setPreferences((current) => ({ ...stored, ...current }));
          } catch {
            setPreferencesError(true);
          }
        }).catch((error: unknown) => {
          connection = undefined;
          throw error;
        });
        return connection;
      },
      scope: () => scope,
      async readResource(uri) {
        const response = await app.readServerResource({ uri });
        const content = response.contents[0];
        if ('text' in (content ?? {})) return (content as { text: string }).text;
        throw new Error(`Draft Canvas received no resource text for ${uri}.`);
      },
      async callTool(name, args) {
        const response = await app.callServerTool({ name, arguments: args });
        if (response.isError) throw new Error(hostError(response, `Draft Canvas tool ${name} failed.`));
        return response.structuredContent;
      },
      async sendUserMessage(text) {
        setSendFailure(undefined);
        const response = await app.sendMessage({ role: 'user', content: [{ type: 'text', text }] });
        if (response.isError) throw new Error(hostError(response, 'Antigravity refused the message.'));
      },
    });
    const adapter = new AntigravityAdapter(transport, {
      visible: () => document.visibilityState !== 'hidden',
      onSendFailure: (text, error) => setSendFailure({ text, error, key: ++failedSends }),
      onRecordFailure: setRecordError,
    });
    function savePreferences(patch: PanelPreferences): void {
      setPreferences((current) => ({ ...current, ...patch }));
      void transport.connect()
        .then(() => transport.serial(() => transport.tool(TOOLS.preferences, { ...patch })))
        .then(() => setPreferencesError(false), () => setPreferencesError(true));
    }
    return { adapter, savePreferences };
  }, []);

  useEffect(() => {
    const visibility = (): void => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);

  return (
    <main className={dark ? 'dark' : undefined}>
      {sendFailure !== undefined ? <SendFailure key={sendFailure.key} text={sendFailure.text} error={sendFailure.error} /> : null}
      {recordError !== null ? <div className="send-error" role="status">已发送，面板正在重试写入发送记录。{recordError}</div> : null}
      {preferencesError ? <div className="send-error" role="status">
        {locale?.startsWith('zh') ? '面板偏好暂时无法同步。' : 'Panel preferences could not be synced.'}
      </div> : null}
      <DraftCanvasPanel
        adapter={adapter}
        active={visible}
        cssVariables={dark ? DARK_THEME_VARIABLES : undefined}
        locale={locale}
        theme={preferences.theme}
        sound={preferences.sound}
        onThemeChange={(theme) => savePreferences({ theme })}
        onSoundChange={(sound) => savePreferences({ sound })}
        focusDraft={focus}
        saveDebounceMs={400}
        directSendLabel
        openHint={{ 'zh-CN': OPEN_HINT, en: OPEN_HINT_EN }}
      />
    </main>
  );
}

const container = document.getElementById('root');
if (container !== null) createRoot(container).render(<Panel />);
