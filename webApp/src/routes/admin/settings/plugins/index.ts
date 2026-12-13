import { route } from '@/wayfinder';
export const toggle = route('patch', '/{current_team}/settings/plugins/{plugin}/toggle');
export default { toggle };
