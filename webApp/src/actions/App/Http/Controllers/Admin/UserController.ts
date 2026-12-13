import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/system/users');
export const create = route('get', '/{current_team}/system/users/create');
export const store = route('post', '/{current_team}/system/users');
export const show = route('get', '/{current_team}/system/users/{user}');
export const edit = route('get', '/{current_team}/system/users/{user}/edit');
export const update = route('put', '/{current_team}/system/users/{user}');
export const destroy = route('delete', '/{current_team}/system/users/{user}');
export default { create, destroy, edit, index, show, store, update };
