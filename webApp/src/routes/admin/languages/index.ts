import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/languages');
export const update = route('post', '/{current_team}/languages');
export default { index, update };
