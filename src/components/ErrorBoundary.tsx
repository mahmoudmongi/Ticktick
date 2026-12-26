import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RESCUE_PREFIX, STORE_KEY } from '../lib/rescue';

interface State {
  error: Error | null;
  details: string;
}

const downloadBackup = () => {
  const parts: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key) parts.push(`${key}\t${window.localStorage.getItem(key) ?? ''}`);
  }
  const blob = new Blob([parts.join('\n')], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `maham-local-storage-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
};

const parkStore = () => {
  const raw = window.localStorage.getItem(STORE_KEY);
  if (raw) window.localStorage.setItem(`${RESCUE_PREFIX}${Date.now()}`, raw);
  window.localStorage.removeItem(STORE_KEY);
};

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, details: '' };

  static getDerivedStateFromError(error: Error): State {
    return { error, details: '' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('maham:render-error', error, info.componentStack);
    this.setState({ details: `${error.stack ?? error.message}\n${info.componentStack ?? ''}`.trim() });
  }

  private repair = () => {
    try {
      parkStore();
    } catch {
      /* storage blocked; the clean boot below still runs */
    }
    window.location.href = '/?reset=all';
  };

  render() {
    if (!this.state.error) return this.props.children;
    const base = { padding: '9px 16px', borderRadius: 10, fontWeight: 600, cursor: 'pointer' } as const;
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100dvh', padding: 24, textAlign: 'center' }}>
        <div style={{ maxWidth: 460 }}>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>حدث خطأ غير متوقع</h1>
          <p style={{ color: '#6b7280', fontSize: 13, marginBottom: 18, lineHeight: 1.7 }}>
            بياناتك محفوظة على الجهاز. جرّب «إصلاح وإعادة الفتح» — بياخد نسخة احتياطية الأول، وبعدها بيفتح التطبيق نضيف.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" onClick={this.repair} style={{ ...base, background: '#2d50e6', color: '#fff' }}>
              إصلاح وإعادة الفتح
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ ...base, background: '#eef1fe', color: '#2d50e6' }}
            >
              إعادة التحميل
            </button>
            <button
              type="button"
              onClick={downloadBackup}
              style={{ ...base, background: 'transparent', color: '#6b7280', border: '1px solid #d6d9e3' }}
            >
              تنزيل نسخة من بياناتي
            </button>
          </div>
          <details style={{ marginTop: 18, textAlign: 'left', fontSize: 11, color: '#9aa1ad' }}>
            <summary style={{ cursor: 'pointer' }}>تفاصيل الخطأ (للدعم)</summary>
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', marginTop: 8 }}>
              {this.state.details || this.state.error.message}
            </pre>
          </details>
        </div>
      </div>
    );
  }
}
