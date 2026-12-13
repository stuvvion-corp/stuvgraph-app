import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/pages');
export const create = route('get', '/{current_team}/pages/create');
export const store = route('post', '/{current_team}/pages');
export const show = route('get', '/{current_team}/pages/{page}');
export const edit = route('get', '/{current_team}/pages/{page}/edit');
export const update = route('put', '/{current_team}/pages/{page}');
export const destroy = route('delete', '/{current_team}/pages/{page}');
export default { create, destroy, edit, index, show, store, update };
