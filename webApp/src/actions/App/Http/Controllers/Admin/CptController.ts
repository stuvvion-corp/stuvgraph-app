import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/acf');
export const create = route('get', '/{current_team}/acf/create');
export const store = route('post', '/{current_team}/acf');
export const show = route('get', '/{current_team}/acf/{acf}');
export const edit = route('get', '/{current_team}/acf/{acf}/edit');
export const update = route('put', '/{current_team}/acf/{acf}');
export const destroy = route('delete', '/{current_team}/acf/{acf}');
export default { create, destroy, edit, index, show, store, update };
