import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/media-folders');
export const store = route('post', '/{current_team}/media-folders');
export const update = route('put', '/{current_team}/media-folders/{folder}');
export const destroy = route('delete', '/{current_team}/media-folders/{folder}');
export default { destroy, index, store, update };
