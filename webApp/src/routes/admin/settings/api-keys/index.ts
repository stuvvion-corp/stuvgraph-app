import { route } from '@/wayfinder';
export const store = route('post', '/{current_team}/settings/api-keys');
export const update = route('patch', '/{current_team}/settings/api-keys/{apiKey}');
export const regenerate = route('post', '/{current_team}/settings/api-keys/{apiKey}/regenerate');
export const destroy = route('delete', '/{current_team}/settings/api-keys/{apiKey}');
export default { destroy, regenerate, store, update };
