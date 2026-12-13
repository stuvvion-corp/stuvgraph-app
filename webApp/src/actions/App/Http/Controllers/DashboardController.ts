import { route } from '@/wayfinder';
export const invoke = route('get', '/{current_team}/dashboard');
export default { invoke };
