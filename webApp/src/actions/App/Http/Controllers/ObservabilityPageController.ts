import { route } from '@/wayfinder';
export const invoke = route('get', '/{current_team}/observability');
export default { invoke };
