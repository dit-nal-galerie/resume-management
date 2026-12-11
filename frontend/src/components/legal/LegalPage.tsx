import React from 'react';
import { useTranslation } from 'react-i18next';
import PageHeader from '../ui/PageHeader';
import { PageId } from '../ui/PageId';

type LegalKind = 'privacy' | 'impressum';

interface LegalSection {
  heading: string;
  body: string;
}

interface LegalPageProps {
  type: LegalKind;
}

/** Felder, die je Seite im Kopfblock ("Verantwortlicher" / "Anbieter") angezeigt werden. */
const OPERATOR_FIELDS: Record<LegalKind, string[]> = {
  privacy: ['name', 'address', 'email'],
  impressum: ['name', 'address', 'email', 'phone', 'representedBy', 'usteId'],
};

function asSections(value: unknown): LegalSection[] {
  return Array.isArray(value) ? (value as LegalSection[]) : [];
}

function asFields(value: unknown): Record<string, string> {
  return value && typeof value === 'object' ? (value as Record<string, string>) : {};
}

/**
 * Öffentliche Rechtsseite (S-02): Datenschutzerklärung und Impressum.
 * Alle Texte kommen aus den Übersetzungsdateien (inkl. Platzhalter-Operatordaten),
 * damit die realen Angaben nur an einer Stelle ersetzt werden müssen.
 */
const LegalPage: React.FC<LegalPageProps> = ({ type }) => {
  const { t } = useTranslation();

  const sections = asSections(t(`${type}.sections`, { returnObjects: true }));
  const operator = asFields(t(`${type}.operator`, { returnObjects: true }));
  const fields = OPERATOR_FIELDS[type];

  return (
    <div className="mx-auto max-w-5xl rounded-lg bg-white p-6 shadow-md">
      <PageHeader pageId={PageId.Legal} pageTitle={t(`common.${type}`)} />
      <main data-testid="legal-page" data-legal={type} className="mx-auto max-w-3xl py-8">
        {/* break-words: lange deutsche Titel duerfen bei 320px umbrechen
            (Responsive-Hard-Rule - kein horizontaler Scroll). */}
        <h1 className="mb-4 break-words text-3xl font-bold text-gray-900">{t(`${type}.title`)}</h1>
        <p className="mb-6 text-gray-700">{t(`${type}.intro`)}</p>

        <section className="mb-8">
          <h2 className="mb-2 text-xl font-semibold text-gray-900">
            {t(`${type}.operatorHeading`)}
          </h2>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[max-content_1fr]">
            {fields.map((field) => (
              <React.Fragment key={field}>
                <dt className="font-semibold text-gray-900">{t(`legal.labels.${field}`)}</dt>
                <dd className="text-gray-700">{operator[field]}</dd>
              </React.Fragment>
            ))}
          </dl>
        </section>

        <div className="space-y-6">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="mb-1 text-xl font-semibold text-gray-900">{section.heading}</h2>
              <p className="whitespace-pre-line text-gray-700">{section.body}</p>
            </section>
          ))}
        </div>

        <p
          data-testid="legal-placeholder-hint"
          className="bg-warning-50 text-warning-800 mt-8 rounded-md p-3 text-sm"
        >
          {t(`${type}.placeholderHint`)}
        </p>
      </main>
    </div>
  );
};

export default LegalPage;
