import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/cpt/{cpt}/');
export const create = route('get', '/{current_team}/cpt/{cpt}/create');
export const store = route('post', '/{current_team}/cpt/{cpt}/');
export const edit = route('get', '/{current_team}/cpt/{cpt}/{entry}');
export const update = route('put', '/{current_team}/cpt/{cpt}/{entry}');
export const destroy = route('delete', '/{current_team}/cpt/{cpt}/{entry}');
export default { create, destroy, edit, index, store, update };
