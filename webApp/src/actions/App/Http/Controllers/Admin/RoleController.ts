import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/system/roles');
export const create = route('get', '/{current_team}/system/roles/create');
export const store = route('post', '/{current_team}/system/roles');
export const edit = route('get', '/{current_team}/system/roles/{role}/edit');
export const update = route('put', '/{current_team}/system/roles/{role}');
export const destroy = route('delete', '/{current_team}/system/roles/{role}');
export const togglePermission = route('patch', '/{current_team}/system/roles/{role}/permissions/{permission}');
export default { create, destroy, edit, index, store, togglePermission, update };
