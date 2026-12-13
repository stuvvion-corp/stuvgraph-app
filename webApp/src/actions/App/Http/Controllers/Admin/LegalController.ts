import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/legals');
export const store = route('post', '/{current_team}/legals');
export const update = route('put', '/{current_team}/legals/{legal}');
export const destroy = route('delete', '/{current_team}/legals/{legal}');
export const create = route('get', '/{current_team}/legals/create');
export const show = route('get', '/{current_team}/legals/{legal}');
export const edit = route('get', '/{current_team}/legals/{legal}/edit');
export default { create, destroy, edit, index, show, store, update };
