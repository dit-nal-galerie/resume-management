import React from 'react';
import { Dialog } from '@headlessui/react';
import { useTranslation } from 'react-i18next';

import Button from './Button';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

const widths = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl' };

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, footer, size = 'sm' }) => {
  const { t } = useTranslation();

  return (
    <Dialog open={isOpen} onClose={onClose} className="fixed inset-0 z-50">
      <div className="flex h-full items-center justify-center bg-black bg-opacity-50 p-4">
        <Dialog.Panel
          className={`flex max-h-full w-full min-w-0 ${widths[size]} flex-col overflow-hidden rounded-lg bg-white shadow-lg`}
        >
          <div className="shrink-0 px-6 pt-6" data-testid="modal-header">
            <Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title>
          </div>
          <div
            className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain break-words p-6"
            data-testid="modal-body"
            role="region"
            aria-label={title}
            tabIndex={0}
          >
            {children}
          </div>
          <div
            className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-gray-200 bg-white p-4"
            data-testid="modal-actions"
          >
            {footer ?? (
              <Button variant="secondary" onClick={onClose}>
                {t('common.close')}
              </Button>
            )}
          </div>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
};

export default Modal;
