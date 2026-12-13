import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/posts');
export const store = route('post', '/{current_team}/posts');
export const create = route('get', '/{current_team}/posts/create');
export const edit = route('get', '/{current_team}/posts/{post}/edit');
export const editData = route('get', '/{current_team}/posts/{post}/edit-data');
export const update = route('put', '/{current_team}/posts/{post}');
export const destroy = route('delete', '/{current_team}/posts/{post}');
export default { create, destroy, edit, editData, index, store, update };
