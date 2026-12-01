import { api, downloadAuthenticatedFile, openAuthenticatedFile } from '../api/http';
import { unwrap } from '../api/errors';

/** Private files: short-lived signed links and authenticated downloads. */
export const filesService = {
  /** Signed, short-lived URL for a private file (voice note, photo, document). */
  url: async (attachmentId: string) => unwrap(await api.GET('/api/v1/files/{id}/url', { params: { path: { id: attachmentId } } })).url,
  open: (path: string) => openAuthenticatedFile(path),
  download: (path: string, filename: string) => downloadAuthenticatedFile(path, filename),
};
