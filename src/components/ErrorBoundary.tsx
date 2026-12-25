import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('maham:render-error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100dvh', padding: 24, textAlign: 'center' }}>
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>حدث خطأ غير متوقع</h1>
          <p style={{ color: '#6b7280', fontSize: 13, marginBottom: 18, lineHeight: 1.7 }}>
            بياناتك محفوظة على الجهاز. أعد تحميل الصفحة للمتابعة.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{ padding: '9px 18px', borderRadius: 10, border: 0, background: '#2d50e6', color: '#fff', fontWeight: 600 }}
          >
            إعادة التحميل
          </button>
        </div>
      </div>
    );
  }
}
