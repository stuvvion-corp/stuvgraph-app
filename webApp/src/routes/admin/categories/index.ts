import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/categories');
export const store = route('post', '/{current_team}/categories');
export const update = route('put', '/{current_team}/categories/{category}');
export const destroy = route('delete', '/{current_team}/categories/{category}');
export const create = route('get', '/{current_team}/categories/create');
export const show = route('get', '/{current_team}/categories/{category}');
export const edit = route('get', '/{current_team}/categories/{category}/edit');
export default { create, destroy, edit, index, show, store, update };
