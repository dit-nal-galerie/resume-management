import { useEffect, useState } from 'react';
import { deleteProfilePhoto, getProfilePhoto, uploadProfilePhoto } from '../../shared/api/queries';

export function useProfilePhoto() {
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    if (!photo) {
      setUrl(null);

      return;
    }
    const objectUrl = URL.createObjectURL(photo);

    setUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);

  const upload = async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('profilePhoto.invalidType');

      return;
    }
    if (file.size > 5 * 1024 * 1024 || file.size === 0) {
      setError('profilePhoto.invalidSize');

      return;
    }
    setBusy(true);
    setError(null);
    try {
      await uploadProfilePhoto(file);
      setPhoto(file);
    } catch {
      setError('profilePhoto.uploadError');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteProfilePhoto();
      setPhoto(null);
    } catch {
      setError('profilePhoto.deleteError');
    } finally {
      setBusy(false);
    }
  };

  return { url, busy, error, upload, remove };
}
