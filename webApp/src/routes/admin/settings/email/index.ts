import { route } from '@/wayfinder';
export const update = route('patch', '/{current_team}/settings/email');
export const test = route('post', '/{current_team}/settings/email/test');
export default { test, update };
