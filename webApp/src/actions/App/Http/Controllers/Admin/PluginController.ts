import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/plugins');
export const toggle = route('post', '/{current_team}/plugins/{slug}/toggle');
export default { index, toggle };
