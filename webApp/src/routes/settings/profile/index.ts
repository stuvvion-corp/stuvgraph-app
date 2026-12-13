import { route } from '@/wayfinder';
export const edit = route('get', '/{current_team}/settings/profile');
export const update = route('patch', '/{current_team}/settings/profile');
export const destroy = route('delete', '/{current_team}/settings/profile');
export default { destroy, edit, update };
