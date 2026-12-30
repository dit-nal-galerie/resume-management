import { useEffect, useState } from 'react';
import { deleteProfilePhoto, getProfilePhoto, uploadProfilePhoto } from '../../shared/api/queries';

export function useProfilePhoto(enabled = true) {
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [staged, setStaged] = useState<File | 'delete' | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    getProfilePhoto()
      .then((result) => {
        if (active) setPhoto(result);
      })
      .catch(() => {
        if (active) setError('profilePhoto.loadError');
      })
      .finally(() => {
        if (active) setBusy(false);
      });

    return () => {
      active = false;
    };
  }, [enabled]);

  useEffect(() => {
    const displayed = staged === 'delete' ? null : staged || photo;

    if (!displayed) {
      setUrl(null);

      return;
    }
    const objectUrl = URL.createObjectURL(displayed);

    setUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [photo, staged]);

  const upload = (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('profilePhoto.invalidType');

      return;
    }
    if (file.size > 5 * 1024 * 1024 || file.size === 0) {
      setError('profilePhoto.invalidSize');

      return;
    }
    setError(null);
    setStaged(file);
  };

  const remove = () => {
    setStaged(photo ? 'delete' : null);
    setError(null);
  };

  const save = async () => {
    if (!staged) return;
    if (staged === 'delete') {
      await deleteProfilePhoto();
      setPhoto(null);
    } else {
      await uploadProfilePhoto(staged);
      setPhoto(staged);
    }
    setStaged(null);
  };

  const displayed = staged === 'delete' ? null : staged || photo;

  return {
    url,
    name: displayed instanceof File ? displayed.name : null,
    busy,
    error,
    upload,
    remove,
    save,
  };
}
