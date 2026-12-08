import React from 'react';
import { withTranslation, WithTranslation } from 'react-i18next';

interface ErrorBoundaryProps extends WithTranslation {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * S-06: Render-Fallback, wenn eine Route bei der Darstellung wirft.
 * Anzeige ist bewusst global und grob (Titel + Neustart-Button) –
 * detaillierte API-Fehler zeigen ApiErrorAlert an der Fundstelle.
 */
class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Nur ins Log, nie in den Render-Baum (kein Stacktrace für Nutzer).
    console.error('ErrorBoundary caught:', error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  render(): React.ReactNode {
    const { t, children } = this.props;

    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto mt-10 max-w-lg rounded-lg border border-red-300 bg-red-50 p-6 text-center dark:border-red-800 dark:bg-red-950"
        >
          <h2 className="mb-2 text-lg font-semibold text-red-800 dark:text-red-200">
            {t('errorBoundary.title')}
          </h2>
          <p className="mb-4 text-sm text-red-700 dark:text-red-300">{t('errorBoundary.text')}</p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
          >
            {t('errorBoundary.retry')}
          </button>
        </div>
      );
    }

    return children;
  }
}

export default withTranslation()(ErrorBoundary);
