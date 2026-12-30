import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import InputGroup from './InputGroup';
import {
  clearFilePickerFocus,
  finishFilePicker,
  startFilePicker,
} from '../../shared/auth/filePickerFocus';

interface FileUploadProps {
  label: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  describedBy?: string;
  showTitle?: boolean;
  titleLabel?: string;
  /** Delegate selection immediately to a parent that owns staging and persistence. */
  staging?: boolean;
  onChange: (files: File[], title: string) => void | Promise<void>;
}

export function FilePreview({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  const { t } = useTranslation();

  useEffect(() => {
    if (!file.type.startsWith('image/')) return;
    const objectUrl = URL.createObjectURL(file);

    setUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return url ? (
    <img src={url} alt={t('fileUpload.preview')} className="h-12 w-12 rounded object-cover" />
  ) : null;
}

export default function FileUpload({
  label,
  accept,
  multiple = false,
  disabled = false,
  readOnly = false,
  describedBy,
  showTitle = false,
  titleLabel = '',
  staging = false,
  onChange,
}: FileUploadProps) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const { t } = useTranslation();

  useEffect(() => {
    const element = input.current;

    if (!element || !staging) return;
    const cancel = () => finishFilePicker(element);

    element.addEventListener('cancel', cancel);

    return () => {
      element.removeEventListener('cancel', cancel);
      clearFilePickerFocus(element);
    };
  }, [staging]);

  return (
    <div className="min-w-0 space-y-2">
      <InputGroup
        ref={input}
        label={label}
        type="file"
        visuallyHidden
        action={
          <button
            type="button"
            className="min-h-11 rounded border px-4 text-sm disabled:opacity-50"
            disabled={disabled || readOnly || saving}
            aria-label={t('fileUpload.add')}
            onClick={() => input.current?.click()}
          >
            + {t('fileUpload.add')}
          </button>
        }
        accept={accept}
        multiple={multiple}
        isDisabled={disabled || readOnly || saving}
        aria-describedby={describedBy}
        onClick={(event) => {
          if (staging) startFilePicker(event.currentTarget);
        }}
        onChange={(event) => {
          if (staging) finishFilePicker(event.currentTarget);
          const selected = Array.from(event.currentTarget.files ?? []);

          event.currentTarget.value = '';
          if (!selected.length) return;
          if (staging) {
            void onChange(selected, title);

            return;
          }
          setFiles(selected);
          setSaveError(false);
        }}
      />
      {files.map((file, index) => (
        <div
          key={`${file.name}-${index}`}
          className="flex min-w-0 items-center gap-2 rounded border p-2"
        >
          <FilePreview file={file} />
          {!file.type.startsWith('image/') && <span aria-hidden="true">📄</span>}
          <span className="min-w-0 break-all text-sm">{file.name}</span>
        </div>
      ))}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-11 rounded border px-4 text-sm disabled:opacity-50"
            disabled={disabled || readOnly || saving}
            onClick={async () => {
              setSaving(true);
              setSaveError(false);
              try {
                await onChange(files, title);
                setFiles([]);
              } catch {
                setSaveError(true);
              } finally {
                setSaving(false);
              }
            }}
          >
            {t('fileUpload.save')}
          </button>
          <button
            type="button"
            className="min-h-11 rounded border px-4 text-sm disabled:opacity-50"
            disabled={disabled || readOnly || saving}
            onClick={() => {
              setFiles([]);
              setSaveError(false);
            }}
          >
            {t('fileUpload.cancel')}
          </button>
        </div>
      )}
      {saveError && <p role="alert">{t('fileUpload.saveError')}</p>}
      {showTitle && (
        <InputGroup
          label={titleLabel}
          optional
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          isDisabled={disabled}
          readOnly={readOnly}
          placeholder={titleLabel}
        />
      )}
    </div>
  );
}
