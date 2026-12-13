import { route } from '@/wayfinder';
export const store = route('post', '/{current_team}/settings/webhooks');
export const update = route('patch', '/{current_team}/settings/webhooks/{webhook}');
export const destroy = route('delete', '/{current_team}/settings/webhooks/{webhook}');
export const test = route('post', '/{current_team}/settings/webhooks/{webhook}/test');
export default { destroy, store, test, update };
