import React from 'react';
import { withTranslation, WithTranslation } from 'react-i18next';

import Button from '../ui/Button';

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
          className="border-danger-300 bg-danger-50 dark:border-danger-800 dark:bg-danger-950 mx-auto mt-10 max-w-lg rounded-lg border p-6 text-center"
        >
          <h2 className="text-danger-800 dark:text-danger-200 mb-2 text-lg font-semibold">
            {t('errorBoundary.title')}
          </h2>
          <p className="text-danger-700 dark:text-danger-300 mb-4 text-sm">
            {t('errorBoundary.text')}
          </p>
          <Button type="button" variant="danger" onClick={this.handleRetry}>
            {t('errorBoundary.retry')}
          </Button>
        </div>
      );
    }

    return children;
  }
}

export default withTranslation()(ErrorBoundary);
