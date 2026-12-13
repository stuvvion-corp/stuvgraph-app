import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/media');
export const store = route('post', '/{current_team}/media');
export const update = route('put', '/{current_team}/media/{media}');
export const replace = route('post', '/{current_team}/media/{media}/replace');
export const metadata = route('patch', '/{current_team}/media/{media}/metadata');
export const crop = route('patch', '/{current_team}/media/{media}/crop');
export const destroy = route('delete', '/{current_team}/media/{media}');
export default { crop, destroy, index, metadata, replace, store, update };
