import { api } from '@/platform/api';
import type { Doc, Media, Res, UploadTicket } from '@/platform/types';

/**
 * Subida en tres pasos (la API no transporta bytes): 1) la API crea el medio `pending` y firma una URL de S3,
 * 2) el navegador sube el archivo directo a S3 con exactamente esas cabeceras, 3) la API verifica tamaño y tipo.
 * El bucket debe permitir CORS PUT desde el origen del panel.
 */
export async function uploadMedia(file: File, folder?: string): Promise<Res<Media>> {
  const started = await api.post<Doc<Res<Media>>>('api/v1/media/uploads', {
    fileName: file.name, mimeType: file.type || 'application/octet-stream', size: file.size, folder: folder || undefined,
  });
  const ticket = (started.meta as { upload?: UploadTicket } | undefined)?.upload;
  if (!ticket) throw new Error('La API no devolvió la URL de subida');
  const put = await fetch(ticket.url, { method: ticket.method || 'PUT', headers: ticket.headers, body: file });
  if (!put.ok) throw new Error(`S3 rechazó la subida (HTTP ${put.status}). Revisa el CORS del bucket de medios.`);
  return (await api.post<Doc<Res<Media>>>(`api/v1/media/${started.data.id}/complete`, {})).data;
}

export const isImage = (m: Pick<Media, 'mimeType'>) => m.mimeType.startsWith('image/');
