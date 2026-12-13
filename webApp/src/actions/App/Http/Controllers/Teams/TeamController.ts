import { route } from '@/wayfinder';
export const index = route('get', '/settings/teams');
export const store = route('post', '/settings/teams');
export const create = route('get', '/settings/teams/create');
export const edit = route('get', '/settings/teams/{team}');
export const update = route('patch', '/settings/teams/{team}');
export const destroy = route('delete', '/settings/teams/{team}');
export const switchMethod = route('post', '/settings/teams/{team}/switch');
export default { create, destroy, edit, index, store, switchMethod, update };
