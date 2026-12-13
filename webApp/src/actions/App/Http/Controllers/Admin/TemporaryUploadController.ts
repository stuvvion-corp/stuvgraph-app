import { route } from '@/wayfinder';
export const store = route('post', '/{current_team}/temporary-uploads');
export const destroy = route('delete', '/{current_team}/temporary-uploads/{mediaLibrary}');
export default { destroy, store };
